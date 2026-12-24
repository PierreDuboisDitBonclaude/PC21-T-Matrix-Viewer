// 4pi samples from the same payload as the flat chart. No rotation of the incident field.
const lobe=(()=>{
 const view=new T.Scene(),N=720,M=361,deg=Math.PI/180;
 const button=$('lobeToggle'),channel=$('channel'),stage=$('stage'),mode=$('lobeMode');
 const shift=20*Math.log10(D.e0*1e6/5000)-10*Math.log10(4*Math.PI);
 let active=false,mesh,depth,plane,grid,source,normals,saved,db,angles,sampleIndex=-1;
 let shaded,plain;
 function direction(t,p){
  return new T.Vector3(Math.sin(t*deg)*Math.cos(p*deg),Math.sin(t*deg)*Math.sin(p*deg),Math.cos(t*deg))
 }
 function create(){
  normals=new T.BufferAttribute(new Float32Array(M*N*3),3);
  const indices=new Uint32Array((M-1)*N*6);
  let k=0;
  for(let t=0;t<M;t++)for(let p=0;p<N;p++){
   const j=t*N+p,b=t*N+(p+1)%N;
   const a=direction(t*.5,p*.5);normals.setXYZ(j,a.x,a.y,a.z);
   if(t===M-1)continue;
   indices[k++]=j;indices[k++]=j+N;indices[k++]=b;
   indices[k++]=b;indices[k++]=j+N;indices[k++]=b+N
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(new T.BufferAttribute(indices,1));
  for(const name of ['position','color'])geo.setAttribute(name,new T.BufferAttribute(new Float32Array(M*N*3),3).setUsage(T.DynamicDrawUsage));
  geo.boundingSphere=new T.Sphere(new T.Vector3(),6);
  // A depth-only pass avoids the rear lobes bleeding through the front, even at low opacity.
  depth=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,colorWrite:false}));
  const options={vertexColors:true,transparent:true,depthWrite:false,depthFunc:T.EqualDepth};
  plain=new T.MeshBasicMaterial(options);
  shaded=new T.ShaderMaterial({...options,
   vertexShader:`
    varying vec3 base, surfaceNormal;
    void main(){
     base = color;
     surfaceNormal = normalMatrix * normal;
     gl_Position = projectionMatrix * (modelViewMatrix * vec4(position,1.));
    }`,
   fragmentShader:`
    uniform float alpha;
    varying vec3 base, surfaceNormal;
    void main(){
     vec3 n=surfaceNormal/max(1e-8,length(surfaceNormal));
     float light=max(0.,dot(n,normalize(vec3(-.48,.63,.74))));
     gl_FragColor=vec4(base*(.48+.52*light),alpha);
     #include <colorspace_fragment>
    }`,
   uniforms:{alpha:{value:1}}
  });
  mesh=new T.Mesh(geo,plain);
  depth.renderOrder=2;mesh.renderOrder=3;view.add(depth,mesh);
  const model=face.geometry.clone();model.deleteAttribute('color');model.computeVertexNormals();
  plane=new T.Mesh(model,new T.MeshPhongMaterial({color:0x203544,specular:0x496a72,shininess:24,side:T.DoubleSide,transparent:true}));
  plane.scale.setScalar(.4);plane.renderOrder=1;
  const light=new T.DirectionalLight(0xfffaf2,2.1);light.position.set(6,-2,8);
  view.add(plane,new T.HemisphereLight(0xfafcff,0x485763,1.3),light);
  const lines=[];
  function arc(n,fn){
   let a=fn(0);
   for(let j=1;j<=n;j++){const b=fn(j);lines.push(a,b);a=b}
  }
  for(let t=30;t<180;t+=30)arc(360,p=>direction(t,p).multiplyScalar(5.85));
  for(let p=0;p<360;p+=30)arc(180,t=>direction(t,p).multiplyScalar(5.85));
  grid=new T.LineSegments(new T.BufferGeometry().setFromPoints(lines),new T.LineBasicMaterial({color:0x193e50,opacity:.32,transparent:true,depthWrite:false}));
  grid.renderOrder=4;view.add(grid);
  const dir=sender.clone().negate(),tip=dir.clone().multiplyScalar(5.85);
  source=new T.Group();
  const pin=new T.Mesh(new T.SphereGeometry(.115,20,12),new T.MeshBasicMaterial({color:0xe24116}));
  pin.position.copy(tip);source.add(pin);
  const arrow=new T.ArrowHelper(sender,dir.clone().multiplyScalar(6.23),1.46,0xb72d10,.33,.2);
  source.add(arrow);view.add(source)
 }
 function style(){
  const m=+$('lobeOpacity').value,p=+$('airOpacity').value;
  text('lobePct',m+' %');text('airPct',p+' %');
  mesh.material=$('relief').checked?shaded:plain;
  mesh.visible=depth.visible=m>0;plain.opacity=shaded.uniforms.alpha.value=m/100;
  plane.visible=p>0;plane.material.opacity=p/100;
  grid.visible=$('lobeGrid').checked;source.visible=$('lobeSource').checked
 }
 function inspect(j){
  sampleIndex=j;
  const rows=[['θ / φ',f(Math.floor(j/N)*.5,4)+'° / '+f((j%N)*.5,4)+'°'],
   ['RCS',f(db[j],5)+' dBsm'],['|Eₛ| bei 5 km',f(10**((db[j]+shift)/20),5)+' µV/m']];
  if(angles)rows.push(['Phase von F',!Number.isFinite(angles[j])?'undefiniert':f(angles[j],5)+'°']);
  details('Winkelpunkt',rows)
 }
 function update(i){
  const phase=mode.selectedIndex===2,field=mode.selectedIndex===1;
  channel.options[0].disabled=phase;
  if(phase&&!channel.selectedIndex)channel.selectedIndex=1;
  const ch=channel.selectedIndex,a=D.rcs[i];
  db=a.db[ch];angles=ch?a.phase[ch-1]:null;
  const ids=channels(ch,phase);
  const [lo,hi]=bounds(ids.map(c=>a.db[c]));
  const rows=ids.map(c=>phase?a.phase[c-1]:field?a.db[c].map(v=>v+shift):a.db[c]);
  fieldTheme(rows,phase,phase?'Phase von F [°]':field?'|Eₛ| bei 5 km [dBµV/m]':'RCS [dBsm]');
  const {color,position}=mesh.geometry.attributes;
  let peak=0;
  for(let j=0;j<db.length;j++){
   if(db[j]>db[peak])peak=j;
   const r=2.4+3.33*Math.max(0,Math.min(1,(db[j]-lo)/(hi-lo)));
   position.setXYZ(j,r*normals.getX(j),r*normals.getY(j),r*normals.getZ(j));
   const u=phase?angles[j]:db[j]+(field?shift:0);
   const c=phase&&!Number.isFinite(angles[j])?null:palette[index(u)];
   if(c)color.setXYZ(j,c.r,c.g,c.b);else color.setXYZ(j,.15,.15,.15)
  }
  position.needsUpdate=color.needsUpdate=true;
  mesh.geometry.computeVertexNormals();
  text('title','3D-Fernfeld · '+(phase?'Phase':field?'Feldbetrag':'RCS'));
  text('stageLabel',labelStep(a.step));text('sub',D.cases[typ].title+' · '+channel.selectedOptions[0].text+' · '+labelStep(a.step)+' · 0,5°');
  text('note','Radius: RCS von '+f(lo,4)+' bis '+f(hi,4)+(transmitter()?' dBsm. Modell verkleinert. Feste V-Beleuchtung.':' dBsm. Modell verkleinert. Feste H-Beleuchtung.')+
   (phase?' Phase von F ohne Laufweg.':'')+($('lobeSource').checked?' Rot: Sender.':''));
  style();inspect(sampleIndex<0?peak:sampleIndex);render()
 }
 function pick(){
  if(!mesh.visible)return;
  const hit=ray.intersectObject(mesh,false)[0];if(!hit)return;
  const d=hit.point.normalize(),t=Math.round(Math.acos(Math.max(-1,Math.min(1,d.z)))*360/Math.PI);
  const p=t===0||t===360?0:(Math.round(Math.atan2(d.y,d.x)*360/Math.PI)+N)%N;
  inspect(t*N+p)
 }
 function ui(on){
  active=on;button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on));
  for(const id of ['metriclabel','meshOptions'])$(id).hidden=on;
  $('stepper').hidden=!on&&layer.times.length===1;$('form').disabled=on;$('lobeControls').hidden=$('receive').hidden=!on;
 }
 function close(){
  ui(false);channel.options[0].disabled=false;channel.selectedIndex=saved.channel;
  stage.max=saved.max;stage.value=saved.stage;stage.disabled=saved.disabled;
  hold=saved.hold;span=saved.span;center.copy(saved.center);yaw=saved.yaw;pitch=saved.pitch
 }
 function open(){
  if(active){close();draw();return}
  if(inShape)closeShape();
  ensureFields();
  if(!mesh)create();
  else{
   plane.geometry.dispose();plane.geometry=face.geometry.clone();
   plane.geometry.deleteAttribute('color');plane.geometry.computeVertexNormals();
   source.children[0].position.copy(sender).multiplyScalar(-5.85);
   const arrow=source.children[1];arrow.position.copy(sender).multiplyScalar(-6.23);arrow.setDirection(sender)
  }
  saved={max:stage.max,stage:stage.value,disabled:stage.disabled,channel:channel.selectedIndex,hold,span,center:center.clone(),yaw,pitch};
  // Only link identical current and field checkpoints.
  const c=D.cases[typ],end=layer===D.maps[0]?+stage.value:layer===D.maps[1]?+stage.value+1:-1;
  const i=c.names.indexOf(c.currentNames[end]);
  stage.disabled=false;stage.max=D.rcs.length-1;stage.value=i<0?stage.max:i;
  sampleIndex=-1;ui(true);draw();fit()
 };
 button.onclick=open;
 mode.onchange=draw;
 for(const id of ['lobeOpacity','airOpacity','lobeGrid','relief'])$(id).oninput=()=>{style();render()};
 $('lobeSource').onchange=draw;
 return {scene:view,get active(){return active},update,pick,close,open}
})();
