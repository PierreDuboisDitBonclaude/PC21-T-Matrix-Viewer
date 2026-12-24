// Positions in km. Only the platform symbols are enlarged.
function makeFlightScene(sites,colors){
 // Present the complete small WebGL image with its labels in the same frame.
 // Firefox's first file:// capture may precede the WebGL compositor.
 const canvas=$('pose3d'),display=canvas.getContext('2d');
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,220);
 const vec=(x,y,z)=>new T.Vector3(x,y,z),z=vec(0,0,1);
 const meshes=new T.Group(),plane=new T.Group(),center=vec(0,0,0);
 const light=new T.HemisphereLight(0xfffcf2,0xaec5d5,1.9);light.position.copy(z);
 const sun=new T.DirectionalLight(0xfff8ed,2.2);sun.position.set(6,-4,9);
 scene.add(meshes,plane,sun,light);
 // Use the same control points as the aircraft tab.
 const xyz=D.cases[0].ctrl,tri=new Uint32Array(xyz.length/48*54),rgb=new Float32Array(xyz.length);
 const red=new T.Color('#b73822'),metal=new T.Color('#7693a5'),glass=new T.Color('#15384b');
 let j=0;
 for(let a=0;a<xyz.length/3;a+=16){
  for(let y=0;y<3;y++)for(let x=0;x<3;x++){
   const k=a+y*4+x;tri.set([k,k+1,k+4,k+1,k+5,k+4],j);j+=6;
  }
 }
 for(let a=0;a<xyz.length;a+=3){
  const u=xyz[a],v=Math.abs(xyz[a+1]),h=xyz[a+2];
  const col=v>3.74||u>4.6||(u<-3.2&&h>2.42)?red:h>1.82&&u>-2.25&&u<1.6?glass:metal;
  col.toArray(rgb,a);
 }
 const shell=new T.BufferGeometry();
 shell.setAttribute('position',new T.BufferAttribute(xyz,3));shell.setAttribute('color',new T.BufferAttribute(rgb,3));
 shell.setIndex(new T.BufferAttribute(tri,1));shell.computeVertexNormals();
 const model=new T.Mesh(shell,new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.52,side:T.DoubleSide}));
 model.position.z=-1.24;plane.add(model);
 const beacon=new T.Mesh(new T.SphereGeometry(1,20,16),new T.MeshBasicMaterial({color:0xb35017}));
 scene.add(beacon);
 function segment(points,color,dashed=false,parent=meshes){
  const material=dashed?new T.LineDashedMaterial({color,dashSize:.28,gapSize:.2}):new T.LineBasicMaterial({color});
  const line=new T.Line(new T.BufferGeometry().setFromPoints(points),material);
  if(dashed)line.computeLineDistances();
  parent.add(line);return line
 }
 const beam=segment([vec(),vec()],0xb04c16,false,scene);
 function altitude(color){
  const line=segment([vec(),vec()],color,true,scene);
  line.frustumCulled=false;
  const foot=new T.Mesh(new T.RingGeometry(2.2,3.8,24),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  scene.add(foot);
  return {line,foot}
 }
 function projectHeight(guide,p,visible,showFoot){
  const {line,foot}=guide;
  line.visible=visible;foot.visible=visible&&showFoot;
  if(!visible)return;
  foot.position.set(p.x,p.y,0);
  const {position,lineDistance}=line.geometry.attributes;
  position.setXYZ(0,p.x,p.y,0);position.setXYZ(1,p.x,p.y,p.z);
  lineDistance.setX(1,p.z);lineDistance.needsUpdate=position.needsUpdate=true
 }
 const height=altitude(0x516573);
 // Schematic mobile platforms, with local x pointing forward.
 function platform(j,color){
  const obj=new T.Group();
  const mat=new T.MeshStandardMaterial({color,roughness:.65});
  const dark=new T.MeshStandardMaterial({color:0x273b47});
  function partAt(geometry,x,y,z,m=mat){
   const part=new T.Mesh(geometry,m);
   part.position.set(x,y,z);obj.add(part);return part
  }
  const block=(x,y,z,l,w,h,m)=>partAt(new T.BoxGeometry(l,w,h),x,y,z,m);
  const hub=new T.MeshStandardMaterial({color:0xcddee2,roughness:.5});
  if(j===2||j===3){
   const wide=j===2;
   function wing(x,z,span,chord,sweep){
    const shape=new T.Shape();
    shape.moveTo(0,0);
    for(const s of [-1,1]){
     shape.lineTo(-sweep,s*span);shape.lineTo(-sweep-chord*.37,s*span);
     shape.lineTo(s<0?-chord:0,0)
    }
    partAt(new T.ExtrudeGeometry(shape,{depth:.65,bevelEnabled:false}),x,0,z)
   }
   const shell=new T.SphereGeometry(1,24,12);
   partAt(shell,0,0,0).scale.set(11,wide?1.8:1.3,wide?1.9:1.25);
   partAt(shell,7,0,wide?1.08:.7,dark).scale.set(2.25,1.04,.7);
   wing(3,-.25,wide?12:14,wide?5:3.2,wide?4.8:1.4);
   wing(-7,.4,4.5,2.4,2);
   block(-9,0,2,2.4,.62,3.5).rotation.y=-.4;
   if(j===2){
    block(-2,0,2,1.4,1.4,3,dark);
    partAt(shell,-2,0,3.7,dark).scale.set(4.35,4.35,.86);
    block(-2,0,4.5,.9,4.5,.15,hub);
    for(const y of [-5,5])partAt(shell,1,y,-1.1,mat).scale.set(2.35,.92,.92)
   }else{
    for(const y of [-6,6])partAt(shell,1,y,0,dark).scale.set(3.2,.9,1)
   }
  }else{
   block(0,0,1.9,15,6.6,1.5,dark);
   block(-2.6,0,4.55,9.7,7,4.5);
   block(5,0,3.3,4.6,6.8,2.2);
   block(5,0,5,4.5,6.7,1.8,dark);
   block(5,0,6.2,4.8,7,.7);
   for(const side of [-1,1]){
    block(7.4,side*2.35,3.2,.3,1.28,.75,hub);
    for(const x of [-5,-1.5,5]){
     partAt(new T.CylinderGeometry(1.48,1.48,1.4,16),x,side*3.35,1.5,dark);
     partAt(new T.CylinderGeometry(.76,.76,.2,12),x,side*4.06,1.5,hub);
    }
   }
   block(-2,0,8,1,1,3,dark);
   block(-2,0,10,1.05,9,3.8).rotation.y=-.3;
   block(-1.45,0,10,.18,8.1,3,hub).rotation.y=-.3;
  }
  obj.visible=false;scene.add(obj);return obj
 }
 const truck=platform(4,colors[4]);
 const receivers=sites.map((site,j)=>{
  const pos=vec(...site).multiplyScalar(.001);
  const link=segment([pos,pos],colors[j],false,scene);link.frustumCulled=false;
  const symbol=new T.Mesh(beacon.geometry,new T.MeshBasicMaterial({color:colors[j]}));
  symbol.position.copy(pos);scene.add(symbol);
  const label=document.createElement('span');label.id='site'+j;label.textContent='E'+(j+1);
  label.style.color=colors[j];$('poseFrame').append(label);
  return {link,symbol,label,pos,vehicle:j<4?platform(j,colors[j]):null,
          guide:j===2||j===3?altitude(colors[j]):null}
 });
 const tracks=[];
 let path,box,zoom=1,scaleFactor,drag=null,eye=new T.Quaternion(),north,east;
 function viewpoint(moving){
  camera.up.copy(z);
  // Match the projected ENU box edges in the selected Multidynamic view.
  if(moving)camera.position.set(-.455131,-.822874,.340198);
  else camera.position.set(-1,-.65,.88);
  camera.lookAt(0,0,0);
  if(moving)camera.rotateZ(9.266*Math.PI/180);
  eye.copy(camera.quaternion)
 }
 function home(){viewpoint(!!path?.trails);zoom=1;paint()}
 function build(q,multi){
  for(const node of [...meshes.children]){
   node.geometry.dispose();node.material.dispose();meshes.remove(node)
  }
  if(!!path?.trails!==!!q.trails)viewpoint(!!q.trails);
  path=q;zoom=1;
  const points=q.xyz.map(p=>vec(...p).multiplyScalar(.001));
  box=new T.Box3().setFromPoints(points).expandByPoint(vec(0,0,0));
  const size=box.getSize(vec());
  tracks.length=0;
  if(q.trails)q.trails.forEach((tr,i)=>{
   const trail=tr.map(p=>vec(...p).multiplyScalar(.001));
   trail.forEach(v=>box.expandByPoint(v));
   const route=segment(trail,colors[i],true);
   route.material.dashSize=.18;route.material.gapSize=.11;
   // Reveal the travelled section along the same time samples as the field.
   const curve=new T.CatmullRomCurve3(trail);
   const tube=new T.TubeGeometry(curve,tr.length-1,.057,6,false);
   tracks.push(tube);meshes.add(new T.Mesh(tube,new T.MeshBasicMaterial({color:colors[i]})));
  });
  else if(multi)for(const site of sites)box.expandByPoint(vec(...site).multiplyScalar(.001));
  scaleFactor=Math.round(Math.max(size.x,size.y)*26/10)*10;
  plane.scale.setScalar(scaleFactor*.001);
  const margin=q.trails?1.45:2;
  box.min.x-=margin;box.min.y-=margin;box.max.x+=margin;box.max.y+=margin;box.max.z+=1.3;
  box.getCenter(center);
  const lo=box.min,hi=box.max;
  for(let x=Math.ceil(lo.x/2)*2;x<=hi.x;x+=2)segment([vec(x,lo.y,0),vec(x,hi.y,0)],x?0xd4dfdf:0x9caeac);
  for(let y=Math.ceil(lo.y/2)*2;y<=hi.y;y+=2)segment([vec(lo.x,y,0),vec(hi.x,y,0)],y?0xd4dfdf:0x9caeac);
  const corners=[vec(lo.x,lo.y,0),vec(hi.x,lo.y,0),vec(hi.x,hi.y,0),vec(lo.x,hi.y,0)];
  segment(corners.concat(corners[0]),0xb2c6c6);
  const roof=corners.map(v=>vec(v.x,v.y,hi.z));
  segment(roof.concat(roof[0]),0xd2dede);
  corners.forEach((v,k)=>segment([v,roof[k]],0xd2dede));
  north=vec(q.trails?lo.x*.78:0,hi.y,0);east=vec(hi.x,0,0);
  segment(points.map(p=>vec(p.x,p.y,0)),0x789794,true);
  const curve=new T.CatmullRomCurve3(points);
  meshes.add(new T.Mesh(new T.TubeGeometry(curve,128,.026,6,false),new T.MeshBasicMaterial({color:0x00766b})));
  text('poseScale',q.trails?'Flugzeug und Fahrzeuge vergrößert · Raster 2 km':'Flugzeug ×'+scaleFactor+' · Raster 2 km');
 }
 const placed=[];
 function reserve(pos,r,t=r,dy=0){
  const p=pos.clone().project(camera);
  placed.push([(p.x+1)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2+dy,r,t])
 }
 function place(id,pos,dx=0,dy=0){
  const p=pos.clone().project(camera),o=$(id);
  o.hidden=Math.max(Math.abs(p.x),Math.abs(p.y))>1.02;
  if(o.hidden)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,r=o.offsetWidth/2+1,t=o.offsetHeight/2+1;
  const inset=truck.visible&&innerWidth<=970;
  const px=(p.x+1)*w/2,py=(1-p.y)*h/2;
  let x,y,score=Infinity;
  const offsets=[[dx,dy],[dx,-dy],[-dx,-dy],[-dx,dy]];
  if(truck.visible)for(const d of [-r/2,r/2,-r,r])offsets.push([dx+d,dy]);
  for(const d of [22,30,38,48,64,80])for(const a of [0,1,-1])for(const b of [0,1,-1]){
   if(a||b)offsets.push([a*(d+r-8),b*d])
  }
  for(const [a,b] of offsets){
   const sx=Math.min(w-r-2,Math.max(r+2,px+a)),sy=Math.min(h-t-(inset?30:2),Math.max(t+(inset?20:2),py+b));
   const collisions=placed.filter(([u,v,q,s])=>Math.abs(u-sx)<q+r+2&&Math.abs(v-sy)<s+t+1).length;
   const cost=collisions*300+Math.hypot(sx-px,sy-py)+(truck.visible ? 1.1*Math.hypot(sx-px-dx,sy-py-dy) : 0);
   if(cost<score){score=cost;x=sx;y=sy}
  }
  placed.push([x,y,r,t]);o.style.left=x+'px';o.style.top=y+'px';
  const length=Math.hypot(x-px,y-py);
  if(truck.visible&&id!=='poseE'&&id!=='poseN'&&length>38&&(Math.abs(x-px)>r/2||length>62)){
   display.beginPath();display.moveTo(px+(x-px)*19/length,py+(y-py)*19/length);display.lineTo(x,y);
   display.strokeStyle=o.style.color||'#16434e';display.stroke()
  }
 }
 function paint(){
  if(!path||!fly)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const ratio=Math.min(2,devicePixelRatio);
  if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){
   renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
   canvas.width=renderer.domElement.width;canvas.height=renderer.domElement.height;
   display.globalCompositeOperation='copy';
  }
  camera.quaternion.copy(eye);camera.position.copy(center).add(vec(0,0,90).applyQuaternion(eye));
  const inv=eye.clone().invert();
  let extent=0;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [0,box.max.z]){
   const v=vec(x,y,z).sub(center).applyQuaternion(inv);
   extent=Math.max(extent,Math.abs(v.x)/(w*.5-17),Math.abs(v.y)/(h*.5-17));
  }
  const u=extent/zoom,scale=Math.min(3,w/147,h/123);
  camera.left=-w*u/2;camera.right=w*u/2;camera.top=h*u/2;camera.bottom=-h*u/2;
  camera.updateProjectionMatrix();beacon.scale.setScalar(u*4.4);
  if(truck.visible)plane.scale.setScalar(extent*3.3*scale);
  truck.scale.setScalar(u*scale);
  height.foot.scale.setScalar(u);
  for(const r of receivers){
   r.symbol.scale.setScalar(u*5.1);r.vehicle?.scale.setScalar(u*scale);r.guide?.foot.scale.setScalar(u)
  }
  renderer.render(scene,camera);
  display.drawImage(renderer.domElement,0,0);
  display.save();display.globalCompositeOperation='source-over';display.scale(ratio,ratio);display.globalAlpha=.6;
  placed.length=0;
  function reserveVehicle(p,air){
   if(!truck.visible)reserve(p,5);
   else if(air)reserve(p,13*scale,6*scale);
   else reserve(p,8.5*scale,6.8*scale,-5*scale)
  }
  if(truck.visible)reserve(plane.position,plane.scale.x*5/u,plane.scale.x*3/u);
  else reserve(plane.position,Math.min(30,plane.scale.x*5/u));
  reserveVehicle(beacon.position,false);
  if(truck.visible)reserve(height.foot.position,5);
  for(const r of receivers)if(r.link.visible){
   reserveVehicle(r.pos,r.guide);
   if(r.guide?.foot.visible)reserve(r.guide.foot.position,5)
  }
  const aircraft=plane.position.clone().project(camera),origin=beacon.position.clone().project(camera);
  if(truck.visible){
   // The lower airborne receiver passes the truck in projection. Give its
   // height label room next to the foot of the guide before placing road IDs.
   const [road1,road2,high,low]=receivers;
   const drop=(low.pos.clone().project(camera).y-low.guide.foot.position.clone().project(camera).y)*h/2;
   place(low.label.id,low.pos,0,drop>0?Math.min(drop+18,60):-32);
   place(high.label.id,high.pos,0,-32);
   place('poseTarget',plane.position,0,-42);
   place('poseRadar',beacon.position,0,19);
   place(road1.label.id,road1.pos,0,19);
   place(road2.label.id,road2.pos,8.5*scale+16,-5*scale)
  }else{
   place('poseRadar',beacon.position,aircraft.x>origin.x?-24:24,aircraft.y>origin.y?10:-10);
   for(const r of receivers)if(r.link.visible)place(r.label.id,r.pos,0,15);
  }
  place('poseN',north,0,-8);place('poseE',east,8,0);
  display.restore()
 }
 function update(q,P,multi,locations,radar){
  if(q!==path||receivers[0].link.visible!==multi)build(q,multi);
  const p=plane.position.set(...P.xyz).multiplyScalar(.001);
  const a=P.yaw,bank=q.params[4];
  const mobile=!!q.trails;
  if(mobile){
   const progress=(P.time-q.time[0])/(q.time.at(-1)-q.time[0]);
   for(const tube of tracks){
    const steps=tube.parameters.tubularSegments;
    tube.setDrawRange(0,Math.round(progress*steps)*(tube.index.count/steps))
   }
  }
  function orient(obj,pos,j){
   obj.visible=mobile;
   if(!mobile)return;
   const [u,v]=q.velocity[j],rate=q.rates?.[j]||0;
   const roll=j===2?-Math.atan(rate*Math.hypot(u,v)/9.80665):0;
   obj.position.copy(pos);obj.rotation.set(roll,0,Math.atan2(v,u)+rate*P.time,'ZYX')
  }
  beacon.position.set(...radar).multiplyScalar(.001);beacon.visible=!mobile;
  orient(truck,beacon.position,4);
  text('poseRadar',mobile?'Radarwagen':'Radar');
  $('poseRadar').style.color=mobile?colors[4]:'';
  $('poseTarget').hidden=!mobile;
  const altitudeText=v=>' · '+decimal(v.z,1)+' km';
  if(mobile)text('poseTarget','PC-21'+altitudeText(p));
  for(const [j,r] of receivers.entries()){
   r.pos.set(...locations[j]).multiplyScalar(.001);
   r.symbol.position.copy(r.pos);r.symbol.visible=multi&&!mobile;
   r.link.visible=multi&&(!mobile||j!==4);r.label.hidden=!r.link.visible;
   if(r.vehicle)orient(r.vehicle,r.pos,j);
   if(r.guide){
    projectHeight(r.guide,r.pos,mobile,mobile);
    text(r.label.id,'E'+(j+1)+(mobile?altitudeText(r.pos):''))
   }
   r.link.material.transparent=mobile;r.link.material.opacity=mobile ? .5 : 1;
   if(r.link.visible){
    const attr=r.link.geometry.attributes.position;
    attr.setXYZ(0,r.pos.x,r.pos.y,r.pos.z);
    attr.setXYZ(1,p.x,p.y,p.z);attr.needsUpdate=true
   }
  }
  plane.rotation.set(bank*Math.PI/180,0,(90-a)*Math.PI/180,'ZYX');
  projectHeight(height,p,true,mobile);
  const pos=beam.geometry.attributes.position;
  pos.setXYZ(1,p.x,p.y,p.z);
  pos.setXYZ(0,beacon.position.x,beacon.position.y,0);
  pos.needsUpdate=true;beam.frustumCulled=false;
  text('poseAngles','Gier '+decimal(a,1)+'° · Rollen '+bank+'°');
  paint();
 }
 function magnify(r){zoom=Math.min(5,Math.max(.7,zoom*r));paint()}
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,q:eye.clone()}
 };
 canvas.onpointermove=e=>{
  if(!drag)return;
  const dx=(drag.x-e.clientX)*Math.PI/canvas.clientWidth,dy=(drag.y-e.clientY)*Math.PI/canvas.clientHeight;
  const axis=vec(dy,dx,0);
  eye.copy(drag.q);
  if(axis.lengthSq()>0)eye.multiply(new T.Quaternion().setFromAxisAngle(axis.clone().normalize(),axis.length())).normalize();
  paint();
 };
 canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=()=>drag=null;
 canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-.001*e.deltaY))};
 $('poseReset').onclick=home;$('posePlus').onclick=()=>magnify(1.25);$('poseMinus').onclick=()=>magnify(.8);
 home();new ResizeObserver(paint).observe(canvas);
 return update;
}
