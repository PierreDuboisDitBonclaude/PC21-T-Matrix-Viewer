// Trapezoidal integration of sampled moments, not of phase angles.
// The left boundary may cut one time cell. Only samples through i are used.
function rollingCorrelation(t,signals,seconds,rx=null){
 const [p,q,re,im]=signals,m=t.length,N=15;
 if(!(seconds>0)||m<2||signals.length!==4||signals.some(a=>a.length!==m))throw Error('Fenstereingabe');
 const moments=Array.from({length:N},()=>new Float64Array(m));
 const sum=moments.map(()=>new Float64Array(m));
 const arrays=Array.from({length:9},()=>new Float64Array(m).fill(NaN));
 const [rho,real,db,bias,cosine,rms,field,sd40,sd360]=arrays,count=new Uint32Array(m);
 const clip=x=>Math.min(1,Math.max(-1,x));
 const vals=new Float64Array(N);
 let left=0;
 for(let i=0;i<m;i++){
  const dt=i?t[i]-t[i-1]:0;
  if(i&&!(dt>0))throw Error('Zeit ist nicht streng steigend');
  const a=10*Math.log10(Math.max(1e-300,p[i])),b=10*Math.log10(Math.max(1e-300,q[i]));
  const w=rx?rx[i]:1;
  const row=[p[i],q[i],re[i],im[i],a,b,a*a,b*b,a*b,1,
   p[i]*p[i],q[i]*q[i],p[i]*q[i],(a-b)**2,Math.max(0,p[i]+q[i]-2*re[i])];
  for(let k=0;k<N;k++){
   moments[k][i]=row[k]*w;
   if(i)sum[k][i]=sum[k][i-1]+dt*.5*(moments[k][i]+moments[k][i-1])
  }
  const start=t[i]-seconds,eps=1e-10;
  while(left<i&&t[left]<start-eps)left++;
  count[i]=i-left+1;
  if(start<t[0]-eps||count[i]<5)continue;
  const dt0=Math.max(0,t[left]-start),fraction=left?dt0/(t[left]-t[left-1]):0;
  for(let k=0;k<N;k++){
   const v=moments[k],extra=left?dt0*(v[left]+.5*fraction*(v[left-1]-v[left])):0;
   let area=sum[k][i]-sum[k][left];
   // Squared powers can span far more decades than a floating-point prefix sum.
   if(k>=10&&area<1e-6*sum[k][i]){
    area=0;
    for(let j=left+1;j<=i;j++)area+=.5*(t[j]-t[j-1])*(v[j]+v[j-1])
   }
   vals[k]=area+extra
  }
  const den=Math.sqrt(vals[0]*vals[1]);
  if(den>0){
   rho[i]=clip(Math.hypot(vals[2],vals[3])/den);real[i]=clip(vals[2]/den);
   if(rho[i]>1e-12)bias[i]=Math.atan2(vals[3],vals[2])*180/Math.PI
  }
  const W=vals[9],sx=vals[6]-vals[4]**2/W,sy=vals[7]-vals[5]**2/W;
  if(vals[10]>0&&vals[11]>0)cosine[i]=clip(vals[12]/Math.sqrt(vals[10]*vals[11]));
  rms[i]=Math.sqrt(vals[13]/W);
  if(vals[1]>0)field[i]=100*Math.sqrt(vals[14]/vals[1]);
  sd40[i]=Math.sqrt(Math.max(0,sx/W));sd360[i]=Math.sqrt(Math.max(0,sy/W));
  if(sx>1e-10*W&&sy>1e-10*W)db[i]=clip((vals[8]-vals[4]*vals[5]/W)/Math.sqrt(sx*sy))
 }
 return {rho,real,db,bias,count,cosine,rms,field,sd40,sd360}
}
// Straight fly-by with fixed attitude: arc on the observing great circle, not delta azimuth.
function sweptAngle(t,R,v,seconds){
 const degrees=s=>Math.atan(v*s/R)*180/Math.PI;
 return t.map(s=>s-seconds<t[0]-1e-10?NaN:degrees(s)-degrees(s-seconds))
}

