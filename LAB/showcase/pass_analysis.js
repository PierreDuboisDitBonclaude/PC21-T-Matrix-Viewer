// Reuse the archived window and lag integrals on actual monostatic signals.
// A and B have identical timestamps and antenna pointing. We never compare GHz bands.
const passAnalysis=(()=>{
 const routes=D.passes.routes,signals=D.passes.signals;
 const cache=new WeakMap(),enabled=()=>$('showCorr').checked;
 let previous='',selection=null,pose=0,chartCursor=0;
 function load(path){
  if(cache.has(path))return cache.get(path);
  const a=signals[routes.indexOf(path)],n=(path.time.length-1)*a.stride+1;
  const dt=(path.time.at(-1)-path.time[0])/(n-1);
  const x={t:Float64Array.from({length:n},(_,j)=>(j-(n-1)/2)*dt),dt,stride:a.stride,
           angle:doubles(a.angle),antenna:doubles(a.rx),full:doubles(a.F40),fields:{},raw:a};
  x.atOrder=n=>n===40?x.full:(x.fields[n]??=doubles(a['F'+n]));
  if(x.full.length!==8*n||x.angle.length!==n)throw Error('Zeitachse und Felder inkonsistent');
  cache.set(path,x);return x
 }
 function pair(path,pol,ch,mode){
  const x=load(path);
  const a=x.atOrder([30,24,40,40,10,20][mode]),b=x.full;
  const txA=mode===3?0:pol,txB=mode===3?1:pol;
  const rxA=mode===2?1:ch,rxB=mode===2?2:ch;
  const ka=4*txA+2*Math.max(rxA-1,0),kb=4*txB+2*Math.max(rxB-1,0),len=rxA?2:4;
  const u=Array.from({length:4},()=>new Float64Array(x.t.length));
  for(let i=0;i<x.t.length;i++){
   for(let j=0;j<len;j+=2){
    const ar=a[i*8+ka+j],ai=a[i*8+ka+j+1],br=b[i*8+kb+j],bi=b[i*8+kb+j+1];
    u[0][i]+=ar*ar+ai*ai;u[1][i]+=br*br+bi*bi;
    u[2][i]+=ar*br+ai*bi;u[3][i]+=ai*br-ar*bi;
   }
  }
  return {x,u}
 }
 function whole(t,u,weight=null){
  const dur=durations(t);
  let p=0,q=0,re=0,im=0;
  for(let i=0;i<t.length;i++){
   const w=dur[i]*(weight?weight[i]:1);
   p+=w*u[0][i];q+=w*u[1][i];re+=w*u[2][i];im+=w*u[3][i]
  }
  return Math.hypot(re,im)/Math.sqrt(p*q)
 }
 function clocked(t,u,hz){
  // Use only actually computed instants nearest the chosen sampling clock.
  const dt=t[1]-t[0],n=Math.floor((t.at(-1)-t[0])*hz+1e-8)+1;
  const indices=Array.from({length:n},(_,j)=>Math.round(j/hz/dt));
  return whole(indices.map(i=>t[i]),u.map(v=>indices.map(i=>v[i])))
 }
 function stats(q){
  const w=q.weights,total=w.reduce((x,y)=>x+y);
  const full=rollingCorrelation(q.t,q.signals,q.t.at(-1)-q.t[0]);
  const p=curveSummary(q.delta.map(d=>-Math.abs(d)),w);
  const over=q.delta.reduce((x,d,i)=>x+(Math.abs(d)>1?w[i]:0),0);
  text('passStats','A/B · ganze Bahn ohne Gewicht · |ρ| '+metric(full.rho.at(-1),7)+' · Re(ρ) '+metric(full.real.at(-1),7)+
   ' · |ρ| mit Antenne '+metric(whole(q.t,q.signals,q.antenna),7)+' · Pearson '+metric(full.db.at(-1),6)+
   ' · Feldabweichung '+metric(full.field.at(-1),4,' %')+' · P95 |Δσ| '+metric(-p.low,4,' dB')+
   ' · über 1 dB: '+metric(100*over/total,4,' %')+' · |ρ| ≈ 1 / 10 Hz: '+
   metric(clocked(q.t,q.signals,1),6)+' / '+metric(clocked(q.t,q.signals,10),6)+'.')
 }
 function prepare(path,pol,ch,mode){
  const {x,u}=pair(path,pol,ch,mode),t=x.t;
  const level=p=>10*Math.log10(Math.max(4*Math.PI*p,1e-300));
  const a=u[0].map(level),b=u[1].map(level),delta=a.map((v,k)=>v-b[k]);
  const raw=u[0].map((p,k)=>4*Math.PI*(p-u[1][k]));
  const phi=u[2].map((v,k)=>Math.atan2(u[3][k],v)*180/Math.PI);
  const max=delta.reduce((j,v,k)=>Math.abs(v)>Math.abs(delta[j])?k:j,0);
  const range=[[t[0],t.at(-1)],[t[0],0],[-15,15],[Math.max(t[0],t[max]-5),Math.min(t.at(-1),t[max]+5)]][$('window').selectedIndex];
  const start=t.findIndex(v=>v>=range[0]-1e-10),end=t.findLastIndex(v=>v<=range[1]+1e-10);
  const sweep=seconds=>x.angle.map((alpha,i)=>{
   const j=i-seconds/x.dt;
   if(j< -1e-8)return NaN;
   const k=Math.max(0,Math.floor(j));
   return alpha-x.angle[k]-(Math.max(0,j)-k)*(x.angle[k+1]-x.angle[k])
  });
  const old=route?.t[selectedTime];
  route={t,a,b,delta,raw,phi,signals:u,weights:durations(t),antenna:x.antenna,sweep,
   start,end,range,stride:x.stride,kind:$('quantity').selectedIndex};
  flightLevels();setRolling();stats(route);
  selectedTime=timeLocked&&Number.isFinite(old)?nearestEnd(old):Math.max(start,Math.min(end,Math.round(pose*x.stride)));
  const names=['Gesamt','H','V'],send=['H','V'][pol],recv=names[ch];
  const orderPair=mode!==2&&mode!==3;
  const context=orderPair?'Tx '+send+' · Rx '+recv:mode===2?'Tx '+send:'Rx '+recv;
  const label=mode===2?'Empfang':mode===3?'Sender':'';
  const low=[30,24,40,40,10,20][mode];
  const A=orderPair?'N = '+low:label+' H · N = 40',B=orderPair?'N = 40':label+' V · N = 40';
  text('keyA','A · '+A);text('keyB','B · '+B);
  text('comparisonName','Monostatisch · '+context);
  text('windowBasis',(orderPair?'SWE-Eingangs- und Ausgangsgrad':'Polarisation')+' · Δt '+f(x.dt*1000,4)+' ms');
  text('quantityTitle',$('quantity').selectedOptions[0].textContent);
  route.pair='Monostatisch · '+context+'\nA: '+A+' · B: '+B;
  $('windowEnd').min=t[start];$('windowEnd').max=t[end];
  $('windowEnd').step='any';
 }
 function render(){
  if(!fly||!enabled()||!route)return;
  drawComparison(route);
  if(Math.round(pose*route.stride)!==selectedTime){
   text('cursorStamp',$('cursorStamp').textContent+' · Kartenzeit '+f(route.t[Math.round(pose*route.stride)],5)+' s')
  }
 }
 function update(path,i,pol,ch){
  if(!enabled())return;
  const mode=$('passPair').selectedIndex;
  const key=[routes.indexOf(path),pol,ch,mode,$('window').selectedIndex].join(':');
  selection=path;pose=i;
  if(key!==previous){prepare(path,pol,ch,mode);previous=key}
  if(!timeLocked)selectedTime=Math.max(route.start,Math.min(route.end,Math.round(pose*route.stride)));
  $('levelSettings').hidden=false;
  printLevels(route.level,'der Zeit');render()
 }
 function togglePanel(){
  const show=enabled();
  for(const id of ['corr','toAnalysis','passAnalysis','levelSettings'])$(id).hidden=!show;
  if(!show){$('tracks').scrollTop=0;previous=''}
 }
 function tab(on){
  if(on){togglePanel();$('tracks').scrollTop=0}
 }
 function scroll(){ $('tracks').scrollTop=$('passAnalysis').offsetTop-$('tracks').offsetTop }
 function jump(t,lock){
  selectedTime=nearestEnd(t);
  if(lock)lockTime(true);
  if(!timeLocked)passes.seek(selectedTime/route.stride);
  render()
 }
 buildProfiles();
 $('lagScale').style.background='linear-gradient(to right,'+lagColors.join(',')+')';
 $('showCorr').onchange=()=>{
  passes.stop();togglePanel();passes.draw();
  if(enabled())scroll()
 };
 $('toAnalysis').onclick=scroll;
 $('toPass').onclick=()=>{$('tracks').scrollTop=0;document.querySelector('aside').scrollTop=0};
 for(const id of ['passPair','quantity','window'])$(id).onchange=()=>{
  previous='';passes.draw();
  scroll();
  if(id==='window'&&$('window').selectedIndex===3&&!timeLocked)passes.seek((route.start+route.end)/2/route.stride)
 };
 for(const id of ['level','shadeWeak'])$(id).onchange=()=>{
  $('level').value=levelLimit();
  if(globe)updateMap(+$('stage').value);
  else if(fly&&enabled()){flightLevels();render()}
 };
 for(const button of $('durationOptions').children)button.onclick=()=>{
  $('duration').value=button.textContent.replace(',','.');setRolling();passes.draw()
 };
 for(const id of ['duration','lagLimit','flatLimit','antenna'])$(id).onchange=()=>{setRolling();passes.draw()};
 $('lockTime').onclick=()=>{lockTime(!timeLocked);passes.draw()};
 $('windowEnd').onchange=()=>{
  if(Number.isFinite($('windowEnd').valueAsNumber))jump($('windowEnd').valueAsNumber,true)
 };
 for(const id of ['best','worst'])$(id).onclick=()=>{
  const rank=routes.map((r,j)=>{
   const {x,u}=pair(r,$('passTx').selectedIndex,$('passRx').selectedIndex,$('passPair').selectedIndex);
   return [j,whole(x.t,u)]
  }).sort((a,b)=>a[1]-b[1]);
  $('track').selectedIndex=rank.at(id==='best'?-1:0)[0];passes.stop();passes.draw()
 };
 $('lagPlot').onpointerleave=()=>{if(route){route.lagHover=null;render()}};
 for(const canvas of $('passAnalysis').querySelectorAll('canvas')){
  canvas.onpointermove=canvas.onpointerdown=e=>{
   if(!route||!axis||!fly)return;
   if(canvas.id==='lagPlot')route.lagHover=e.offsetY;
   if(e.type==='pointerdown'){passes.stop();lockTime(true)}
   if(e.type==='pointermove'&&(timeLocked||e.pointerType==='touch')&&!e.buttons){
    if(canvas.id==='lagPlot')render();
    return;
   }
   const t=axis.t0+(axis.t1-axis.t0)*(e.offsetX-axis.x)/axis.w;
   if(chartCursor)cancelAnimationFrame(chartCursor);
   chartCursor=requestAnimationFrame(()=>{chartCursor=0;if(fly&&enabled())jump(t,false)})
  }
 }
 return {update,tab,load}
})();
