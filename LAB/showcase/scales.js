// Solid-angle weights include polar caps. One row has 720 azimuth samples.
const ringWeight=Float64Array.from({length:361},(_,t)=>
 (Math.cos(Math.max(0,t-.5)*Math.PI/360)-Math.cos(Math.min(360,t+.5)*Math.PI/360))/1440);
function weightedLimit(x,weights){
 // Weighted selection: partition by magnitude, keeping the solid angle with each sample.
 const ix=new Uint32Array(x.length);
 let count=0,target=0;
 for(let i=0;i<x.length;i++)if(Number.isFinite(x[i])){
  ix[count++]=i;target+=weights[(i/720)|0]
 }
 if(!count)return 1;
 target*=.95;
 let l=0,r=count;
 while(r-l>1){
  const pivot=Math.abs(x[ix[(l+r)>>>1]]);
  let a=l,b=r,w=0,equal=0;
  for(let i=l;i<b;){
   const j=ix[i],value=Math.abs(x[j]);
   if(value<pivot){
    w+=weights[(j/720)|0];ix[i++]=ix[a];ix[a++]=j
   }else if(value>pivot){
    ix[i]=ix[--b];ix[b]=j
   }else{equal+=weights[(j/720)|0];i++}
  }
  if(target<=w)r=a;
  else if(target<=w+equal)return Math.max(.00001,pivot);
  else{target-=w+equal;l=b}
 }
 return Math.max(.00001,Math.abs(x[ix[l]]))
}
function bounds(arrays){
 let lo=Infinity,hi=-Infinity;
 for(const a of arrays)for(let k=0;k<a.length;k++){
  const x=a[k];if(!Number.isFinite(x))continue;
  if(x<lo)lo=x;if(x>hi)hi=x
 }
 if(!Number.isFinite(lo))return [-1,1];
 return lo===hi?[lo-1,hi+1]:[lo,hi]
}
function differenceBounds(channels,p95){
 const comparisons=channels.flat();
 if(p95){
  const limit=Math.max(...comparisons.map(row=>row.limit??=weightedLimit(row.values,ringWeight)));
  return [-limit,limit]
 }
 const ranges=comparisons.map(row=>row.range??=bounds([row.values]));
 return [Math.min(0,...ranges.map(v=>v[0])),Math.max(0,...ranges.map(v=>v[1]))]
}
if(typeof module!=='undefined')module.exports={bounds,weightedLimit,ringWeight,differenceBounds};