// Weighted Pearson of dB40(s) and dB360(s+tau). Merge the two nonuniform
// timelines, so a shift never skips sharp features in the more densely sampled trace.
function lagCorrelation(t,signals,seconds,rx,rolling,limit,half=40){
 if(!(limit>0&&Number.isFinite(limit)&&Number.isInteger(half)&&half>0))throw Error('Versatzraster');
 const n=t.length,step=limit/half,eps=1e-10;
 const levels=ar=>ar.map(p=>10*Math.log10(Math.max(1e-300,p)));
 const a=levels(signals[0]),b=levels(signals[1]);
 const rows=Array.from({length:2*half+1},()=>new Float64Array(n).fill(NaN));
 const peak=new Float64Array(n).fill(NaN),best=peak.slice(),edge=new Uint8Array(n),support=new Uint16Array(n);
 const times=new Float64Array(2*n),m=new Float64Array(12*n),sums=new Float64Array(12*n);
 const vals=new Float64Array(6);
 const interp=(v,k,u)=>v[k]+(v[k-1]-v[k])*(t[k]-u)/(t[k]-t[k-1]);
 for(let row=0;row<rows.length;row++){
  if(row===half){rows[row].set(rolling.db);continue}
  const tau=(row-half)*step,out=rows[row];
  let i=0,j=0,size=0,left=0,lo=0,hi=0;
  while(i<n&&j<n){
   const x=t[i],y=t[j]-tau,u=Math.min(x,y),ix=x<=y,iy=y<=x;
   // No extrapolation beyond either recorded series.
   if((ix||i>0)&&(iy||j>0)){
    const A=ix?a[i]:interp(a,i,u),B=iy?b[j]:interp(b,j,u+tau);
    const w=rx?(ix?rx[i]:interp(rx,i,u)):1;
    times[size]=u;
    const k=6*size,dt=size ? .5*(u-times[size-1]) : 0;
    m[k]=w;m[k+1]=w*A;m[k+2]=w*B;m[k+3]=w*A*A;m[k+4]=w*B*B;m[k+5]=w*A*B;
    for(let d=k;d<k+6;d++)sums[d]=size?sums[d-6]+dt*(m[d]+m[d-6]):0;
    size++;
    const beg=u-seconds;
    if(ix&&rolling.count[i]>=5&&beg>=times[0]-eps){
     // Only original samples count towards the minimum, not interpolated knots.
     while(lo<n&&t[lo]<beg+tau-eps)lo++;
     while(hi<n&&t[hi]<=u+tau+eps)hi++;
     while(left<size-1&&times[left]<beg-eps)left++;
     if(hi-lo>=5){
      const gap=Math.max(0,times[left]-beg),frac=left?gap/(times[left]-times[left-1]):0;
      for(let d=0;d<6;d++){
       const h=left*6+d;
       const extra=left?gap*(m[h]+.5*frac*(m[h-6]-m[h])):0;
       vals[d]=sums[k+d]-sums[h]+extra
      }
      const [W,X,Y,XX,YY,XY]=vals,sx=XX-X*X/W,sy=YY-Y*Y/W;
      if(sx>1e-10*W&&sy>1e-10*W)out[i]=Math.max(-1,Math.min(1,(XY-X*Y/W)/Math.sqrt(sx*sy)))
     }
    }
   }
   if(ix)i++;
   if(iy)j++
  }
 }
 for(let i=0;i<n;i++){
  let k=-1;
  for(let j=0;j<rows.length;j++){
   const r=rows[j][i];
   if(!Number.isFinite(r))continue;
   support[i]++;
   if(k<0||r>peak[i]+1e-10||(Math.abs(r-peak[i])<=1e-10&&Math.abs(j-half)<Math.abs(k-half))){
    peak[i]=r;k=j
   }
  }
  if(support[i]<2){peak[i]=NaN;continue}
  best[i]=(k-half)*step;
  if(!Number.isFinite(rows[k-1]?.[i])||!Number.isFinite(rows[k+1]?.[i]))edge[i]=1
 }
 return {rows,step,limit,peak,best,edge,support}
}
function tracking(t,R,v){
 return t.map(x=>{
  const delta=Math.atan(v*x/R)-Math.atan(v*(Math.floor(x*10)/10)/R);
  return Math.exp(-4*Math.log(2)*(delta*180/Math.PI/3)**2)/(1+(v*x/R)**2)
 })
}
function durations(t){
 return t.map((x,j)=>.5*((t[j+1]??x)-(t[j-1]??x)))
}
function curveSummary(values,weights){
 const list=[];let total=0,time=0;
 for(let i=0;i<values.length;i++){
  total+=weights[i];
  if(Number.isFinite(values[i])){time+=weights[i];list.push(i)}
 }
 list.sort((a,b)=>values[a]-values[b]);
 const quantile=q=>{let s=0;for(const i of list){s+=weights[i];if(s>=q*time)return values[i]}return NaN};
 return {coverage:time/total,low:quantile(.05),median:quantile(.5),min:values[list[0]]??NaN}
}
// dB is a ratio already. The floor only regularizes comparisons; it is not a measured noise limit.
function levelAudit(a,b,floor,weight){
 const weak=new Uint8Array(a.length),relative=new Float64Array(a.length);
 let loss=0,all=0,diff=0,small=0,big=0,both=0,ref=0;
 const threshold=10**(floor/10);
 for(let i=0;i<a.length;i++){
  const w=weight(i),p=10**(a[i]*.1),q=10**(b[i]*.1),d=p-q;
  relative[i]=100*d/Math.max(q,threshold);
  const low=Math.max(a[i],b[i])<=floor,large=Math.abs(a[i]-b[i])>1;
  weak[i]=low?1:0;all+=w;ref+=w*q;diff+=w*Math.abs(d);
  if(low){small+=w;loss+=w*Math.abs(d)}
  if(large){big+=w;if(low)both+=w}
 }
 return {weak,relative,share:small/all,contribution:diff?loss/diff:0,largeWeak:big?both/big:NaN,l1:diff/ref}
}
if(typeof module!=='undefined')module.exports={rollingCorrelation,lagCorrelation,sweptAngle,tracking,durations,curveSummary,levelAudit};
