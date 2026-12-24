const $=id=>document.getElementById(id),T=THREE;
lucide.createIcons();
const locale=document.documentElement.lang==='en'?'en-US':'de-DE';
const f=(v,p=3)=>v.toLocaleString(locale,{maximumSignificantDigits:p});
const decimal=(v,n)=>locale==='de-DE'?v.toFixed(n).replace('.',','):v.toFixed(n);
const series=x=>x;
const spectral=['#162738','#24537b','#128b93','#68beab','#d6e8aa','#ffd063','#ef752c','#ad1732'];
const fieldColors=['#070e1c','#153b77','#057d9b','#2cafa1','#b6dd83','#ffcf4c','#fa6521','#ce071e'];
const phaseColors=['#563090','#275eb3','#098883','#77ac4a','#e0b544','#cf5d32','#ac2863','#563090'];
const diverge=['#123968','#187d99','#70bcc4','#ebefeb','#f1b67c','#cf502a','#881931'];
const canvas=$('gl'),map=$('map'),renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setClearColor(0xf4f6f6);const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,180);
camera.up.set(0,0,1);
const center=new T.Vector3(),v=new T.Vector3(),ray=new T.Raycaster(),pointer=new T.Vector2();
let typ=-1,face,lines,border,ctrl,colors,layer,values,picked=-1,focusPeak=0,globe=false,plot,drag,span=14,yaw=-1.24,pitch=.74,scale,low,high,log,palette,hold=false,active=0;
function dims(){return [$('viewport').clientWidth,$('viewport').clientHeight]}
function render(){
 if(fly){drawFlight();return}
 if(globe){chart();return}
 let [w,h]=dims();let s=span/2;
 camera.left=-s*w/h;camera.right=s*w/h;camera.top=s;camera.bottom=-s;camera.updateProjectionMatrix();
 camera.position.set(Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)).multiplyScalar(44).add(center);
 camera.lookAt(center);camera.updateMatrixWorld();viewDirection();renderer.render(lobe.active?lobe.scene:scene,camera)
}
function resize(){let [w,h]=dims();renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);if(!hold)fit();else render()}
function fit(){
 hold=false;let [w,h]=dims();
 if(lobe.active){span=12.4*Math.max(h/Math.max(1,w-94),h/Math.max(1,h-Math.min(147,h*.38)));center.set(0,0,0)}
 else{span=Math.max(12.1*h/(w*.91),Math.abs(pitch)<.05?6.6:12.9);center.set(0,0,.82)}
 render()
}
let different;
function meshChanges(){
 const show=$('showChanges').checked&&!inShape&&!!D.grid;
 $('changeLine').hidden=inShape||!D.grid;
 $('meshDiff').hidden=!show;
 if(different)different.visible=show;
 if(show){
  const mask=D.cases[typ].changed,count=mask.reduce((s,v)=>s+v,0);
  text('meshDiff',f(count,5)+' / '+f(mask.length,5)+' Vierecke ohne identisches Gegenstück bei '+(typ?'200 MHz.':'3 GHz.'))
 }
}
function build(n){
 if(typ===n)return;
 disposeShape();
 for(const o of [face,lines,border,different])if(o){scene.remove(o);o.geometry.dispose();o.material.dispose()}
 typ=n;ctrl=series(D.cases[n].ctrl);const m=ctrl.length/48;

 const indices=new Uint32Array(m*54),segments=new Uint32Array(m*24);
 let a=0,b=0;
 for(let j=0;j<m;j++){
  const origin=j*16;
  for(let y=0;y<3;y++)for(let x=0;x<3;x++){
    let p=origin+y*4+x;indices.set([p,p+1,p+4,p+1,p+5,p+4],a);a+=6
  }
  for(let x=0;x<3;x++){let k=origin+x,l=origin+x*4;segments.set([k,k+1,k+12,k+13,l,l+4,l+3,l+7],b);b+=8}
 }
 const geom=new T.BufferGeometry(),pts=new T.BufferAttribute(ctrl,3);
 geom.setAttribute('position',pts);geom.setIndex(new T.BufferAttribute(indices,1));colors=new T.BufferAttribute(new Float32Array(ctrl.length),3);
 geom.setAttribute('color',colors);
 face=new T.Mesh(geom,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
 scene.add(face);
 const edges=new T.BufferGeometry();edges.setAttribute('position',pts);edges.setIndex(new T.BufferAttribute(segments,1));
 lines=new T.LineSegments(edges,new T.LineBasicMaterial({color:0x0d1e26,transparent:true,opacity:.36}));scene.add(lines);
 if(D.grid){
  const subset=new T.BufferGeometry();subset.setAttribute('position',pts);
  subset.setIndex(new T.BufferAttribute(segments.filter((_,k)=>D.cases[n].changed[Math.floor(k/24)]),1));
  different=new T.LineSegments(subset,new T.LineBasicMaterial({color:0xff6a00,transparent:true,depthWrite:false}));
  different.renderOrder=2;scene.add(different)
 }
 meshChanges();
 border=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xfff8ec,depthTest:false,transparent:true}));border.renderOrder=3;scene.add(border);
 picked=-1
}
function colorTheme(p,a,b,l,u,zero=false){
 low=a;high=b;log=l;const stops=p.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
 // Keep zero neutral even when the two extrema of a signed map differ.
 const pivot=zero?Math.max(0,Math.min(1,-a/(b-a))):.5;
 const position=t=>t<=.5?2*pivot*t:pivot+(2*t-1)*(1-pivot);
 const arr=new Uint8Array(256*4);palette=[];
 for(let i=0;i<256;i++){
   const z=i/255,t=z<pivot?z/(2*pivot):pivot===1?.5:.5+(z-pivot)/(2*(1-pivot));
   let x=t*(p.length-1),k=Math.min(p.length-2,Math.floor(x)),q=x-k;
   const rgb=stops[k].map((c,j)=>Math.round((1-q)*c+q*stops[k+1][j]));
   arr.set([...rgb,255],i*4);palette.push(new T.Color().setRGB(...rgb.map(i=>i/255),T.SRGBColorSpace))
 }
 scale=new Uint32Array(arr.buffer);
 $('bar').style.background='linear-gradient(to right,'+p.map((c,i)=>c+' '+100*position(i/(p.length-1))+'%').join(',')+')';
 $('ticks').innerHTML=Array.from({length:5},(_,i)=>'<span>'+f(l?a*(b/a)**(i/4):a+(b-a)*i/4,4)+'</span>').join('');
 $('scale').textContent=l?'logarithmisch':'linear';$('unit').textContent=u
}
function index(x){let z=log?Math.log(Math.max(x,low)/low)/Math.log(high/low):(x-low)/(high-low);return Math.round(255*Math.min(1,Math.max(0,z)))}
function channels(ch,phase){
 return $('lockScale').checked?(phase?[1,2]:[0,1,2]):[ch]
}
function fieldTheme(arrays,phase,unit){
 colorTheme(phase?phaseColors:fieldColors,...bounds(arrays),false,unit);
 text('scale',$('lockScale').checked?(phase?'H / V':'Σ / H / V'):'Min / Max')
}
function text(id,s){$(id).textContent=s}
function details(label,rows){text('pin',label);$('detail').innerHTML=rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')}
function centroid(k){let g=new T.Vector3();for(let j of [5,6,9,10])g.add(v.fromArray(ctrl,48*k+j*3));return g.multiplyScalar(.25)}
function mark(k){
 if(inShape){showPoint(k);return}
 picked=k;const t=centroid(k),array=lines.geometry.index.array.subarray(k*24,(k+1)*24);
 border.geometry.dispose();border.geometry=new T.BufferGeometry().setFromPoints(Array.from(array,i=>new T.Vector3().fromArray(ctrl,i*3)));
 const info=[['Messwert',f(values[k],5)+' '+layer.unit]];
 details('Viereck '+(k+1),[...info,['x / y / z [m]',t.toArray().map(z=>f(z,3)).join(' / ')],...meshFacts(k)])
}
function draw(){
 if(fly){prepareFlight();return}
 $('scaleChoice').hidden=!(globe||lobe.active);
 stageKeys();
 const i=+$('stage').value;$('prev').disabled=i===0;$('next').disabled=i===+$('stage').max;
 if(globe){updateMap(i);return}
 if(lobe.active){lobe.update(i);return}
 if(inShape){updateShape();return}
 values=series(layer.array[i]);text('stageLabel',layer.times[i]);text('title',layer.title);
 text('sub',D.cases[typ].title+'  ·  '+values.length.toLocaleString(locale)+' Vierecke');
 colorTheme(layer.signed?diverge:spectral,layer.lo,layer.hi,layer.log,layer.unit);lines.visible=$('mesh').checked;
 focusPeak=0;for(let j=0;j<values.length;j++){
  if(values[j]>values[focusPeak])focusPeak=j;
  const col=palette[index(values[j])];for(let b=j*16;b<j*16+16;b++)colors.setXYZ(b,col.r,col.g,col.b)
 }
 colors.needsUpdate=true;mark(picked<0?focusPeak:picked);
 text('note',layer.note);
 if(hold)render();else fit()
}
let plotValue,surface,fly=false,mapped;
const decodedPhase=s=>s;
function makeSurface(raw,threshold){
 const c=document.createElement('canvas');c.width=720;c.height=361;let g=c.getContext('2d'),im=g.createImageData(720,361),arr=new Uint32Array(im.data.buffer);
 for(let j=0;j<arr.length;j++){
  const v=raw[j];
  arr[j]=!Number.isFinite(v)?0xff606060:threshold&&Math.abs(v)<=threshold?0xffe6e9e9:scale[index(v)]
 }
 g.putImageData(im,0,0);return c
}
function levelLimit(){return Math.max(-120,Math.min(60,$('level').valueAsNumber||0))}
function printLevels(v,where){
 const extra=Number.isFinite(v.largeWeak)?' Hier liegen '+f(v.largeWeak*100,3)+' % aller Abweichungen über 1 dB.':'';
 text('weakHere','Beide Pegel ≤ '+f(levelLimit())+' dBsm: '+f(100*v.share,4)+' % '+where+', '+f(100*v.contribution,4)+' % der absoluten RCS-Differenz.'+extra+' Analysegrenze, kein gemessener Rauschpegel.')
}
function weakPanel(mask){
 const enabled=mask&&$('shadeWeak').checked;
 $('weakPanel').hidden=!enabled;
 if(!enabled)return;
 const ctx=$('weakMap').getContext('2d'),im=ctx.createImageData(720,361);
 for(let j=0;j<mask.length;j++){
  const i=4*j;
  im.data[i]=mask[j]?114:234;im.data[i+1]=mask[j]?102:239;im.data[i+2]=mask[j]?162:240;im.data[i+3]=255
 }
 ctx.putImageData(im,0,0);
 text('weakLabel','Pegelmaske · beide ≤ '+f(levelLimit())+' dBsm')
}
function deltaSeries(ids,phase,relative){
 // The selected step never enters the scale key. Keep just one quantity per illumination.
 const floor=levelLimit(),b=D.rcs.at(-1);
 if(diffCache?.b!==b||diffCache.phase!==phase||diffCache.relative!==relative||diffCache.floor!==floor)
  diffCache={b,phase,relative,floor,channels:[]};
 return ids.map(c=>diffCache.channels[c]??=D.rcs.slice(0,-1).map(a=>{
  const x=a.db[c],y=b.db[c];
  let audit;
  const getAudit=()=>audit??=levelAudit(x,y,floor,k=>ringWeight[(k/720)|0]);
  const values=phase?a.phase[c-1].map((v,k)=>(v-b.phase[c-1][k]+540)%360-180):
    relative?getAudit().relative:x.map((v,k)=>v-y[k]);
  return {values,getAudit}
 }))
}
function updateMap(i){
 const delta=$('display').selectedIndex===1,field=$('display').selectedIndex===2;
 const relative=delta&&$('relative').checked;
 $('levelSettings').hidden=!delta;
 const mode=$('fieldUnits').selectedIndex,phase=delta&&$('phase').checked||field&&mode===3;
 $('fieldMode').hidden=!field;
 $('compare').hidden=!delta;$('regionOptions').hidden=!$('regions').checked;
 $('channel').options[0].disabled=phase;
 if(phase&&!$('channel').selectedIndex)$('channel').selectedIndex=1;
 const ch=$('channel').selectedIndex,a=D.rcs[i],b=D.rcs.at(-1);
 const unit=phase?'°':relative?' %':delta?' dB':!field?' dBsm':[' dBµV/m',' dB',' µV/m'][mode];
 const threshold=delta&&$('regions').checked?Math.max(.1,Math.min(relative?10000:180,+$('cutoff').value||.1)):0;
 const av=series(a.db[ch]),bv=series(b.db[ch]);
 const ids=channels(ch,phase);
 const comparisons=delta?deltaSeries(ids,phase,relative):null;
 const current=comparisons?.[ids.indexOf(ch)][i];
 const audit=current?.getAudit();
 weakPanel(audit?.weak);
 if(delta)printLevels(audit,'von 4π');
 // |F| = |E0| sqrt(sigma/(4 pi)), E_s = F exp(-jkr)/r. Fixed 5 km display.
 const levelShift=20*Math.log10(D.e0*1e6/5000)-10*Math.log10(4*Math.PI);
 const absolute=db=>10**((db+levelShift)/20);
 function samples(c){
  const x=phase?a.phase[c-1]:a.db[c];
  if(!field||phase)return x;
  return x.map(v=>mode===2?absolute(v):mode===1?v-D.gridPeak:v+levelShift)
 }
 const stretch=delta&&$('stretch').checked;
 if(delta){
  plotValue=current.values;
  const [lo,hi]=differenceBounds(comparisons,stretch);
  colorTheme(diverge,lo,hi,false,phase?'Δ Phase [°]':relative?'Relative Δσ [%]':'Δσ [dB]',true)
 }else{
  const ranges=ids.map(samples);
  plotValue=ranges[ids.indexOf(ch)];
  fieldTheme(ranges,phase,field?['|Eₛ| [dBµV/m]','|Eₛ| [dB rel.]','|Eₛ| [µV/m]','Phase [°]'][mode]:'σ [dBsm]')
 }
 text('stageLabel',labelStep(a.step)+(delta?' − '+labelStep(b.step):''));text('title',phase?'Phasendifferenz':delta?'RCS-Differenz':'4π-Empfangsfeld · RCS');
 const rx=D.axial[i],ref=D.axial.at(-1);
 const mon='Zum Sender · '+['Gesamt','H','V'][ch]+' · '+labelStep(a.step)+(delta?' / '+labelStep(b.step):'')+': '+f(rx.db[ch],5)+(delta?' / '+f(ref.db[ch],5):'')+' dBsm';
 const angle=ch?(delta?((rx.phase[ch-1]-ref.phase[ch-1]+540)%360-180):rx.phase[ch-1]):null;
 text('sourceRx',mon+(ch?' · '+(delta?'Δφ ':'φ ')+f(angle,4)+'°':''));
 if(relative){text('unit','Relative Δσ [%]');text('title','Relative RCS-Differenz')}
 if(field){
  text('title',phase?'Elektrisches Fernfeld · Phase':'Elektrisches Fernfeld · Betrag');
 }
 text('sub',D.cases[typ].title+' · '+$('channel').selectedOptions[0].text+' · '+labelStep(a.step)+(delta?' minus '+labelStep(b.step):'')+' · 0,5°');
 mapped={phase,delta,field,av,bv,unit,step:a.step,ref:b.step,stepIndex:i,absolute,angles:field&&ch&&!phase?decodedPhase(a.phase[ch-1]):null};
 surface=makeSurface(plotValue,threshold);
 let pk=0,large=-Infinity,total=0;
 for(let t=0;t<=360;t++){
  const w=ringWeight[t];
  for(let p=0;p<720;p++){
   let k=t*720+p,z=delta?Math.abs(plotValue[k]):plotValue[k];
   const score=field&&phase?av[k]:z;if(score>large){pk=k;large=score}
   if(threshold&&z>threshold)total+=w
  }
 }
 if(delta)text('scale',(stretch?'P95':'Min / Max')+' · '+(D.rcs.length-1)+' Vergleiche');
 if(threshold)text('regionShare',f(100*total,4)+' % von 4π');
 text('note',(threshold?'Grau: bis '+f(threshold)+unit+'. ':'')+(phase?'Phase im H- oder V-Kanal. In tiefen Minima empfindlich. ':delta?'Blau: niedriger, Rot: höher. ':'')+(transmitter()?'V-Beleuchtung. Empfang H = eφ, V = −eθ.':'H-Beleuchtung. Empfang H = eφ, V = −eθ.'));
 if(relative)$('note').prepend('100 · (σ − σRef) / max(σRef, Grenze), linear in m². ');
 if(field)text('note',phase?'Phase von F bei exp(+jωt), ohne Laufzeit. Eₛ = F exp(−jkr) / r. In tiefen Minima empfindlich.':mode===1?'Bezug: größter Gesamtbetrag bei '+labelStep(D.cases[typ].names.at(-1))+' auf dem 0,5°-Raster.':'Streufeld bei 5 km, ebene Welle mit 1 V/m. Gesamtbetrag aus H und V.');
 sample(Math.floor(pk/720),pk%720);chart()
}
function sample(t,p){
 const j=t*720+p,v=mapped;
 const rows=[['θ / φ',f(t/2,4)+'° / '+f(p/2,4)+'°'],[v.delta?'Differenz':v.field?v.phase?'Phase':'Feldbetrag':'RCS',Number.isFinite(plotValue[j])?f(plotValue[j],5)+v.unit:'undefiniert']];
 if(v.field){
  rows.push(['|Eₛ| bei 5 km',f(v.absolute(v.av[j]),5)+' µV/m'],['RCS',f(v.av[j],5)+' dBsm']);
  if(!v.phase&&$('channel').selectedIndex){
    const ang=v.angles[j];
    rows.push(['Phase',!Number.isFinite(ang)?'undefiniert':f(ang,5)+'°'])
  }
 }
 if(v.delta)rows.push([labelStep(v.step),f(v.av[j],5)+' dBsm'],[labelStep(v.ref),f(v.bv[j],5)+' dBsm']);
 if(v.delta)rows.push(['Δσ linear',f(10**(v.av[j]/10)-10**(v.bv[j]/10),4)+' m²']);
 details('Winkelpunkt',rows)
}
function markSource(ctx,x,y,a,b){
 if(!$('cross').checked)return;
 const u=x+D.source.phi*a/360,v=y+D.source.theta*b/180;
 ctx.save();ctx.translate(u,v);
 for(const [color,width] of [['#fff',5],['#11171d',2.2]]){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  ctx.moveTo(-9,0);ctx.lineTo(9,0);ctx.moveTo(0,-9);ctx.lineTo(0,9);ctx.stroke()
 }
 ctx.restore()
}
function chart(){
 if(!surface)return;
 const [w,h]=dims(),r=Math.min(2,devicePixelRatio);map.width=w*r;map.height=h*r;
 const ctx=map.getContext('2d');ctx.scale(r,r);
 const a=Math.min(w-76,(h-(w<700?162:181))*2),b=a/2,x=(w-a)/2+7,y=(h-b)/2-8;plot={a,b,x,y};
 if(a<=0)return;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(surface,x,y,a,b);
 ctx.textAlign='center';ctx.font='12px Segoe UI, sans-serif';ctx.fillStyle='#33474e';ctx.strokeStyle='#ffffff44';
 for(let i=0;i<=6;i++){
  const X=x+i*a/6;ctx.beginPath();ctx.moveTo(X,y);ctx.lineTo(X,y+b);ctx.stroke();ctx.fillText(i*60+'°',X,y+b+15)
 }
 ctx.fillText('Azimut φ',x+a/2,y+b+34);ctx.textAlign='right';
 for(let i=0;i<=4;i++){
  const Y=y+i*b/4;ctx.beginPath();ctx.moveTo(x,Y);ctx.lineTo(x+a,Y);ctx.stroke();ctx.fillText(i*45+'°',x-4,Y+4)
 }
 ctx.fillText('θ',x-7,y-14);markSource(ctx,x,y,a,b)
}
function options(el,arr){el.replaceChildren(...arr.map((t,i)=>new Option(t,i)))}
function setMode(other,track=false){
 if(lobe.active)lobe.close();
 if(inShape)closeShape();
 fly=track;globe=other;
 weakPanel(null);text('weakMode',fly?'Schwache Pegel markieren':'Schwache Pegel separat anzeigen');
 $('levelSettings').hidden=!fly||!!D.passes;
 $('air').classList.toggle('on',!globe&&!fly);$('far').classList.toggle('on',globe);$('flight').classList.toggle('on',fly);
 for(const id of ['tools','meshOptions','metriclabel','gl','perspective'])$(id).hidden=globe||fly;
 $('fields').hidden=!globe;$('fieldMode').hidden=true;$('receive').hidden=!globe&&!fly;map.hidden=!globe;
 $('scaleChoice').hidden=!globe;
 $('fieldChoice').hidden=!globe;
 for(const id of ['datasetLabel','sourceLabel','stepper','cap','legend'])$(id).hidden=fly;
 $('tracks').hidden=$('flightOptions').hidden=!fly;
 if(D.passes)passes.switchTab(fly);
 $('channel').options[0].disabled=false;
 if(fly){$('illuminationLabel').hidden=true;prepareFlight();return}
 changeCase(true)
}
const toggle=(id,fn)=>$(id).onclick=fn;

$('mesh').onchange=()=>{(inShape?formGrid:lines).visible=$('mesh').checked;render()};
toggle('air',()=>setMode(false));toggle('far',()=>setMode(true));
toggle('flight',()=>setMode(false,true));
$('lockScale').onchange=draw;
$('showChanges').onchange=()=>{meshChanges();render()};
$('cross').oninput=()=>{$('sourceText').hidden=$('sourceRx').hidden=!$('cross').checked};
for(const id of ['regions','stretch','cross','cutoff','fieldUnits'])$(id).onchange=draw;
for(const id of ['phase','power','relative'])$(id).onchange=()=>{
 $('cutoff').max=$('relative').checked?10000:180;
 $('cutoff').value=$('phase').checked?10:$('relative').checked?5:0.2;text('cutUnit',$('phase').checked?'°':$('relative').checked?'%':'dB');draw()
};
toggle('prev',()=>{$('stage').stepDown();draw()});toggle('next',()=>{$('stage').stepUp();draw()});
toggle('home',()=>{yaw=-1.24;pitch=.74;fit()});toggle('topView',()=>{yaw=-Math.PI/2;pitch=1.5707;fit()});
toggle('side',()=>{yaw=-Math.PI/2;pitch=0;fit()});
toggle('invert',()=>{yaw+=Math.PI;pitch=-pitch;render()});
function zoom(r){hold=true;span=Math.max(.08,Math.min(80,span*r));render()}
toggle('plus',()=>zoom(.7));toggle('minus',()=>zoom(1/.7));
toggle('pan',()=>{const p=$('pan');p.setAttribute('aria-pressed',p.classList.toggle('active'))});
function focus(i,tail){
 hold=true;center.copy(centroid(i));const [w,h]=dims();span=Math.max(1.7,1.9*h/w);
 if(tail){yaw=-1.96;pitch=.19}else{
  const P=j=>new T.Vector3().fromArray(ctrl,i*48+j*3);
  const n=P(6).sub(P(5)).cross(P(9).sub(P(5))).normalize();yaw=Math.atan2(n.y,n.x);pitch=Math.asin(n.z)*.999
 }
 mark(i);render()
}
toggle('focus',()=>focus(D.cases[typ].fin[0]-1,true));
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(Math.sign(e.deltaY)*.13))};
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,a:yaw,b:pitch,c:center.clone(),pan:e.button===2||e.shiftKey||$('pan').classList.contains('active')}};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointermove=e=>{
 if(!drag)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;hold=true;
 if(drag.pan){const v=new T.Vector3(-dx,dy,0).multiplyScalar(span/canvas.clientHeight).applyQuaternion(camera.quaternion);center.copy(drag.c).add(v)}
 else{yaw=drag.a-.009*dx;pitch=Math.max(-1.57,Math.min(1.57,drag.b+.009*dy))}render()
};
canvas.onpointercancel=()=>drag=null;
canvas.onpointerup=e=>{
 if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4){
  const b=canvas.getBoundingClientRect();pointer.set((e.clientX-b.left)/b.width*2-1,1-2*(e.clientY-b.top)/b.height);
  ray.setFromCamera(pointer,camera);
  if(lobe.active){lobe.pick();drag=null;return}
  const hit=ray.intersectObject(inShape?formSurface:face,false)[0];
  if(hit){if(inShape)showPoint(Math.floor(hit.faceIndex/(2*subdiv*subdiv)),hit.uv.x,hit.uv.y);else mark(Math.floor(hit.faceIndex/18));render()}
 }drag=null
};
map.onpointermove=map.onpointerdown=e=>{
 if(!plot)return;const {a,b,x,y}=plot,p=Math.floor((e.offsetX-x)*720/a),t=Math.floor((e.offsetY-y)*361/b);if(p>=0&&p<720&&t>=0&&t<361)sample(t,p)
};
