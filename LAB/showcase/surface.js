// The same 16 Lagrange nodes drive geometry, analytical normals and picking.
// Positions are sampled for rasterization; no averaging between adjacent patches.
const subdiv=6;
let inShape=false,formSurface,formGrid,formPin,savedMesh=true,spotU=.5,spotV=.5;
const sender=new T.Vector3();
let lookText='';
function viewDirection(){
 const aligned=camera.getWorldDirection(v).dot(sender)>1-1e-12;
 $('incidence').classList.toggle('active',aligned);$('incidence').setAttribute('aria-pressed',String(aligned));
 text('look',(aligned?'Blick vom Sender: ':'Sender: ')+lookText);
}
toggle('incidence',()=>{
 yaw=D.source.phi*Math.PI/180;pitch=Math.PI/2-D.source.theta*Math.PI/180;
 fit()
});
function meshFacts(k){
 const mesh=D.cases[typ],p=mesh.orders,light=mesh.sources[sourceIndex()].lit[k];
 return [['Stromordnung u / v',p[2*k]+' / '+p[2*k+1]],['Direkt beleuchtet',f(light,4)+' %']]
}
function basis4(t,d=false){
 const a=[1,0,0,0],b=[-5.5,9,-4.5,1],c=[9,-22.5,18,-4.5],e=[-4.5,13.5,-13.5,4.5];
 return a.map((x,j)=>d?b[j]+t*(2*c[j]+3*t*e[j]):x+t*(b[j]+t*(c[j]+t*e[j])))
}
function evaluateShape(k,u,w){
 const a=basis4(u),b=basis4(w),da=basis4(u,true),db=basis4(w,true);
 const p=new T.Vector3(),du=p.clone(),dv=p.clone(),node=(x,y)=>new T.Vector3().fromArray(ctrl,48*k+3*(y*4+x));
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const r=node(i,j);p.addScaledVector(r,a[i]*b[j]);du.addScaledVector(r,da[i]*b[j]);dv.addScaledVector(r,a[i]*db[j])
 }
 // Original preview: two flat triangles per subcell, diagonal from (1,0) to (0,1).
 const x=Math.min(2,Math.floor(3*u)),y=Math.min(2,Math.floor(3*w)),s=3*u-x,t=3*w-y;
 const old=node(x+1,y).multiplyScalar(Math.min(s,1-t)).addScaledVector(node(x,y+1),Math.min(t,1-s))
  .addScaledVector(node(x,y),Math.max(1-s-t,0)).addScaledVector(node(x+1,y+1),Math.max(s+t-1,0));
 return {p,n:du.cross(dv).normalize(),delta:p.distanceTo(old)*1000}
}
function disposeShape(){
 if(!formSurface)return;
 formSurface.material.uniforms.nodes.value.dispose();
 formSurface.material.uniforms.detail.value?.dispose();
 for(const o of [formSurface,formGrid,formPin]){scene.remove(o);o.geometry.dispose();o.material.dispose()}
 formSurface=formGrid=formPin=null
}
function makeShape(){
 const m=ctrl.length/48,n=subdiv,q=n+1,num=m*q*q;
 const pos=new Float32Array(3*num),uv=new Float32Array(2*num),keys=new Float32Array(num);
 const faces=new Uint32Array(6*m*n*n),edges=new Uint32Array(8*m*n);
 const B=Array.from({length:q},(_,i)=>basis4(i/n)),coeff=[];
 for(let y=0;y<q;y++)for(let x=0;x<q;x++)coeff.push(B[y].flatMap(b=>B[x].map(a=>a*b)));
 let a=0,b=0;
 for(let k=0;k<m;k++){
  const start=k*q*q;
  for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
   const j=start+y*q+x,c=coeff[y*q+x];keys[j]=k;uv[2*j]=x/n;uv[2*j+1]=y/n;
   let r=0,s=0,t=0;
   for(let h=0,i=k*48;h<16;h++,i+=3){r+=ctrl[i]*c[h];s+=ctrl[i+1]*c[h];t+=ctrl[i+2]*c[h]}
   pos[3*j]=r;pos[3*j+1]=s;pos[3*j+2]=t;
   if(x<n&&y<n){faces[a++]=j;faces[a++]=j+1;faces[a++]=j+q;faces[a++]=j+1;faces[a++]=j+q+1;faces[a++]=j+q}
  }
  for(let x=0;x<n;x++){
   let i=start+x,j=start+x*q;
   edges.set([i,i+1,i+q*n,i+q*n+1,j,j+q,j+n,j+n+q],b);b+=8
  }
 }
 const geom=new T.BufferGeometry(),pts=new T.BufferAttribute(pos,3);
 geom.setAttribute('position',pts);geom.setAttribute('uv',new T.BufferAttribute(uv,2));
 geom.setAttribute('quadId',new T.BufferAttribute(keys,1));geom.setIndex(new T.BufferAttribute(faces,1));
 const rows=Math.ceil(m/64),raw=new Float32Array(1024*rows*4);
 for(let i=0;i<ctrl.length/3;i++){raw[i*4]=ctrl[i*3];raw[i*4+1]=ctrl[i*3+1];raw[i*4+2]=ctrl[i*3+2]}
 const nodes=new T.DataTexture(raw,1024,rows,T.RGBAFormat,T.FloatType);
 nodes.needsUpdate=true;
 const mat=new T.ShaderMaterial({side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,
   uniforms:{nodes:{value:nodes},rows:{value:rows},detailRows:{value:10*Math.ceil(m/128)},mode:{value:0},along:{value:new T.Vector2()},
     knots:{value:D.nodes.knots},detail:{value:null},decades:{value:4},
     origin:{value:new T.Vector3()},axis:{value:new T.Vector3()},band:{value:1}},
   vertexShader:`
    attribute float quadId;varying vec3 patchuv;
    void main(){patchuv=vec3(uv,quadId);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
   fragmentShader:`
    varying vec3 patchuv;
    uniform sampler2D nodes;
    uniform sampler2D detail;
    uniform float knots[10];
    float texel(float x){
     float s=0.;
     for(int i=1;i<10;i++)s+=clamp((x-knots[i-1])/(knots[i]-knots[i-1]),0.,1.);
     return s+.5;
    }
    uniform float rows,detailRows,band,decades;
    uniform vec3 origin,axis;
    uniform vec2 along;
    uniform int mode;
    const vec4 B=vec4(-5.5,9.,-4.5,1.);
    const vec4 C=vec4(9.,-22.5,18.,-4.5);
    const vec4 D=vec4(-4.5,13.5,-13.5,4.5);
    vec4 shape(float t){return vec4(1.,0.,0.,0.)+t*(B+t*(C+t*D));}
    vec4 grad(float t){return B+t*(2.*C+t*3.*D);}
    vec3 node(vec2 base,vec2 ij){return texture2D(nodes,base+vec2((ij.x+4.*ij.y)/1024.,0.)).xyz;}
    vec3 scale5(float t,vec3 a,vec3 b,vec3 c,vec3 d,vec3 e){
     t=clamp(t,0.,1.)*4.;
     return t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):t<3.?mix(c,d,t-2.):mix(d,e,t-3.);
    }
    void main(){
     float k=floor(patchuv.z+.5);vec2 uv=clamp(patchuv.xy,0.,1.);
     vec2 base=vec2((mod(k,64.)*16.+.5)/1024.,(floor(k/64.)+.5)/rows);
     vec4 x=shape(uv.x),y=shape(uv.y),gx=grad(uv.x),gy=grad(uv.y);
     vec3 p0=node(base,vec2(0.)),p=vec3(0.),u=vec3(0.),v=vec3(0.);
     for(int j=0;j<4;j++)for(int i=0;i<4;i++){
      vec3 r=node(base,vec2(float(i),float(j)))-p0;
      p+=r*(x[i]*y[j]);u+=r*(gx[i]*y[j]);v+=r*(x[i]*gy[j]);
     }
     vec3 N=normalize(mat3(viewMatrix)*cross(u,v));
     if(!gl_FrontFacing)N=-N;
     vec3 col;
     if(mode==5){
      vec2 tex=(vec2(mod(k,128.),floor(k/128.))*10.+vec2(texel(uv.x),texel(uv.y)))/vec2(1280.,detailRows);
      float db=texture2D(detail,tex).r*9.-6.;
      col=scale5((db-log(band)/log(10.)+decades)/decades,vec3(.07,.14,.29),vec3(.09,.42,.55),vec3(.16,.68,.59),vec3(.95,.82,.39),vec3(.75,.16,.13));
     }else if(mode==0){
      vec3 l=normalize(vec3(along,.34)),halfV=normalize(l+vec3(0.,0.,1.));
      float key=.5+.5*dot(l,N),rim=pow(1.-clamp(N.z,0.,1.),3.);
      float stripe=dot(reflect(vec3(0.,0.,-1.),N),l);
      float shine=pow(max(0.,dot(halfV,N)),55.)*.38+.13*exp(-48.*pow(abs(stripe-.3),2.));
      col=mix(vec3(.115,.18,.23),vec3(.86,.91,.93),key)+shine+.1*rim;
     }else if(mode==1){
      float a=dot(reflect(vec3(0.,0.,-1.),N).xy,along)*45.;
      float t=cos(a),g=max(fwidth(t),.06);
      col=mix(vec3(.09,.15,.19),vec3(.95,.96,.93),smoothstep(-g,g,t));
     }else if(mode==3){
      float h=dot(p+(p0-origin),axis)*1000.;
      col=scale5(.5+.5*h/band,vec3(.075,.224,.408),vec3(.17,.61,.69),vec3(.94,.95,.93),vec3(.97,.64,.27),vec3(.66,.09,.16));
     }else{
      float z=(p.z+p0.z+.2)/3.6;
      if(mode==4){
       vec2 ij=min(floor(3.*uv),vec2(2.)),v0=3.*uv-ij;
       float w=v0.x+v0.y-1.;
       vec3 flatpos=(node(base,ij)-p0)*max(-w,0.)+(node(base,ij+1.)-p0)*max(w,0.)
         +(node(base,ij+vec2(1.,0.))-p0)*min(v0.x,1.-v0.y)
         +(node(base,ij+vec2(0.,1.))-p0)*min(v0.y,1.-v0.x);
       z=length(p-flatpos)*1000./band;
      }
      col=scale5(z,vec3(.07,.14,.29),vec3(.09,.42,.55),vec3(.16,.68,.59),vec3(.95,.82,.39),vec3(.75,.16,.13));
     }
     gl_FragColor=vec4(col,1.);
    }
   `});
 formSurface=new T.Mesh(geom,mat);
 const edgeGeo=new T.BufferGeometry();edgeGeo.setAttribute('position',pts);edgeGeo.setIndex(new T.BufferAttribute(edges,1));
 formGrid=new T.LineSegments(edgeGeo,new T.LineBasicMaterial({color:0x101f29,transparent:true,opacity:.48}));
 formPin=new T.Points(new T.BufferGeometry().setFromPoints([new T.Vector3()]),new T.ShaderMaterial({
  transparent:true,depthWrite:false,vertexShader:`void main(){gl_PointSize=13.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z-=.00004;}`,
  fragmentShader:`void main(){float r=length(gl_PointCoord-.5);if(r<.20||r>.48)discard;gl_FragColor=vec4(r<.28||r>.41?vec3(.09):vec3(1.),1.);}`}));
 formPin.frustumCulled=false;scene.add(formSurface,formGrid,formPin)
}
function showPoint(k,u=.5,w=.5){
 picked=k<0?D.cases[typ].fin[0]-1:k;spotU=u;spotV=w;
 const {p,n,delta}=evaluateShape(picked,u,w),a=formSurface.material.uniforms;
 a.origin.value.copy(p);a.axis.value.copy(n);
 // The marker is placed on the display tessellation, so that depth testing works near ridges.
 const ix=Math.min(subdiv-1,Math.floor(u*subdiv)),iy=Math.min(subdiv-1,Math.floor(w*subdiv));
 const j=picked*(subdiv+1)**2+iy*(subdiv+1)+ix;
 const s=u*subdiv-ix,t=w*subdiv-iy,P=i=>new T.Vector3().fromBufferAttribute(formSurface.geometry.attributes.position,i);
 formPin.position.copy(P(j).multiplyScalar(Math.max(0,1-s-t))).addScaledVector(P(j+1),Math.min(s,1-t))
   .addScaledVector(P(j+subdiv+1),Math.min(t,1-s)).addScaledVector(P(j+subdiv+2),Math.max(s+t-1,0));
 formPin.visible=a.mode.value===3||hold;
 details('Viereck '+(picked+1),[['x / y / z [m]',p.toArray().map(z=>f(z,5)).join(' / ')],
   ['Höhe z',f(p.z*1000,7)+' mm'],['Zur Dreiecksansicht',f(delta,4)+' mm'],...meshFacts(picked)])
}
function detailLayer(){
 if(layer===D.maps[1])return;
 $('metric').selectedIndex=1;layer=D.maps[1];$('stage').max=layer.times.length-1;$('stage').value=$('stage').max;$('stage').disabled=false
}
function updateShape(){
 stageKeys();
 const mode=$('formMode').selectedIndex,a=formSurface.material.uniforms;
 const light=+$('lamp').value*Math.PI/180,band=mode===5?D.maps[1].hi:10**(+$('rangeMm').value);
 a.mode.value=mode;a.along.value.set(Math.cos(light),Math.sin(light));a.band.value=band;
 $('lampRow').hidden=mode>=2;$('rangeRow').hidden=mode<3||mode===5;
 $('stepper').hidden=mode!==5;$('inside').classList.toggle('active',mode===5);
 text('lampOut',$('lamp').value+'°');text('rangeOut',(mode===3?'± ':'0 – ')+f(band,3)+' mm');
 text('title',$('formMode').selectedOptions[0].text);
 text('sub',D.cases[typ].title+' · bikubische Oberfläche');
 $('legend').hidden=mode<2;
 const cols=['#12244a','#176b8c','#29ad96','#f2d163','#bf2921'];
 if(mode===2)colorTheme(cols,-.2,3.4,false,'Höhe z [m]');
 if(mode===3)colorTheme(['#133968','#2b9cb0','#f0f2ed','#f7a345','#a81729'],-band,band,false,'Höhe über Tangentialebene [mm]');
 if(mode===4)colorTheme(cols,0,band,false,'Abstand zur Dreiecksansicht [mm]');
 if(mode===5){
  const i=+$('stage').value,tex=a.detail,bytes=D.nodes.atlas[i];
  if(tex.value?.userData.src!==bytes){
   tex.value?.dispose();
   const height=a.detailRows.value,pixels=new Uint8Array(1280*height);
   for(let j=0;j<bytes.length;j+=10){
    const k=j/100|0,y=(j/10)%10;
    pixels.set(bytes.subarray(j,j+10),(10*(k>>7)+y)*1280+10*(k%128))
   }
   tex.value=new T.DataTexture(pixels,1280,height,T.RedFormat,T.UnsignedByteType);
   tex.value.minFilter=tex.value.magFilter=T.LinearFilter;tex.value.userData.src=bytes;tex.value.needsUpdate=true
  }
  text('stageLabel',D.maps[1].times[i]);$('prev').disabled=!i;$('next').disabled=i===D.nodes.atlas.length-1;
  a.decades.value=Math.log10(band/D.maps[1].lo);
  colorTheme(cols,D.maps[1].lo,band,true,'|ΔJ| [mA/m]');
  text('sub',D.maps[1].times[i]+' · 10 × 10 Gaußpunkte je Viereck')
 }
 text('note',[
  'Analytische Normalen der Solverflächen. Keine Glättung über Viereckskanten.',
  'Reflexionsstreifen der Flächennormalen. Sprünge zeigen Richtungswechsel, nicht zwingend Spalten.',
  'Globale z-Koordinate im Flugzeugsystem. Unveränderte Modellform.',
  'Nullpunkt am markierten Punkt. Rot liegt über, Blau unter der örtlichen Tangentialebene. Werte außerhalb der Skala sind gesättigt.',
  'Abstand zwischen der bikubischen Fläche und der Dreiecksansicht bei gleichem u, v. Kein CAD- oder Solverfehler. Werte oberhalb der Skala sind gesättigt.',
  'Punktweise Änderung, im Logarithmus zwischen den Gaußpunkten interpoliert. Die Randfarbe gilt auch außerhalb der Skala. Kein neuer Solverlauf.'
 ][mode]);
 showPoint(picked,spotU,spotV);render()
}
function shapeUI(on){
 inShape=on;$('form').setAttribute('aria-pressed',String(on));$('form').classList.toggle('active',on);
 $('geometry').hidden=!on;for(const id of ['stepper','metriclabel'])$(id).hidden=on;
 face.visible=border.visible=!on;meshChanges()
}
function openShape(){
 if($('formMode').selectedIndex===5)detailLayer();
 if(!inShape)savedMesh=$('mesh').checked;
 if(!formSurface)makeShape();
 shapeUI(true);lines.visible=formGrid.visible=$('mesh').checked=false;formSurface.visible=true;spotU=spotV=.5;
 updateShape()
}
function closeShape(){
 shapeUI(false);formSurface.visible=formGrid.visible=formPin.visible=false;
 lines.visible=$('mesh').checked=savedMesh;$('legend').hidden=false;$('stepper').hidden=layer.times.length===1;
 $('inside').classList.remove('active')
}
toggle('inside',()=>{
 if($('formMode').selectedIndex===5&&inShape){closeShape();draw();return}
 detailLayer();
 $('formMode').selectedIndex=5;if(inShape)updateShape();else openShape()
});
toggle('form',()=>{
 if($('formMode').selectedIndex===5){$('formMode').selectedIndex=0;if(inShape){updateShape();return}}
 if(!inShape){openShape();return}
 closeShape();draw()
});
$('formMode').onchange=()=>{
 if($('formMode').selectedIndex===5)detailLayer();
 $('rangeMm').value=$('formMode').selectedIndex===3?1:0;updateShape()
};
$('lamp').oninput=$('rangeMm').oninput=updateShape;
