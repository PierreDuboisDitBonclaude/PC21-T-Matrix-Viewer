'use strict';
const viewer=true,study=true;
const proof=require('../../study.cjs')();
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {restoreT,unfilter}=require('./packet.js'),{solveLive,livePose,stationPositions}=require('../pass_live.js');
const root=path.resolve(__dirname,'../..'),tmp=path.join(root,'LAB/temp/showcase');
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8').replaceAll('\r','');
const raw=(f,Type=Float32Array)=>{
 const b=fs.readFileSync(path.join(tmp,f+'.raw'));
 return new Type(b.buffer,b.byteOffset,b.byteLength/Type.BYTES_PER_ELEMENT)
};
const report={},blocks=[],sizes={};
const degrees=[20,24,30,40];
const filterOrders={signals:3,multi:3,detail:1,mesh:1,maps:0,fields:0,T:0};
function pack(a,group,columns=1){
 const type=({Float64Array:'f64',Float32Array:'f32',Uint8Array:'u8',Int16Array:'i16'})[a.constructor.name];
 assert(type&&a.length&&a.length%columns===0);
 if(columns>1){
  const t=new a.constructor(a.length),n=a.length/columns;
  for(let i=0;i<n;i++)for(let j=0;j<columns;j++)t[j*n+i]=a[i*columns+j];a=t
 }
 const order=filterOrders[group],width=a.BYTES_PER_ELEMENT;
 const original=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
 let encoded=original;
 if(order!=null){
  assert(width<=4);
  const words=new ({1:Uint8Array,2:Uint16Array,4:Uint32Array}[width])(a.length);
  const b=new Uint8Array(words.buffer);b.set(original);
  for(let k=0;k<order;k++)for(let j=a.length-1;j>0;j--)words[j]-=words[j-1];
  encoded=Buffer.alloc(b.length);
  for(let c=0;c<width;c++)for(let j=0;j<a.length;j++)encoded[c*a.length+j]=b[j*width+c];
  assert(original.equals(Buffer.from(unfilter(encoded,width,order))))
 }
 const gzip=zlib.gzipSync(encoded,{level:6});
 const b=gzip.toString('base64');
 sizes[group]=(sizes[group]||0)+b.length;
 return {block:blocks.push(b),type,columns,order}
}
function bin(s,Type=Float32Array){
 const b=Buffer.from(s,'base64');return new Type(b.buffer,b.byteOffset,b.length/Type.BYTES_PER_ELEMENT)
}
function matrix(model){
 const a=raw('matrix',Float64Array),k=3360*3361;
 assert.equal(k,a.length);
 // One scale per 32 adjacent complex entries preserves small higher modes.
 const gain=new Float32Array(Math.ceil(k/64)),p=new Int16Array(k);
 for(let i=0;i<k;i+=64){
  let peak=0;for(let j=i;j<Math.min(k,i+64);j++)peak=Math.max(peak,Math.abs(a[j]));
  const g=gain[i>>6]=peak/32767;
  if(g)for(let j=i;j<Math.min(k,i+64);j++)p[j]=Math.round(a[j]/g)
 }
 model.gain=pack(gain,'T');model.triangle=pack(p,'T');
 const t=restoreT(gain,p);let diff=0,power=0;
 for(let j=0;j<a.length;j++){diff+=(t[j]-a[j])**2;power+=a[j]**2}
 report.relativeLower=Math.sqrt(diff/power);assert(report.relativeLower<1e-4);
 // Static H illumination uses +e_phi(d), opposite to the radar TX convention.
 model.fixed=model.meta.direction.map(xyz=>degrees.map(n=>{
  const {mono,coeff}=solveLive(a,{xyz,bank:0,yaw:90},n,0);
  return {mono:Array.from(mono,x=>-x),coeff:pack(coeff.map(x=>-x),'static'),yaw:90}
 }));
 return t
}
function flights(t){
 const p=JSON.parse(read('../temp/showcase/passes.json'));
 assert.equal(p.routes.length,16);
 delete p.meridian; // Synthesised from the vector harmonics in both resolutions.
 assert.equal(p.source_sha256,proof.matrix);
 const moving=p.moving,relativePath=p.routes[moving.route];
 assert.equal(relativePath.params[4],0);
 if(viewer){
  // Only passive receivers change. Retain the checked incident field,
  // monostatic time series and extrema for every original flight.
  moving.velocity[0]=[24,0,0]; // 86.4 km/h east at the middle of the road bend
  moving.start[3][2]=relativePath.params[2]*1000;
  moving.rates=[-1,0,1.25,0,0].map(x=>x*Math.PI/180);
 }
 for(const r of p.routes){
  const distance=r.xyz.map(x=>Math.hypot(...x));
  assert.equal(r.time[distance.indexOf(Math.min(...distance))],0);
 }
 let worst=0,energy=0,delta=0;
 const precise=viewer?raw('matrix',Float64Array):null;
 const changes=[0,0,0,0,0];
 for(const n of [10,20,24,30,40]){
  const trace=bin(moving.traces[n]);assert.equal(trace.length,401*40);
  for(const j of viewer?relativePath.time.keys():[0,100,200,300,400]){
   const time=relativePath.time[j],P=livePose(relativePath,time);
   const xyz=stationPositions(moving,time);
   const offsets=xyz.map(p=>p.map((x,k)=>x-xyz[4][k]));
   if(viewer){
    for(const offset of offsets)assert(Math.hypot(...P.xyz.map((x,k)=>x-offset[k]))>1000);
    for(const pol of [0,1]){
     const {receivers}=solveLive(precise,P,n,pol,offsets);
     for(let r=0;r<5;r++)for(let k=0;k<4;k++){
      const idx=40*j+20*pol+4*r+k,value=receivers[r][k];
      assert(Number.isFinite(value));
      if(r===1||r===4)assert(Math.abs(trace[idx]-value)<1e-6);
      else{
       changes[r]=Math.max(changes[r],Math.abs(trace[idx]-value));
       trace[idx]=value;
      }
     }
    }
    if(j%100!==0)continue;
   }
   for(const pol of [0,1]){
    const out=solveLive(t,P,n,pol,offsets);
    for(let r=0;r<5;r++)for(let k=0;k<4;k++){
     const ref=trace[40*j+20*pol+4*r+k],diff=ref-out.receivers[r][k];
     if(r===4)assert.equal(out.receivers[r][k],out.mono[k]);
     energy+=ref*ref;delta+=diff*diff;worst=Math.max(worst,Math.abs(diff));
    }
   }
  }
  moving.traces[n]=pack(trace,'multi',40);
 }
 report.moving={relative:Math.sqrt(delta/energy),max:worst};
 if(viewer){
  assert.deepEqual(changes.map(x=>x>1e-5),[true,false,true,true,false]);
  report.moving.changes=changes;
  report.moving.rates=moving.rates;
  report.moving.velocity=moving.velocity;
  report.moving.height=moving.start.map(p=>p[2]);
 }
 assert(report.moving.relative<1e-4);
 for(const k of Object.keys(p.roll))p.roll[k]=pack(bin(p.roll[k]),'basis');
 let dp=0,base=0;const db=[],orders=[10,20,24,30,40];
 for(const [idx,r] of p.routes.entries()){
  delete r.weights;delete r.vectors;delete r.rank;delete r.mono;delete r.yaw;
  const signal=p.signals[idx];
  for(const key of ['angle','rx'])signal[key]=pack(bin(signal[key],Float64Array),'angle');
  for(const n of orders){
   const key='F'+n,data=bin(signal[key],Float64Array),b=new Float32Array(data.length*3/4);
   for(let j=0,k=0;j<data.length;j+=8,k+=6){
    for(let i=0;i<4;i++)b[k+i]=data[j+i];
    assert(Math.abs(data[j+2]-data[j+4])<1e-10&&Math.abs(data[j+3]-data[j+5])<1e-10);
    b[k+4]=data[j+6];b[k+5]=data[j+7]
   }
   signal[key]=pack(b,'signals',6);
   const v=p.multi.traces[idx];v[n]=pack(bin(v[n]),'multi',40);
   for(const at of [0,200,400]){
    const pol=(idx+at/200)%2;
    const c=solveLive(t,livePose(r,r.time[at]),n,pol).mono;
    const off=at*signal.stride*8+4*pol;
    for(let h=0;h<4;h+=2){
     const x=c[h],y=c[h+1],u=data[off+h],v=data[off+h+1];
     dp+=(x-u)**2+(y-v)**2;base+=u*u+v*v;
     db.push(Math.abs(10*Math.log10((x*x+y*y)/(u*u+v*v))))
    }
   }
  }
 }
 db.sort((x,y)=>x-y);
 report.flight={count:db.length,relative:Math.sqrt(dp/base),p95:db[Math.ceil(.95*db.length)-1],max:db.at(-1)};
 assert(report.flight.p95<.01&&report.flight.relative<1e-4);
 return p
}
function crop(arr,p){
 const sorted=arr.slice().sort((x,y)=>x-y);return sorted[Math.floor(p*(arr.length-1))]
}
function mesh(band,changed){
 const geom=raw(band+'ctrl'),n=geom.length/48;
 assert.equal(n,band===3?37332:30218);
 const lit=raw(band+'lit'),p=band===3?raw('3p'):new Float32Array(2*n).fill(1);
 assert.equal(lit.length,3*n);assert.equal(p.length,2*n);
 const sources=[],names=band===3?proof.mlfmm.steps:degrees,currentNames=names;
 const peaks={J:[],D:[],PO:[]};let fin=0,dist=100;
 for(let i=0;i<n;i++){
  const d=(geom[48*i]+4.25)**2+geom[48*i+1]**2+(geom[48*i+2]-2.12)**2;
  if(d<dist){dist=d;fin=i+1}
 }
 for(let i=1;i<=(band===3?6:3);i++){
  const ix=(i-1)%3;
  const s={lit:pack(lit.slice(ix*n,(ix+1)*n),'maps'),J:[],D:[],atlas:[]};
  for(let j=1;j<=currentNames.length;j++){
   const k=band+'_'+i+'_'+j;
   for(const key of ['J','D','PO']){
    if(key==='D'&&j===1||key==='PO'&&(band!==3||j!==currentNames.length))continue;
    const x=raw(k+key);assert.equal(x.length,n);
    peaks[key].push(crop(x,.995));
    const a=pack(x,'maps');if(key==='PO')s.PO=a;else s[key].push(a)
   }
   if(j===1)continue;
   const node=raw(k+'detail');assert.equal(node.length,n*100);
   // Ten Gauss sites per axis. The byte is an interpolated display value, not analysis data.
   const pixels=Uint8Array.from(node,x=>Math.min(255,Math.max(0,Math.round((Math.log10(Math.max(1e-6,x))+6)*255/9))));
   s.atlas.push(pack(pixels,'detail'))
  }
  sources.push(s)
 }
 const ranges=Object.fromEntries(Object.entries(peaks).filter(([,v])=>v.length)
    .map(([k,v])=>[k,10**(Math.ceil(2*Math.log10(Math.max(...v)))/2)]));
 console.log('mesh',band,fin,geom.slice(48*(fin-1),48*(fin-1)+3),ranges);
 return {ctrl:pack(geom,'mesh',3),changed:pack(changed,'maps'),orders:pack(p,'maps'),sources,names,currentNames,fin:[fin],ranges,
         title:band===3?'3 GHz · MLFMM':'200 MHz · MoM / T-Matrix'}
}
function fields(tx){
 const stages=proof.mlfmm.steps;
 const m=258482,all=stages.map((_,i)=>raw('field'+tx+'_'+(i+1),Float64Array));
 const axial=Array.from(raw('back'+tx,Float64Array));assert.equal(axial.length,stages.length*12);
 let err=0,energy=0,peak=0,corrected=0,maxDb=0,maxPhase=0;
 const source=[];
 for(let i=0;i<3;i++){
  const rows=[],replay=new Float64Array(4*m);
  // Store signed real and imaginary parts per angular point, including both poles.
  // Normalise each delta by its own small block, not by the full pattern peak.
  for(let j=0;j<stages.length;j++){
   const prev=j?all[j-1]:null,n=m*4,g=new Float32Array(Math.ceil(n/64)),v=new Int16Array(n);
   let k=0;
   for(let h=0;h<2;h++)for(let p=0;p<m;p++){
    const a=m*(2*i+h)+p;
    for(const z of [a,a+6*m]){
     const x=all[j][z]-(j?prev[z]:0);
     g[k>>6]=Math.max(g[k>>6],Math.abs(x)/32767);k++
    }
   }
   k=0;
   for(let h=0;h<2;h++)for(let p=0;p<m;p++){
    const a=m*(2*i+h)+p;
    for(const z of [a,a+6*m]){
     const x=all[j][z]-(j?prev[z]:0),scale=g[k>>6];
     v[k]=scale?Math.round(x/scale):0;
     const delta=Math.abs(v[k]*scale-x);
     err+=delta**2;energy+=x*x;peak=Math.max(peak,delta);k++
    }
   }
   // Preserve the component nulls too. A large neighbour in the same block
   // must not dominate a small H or V value, or a later difference.
   const fixes=[];
   for(let h=0;h<2;h++)for(let p=0;p<m;p++){
    const a=m*(2*i+h)+p,k=2*(m*h+p),x=all[j][a],y=all[j][a+6*m];
    const step=g[k>>6];
    let u=replay[k]+v[k]*step,w=replay[k+1]+v[k+1]*step;
    if(Math.hypot(u-x,w-y)>0.00025*Math.hypot(x,y)){
     corrected++;
     // Store a sparse replacement in binary32, even when the previous
     // approximation would have filled in the null.
     u=Math.fround(x);w=Math.fround(y);
     fixes.push(k,u,w);
    }
    replay[k]=u;replay[k+1]=w;
    maxDb=Math.max(maxDb,Math.abs(20*Math.log10(Math.hypot(u,w)/Math.hypot(x,y))));
    maxPhase=Math.max(maxPhase,Math.abs(Math.atan2(u*y-w*x,u*x+w*y))*180/Math.PI)
   }
   rows.push({gain:pack(g,'fields'),data:pack(v,'fields'),
              fixes:fixes.length?pack(Float32Array.from(fixes),'nulls',3):[]});
  }
  source.push(rows)
 }
 assert(maxDb<.0022&&maxPhase<.015);
 report.grid[tx]={relativeBefore:Math.sqrt(err/energy),peakBefore:peak,corrected,maxDb,maxPhase};
 return {source,axial}
}
const model={e0:1,meta:JSON.parse(read('../temp/showcase/source.json'))};
const t=matrix(model);model.passes=flights(t);
model.sweepKey=createHash('sha256').update(t).update(JSON.stringify(model.passes.routes)).digest('hex');
if(viewer){
 const patches=[200,3].map(id=>{
  const b=fs.readFileSync(path.join(tmp,id+'ctrl.raw'));
  return Array.from({length:b.length/192},(_,k)=>b.toString('hex',k*192,(k+1)*192))
 });
 model.cases=patches.map((p,i)=>{
  const other=new Set(patches[1-i]);
  return mesh(i?3:200,Uint8Array.from(p,key=>Number(!other.has(key))))
 });
 report.grid={};model.grid=[fields(1),fields(2)];
}else model.cases=[mesh(200,new Uint8Array(30218))];
model.release=proof;
for(const [file,stamp] of Object.entries(model.release.inputs)){
 const digest=createHash('sha256').update(fs.readFileSync(path.resolve(root,file))).digest('hex');
 assert.equal(digest,stamp,'Data changed: '+file)
}
assert.equal(model.release.model,'EMForm');
console.log(sizes,report);
const bundle={model,blocks};
const prefix=viewer?'viewer-':study?'study-':'';
fs.writeFileSync(path.join(tmp,prefix+'packet.json'),JSON.stringify(bundle));
const size=fs.statSync(path.join(tmp,prefix+'packet.json')).size;
console.log('bytes',size);
fs.writeFileSync(path.join(tmp,prefix+'audit.json'),JSON.stringify({size,sizes,...report},null,2));
