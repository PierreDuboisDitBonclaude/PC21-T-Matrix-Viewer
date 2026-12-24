// No 3 GHz receiver cuts in this tab. The trace is evaluated at the exact
// monostatic direction, not at a pixel from the current display.
const passes=(()=>{
 const routes=D.passes.routes,calc=passField(D.passes),deg=Math.PI/180;
 const fixed=D.passes.multi.sites,siteColors=['#006c61','#bf480b','#6042ad','#0062b0','#a12266'];
 const pose=makeFlightScene(fixed,siteColors);
 const motion=D.passes.moving,track=$('track');
 const positions=t=>stationPositions(motion,t);
 const add=(a,b)=>a.map((x,k)=>x+b[k]);
 const template=routes[motion.route],anchors=template.time.map(positions);
 const movingPath={...template,xyz:template.xyz.map((p,i)=>add(p,anchors[i][4])),
   trails:motion.start.map((_,j)=>anchors.map(a=>a[j])),velocity:motion.velocity,rates:motion.rates};
 let moving=false,sites=fixed,radar=[0,0,0],world,scenePath,prior=0;
 const degree=$('passN'),stations=$('stationCount');
 let direct=null,P,multi=false,n=40,stride=1,traceKey='',stored=null,pointMs=0;
 sites.forEach((s,j)=>{
  const label=document.createElement('span');label.style.color=siteColors[j];
  label.title='E'+(j+1)+' · Ost '+f(s[0]/1000)+' km · Nord '+f(s[1]/1000)+' km';
  $('sitesLegend').append(label)
 });
 const badge=document.querySelector('header>span'),original=badge.textContent,meta=$('meta').innerHTML;
 const colors=['#122f38','#086eaf','#b34c1a'],names=['Gesamt','H','V'];
 const units=['dBsm','m','°'];
 const frame=$('passFrame'),tx=$('passTx'),rx=$('passRx'),quantity=$('passValue');
 const tile=document.createElement('canvas');tile.width=361;tile.height=181;
 const pixels=tile.getContext('2d'),im=pixels.createImageData(361,181),rgba=new Uint32Array(im.data.buffer);
 const fmt=(v,n=1)=>Number.isFinite(v)?decimal(v,n):'–';
 const wrap=a=>(a%360+360)%360;
 const radToDeg=r=>r/deg;
 let body=false,run=0,baseTime=0,baseIndex=0,drawId=0;
 let path,i,kind,ch,pol,field,gridKey='',paintKey='',mapBox,chartBox,planBox,mono,spot;
 const time=x=>(x>0?'+':'')+fmt(x,2)+' s';
 function reading(a,j,r){
  const h=a[j]*a[j]+a[j+1]*a[j+1],v=a[j+2]*a[j+2]+a[j+3]*a[j+3];
  const q=r===0?h+v:r===1?h:v;
  if(kind===0)return q?10*Math.log10(4*Math.PI*q):-Infinity;
  if(kind===1)return Math.sqrt(q);
  const k=j+(r-1)*2;
  return r&&q?radToDeg(Math.atan2(a[k+1],a[k])):NaN;
 }
 function value(x){return (kind===1?f(x,4):fmt(x,2))+' '+units[kind]}
 function canvasAt(id){
  const c=$(id),w=c.clientWidth,h=c.clientHeight,d=Math.min(devicePixelRatio,2);
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){
   c.width=Math.round(w*d);c.height=Math.round(h*d)
  }
  const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  g.font=(w<460?'11':'12')+'px Segoe UI, sans-serif';g.fillStyle='#414f58';
  return [g,w,h];
 }
 function line(g,x,y,u,v,ink,width=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=ink;g.lineWidth=width;g.stroke()
 }
 function dot(g,x,y,fill,r=4){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();g.strokeStyle='white';g.lineWidth=1.6;g.stroke()
 }
 function bearings(){
  const [x,y,z]=P.xyz,course=P.yaw*deg,b=path.params[4]*deg;
  const az=wrap(radToDeg(Math.atan2(x,y))),el=radToDeg(Math.atan2(z,Math.hypot(x,y)));
  // R^T (-position), in axes forward, port and up.
  const forward=-x*Math.sin(course)-y*Math.cos(course),left=x*Math.cos(course)-y*Math.sin(course);
  const port=left*Math.cos(b)-z*Math.sin(b),up=-left*Math.sin(b)-z*Math.cos(b);
  return {az,el,phi:wrap(radToDeg(Math.atan2(port,forward))),theta:radToDeg(Math.atan2(Math.hypot(forward,port),up)),
          range:Math.hypot(x,y,z),height:z}
 }
 function ground(){
  const [g,w,h]=canvasAt('ground');
  const xy=moving?scenePath.xyz.concat(...scenePath.trails):path.xyz;
  const east=Math.max(multi?5500:0,...xy.map(a=>Math.abs(a[0]))),north=Math.max(multi?5500:0,...xy.map(a=>Math.abs(a[1])));
  const unit=Math.min((w-52)/(2*east),(h-52)/(2*north));
  const step=Math.ceil(24/unit/1000)*1000;
  const ox=w/2,oy=h/2+10;
  planBox={ox,oy,unit};
  g.fillStyle='#445c63';g.textAlign='left';g.fillText('Flugweg',0,15);
  g.textAlign='right';g.fillText('Raster '+fmt(step/1000,0)+' km',w,15);
  const ax=Math.floor((w/2-14)/(step*unit)),ay=Math.floor((h/2-17)/(step*unit));
  for(let k=-ax;k<=ax;k++){
   const x=ox+k*unit*step;line(g,x,26,x,h-5,k?'#ebefef':'#b9c9c7');
  }
  for(let k=-ay;k<=ay;k++){
   const y=oy+k*unit*step;line(g,14,y,w-14,y,k?'#ebefef':'#b9c9c7');
  }
  g.textAlign='center';g.fillText('N',ox,15);g.fillText('O',w-5,oy+4);
  const [px,py]=world.xyz,x=ox+px*unit,y=oy-py*unit;
  const txX=ox+radar[0]*unit,txY=oy-radar[1]*unit;
  if(moving)scenePath.trails.forEach((tr,k)=>{
   g.beginPath();
   for(const [u,v] of tr)g.lineTo(ox+u*unit,oy-v*unit);
   g.strokeStyle=siteColors[k]+'99';g.lineWidth=1.6;g.stroke();
  });
  const passive=moving?sites.slice(0,4):sites;
  if(multi)passive.forEach(([u,v],k)=>{
   const sx=ox+u*unit,sy=oy-v*unit;
   line(g,sx,sy,x,y,siteColors[k]+'88');dot(g,sx,sy,siteColors[k],5.5)
  });
  g.setLineDash([3,3]);line(g,txX,txY,x,y,'#b55d1a',1.5);g.setLineDash([]);
  g.beginPath();
  scenePath.xyz.forEach(([a,b])=>g.lineTo(ox+a*unit,oy-b*unit));
  g.strokeStyle='#15796e';g.lineWidth=1.8;g.stroke();
  dot(g,txX,txY,moving?siteColors[4]:'#aa4b15',5);
  g.textAlign=x>txX?'right':'left';g.fillStyle='#843b14';g.fillText('Radar',txX+(x>txX?-7:7),txY+4);
  g.save();g.translate(x,y);g.rotate(P.yaw*deg);g.beginPath();g.moveTo(0,-10);
  for(const [a,b] of [[2,-3],[10,2],[10,4],[2,2],[1,7],[4,9],[4,10],[0,9],[-4,10],[-4,9],[-1,7],[-2,2],[-10,4],[-10,2],[-2,-3]])g.lineTo(a,b);
  g.closePath();g.strokeStyle='white';g.lineWidth=2;g.stroke();g.fillStyle='#113c4b';g.fill();g.restore();
  if(multi)stationLabels(g,passive.map(([u,v])=>[ox+u*unit,oy-v*unit]),0,22,w,h-22,txX,txY);
 }
 function paint(){
  const key=[$('track').selectedIndex,i,pol,body,n,!!direct].join(':');
  if(key!==gridKey){
   field=calc.evaluate(path,body,direct);gridKey=key;
  }
  const key2=key+':'+ch+':'+kind;
  if(key2===paintKey)return;
  paintKey=key2;
  // The RCS and amplitude limits come from every slider time, not the current image.
  const sweep=D.passes.limits[[$('track').selectedIndex,n,pol].join(':')][Number(body)];
  const read=q=>kind===0?10*Math.log10(4*Math.PI*q):Math.sqrt(q);
  const lo=kind===2?-180:read(sweep[2*ch]),hi=kind===2?180:read(sweep[2*ch+1]);
  colorTheme(kind===2?phaseColors:fieldColors,lo,hi,kind===1,units[kind]);
  $('passBar').style.background=$('bar').style.background;
  $('passTicks').innerHTML=$('ticks').innerHTML;
  text('passUnit',['σ [dBsm]','|F| [m] · log','Phase [°]'][kind]);
  for(let t=0;t<=180;t++)for(let p=0;p<=360;p++){
   const k=calc.offset(body,p,body?t:90-t),v=reading(field,k,ch);
   rgba[361*t+p]=Number.isNaN(v)?0xff939393:scale[index(v)];
  }
  pixels.putImageData(im,0,0);
 }
 function mapLabel(x,y,val,atRadar){
  const angles=body?'φ '+fmt(x)+'° · θ '+fmt(y)+'°':'Az '+fmt(x)+'° · El '+fmt(y)+'°';
  text('passCoordinates',(atRadar?'Radar':'Raster')+' · '+angles+' · '+value(val));
 }
 function mapDraw(){
  paint();
  // Give the scene any space the height-limited 2:1 map cannot use.
  const width=Math.max(362,2*($('passMap').clientHeight-35)+54)+'px';
  if($('tracks').style.getPropertyValue('--map-width')!==width)$('tracks').style.setProperty('--map-width',width);
  const [g,w,h]=canvasAt('passMap');
  const a=Math.max(2,Math.min(w-54,2*(h-35))),b=a/2,x=(w-a)/2+12,y=(h-b)/2-5;
  mapBox={a,b,x,y};
  g.save();g.beginPath();g.rect(x,y,a,b);g.clip();
  g.imageSmoothingEnabled=kind!==2;
  g.drawImage(tile,x-a/720,y-b/360,a*361/360,b*181/180);
  g.restore();
  g.textAlign='center';
  for(let k=0;k<=6;k++){
   const u=x+k*a/6;
   line(g,u,y,u,y+b,'#ffffff50');g.fillText(60*k+'°',u,y+b+15);
  }
  g.textAlign='right';
  for(let k=0;k<=4;k++){
   const v=y+b*k/4;line(g,x,v,x+a,v,'#ffffff50');
   g.fillText((body?45*k:90-45*k)+'°',x-4,v+4);
  }
  const u=body?spot.phi:spot.az,v=body?spot.theta:spot.el;
  if(multi)stationPoints(g,x,y,a,b);
  mapLabel(u,v,mono[ch],true);
  if($('returnCross').checked){
   const X=x+a*u/360,Y=y+b*(body?v:90-v)/180;
   for(const [ink,size] of [['#fff',4.5],['#182232',2]]){
    line(g,X-11,Y,X+11,Y,ink,size);line(g,X,Y-11,X,Y+11,ink,size)
   }
  }
 }
 // The labels may move to stay legible; the actual receiver dots never move.
 function stationLabels(g,points,x,y,w,h,cx,cy){
  g.save();g.font='bold 14px Segoe UI,sans-serif';g.textAlign='center';
  const used=[[cx,cy],...points];
  points.forEach(([px,py],k)=>{
   let best=null,score=Infinity;
   for(const r of [19,28,40,52,68,84])for(let i=0;i<16;i++){
    const t=i*Math.PI/8,u=px+r*Math.cos(t),v=py+r*Math.sin(t);
    if(u<x+12||u>x+w-12||v<y+10||v>y+h-10)continue;
    const cost=r+used.filter(([a,b])=>Math.abs(u-a)<23&&Math.abs(v-b)<17).length*100;
    if(cost<score){best=[u,v];score=cost}
   }
   if(!best)return;
   const [u,v]=best;
   line(g,px,py,u,v,siteColors[k],1.2);
   used.push(best);g.lineWidth=3.5;g.strokeStyle='white';g.fillStyle=siteColors[k];
   g.strokeText('E'+(k+1),u,v+5);g.fillText('E'+(k+1),u,v+5)
  });g.restore()
 }
 function stationPoints(g,x,y,w,h){
  const a=P.yaw*deg,b=P.bank*deg,points=[];
  (moving?sites.slice(0,4):sites).forEach((site,k)=>{
   const [u,v,z]=world.xyz.map((s,j)=>s-site[j]);
   const left=u*Math.cos(a)-v*Math.sin(a),fw=-u*Math.sin(a)-v*Math.cos(a);
   const port=left*Math.cos(b)-z*Math.sin(b),up=-left*Math.sin(b)-z*Math.cos(b);
   const az=wrap(radToDeg(body?Math.atan2(port,fw):Math.atan2(u,v)));
   const t=body?radToDeg(Math.atan2(Math.hypot(fw,port),up)):90-radToDeg(Math.atan2(z,Math.hypot(u,v)));
   const sx=x+w*az/360,sy=y+h*t/180;points.push([sx,sy]);dot(g,sx,sy,siteColors[k],5.2)
  });
  stationLabels(g,points,x,y,w,h,x+w*(body?spot.phi:spot.az)/360,y+h*(body?spot.theta:90-spot.el)/180)
 }
 const deltaTile=document.createElement('canvas'),degrees=[10,20,24,30];
 deltaTile.width=401;deltaTile.height=20;
 const deltaPaint=deltaTile.getContext('2d');
 const ramp=deltaPaint.createLinearGradient(0,0,401,0);
 diverge.forEach((v,j)=>ramp.addColorStop(j/(diverge.length-1),v));
 deltaPaint.fillStyle=ramp;deltaPaint.fillRect(0,0,401,1);
 const palette=new Uint32Array(deltaPaint.getImageData(0,0,401,1).data.buffer);
 $('movingLegend').querySelector('span').style.background='linear-gradient(to right,'+diverge.join(',')+')';
 let deltaKey='',motionStats=[];
 function deltaChart(g,w,h){
  const key=pol+':'+ch;
  if(deltaKey!==key){
   const image=deltaPaint.createImageData(401,20),paint=new Uint32Array(image.data.buffer);
   motionStats=degrees.map((order,s)=>{
    const ref=motion.traces[40],m=motion.traces[order],values=[];
    for(let j=0;j<401;j++)for(let r=0;r<5;r++){
     const off=40*j+20*pol+4*r;
     const delta=reading(m,off,ch)-reading(ref,off,ch);
     paint[(5*s+r)*401+j]=palette[Math.max(0,Math.min(400,200+Math.round(delta*25)))];
     values.push(Math.abs(delta))
    }
    return values.sort((a,b)=>a-b)[Math.ceil(.95*values.length)-1]
   });
   deltaPaint.putImageData(image,0,0);deltaKey=key
  }
  const x=45,a=w-x-68,y=14,b=h-y-25;
  chartBox={x,a};g.textAlign='left';g.fillStyle='#15394b';
  g.fillText('P95 [dB]',w-61,10);
  g.imageSmoothingEnabled=false;
  degrees.forEach((order,s)=>{
   const sy=y+b*s/4,hh=b/4-3;
   g.drawImage(deltaTile,0,s*5,401,5,x,sy,a,hh);
   g.fillText('N '+order,3,sy+hh/2+4);
   g.fillText(fmt(motionStats[s],3),w-61,sy+hh/2+4)
  });
  g.textAlign='center';
  for(let k=0;k<=4;k++)g.fillText(fmt(path.time[k*100],0)+' s',x+k*a/4,h-6);
  const px=x+a*i/400;line(g,px,y,px,y+b-3,'#ffffff',3);line(g,px,y,px,y+b-3,'#1c3440',1.4);
 }
 function chart(){
  const [g,w,h]=canvasAt('passChart'),x=w<450?36:47,y=15,a=w-x-14,b=h-y-37;
  $('movingChoice').hidden=!moving||kind!==0;
  const showDelta=moving&&kind===0&&$('movingDelta').checked;
  $('movingLegend').hidden=!showDelta;
  if(showDelta){
   $('sitesLegend').hidden=$('traces').hidden=true;
   text('traceTitle','Grad − N = 40'+' · TX '+tx.value+' · RX '+names[ch]);
   deltaChart(g,w,h);return
  }
  const dense=passAnalysis.load(path);
  const stepCount=multi?1:dense.stride;
  const key=[$('track').selectedIndex,n,kind,pol,multi,moving,multi?ch:0].join(':');
  if(key!==traceKey){
   const m=multi?series(moving?motion.traces[n]:D.passes.multi.traces[track.selectedIndex][n]):dense.atOrder(n);
   const curves=multi?sites.map((_,r)=>path.time.map((_,j)=>reading(m,40*j+20*pol+4*r,ch))):
     names.map((_,r)=>Array.from(dense.t,(_,j)=>reading(m,8*j+4*pol,r)));
   const list=multi?[0,1,2,3,4]:kind===2?[1,2]:[0,1,2];
   const all=list.flatMap(r=>curves[r]).filter(Number.isFinite);
   stored={curves,list,all};traceKey=key
  }
  const {curves,list,all}=stored;
  const current=multi?curves.map((v,k)=>reading(direct.receivers[k],0,ch)):mono;
  const high=kind===2?180:kind===1?Math.ceil(Math.max(...all,...current)):Math.ceil(Math.max(...all,...current)/10)*10;
  const low=kind===2?-180:kind===1?0:Math.floor(Math.min(...all,...current)/10)*10;
  const X=j=>x+a*j/(path.time.length-1),Y=v=>y+b*(high-v)/(high-low);
  if(!multi&&$('showCorr').checked&&route){
   const l=X(Math.max(0,selectedTime/route.stride-route.seconds/(dense.dt*dense.stride)));
   g.fillStyle='#007d691e';g.fillRect(l,y,X(selectedTime/route.stride)-l,b)
  }
  chartBox={x,a};g.textAlign='right';
  const ticks=kind===2?90:kind===1?Math.max(1,Math.ceil(high/5)):b<135?20:10;
  for(let v=high;v>=low;v-=ticks){
   line(g,x,Y(v),x+a,Y(v),v?'#e1e9e9':'#9daeb2');g.fillText(v,x-6,Y(v)+4)
  }
  g.textAlign='center';
  const end=path.time.at(-1),step=([10,15,20,30,40,60,90].find(k=>end/k<=(w<500?2.5:5))||120);
  for(let j=-Math.floor(end/step);j<=Math.floor(end/step);j++){
   const z=x+a*(1+j*step/end)/2;
   line(g,z,y,z,y+b,j?'#e1e9e9':'#9daeb2');g.fillText(j*step,z,y+b+15);
  }
  g.fillText('Zeit [s] · 0 s = kleinster Abstand zum Radar',x+a/2,h-3);
  line(g,X(i),y,X(i),y+b,'#007669',1.5);
  const inks=multi?siteColors:colors;
  for(const r of multi?list:list.filter(k=>k!==ch).concat(ch)){
   const v=curves[r];g.beginPath();
   for(let j=0;j<v.length;j++){
    if(!Number.isFinite(v[j]))continue;
    if(!j||!Number.isFinite(v[j-1])||(kind===2&&Math.abs(v[j]-v[j-1])>180))g.moveTo(X(j/stepCount),Y(v[j]));
    else g.lineTo(X(j/stepCount),Y(v[j]));
   }
   g.lineWidth=!multi&&r===ch?1.9:1.15;g.globalAlpha=multi||r===ch?1:.75;g.strokeStyle=inks[r];g.stroke();g.globalAlpha=1;
   if(Number.isFinite(current[r]))dot(g,X(i),Y(current[r]),inks[r],4);
  }
  $('traces').hidden=multi;$('sitesLegend').hidden=!multi;
  if(multi){
   sites.forEach(([x,y,z],j)=>{
    const [u,v,h]=world.xyz;
    const el=radToDeg(Math.atan2(h-z,Math.hypot(u-x,v-y)));
    const label=$('sitesLegend').children[j],id=moving&&j===4?'Radar':'E'+(j+1);
    label.textContent=id+' '+fmt(current[j],kind===1?3:1)+' · '+fmt(el)+'°';
    label.title=(moving?(j===4?'Radar · Eigenempfang':j<2?'Boden':'Luft'):id)+' · '+[x,y,z].map(v=>fmt(v/1000,2)).join(' / ')+' km';
   });
   return
  }
  $('sumTrace').hidden=kind===2;
  for(const r of list){
   const id=['sumTrace','hTrace','vTrace'][r];$(id).style.color=colors[r];
   text(id,names[r]+' '+(kind===1?fmt(mono[r],3):fmt(mono[r],1)));
  }
 }
 function draw(){
  if(!fly)return;
  path=routes[$('track').selectedIndex];pol=tx.selectedIndex;kind=quantity.selectedIndex;
  multi=moving||stations.value==='5';
  n=+degree.value;
  const ratio=passAnalysis.load(path).stride;
  if(stride!==ratio){
   const k=+frame.value/stride;stride=ratio;frame.max=(path.time.length-1)*stride;frame.value=Math.round(k*stride)
  }
  i=+frame.value/stride;
  P=livePose(path,passAnalysis.load(path).t[+frame.value]);
  sites=moving?positions(P.time):fixed;
  radar=moving?sites[4]:[0,0,0];
  world=moving?{...P,xyz:add(P.xyz,radar)}:P;
  scenePath=moving?movingPath:path;
  const offsets=moving?sites.map(r=>r.map((v,j)=>v-radar[j])):sites;
  const tic=performance.now();
  direct=solveLive(D.T,P,n,pol,multi?offsets:null);
  pointMs=performance.now()-tic;
  rx.options[0].disabled=kind===2;
  if(kind===2&&!rx.selectedIndex)rx.selectedIndex=pol+1;
  ch=rx.selectedIndex;spot=bearings();
  mono=names.map((_,r)=>reading(direct.mono,0,r));
  badge.textContent='200 MHz · '+(direct?'T live':'T-Matrix')+' · N = '+n;
  stations.options[0].textContent='1 · Monostatisch';
  stations.options[1].textContent='5 · Multistatisch';
  text('passTitle',body?'4π · Flugzeug · φ / θ':'4π · Radarsicht · Azimut / Elevation');
  text('passTime',time(P.time));
  text('traceTitle',(moving?'Multidynamic · 5 mobile Empfänger':multi?'Fünf Empfänger':'Monostatisch')+' · N = '+n+' ['+units[kind]+']');
  $('prevFrame').disabled=i===0;$('nextFrame').disabled=i===path.time.length-1;
  frame.setAttribute('aria-valuetext',time(P.time));
  const [,,height,speed,bank]=path.params;
  const {min_deg:low,max_deg:high}=path.profile;
  text('passElevation',moving?'E1/E2 am Boden · E3/E4 in der Luft':'Elevation · '+(multi?'Radar und E1–E5':'Radar')+' · '+
   fmt(multi?Math.min(...low):low[0])+'° bis '+fmt(multi?Math.max(...high):high[0])+'°');
  const rows=[['Schrägentfernung',fmt(spot.range/1000,3)+' km'],
              ['Radar · Az / El',fmt(spot.az)+'° / '+fmt(spot.el)+'°'],
              ['Flugzeug · φ / θ',fmt(spot.phi)+'° / '+fmt(spot.theta)+'°'],
              ['Höhe · konstant',fmt(height)+' km'],
              ['Kurs / Rollen',fmt(P.yaw)+'° / '+bank+'°'],
              moving?['Flugzeug / Radar',(speed+72)+' / 72 km/h']:['Geschwindigkeit',speed+' km/h']];
  details((multi?'Am Sender · ':'Monostatisch · ')+value(mono[ch]),rows);
  text('note',(body?'Vom Flugzeug zum Empfänger. φ von der Nase nach links, θ von oben.':
   'Blick vom Empfänger zum Flugzeug. Azimut ab Nord über Ost.')+
   ' H/V am Horizont ausgerichtet.'+(kind===2?' Phase von F ohne Laufweg.':''));
  const mapStart=performance.now();
  mapDraw();
  text('liveTime','T + Empfang '+fmt(pointMs,1)+' ms · Karte zusätzlich '+fmt(performance.now()-mapStart,1)+' ms');
  ground();pose(scenePath,world,multi,sites,radar);passAnalysis.update(path,i,pol,ch);chart();
 }
 function schedule(){
  if(!drawId)drawId=requestAnimationFrame(()=>{drawId=0;draw()})
 }
 function stop(){
  if(run)cancelAnimationFrame(run);run=0;
  $('runPass').setAttribute('aria-pressed','false');
  $('runPass').setAttribute('aria-label',$('runPass').title='Abspielen');
 }
 function seek(j){
  stop();frame.value=Math.max(0,Math.min(+frame.max,Math.round(j)));schedule()
 }
 function animate(now){
  if(!fly){stop();return}
  const tick=1000*(path.time[1]-path.time[0])/stride/(+$('passRate').value);
  const next=baseIndex+Math.floor((now-baseTime)/tick);
  if(next!==+frame.value){frame.value=next;draw()}
  if(next>=+frame.max)stop();else run=requestAnimationFrame(animate)
 }
 function view(toBody){
  body=toBody;
  $('bodyView').setAttribute('aria-pressed',String(body));$('radarView').setAttribute('aria-pressed',String(!body));
  draw();
 }
 function switchTab(on){
  stop();document.body.classList.toggle('inPass',on);
  passAnalysis.tab(on);
  badge.textContent=on?'200 MHz · T-Matrix · N = 40':original;
  $('meta').innerHTML=on?'PEC-Modell · Freiraum · 1°-Raster<br>Momentaufnahmen, keine Messdaten.':meta;
  if(on){$('receive').hidden=true;$('channel').options[0].disabled=false}
  document.querySelector('aside').scrollTop=0;
 }
 const groups={flat:['Flacher Vorbeiflug','Flach'],standard:['Standardvorbeiflug','Standard'],extreme:['Extremfall','Extrem']};
 for(const [key,[name,short]] of Object.entries(groups)){
  const g=document.createElement('optgroup');g.label=name;
  for(const r of routes.filter(r=>r.profile.mode===key)){
   const turn=r.params[4],label=turn?(turn>0?'Rechtskurve':'Linkskurve'):'Gerade';
   g.append(new Option(short+' · '+String(r.id).padStart(2,'0')+' · '+label+' · '+r.params[3]+' km/h',r.id));
  }
  $('track').append(g)
 }
 $('track').selectedIndex=0;
 frame.max=routes[0].time.length-1;frame.value=frame.max/2;
 $('track').onchange=()=>{stop();draw()};
 stations.onchange=()=>{
  stop();
  if(!moving&&stations.value==='moving'){
   prior=track.selectedIndex;track.selectedIndex=motion.route;
   track.options[motion.route].dataset.usual=track.options[motion.route].text;
   track.options[motion.route].text='PC-21 · Gerade · 522 km/h';
  }else if(moving&&stations.value!=='moving'){
   track.options[motion.route].text=track.options[motion.route].dataset.usual;
   track.selectedIndex=prior;
  }
  moving=stations.value==='moving';
  $('tracks').classList.toggle('isMoving',moving);
  track.disabled=$('best').disabled=$('worst').disabled=moving;
  $('poseRadar').title=moving?'Aktive Plattform · 72 km/h':'Radar';
  draw()
 };
 degree.onchange=()=>{stop();draw()};
 $('radarView').onclick=()=>view(false);$('bodyView').onclick=()=>view(true);
 for(const control of [tx,rx,quantity,$('returnCross'),$('movingDelta')])control.onchange=draw;
 frame.oninput=()=>{stop();schedule()};
 $('prevFrame').onclick=()=>seek(+frame.value-1);$('nextFrame').onclick=()=>seek(+frame.value+1);
 $('atCPA').onclick=()=>seek(frame.max/2);
 $('runPass').onclick=()=>{
  if(run){stop();return}
  if(frame.value===frame.max){frame.value=0;draw()}
  baseIndex=+frame.value;baseTime=performance.now();
  $('runPass').setAttribute('aria-pressed','true');
  $('runPass').setAttribute('aria-label',$('runPass').title='Pause');
  run=requestAnimationFrame(animate);
 };
 $('passRate').onchange=()=>{baseTime=performance.now();baseIndex=+frame.value};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 $('passChart').onpointerdown=$('passChart').onpointermove=e=>{
  if(!chartBox||e.type==='pointermove'&&!e.buttons)return;
  if(e.type==='pointerdown')$('passChart').setPointerCapture(e.pointerId);
  seek((e.offsetX-chartBox.x)/chartBox.a*frame.max)
 };
 $('ground').onpointerdown=e=>{
  if(!planBox)return;
  const {ox,oy,unit}=planBox;
  let best=Infinity,idx=0;
  scenePath.xyz.forEach(([x,y],j)=>{
   const d=Math.hypot(e.offsetX-ox-unit*x,e.offsetY-oy+unit*y);
   if(d<best){best=d;idx=j}
  });
  seek(idx*stride)
 };
 $('passMap').onpointermove=$('passMap').onpointerdown=e=>{
  if(!mapBox)return;
  const {a,b,x,y}=mapBox;
  const u=Math.round(360*(e.offsetX-x)/a),v=Math.round(180*(e.offsetY-y)/b);
  if(u<0||u>360||v<0||v>180){$('passMap').onpointerleave();return}
  const angle=body?v:90-v;
  mapLabel(u,angle,reading(field,calc.offset(body,u,angle),ch),false)
 };
 $('passMap').onpointerleave=()=>mapLabel(body?spot.phi:spot.az,body?spot.theta:spot.el,mono[ch],true);
 return {draw,switchTab,seek:j=>seek(j*stride),stop};
})();
