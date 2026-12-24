// The same source and stage feed the receiver map, the 3D pattern and the aircraft.
const sources=D.meta.direction.map((direction,i)=>({
 direction,id:D.meta.index[i],theta:Math.acos(-direction[2])*180/Math.PI,
 phi:(Math.atan2(-direction[1],-direction[0])*180/Math.PI+360)%360
}));
let cachedKey='',fineSWE,diffCache;
const sampleCount=361*720;
function polar(x,y){
 return [10*Math.log10(x*x+y*y),x||y?Math.atan2(y,x)*180/Math.PI:NaN]
}
function axial(read){
 const [a,b,c,d]=read,[H,h]=polar(a,b),[V,v]=polar(c,d);
 return {db:[10*Math.log10(a*a+b*b+c*c+d*d),H,V],phase:[h,v]}
}
function planes(step,field){
 const db=[new Float32Array(sampleCount),new Float32Array(sampleCount),new Float32Array(sampleCount)];
 const phase=[new Float32Array(sampleCount),new Float32Array(sampleCount)];let peak=-Infinity;
 for(let k=0;k<sampleCount;k++){
  const p=k*4,a=field[p],b=field[p+1],c=field[p+2],d=field[p+3],H=a*a+b*b,V=c*c+d*d;
  db[0][k]=10*Math.log10(H+V);db[1][k]=10*Math.log10(H);db[2][k]=10*Math.log10(V);
  phase[0][k]=H?Math.atan2(b,a)*180/Math.PI:NaN;
  phase[1][k]=V?Math.atan2(d,c)*180/Math.PI:NaN;
  peak=Math.max(peak,db[0][k])
 }
 return {step,db,phase,peak}
}
function rebuildGrid(components){
 // First hemisphere is phi < 180. The second is stored in antipodal order.
 const n=258482,y=new Float64Array(sampleCount*4);
 for(let p=0;p<720;p++){
  for(let t=1;t<360;t++){
   const k=p<360?1+p*359+t-1:n/2+1+(p-360)*359+359-t;
   const o=4*(t*720+p);
   y[o]=components[k*2];y[o+1]=components[k*2+1];
   y[o+2]=components[(n+k)*2];y[o+3]=components[(n+k)*2+1]
  }
  // Pole components refer to the zero meridian. Rotate the tangent basis.
  const a=p*Math.PI/360,c=Math.cos(a),s=Math.sin(a);
  for(const t of [0,360]){
   const k=t?n:0,v=t?-s:s,o=4*(t*720+p);
   for(let j=0;j<2;j++){
    const H=components[k+j],V=components[2*n+k+j];
    y[o+j]=c*H+v*V;y[o+2+j]=c*V-v*H
   }
  }
 }
 return y
}
function transmitter(){return typ===1?$('illumination').selectedIndex:0}
function sourceIndex(){return $('source').selectedIndex+3*transmitter()}
function ensureFields(){
 const i=$('source').selectedIndex,key=typ+':'+sourceIndex();
 if(cachedKey===key)return;
 diffCache=null;
 D.axial=[];D.rcs=[];
 const names=D.cases[typ].names;
 if(typ===1){
  const c=new Float64Array(4*258482),grid=D.grid[transmitter()],b=grid.axial;
  for(const [j,{data,gain,fixes}] of grid.source[i].entries()){
   for(let h=0;h<c.length;h++)c[h]+=data[h]*gain[h>>6];
   for(let h=0;h<fixes.length;h+=3){c[fixes[h]]=fixes[h+1];c[fixes[h]+1]=fixes[h+2]}
   const k=j*6+i,half=b.length/2;
   D.axial.push(axial([b[k],b[k+half],b[k+3],b[k+half+3]]));
   D.rcs.push(planes(names[j],rebuildGrid(c)))
  }
 }else{
  fineSWE??=passField(D.passes,2);
  for(const [j,row] of D.fixed[i].entries()){
   const raw=fineSWE.evaluate({params:[0,0,0,0,0]},true,row);
   for(let h=0;h<raw.length;h++)raw[h]*=Math.sqrt(4*Math.PI);
   D.axial.push(axial(row.mono.map(x=>Math.sqrt(4*Math.PI)*x)));
   D.rcs.push(planes(names[j],raw))
  }
 }
 D.maxGridPeak=Math.max(...D.rcs.map(a=>a.peak));D.gridPeak=D.rcs.at(-1).peak;
 cachedKey=key
}
function labelStep(n){return typ===1?String(n):'N = '+n}
function stageKeys(){
 const c=D.cases[typ],names=globe||lobe.active?c.names:c.currentNames;
 const diff=globe&&$('display').selectedIndex===1;
 const interval=!globe&&!lobe.active&&layer===D.maps[1];
 const labels=interval?names.slice(1).map((b,j)=>names[j]+'→'+b):diff?names.slice(0,-1).map(a=>a+'−'+names.at(-1)):names;
 const keys=$('stageKeys'),id=labels.join('|');
 if(keys.dataset.steps!==id){
  keys.dataset.steps=id;
  keys.replaceChildren(...labels.map((s,i)=>{
   const el=document.createElement('button');el.textContent=s;
   el.onclick=()=>{$('stage').value=i;draw()};return el
  }))
 }
 const index=+$('stage').value;
 for(const [j,el] of [...keys.children].entries())el.setAttribute('aria-pressed',String(index===j));
 $('stage').setAttribute('aria-valuetext',labels[index])
}
function setLayers(){
 const c=D.cases[typ],s=c.sources[sourceIndex()],labels=c.currentNames.map(labelStep);
 const times=labels.slice(1).map((b,i)=>labels[i]+' → '+b);
 // One physical scale across all illuminations and orders.
 const units='mA/m',jHi=c.ranges.J,dHi=c.ranges.D,dLo=dHi/10000;
 const layers=[
  {title:'Oberflächenstrom',unit:units,lo:jHi/10000,hi:jHi,log:true,array:s.J,times:labels,
   note:'Flächengewichteter Effektivwert von |J| je Viereck.'},
  {title:'Stromänderung je Intervall',unit:units,lo:dLo,hi:dHi,log:true,array:s.D,times,
   note:'Effektivwert der komplexen Stromdifferenz |J₂ − J₁| je Viereck.'}
 ];
 if(s.PO)layers.push({title:'PO gegenüber MLFMM',unit:units,lo:c.ranges.PO/10000,hi:c.ranges.PO,log:true,
  array:[s.PO],times:[labels.at(-1)],note:'|J_PO − J_MLFMM| am letzten Stand. PO mit Direktbeleuchtung und Eigenabschattung.'});
 layers.push({title:'Direkt beleuchteter Anteil',unit:'%',lo:0,hi:100,array:[s.lit],times:['Direkt'],
  note:'Flächenanteil mit freier Sicht zum Sender, einschließlich Eigenabschattung.'});

 if(typ===1){
  const p=c.orders,order=Float32Array.from({length:p.length/2},(_,i)=>Math.max(p[i*2],p[i*2+1]));
  layers.push({title:'Stromordnung',unit:'max(pᵤ, pᵥ)',lo:2,hi:10,array:[order],times:['Netz'],
   note:'Lokale Legendre-Ordnung der Strombasis. Sie bleibt während der GMRES-Korrektur fest.'});
 }
 D.maps=layers;D.nodes={knots:D.meta.knots,atlas:s.atlas}
}
function changeCase(reset){
 const n=$('dataset').selectedIndex,inc=$('source').selectedIndex;
 const oldMetric=$('metric').selectedOptions[0]?.text;
 const oldStage=+$('stage').value,wasSource=$('incidence').classList.contains('active');
 const form=inShape,pattern=lobe.active;
 if(pattern)lobe.close();
 if(form)closeShape();
 D.source=sources[inc];sender.fromArray(D.source.direction).normalize();
 lookText='θ '+f(D.source.theta,5)+'° · φ '+f(D.source.phi,5)+'°';
 text('sourceText',lookText);
 build(n);setLayers();viewDirection();
 $('illuminationLabel').hidden=n!==1;
 text('sourceName',n===1?'Beleuchtung':'Beleuchtung · H');
 text('stepName',n===1?'GMRES-Korrektur':'SWE-Grad');
 text('meta',n===1?'Vfine · 940.950 Unbekannte. Lokaler Netzvergleich: 33/36 bestanden. V → H: bis 1,47 % Feldabweichung. Keine globale Netzfreigabe.':
  'MoM-Netz · 60.436 Unbekannte. Lokale Ströme: Diagnose, nicht netzkonvergiert.');
 $('stepper').querySelector('label').title=n===1?'GMRES-Schritte auf Vfine mit übertragenem Startstrom. Referenz: Schritt 420.':
  '200 MHz: maximaler SWE-Grad, keine GMRES-Schritte.';
 document.querySelector('header>span').textContent=D.cases[typ].title;
 $('fieldUnits').options[1].textContent='Betrag · normiert auf '+labelStep(D.cases[typ].names.at(-1));
 options($('metric'),D.maps.map(m=>m.title));
 const ix=D.maps.findIndex(m=>m.title===oldMetric);$('metric').selectedIndex=ix<0?0:ix;
 if(globe||pattern)ensureFields();
 choose(!reset&&!pattern?oldStage:undefined);
 if(pattern)lobe.open();
 if(pattern&&!reset){$('stage').value=oldStage;draw()}
 if(form)openShape();
 if(wasSource&&!globe)$('incidence').click()
}
function choose(keep){
 layer=D.maps[$('metric').selectedIndex];
 const delta=globe&&$('display').selectedIndex===1;
 const steps=globe?D.rcs.length-Number(delta):layer.times.length;
 $('stage').max=steps-1;
 const first=delta||(!globe&&layer===D.maps[1]);
 $('stage').value=keep===undefined?(first?0:steps-1):Math.min(steps-1,keep);
 $('stage').disabled=steps===1;$('stepper').hidden=steps===1;
 if(!hold)picked=-1;draw()
}
function initSelection(){
 options($('dataset'),D.cases.map(c=>c.title));$('dataset').disabled=D.cases.length===1;
 if(D.grid)$('dataset').selectedIndex=1;
 options($('source'),sources.map(s=>s.id+' · θ '+f(s.theta,4)+'° · φ '+f(s.phi,4)+'°'));
 $('dataset').onchange=()=>changeCase(true);$('source').onchange=$('illumination').onchange=()=>changeCase(false);
 $('display').onchange=()=>choose();
 $('metric').onchange=()=>choose();$('channel').onchange=draw;
 $('stage').oninput=draw;
}
