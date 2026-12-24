// RCS at a new time from the actual reciprocal T, not from a stored trace.
// ENU metres. The initial velocity is the tangent at t=0. Integrate its
// rotation rather than rotating the displacement (which doubles the turn).
function stationPositions(motion,t){
 return motion.start.map(([x,y,z],i)=>{
  const [u,v,w]=motion.velocity[i],half=(motion.rates?.[i]||0)*t/2;
  const k=half?t*Math.sin(half)/half:t,c=Math.cos(half),s=Math.sin(half);
  return [x+k*(u*c-v*s),y+k*(u*s+v*c),z+t*w]
 })
}
function livePose(path,time){
 const [course,offset,height,speed,bank]=path.params;
 const a=course*Math.PI/180,v=speed/3.6;
 const angle=time*9.80665*Math.tan(bank*Math.PI/180)/v;
 const chord=v*time*(angle?Math.sin(angle/2)/(angle/2):1);
 return {time,yaw:(course+angle*180/Math.PI+360)%360,bank,
  xyz:[offset*1000*Math.cos(a)+chord*Math.sin(a+angle/2),
      -offset*1000*Math.sin(a)+chord*Math.cos(a+angle/2),height*1000]}
}
function liveTransform(P,n){
 const a=P.yaw*Math.PI/180,b=P.bank*Math.PI/180;
 const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
 const local=(x,y,z)=>[x*sa+y*ca,(-x*ca+y*sa)*cb+z*sb,(x*ca-y*sa)*sb+z*cb];
 const length=Math.hypot(...P.xyz),[x,y,z]=P.xyz.map(v=>v/length),r=Math.hypot(x,y);
 const [X,Y,Z]=local(x,y,z),st=Math.hypot(X,Y),ct=Z,phi=Math.atan2(Y,X);
 const [cp,sp]=[Math.cos(phi),Math.sin(phi)];
 function transverse([u,v,w]){
  return [(u*cp+v*sp)*ct-w*st,-u*sp+v*cp]
 }
 const basis=[transverse(local(y/r,-x/r,0)),transverse(local(-z*x/r,-z*y/r,r))];
 const inputs=basis.map(()=>new Float64Array(4*n*(n+2)));
 // Analytic derivatives of the normalized harmonics. No division at the poles.
 let y0=1/Math.sqrt(4*Math.PI),d0=0,m0=0;
 for(let m=0;m<=n;m++){
  const c=Math.cos(m*phi),s=Math.sin(m*phi),sign=m%2?-1:1;
  if(m){
   const h=-Math.sqrt((2*m+1)/(2*m));
   d0=h*(ct*y0+st*d0);m0=m*h*y0;y0=h*st*y0
  }
  let y1=y0,d1=d0,m1=m0,y2=0,d2=0,m2=0;
  for(let l=m;l<=n;l++){
   if(l>m){
    const den=l*l-m*m,aa=Math.sqrt((4*l*l-1)/den);
    const bb=Math.sqrt((2*l+1)*((l-1)*(l-1)-m*m)/((2*l-3)*den));
    const yn=aa*ct*y1-bb*y2,dn=aa*(ct*d1-st*y1)-bb*d2,mn=aa*ct*m1-bb*m2;
    y2=y1;d2=d1;m2=m1;y1=yn;d1=dn;m1=mn
   }
   if(!l)continue;
   const scale=1/Math.sqrt(l*(l+1)),D=d1*scale,M=m1*scale;
   const pos=4*(l*(l+1)-1+m),neg=pos-8*m;
   for(let j=0;j<2;j++){
    const [u,v]=basis[j],A=inputs[j];
    A[pos]=u*D*c-v*M*s;A[pos+1]=u*D*s+v*M*c;
    A[pos+2]=v*D*c+u*M*s;A[pos+3]=v*D*s-u*M*c;
    if(m){
     A[neg]=sign*A[pos];A[neg+1]=-sign*A[pos+1];
     A[neg+2]=sign*A[pos+2];A[neg+3]=-sign*A[pos+3]
    }
   }
  }
 }
 return inputs
}
function responseLive(matrix,a){
 const c=new Float64Array(a.length);
 // Lower triangle of B = D (4 pi i/k) T J. Symmetric, not Hermitian.
 let idx=0;
 for(let i=0;i<a.length;i+=2){
  const u=a[i],v=a[i+1];
  let x=0,y=0;
  for(let j=0;j<i;j+=2){
   const r=matrix[idx++],s=matrix[idx++];
   x+=r*a[j]-s*a[j+1];y+=r*a[j+1]+s*a[j];
   c[j]+=r*u-s*v;c[j+1]+=r*v+s*u
  }
  const r=matrix[idx++],s=matrix[idx++];
  c[i]=x+r*u-s*v;c[i+1]=y+r*v+s*u
 }
 return c
}
function receiveLive(c,inputs){
 const mono=new Float64Array(4);
 for(let k=0;k<2;k++){
  const b=inputs[k];
  let u=0,v=0;
  for(let j=0;j<c.length;j+=2){
   u+=b[j]*c[j]-b[j+1]*c[j+1];v+=b[j]*c[j+1]+b[j+1]*c[j]
  }
  mono[2*k]=u;mono[2*k+1]=v
 }
 return mono
}
function solveLive(matrix,P,n,pol,stations=null){
 const inputs=liveTransform(P,n),c=responseLive(matrix,inputs[pol]);
 const mono=receiveLive(c,inputs);
 const receivers=stations?.map(r=>receiveLive(c,liveTransform({...P,xyz:P.xyz.map((x,k)=>x-r[k])},n)));
 const coeff=new Float64Array(4*1680);
 for(let l=1;l<=n;l++){
  const s=l%2?1:-1;
  for(let j=l*l-1;j<l*(l+2);j++){
   coeff[2*j]=s*c[4*j];coeff[2*j+1]=s*c[4*j+1];
   coeff[2*(1680+j)]=-s*c[4*j+2];coeff[2*(1680+j)+1]=-s*c[4*j+3]
  }
 }
 return {mono,coeff,yaw:P.yaw,receivers}
}
function loadLiveT(){
 return new Promise((resolve,reject)=>{
  const matrix=new Float64Array(3360*3361),bytes=new Uint8Array(matrix.buffer);
  let offset=0;
  window.pc21LiveChunk=s=>{
   const chunk=atob(s);
   for(let j=0;j<chunk.length;j++)bytes[offset++]=chunk.charCodeAt(j)
  };
  const script=document.createElement('script');
  script.onload=script.onerror=()=>{
   delete window.pc21LiveChunk;script.remove();
   if(offset===bytes.length)resolve(matrix);else reject(Error('PC21_T_Live.js fehlt oder ist unvollständig.'))
  };
  script.src='PC21_T_Live.js';document.head.append(script)
 })
}
if(typeof module!=='undefined')module.exports={livePose,liveTransform,responseLive,receiveLive,solveLive,stationPositions};
