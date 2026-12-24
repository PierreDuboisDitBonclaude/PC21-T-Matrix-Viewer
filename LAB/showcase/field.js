// Complex vector-spherical-wave synthesis. Both maps use the same physical H/V.
function passField(packet,res=1){
 const width=360*res,rows=width/2+1;
 const N=packet.order,K=N*(N+2),rad=Math.PI/180;
 if(N!==40)throw Error('Das 81-Moden-Raster benötigt N = 40.');
 const meridian=new Float64Array(rows*2*K),degree=[],modes=new Int16Array(K);
 for(let n=1;n<=N;n++){
  degree.push([n*n-1,2*n+1]);
  for(let m=-n;m<=n;m++)modes[n*(n+1)-1+m]=m;
 }
 // The H and V launch vectors in pass_live use -e_phi and -e_theta on this meridian.
 for(let t=0;t<rows;t++){
  const q=t*rad/res,xyz=[Math.max(1e-14,Math.sin(q)),0,Math.cos(q)];
  const [h,v]=liveTransform({xyz,yaw:90,bank:0},N);
  for(let i=0;i<K;i++){
   meridian[2*t*K+i]=-v[4*i];meridian[(2*t+1)*K+i]=-h[4*i+1]
  }
 }
 function spectrum(path,body,direct){
  const a=direct.coeff.slice();
  if(body)return a;
  const roll=packet.roll[path.params[4]];
  function turn(x,angle){
   for(let j=0;j<K;j++){
    const t=-modes[j]*angle,c=Math.cos(t),s=Math.sin(t);
    for(let k=2*j;k<x.length;k+=2*K){
     const u=x[k],v=x[k+1];x[k]=u*c-v*s;x[k+1]=u*s+v*c;
    }
   }
  }
  turn(a,Math.PI/2);
  const b=roll?new Float64Array(a.length):a;
  if(roll){
   let p=0;
   for(const [start,count] of degree){
    for(let j=start;j<start+count;j++){
     for(let k=start;k<start+count;k++){
      const d=roll[p++];

       b[2*k]+=d*a[2*j];b[2*k+1]+=d*a[2*j+1];
       b[2*(k+K)]+=d*a[2*(j+K)];b[2*(k+K)+1]+=d*a[2*(j+K)+1];

     }
    }
   }
  }
  turn(b,-direct.yaw*rad);
  return b;
 }
 // m=r+9s, -4 <= r,s <= 4. The inner Fourier sum repeats every 40 degrees.
 function twiddles(length){
  const table=new Float64Array(length*18);
  for(let i=0;i<length*9;i++){
   const a=2*Math.PI*Math.floor(i/9)*(i%9-4)/length;
   table[2*i]=Math.cos(a);table[2*i+1]=Math.sin(a);
  }
  return table;
 }
 const inner=twiddles(width/9),outer=twiddles(width);
 function sum9(a,p,stride,b,q,trig,j){
  let x=0,y=0,z=0,w=0;
  for(let k=0;k<9;k++,p+=stride){
   const c=trig[j++],s=trig[j++];
   x+=a[p]*c-a[p+1]*s;y+=a[p]*s+a[p+1]*c;
   z+=a[p+2]*c-a[p+3]*s;w+=a[p+2]*s+a[p+3]*c;
  }
  b[q]=x;b[q+1]=y;b[q+2]=z;b[q+3]=w;
 }
 const fourier=new Float64Array(81*4),temp=new Float64Array(width*4);
 const field=new Float64Array(rows*width*4);
 function evaluate(path,body,direct){
  const a=spectrum(path,body,direct);
  const bank=body?rad*path.params[4]:0,sb=Math.sin(bank),cb=Math.cos(bank);
  for(let t=0;t<rows;t++){
   fourier.fill(0);
   for(let k=0;k<K;k++){
    const q=(modes[k]+40)*4,d=meridian[2*t*K+k],v=meridian[(2*t+1)*K+k];
    const x=a[2*k],y=a[2*k+1],z=a[2*(K+k)],w=a[2*(K+k)+1];
    // e_theta = D Psi - i M Phi; e_phi = i M Psi + D Phi.
    fourier[q]+=d*x+v*w;fourier[q+1]+=d*y-v*z;
    fourier[q+2]+=d*z-v*y;fourier[q+3]+=d*w+v*x;
   }
   for(let p=0;p<width/9;p++)for(let r=0;r<9;r++)
    sum9(fourier,4*r,36,temp,36*p+4*r,inner,p*18);
   const ct=Math.cos(t*rad/res),st=Math.sin(t*rad/res);
   for(let p=0;p<width;p++){
    const q=(t*width+p)*4;
    sum9(temp,36*(p%(width/9)),4,field,q,outer,p*18);
    // H = vertical x s, V = s x H; in the body vertical=(0,sin b,cos b).
    // At a pole use the tangent of that meridian instead of dividing by zero.
    let u=0,v=1;
    if(bank){
     const x=sb*Math.cos(p*rad/res),y=cb*st-sb*ct*Math.sin(p*rad/res);
     const z=Math.hypot(x,y);
     if(z>1e-12){u=x/z;v=y/z}
    }
    const x=field[q],y=field[q+1],z=field[q+2],w=field[q+3];
    field[q]=u*x+v*z;field[q+1]=u*y+v*w;
    field[q+2]=-v*x+u*z;field[q+3]=-v*y+u*w;
   }
  }
  return field;
 }
 // Radar looks toward the target: s=-look, phi=270-azimuth, theta=90+elevation.
 function offset(body,x,y){
  const t=body?y:90+y,p=body?x:270-x;
  return 4*(width*t*res+((p%360)+360)%360*res);
 }
 return {evaluate,offset};
}
if(typeof module!=='undefined')module.exports=passField;
