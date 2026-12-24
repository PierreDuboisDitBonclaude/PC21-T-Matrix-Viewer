let route=null,selectedTime=0,axis=null,viewValues;
const mainColor='#085e90',lateColor='#be4923';
const doubles=x=>x;
const corrInk='#006b5c',softInk='#737e87',peakInk='#974482';
const metric=(v,d=4,unit='')=>Number.isFinite(v)?f(v,d)+unit:'–';
const signed=(v,d=4)=>Number.isFinite(v)?(v>0?'+':'')+f(v,d):'–';
const profiles=[
 ['corr','Pegelkorrelation',[['db','Pearson r',corrInk],['peak','Maximum',peakInk,true]]],
 ['spread','Standardabweichung [dB]',[['sd40','A',mainColor],['sd360','B',lateColor,true]]],
 ['sweep','Winkelstrecke im Fenster [°]',[['angle','Δα','#00776c']]],
 ['similar','Ähnlichkeit ohne Versatz',[['cosine','RCS linear',mainColor],['rho','|ρ|',corrInk,true],['real','Re(ρ)',lateColor,true]]],
 ['rms','RMS der Pegeldifferenz [dB]',[['rms','A / B','#804087']]],
 ['field','Komplexe Feldabweichung [%]',[['field','Bezug B',mainColor]]],
 ['bias','Relative Phase der Feldkorrelation [°]',[['bias','A − B','#aa471f']]]
];
function buildProfiles(){
 for(const [id,title,keys] of profiles){
  if(id!=='corr'){
   const label=document.createElement('div'),keysEl=document.createElement('div'),canvas=document.createElement('canvas');
   label.className='plotHead';keysEl.className='plotKeys';keysEl.id=id+'Keys';
   canvas.id=id+'Plot';canvas.setAttribute('aria-label',title);
   label.append(title,keysEl);$('profiles').append(label,canvas)
  }
  for(const [key,name,ink,dashed] of keys){
   const el=document.createElement('span'),value=document.createElement('b');
   el.style.color=ink;el.className='key'+(dashed?' dash':'');value.id='read_'+key;
   el.append(name+' ',value);$(id+'Keys').append(el)
  }
 }
 const dim=document.createElement('span');dim.id='flatKey';dim.className='key';dim.style.color=softInk;
 $('corrKeys').append(dim)
}
function numberSetting(id,fallback){
 const el=$(id),v=el.valueAsNumber;
 const num=Number.isFinite(v)?Math.min(+el.max,Math.max(+el.min,v)):fallback;
 el.value=num;return num
}
function setRolling(){
 const q=route;
 q.seconds=numberSetting('duration',2);
 q.corr=$('showCorr').checked;
 for(const id of ['windowControls','readings','diagnostics','timeStrip'])$(id).hidden=!q.corr;
 $('tracks').classList.toggle('withCorr',q.corr);
 if(!q.corr){$('tracks').scrollTop=0;return}
 const limit=numberSetting('lagLimit',2);
 q.flat=numberSetting('flatLimit',.1);
 q.rx=$('antenna').checked?(q.antenna||tracking(q.t,q.r.r_min,q.velocity)):null;
 q.rolling=rollingCorrelation(q.t,q.signals,q.seconds,q.rx);
 q.rolling.angle=q.sweep?q.sweep(q.seconds):sweptAngle(q.t,q.r.r_min,q.velocity,q.seconds);
 q.lag=lagCorrelation(q.t,q.signals,q.seconds,q.rx,q.rolling,limit);
 q.rolling.peak=q.lag.peak;
 q.layerCache=new Map();q.lagHover=null;
 $('flatKey').hidden=!q.flat;text('flatKey','Streuung < '+f(q.flat)+' dB');
 text('lagGrid','±'+f(limit)+' s · Raster '+f(q.lag.step,5)+' s · '+q.lag.rows.length+' Versätze');
 const stats=curveSummary(q.rolling.db,q.weights);
 text('windowInfo',(stats.coverage?'Gleitender Pearson-Wert: Median '+f(stats.median,6)+' · P05 '+f(stats.low,6)+' · '+f(100*stats.coverage,4)+' % der Zeit auswertbar. ':'Keine auswertbaren Pearson-Fenster. ')+
  'Mindestens 5 Stützstellen je Fenster. Keine Erkennungswahrscheinlichkeit.')
}
function flightLevels(){
 const q=route;q.level=levelAudit(q.a,q.b,levelLimit(),i=>q.weights[i]);
 printLevels(q.level,'der Zeit')
}
function prepareFlight(){passes.draw()}
function ctx2(id){
 const canvas=$(id),w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(devicePixelRatio,2);
 canvas.width=w*r;canvas.height=h*r;const c=canvas.getContext('2d');c.scale(r,r);
 c.font='12px Segoe UI, sans-serif';c.lineJoin='round';return [c,w,h]
}
function str(c,value,x,y,align='left',color='#33474e',bold=false){
 c.fillStyle=color;c.textAlign=align;c.font=(bold?'600 ':'')+'12px Segoe UI, sans-serif';c.fillText(value,x,y)
}
function line(c,x,y,u,v,col,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=width;c.stroke()
}
function timeWindow(c,q,X,y,b){
 if(!q.corr)return;
 const t=q.t[selectedTime],u=X(Math.max(q.range[0],t-q.seconds)),v=X(t);
 c.fillStyle='#007d691e';c.fillRect(u,y,v-u,b);
 line(c,u,y,u,y+b,'#007561',1);line(c,v,y,v,y+b,'#007561',1)
}
function ticks(lo,hi,n){
 const t=(hi-lo)/Math.max(1,n),v=10**Math.floor(Math.log10(t));
 return ([1,2,5,10].find(s=>s*v>=t)||10)*v
}
function quiet(r,i,threshold){
 return Math.min(r.sd40[i],r.sd360[i])<threshold
}
function windowReadings(q){
 const i=selectedTime,r=q.rolling,g=q.lag,t=q.t[i],n=r.count[i],complete=t-q.seconds>=q.t[0]-1e-10;
 const dim=quiet(r,i,q.flat),valid=Number.isFinite(r.db[i]);
 const note=!complete?'Fenster unvollständig':n<5?'Zu wenige Stützstellen':!valid?'Pearson bei konstantem Pegel nicht definiert':
  dim?(Math.max(r.sd40[i],r.sd360[i])<q.flat?'Beide Pegel streuen wenig.':'Ein Pegel streut wenig.')+' Pearson eingeschränkt aussagekräftig.':'';
 const edge=g.edge[i]?'Maximum am Rand des auswertbaren Bereichs.':g.support[i]===1?'Nur ein Versatz auswertbar.':'';
 const span=f(t-q.seconds,6)+' bis '+f(t,6)+' s';
 text('corrHere',span+' · '+n+' Punkte · '+(valid?'r = '+f(r.db[i],7):note));
 text('windowTitle',span+' · n = '+n);
 text('cursorStamp','t = '+f(t,6)+' s · Fenster '+f(q.seconds,4)+' s'+(q.rx?' · Antenne':''));
 text('cursorValues','Δα '+metric(r.angle[i],4,'°')+'   ·   r '+metric(r.db[i],5)+'   ·   τ max '+metric(g.best[i],4,' s'));
 text('pearsonNow',metric(r.db[i],7));$('pearsonNow').classList.toggle('dim',dim);
 text('peakNow',Number.isFinite(g.best[i])?f(g.peak[i],7)+' · '+signed(g.best[i])+' s'+(g.edge[i]?' ●':''):'–');
 $('peakNow').classList.toggle('edgeKey',!!g.edge[i]);
 text('angleNow',metric(r.angle[i],5,'°'));
 text('sdNow',metric(r.sd40[i])+' / '+metric(r.sd360[i])+' dB');
 text('rmsNow',metric(r.rms[i],5,' dB'));text('fieldNow',metric(r.field[i],5,' %'));
 text('windowStatus',[note,edge].filter(Boolean).join(' ')||(D.passes?'Δα: Winkelstrecke der Beleuchtung im Flugzeug.':'Δα: Änderung der Blickrichtung bei fester Beleuchtung.'));
 if(document.activeElement!==$('windowEnd'))$('windowEnd').value=+t.toFixed(4);
 for(const [,,keys] of profiles)for(const [key] of keys)text('read_'+key,metric(r[key][i],key==='rho'||key==='real'||key==='cosine'?7:5))
}
// Keep static traces and the time-correct lag raster offscreen while the cursor moves.
function plotLayer(q,id,paint){
 const el=$(id),w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio,2);
 let item=q.layerCache.get(id);
 if(!item||item.w!==w||item.h!==h||item.d!==d){
  const bg=document.createElement('canvas');
  el.width=bg.width=Math.round(w*d);el.height=bg.height=Math.round(h*d);
  const c=bg.getContext('2d');c.scale(d,d);c.fillStyle='#fff';c.fillRect(0,0,w,h);
  item={bg,w,h,d,...paint(c,h)};q.layerCache.set(id,item)
 }
 const c=el.getContext('2d');
 c.setTransform(1,0,0,1,0,0);c.drawImage(item.bg,0,0);c.setTransform(d,0,0,d,0,0);
 return {...item,c}
}
function plotGrid(c,q,X,x,a,spacing,y,b){
 const [t0,t1]=q.range;
 for(let u=Math.ceil(t0/spacing)*spacing;u<=t1;u+=spacing){
  line(c,X(u),y,X(u),y+b,u===0?'#99abab':'#e5eaea');
  str(c,f(u,5),X(u),y+b+16,'center')
 }
 line(c,x,y,x,y+b,'#74858c');line(c,x,y+b,x+a,y+b,'#74858c')
}
function drawProfile([id,,keys],q,X,x,a,spacing){
 const i=selectedTime,r=q.rolling,{start,end,t}=q;
 const {c,Y,y,b}=plotLayer(q,id+'Plot',(ctx,h)=>{
  const y=10,b=h-y-25;
  let min=Infinity,max=-Infinity;
  for(const [key] of keys)for(let k=start;k<=end;k++){
   const v=r[key][k];if(!Number.isFinite(v))continue;
   min=Math.min(min,v);max=Math.max(max,v)
  }
  const empty=!Number.isFinite(min),n=Math.max(2,Math.floor(b/21));
  let lo=0,hi=1,tick=.5;
  if(id==='corr'){lo=-1;tick=b>80?.5:1}
  else if(id==='similar'&&!empty){
   tick=ticks(Math.min(.9999,min),1,n);lo=Math.max(-1,1-tick*Math.ceil((1-min)/tick));lo=Math.min(lo,1-tick)
  }else if(id==='bias'&&!empty){
   const span=Math.max(1,Math.abs(min),Math.abs(max));
   hi=[1,2,5,10,20,30,45,60,90,120,180].find(v=>v>=span)||180;
   lo=-hi;tick=b>80?hi/2:hi
  }
  else if(!empty){
   tick=ticks(0,Math.max(1e-6,max),n);hi=tick*Math.max(1,Math.ceil(max/tick))
  }
  const Y=v=>y+b*(hi-v)/(hi-lo);
  for(let k=0;hi-k*tick>=lo-1e-10;k++){
   const u=hi-k*tick;
   line(ctx,x,Y(u),x+a,Y(u),Math.abs(u)<1e-12?'#adbbbc':'#e0e7e7');
   str(ctx,Math.abs(u)<1e-12?'0':f(u,6),x-6,Y(u)+4,'right')
  }
  plotGrid(ctx,q,X,x,a,spacing,y,b);
  if(empty){
   str(ctx,a<400?'Kein gültiges Fenster':'Kein vollständiges Fenster mit gültigem Wert.',x+a/2,y+b/2+4,'center');
   return {Y,y,b}
  }
  for(const [key,,color,dashed] of keys){
   const v=r[key];
   ctx.lineJoin='round';ctx.lineWidth=dashed?1.45:1.75;
   ctx.setLineDash(dashed?key==='real'?[2,3]:[6,4]:[]);
   let last=null;
   for(let j=start;j<=end;j++){
    if(!Number.isFinite(v[j])){last=null;continue}
    const ink=key==='db'&&quiet(r,j,q.flat)?softInk:color;
    const jump=key==='bias'&&Math.abs(v[j]-v[j-1])>180;
    if(last!==ink||jump){
     if(last)ctx.stroke();
     ctx.beginPath();ctx.strokeStyle=ink;
     const k=last&&!jump?j-1:j;ctx.moveTo(X(t[k]),Y(v[k]))
    }
    ctx.lineTo(X(t[j]),Y(v[j]));last=ink;
    if(j===end||!Number.isFinite(v[j+1])){
     ctx.stroke();last=null;
     if(j===start||!Number.isFinite(v[j-1])){
      ctx.fillStyle=ink;ctx.fillRect(X(t[j])-1.5,Y(v[j])-1.5,3,3)
     }
    }
   }
   ctx.setLineDash([])
  }
  return {Y,y,b}
 });
 timeWindow(c,q,X,y,b);
 line(c,X(t[i]),y,X(t[i]),y+b,'#243b43');
 for(const [key,,color] of keys){
  const v=r[key][i];if(!Number.isFinite(v))continue;
  c.fillStyle=key==='db'&&quiet(r,i,q.flat)?softInk:color;
  c.beginPath();c.arc(X(t[i]),Y(v),3.3,0,Math.PI*2);c.fill()
 }
}
const lagColors=['#922847','#dc7257','#f3be84','#fff9ec','#8bd1c4','#239688','#07574f'];
function drawLag(q,X,x,a,spacing){
 const g=q.lag,{start,end,t}=q,i=selectedTime,last=g.rows.length-1;
 const {c,Y,y,b}=plotLayer(q,'lagPlot',(ctx,h)=>{
  const y=10,b=h-y-25,dy=b/g.rows.length,Y=v=>y+.5*dy+(b-dy)*(.5-.5*v/g.limit);
  const strip=document.createElement('canvas');strip.width=601;strip.height=1;
  const pc=strip.getContext('2d'),grad=pc.createLinearGradient(0,0,601,0);
  lagColors.forEach((v,j)=>grad.addColorStop(j/(lagColors.length-1),v));
  pc.fillStyle=grad;pc.fillRect(0,0,601,1);
  const lut=pc.getImageData(0,0,601,1).data;
  const img=document.createElement('canvas');img.width=Math.round(a*Math.min(2,devicePixelRatio));img.height=g.rows.length;
  const ic=img.getContext('2d'),im=ic.createImageData(img.width,img.height);
  // One pixel column per observation time bin, not per (non-equidistant) sample.
  let found=false,j=start;
  for(let col=0;col<img.width;col++){
   const tt=q.range[0]+(col+.5)/img.width*(q.range[1]-q.range[0]);
   while(j<end&&tt>(t[j]+t[j+1])*.5)j++;
   for(let k=0;k<=last;k++){
    const value=g.rows[k][j];if(!Number.isFinite(value))continue;
    const idx=4*((last-k)*img.width+col),l=4*Math.round((value+1)*300);
    im.data[idx]=lut[l];im.data[idx+1]=lut[l+1];im.data[idx+2]=lut[l+2];im.data[idx+3]=255;
    found=true
   }
  }
  ic.putImageData(im,0,0);ctx.fillStyle='#e4e8eb';ctx.fillRect(x,y,a,b);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(img,x,y,a,b);
  plotGrid(ctx,q,X,x,a,spacing,y,b);
  for(let k=-2;k<=2;k++){
   const v=k*g.limit/2;
   str(ctx,signed(v),x-6,Y(v)+4,'right');
   if(!k){ctx.setLineDash([3,5]);line(ctx,x,Y(v),x+a,Y(v),'#29434899');ctx.setLineDash([])}
  }
  if(!found)str(ctx,'Keine gültigen Fensterpaare',x+a/2,y+b*.36,'center');
  // Do not join switches between separate ridges across the entire map.
  for(const [color,width] of [['#fff',3.3],['#192832',1.45]]){
   ctx.beginPath();
   for(let k=start;k<=end;k++){
    const v=g.best[k];if(!Number.isFinite(v))continue;
    if(k===start||!(Math.abs(v-g.best[k-1])<=6*g.step))ctx.moveTo(X(t[k]),Y(v));
    else ctx.lineTo(X(t[k]),Y(v))
   }
   ctx.lineJoin='round';ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  for(let k=start;k<=end;k++)if(g.edge[k]){
   ctx.fillStyle='#a44907';ctx.beginPath();ctx.arc(X(t[k]),Y(g.best[k]),2.1,0,2*Math.PI);ctx.fill()
  }
  return {Y,y,b}
 });
 const x0=X(t[i]);line(c,x0,y,x0,y+b,'#fff',2.5);line(c,x0,y,x0,y+b,'#21363d');
 const hover=q.lagHover,row=hover===null?null:last-Math.floor((hover-y)/b*g.rows.length);
 const inspect=row!==null&&row>=0&&row<=last;
 const v=inspect?(row-last/2)*g.step:g.best[i],r=inspect?g.rows[row][i]:g.peak[i];
 text('lagRead',Number.isFinite(v)?(inspect?'τ ':'τ max ')+signed(v)+' s · r '+metric(r,6):'Kein Vergleich');
 $('lagRead').classList.toggle('edgeKey',!inspect&&!!g.edge[i]);
 let info='';
 if(Number.isFinite(v)){
  const end=t[i]+v,begin=end-q.seconds;
  const shifted=t.reduce((n,s)=>n+(s>=begin-1e-10&&s<=end+1e-10),0);
  info=(D.passes?'n (A / B): ':'n (40 / 360): ')+q.rolling.count[i]+' / '+shifted;
  if(end>t.at(-1)+1e-10||begin<t[0]-1e-10||t[i]-q.seconds<t[0]-1e-10)info+=' · unvollständig';
  else if(Math.min(q.rolling.count[i],shifted)<5)info+=' · mindestens 5 je Fenster';
  else if(!Number.isFinite(r))info+=' · konstante Pegel';
  else if(!inspect&&g.edge[i])info+=' · Randmaximum';
  c.beginPath();c.arc(x0,Y(v),4.4,0,Math.PI*2);c.fillStyle='#ffcb34';c.fill();c.strokeStyle='#172832';c.stroke()
 }
 text('lagCount',info)
}
function drawCorrelation(q,X,x,a,spacing){
 windowReadings(q);
 for(const def of profiles)drawProfile(def,q,X,x,a,spacing);
 drawLag(q,X,x,a,spacing)
}
function drawFlight(){passes.draw()}
function drawComparison(q){
 const {start,end}=q,i=selectedTime;
 const nameA='A',nameB='B',pair=nameA+' − '+nameB;
 {
  const [c,w,h]=ctx2('flightPlot'),x=62,y=h<255?49:58,a=w-85,b=Math.max(15,h-y-(q.corr?23:44));
  const [t0,t1]=q.range,phase=q.kind===2,vals=[[q.a,q.b],[q.delta],[q.phi],[q.level.relative],[q.raw]][q.kind];
  const unit=['dBsm','dB','°','%','m²'][q.kind];
  const list=vals.flatMap(a=>Array.from(a.slice(start,end+1)));
  const step=phase?90:!q.kind?10:ticks(0,Math.max(1e-8,Math.max(...list)-Math.min(...list)),Math.max(3,Math.floor(b/22)));
  let lo=phase?-180:step*Math.floor(Math.min(...list)/step),hi=phase?180:step*Math.ceil(Math.max(...list)/step);
  if(hi<=lo)hi=lo+step;
  const X=t=>x+a*(t-t0)/(t1-t0),Y=v=>y+b*(hi-v)/(hi-lo);
  axis={x,w:a,t0,t1};
  const tick=step*Math.max(1,Math.ceil((hi-lo)/step/Math.max(3,Math.floor(b/23))));
  str(c,['RCS [dBsm]','Δσ '+pair+' [dB]','Phase '+pair+' [°]','Δσ relativ [%]','Δσ '+pair+' [m²]'][q.kind],12,18,'left','#21333a',true);
  str(c,'t = '+f(q.t[i],5)+' s',w-12,18,'right','#21333a',true);
  if(q.kind)str(c,'Differenz   '+f(vals[0][i],4)+' '+unit,12,36,'left',mainColor,true);
  else{
   str(c,nameA+':  '+f(q.a[i],4),12,36,'left',mainColor,true);
   str(c,nameB+':  '+f(q.b[i],4),w*.32,36,'left',lateColor,true);
   str(c,'Δ  '+f(q.delta[i],w<470?2:4)+' dB',w-12,36,'right')
  }
  if($('shadeWeak').checked){
   c.fillStyle='#e7e4f2';
   for(let j=start;j<=end;j++)if(q.level.weak[j]){
    const l=j===start?x:X(.5*(q.t[j]+q.t[j-1])),r=j===end?x+a:X(.5*(q.t[j]+q.t[j+1]));
    c.fillRect(l,y,r-l,b)
   }
  }
  for(let m=Math.ceil(lo/tick-1e-9);m<=hi/tick+1e-9;m++){
   const u=m*tick;
   line(c,x,Y(u),x+a,Y(u),u===0?'#99a9ad':'#dee6e6');
   str(c,f(u),x-7,Y(u)+4,'right')
  }
  const span=t1-t0,spacing=[1,2,5,10,20,50,100,200,500].find(v=>v>=span/(w<480?5:9))||500;
  for(let u=Math.ceil(t0/spacing)*spacing;u<=t1;u+=spacing){
   line(c,X(u),y,X(u),y+b,u===0?'#97a6a6':'#edf0ef');str(c,f(u,5),X(u),y+b+16,'center')
  }
  if(!q.corr)str(c,'Zeit [s] · 0 s = kleinster Abstand zum Radar',x+a/2,h-7,'center');
  else{timeWindow(c,q,X,y,b);drawCorrelation(q,X,x,a,spacing)}
  line(c,x,y,x,y+b,'#667a80');line(c,x,y+b,x+a,y+b,'#667a80');
  vals.forEach((v,n)=>{
   c.strokeStyle=n?lateColor:mainColor;c.lineWidth=n?1.3:1.55;c.beginPath();c.setLineDash(n?[5,3]:[]);
   for(let j=start;j<=end;j++){
    if(j===start||(phase&&Math.abs(v[j]-v[j-1])>180))c.moveTo(X(q.t[j]),Y(v[j]));
    else c.lineTo(X(q.t[j]),Y(v[j]))
   }
   c.stroke();c.setLineDash([])
  });
  line(c,X(q.t[i]),y,X(q.t[i]),y+b,'#354048');
  vals.forEach((v,k)=>{c.fillStyle=k?lateColor:mainColor;c.beginPath();c.arc(X(q.t[i]),Y(v[i]),3.4,0,Math.PI*2);c.fill()})
 }
}
let timeLocked=false;
function lockTime(on){
 timeLocked=on;$('lockTime').classList.toggle('active',on);
 $('lockTime').setAttribute('aria-pressed',String(on));$('lockTime').title=on?'Fensterende lösen':'Fensterende fixieren'
}
function nearestEnd(t){
 let a=route.start,b=route.end;
 while(b>a){let i=(a+b)>>1;if(route.t[i]<t)a=i+1;else b=i}
 if(a>route.start&&t-route.t[a-1]<route.t[a]-t)a--;
 return a
}
