import {taskBoard} from './gello-tasks.js?v=3';
import {cameras} from './gello-cameras.js?v=2';
import * as T from './vendor/three.module.js';
import {v,pi,group,mat,mesh,box,put,cylinder,black,steel,texture,decal} from './gello-art.js';

const {clamp}=T.MathUtils;
const materials={8:black,71:mat(0x636b73,.34,.42),125:mat(0x73b5de,.31,.14),209:mat(0xc7cfd4,.32,.62)};
const vector=str=>str.split(' ').map(Number);
function origin(node,obj){
  const tag=node.querySelector('origin');
  const [r,p,y]=vector(tag.getAttribute('rpy'));
  obj.rotation.set(r,p,y,'ZYX');
  obj.position.fromArray(vector(tag.getAttribute('xyz'))).multiplyScalar(1000);
}

// Load the visual-only URDF. A mesh fragment selects the material groups
// for one link in the shared GLB, with all transforms kept in the URDF.
export function loadArm(scene,doc,geo,kit){
  const links={},joints=[];
  for(const link of doc.querySelectorAll('robot > link')){
    const node=links[link.getAttribute('name')]=group();
    const visual=link.querySelector('visual');
    if (!visual)continue;
    origin(visual,node);
    const key=visual.querySelector('mesh').getAttribute('filename').split('#')[1];
    const body=group();
    links[link.getAttribute('name')]=body;
    body.add(node);
    for(const [name,g] of Object.entries(geo)){
      if(name.startsWith(key+'_'))node.add(mesh(g,materials[name.split('_')[1]]));
    }
  }
  for(const joint of doc.querySelectorAll('robot > joint')){
    const link=tag=>links[joint.querySelector(tag).getAttribute('link')];
    const frame=put(link('parent'),group());
    origin(joint,frame);
    const child=link('child');
    frame.add(child);
    if(joint.getAttribute('type')==='revolute'){
      const axis=v(...vector(joint.querySelector('axis').getAttribute('xyz')));
      joints.push(angle=>child.quaternion.setFromAxisAngle(axis,angle));
    }
  }
  links.base_link.rotation.x=-pi/2;
  scene.add(links.base_link);
  const fingers=gripper(links.wrist_3_link,geo);
  // Solve from the requested fingertip center back to the UR wrist.
  // Pitch the tool around world Z, keeping the jaw line in the XY plane.
  function pose(hand,angle,tilt=0){
    fingers(angle);
    const a=612.7,b=571.55,offset=174.15,tool=162+116.55;
    const dx=Math.sin(tilt),dy=Math.cos(tilt);
    const wx=hand.x-tool*dx;
    const r=Math.sqrt(wx*wx+hand.z**2-offset**2);
    const pan=Math.atan2(-hand.z,wx)-Math.atan2(offset,r);
    const sp=Math.sin(pan),cp=Math.cos(pan);
    const pitch=Math.atan2(-dx*cp,dy);
    const bend=Math.asin(-dx*sp);
    const roll=Math.atan2(sp*Math.cos(pitch),cp*Math.cos(bend)+sp*Math.sin(pitch)*Math.sin(bend));
    const x=r-119.85*Math.cos(pitch);
    const h=hand.y+tool*dy-180.7+119.85*Math.sin(pitch);
    const elbow=Math.acos(clamp((x*x+h*h-a*a-b*b)/(2*a*b),-1,1));
    const lift=-Math.atan2(h,x)-Math.atan2(b*Math.sin(elbow),a+b*Math.cos(elbow));
    const q=[pan,lift,elbow,pitch-pi/2-lift-elbow,bend-pi/2,roll];
    kit?.follow(q,angle);
    joints.forEach((set,i)=>set(q[i]));
  }
  return {pose,view:cameras(scene,links.wrist_3_link,!!kit)};
}

function gripper(wrist,geo){
  const part=(parent,name,y,z,material=black)=>put(parent,mesh(geo['grip_'+name],material),0,y,z);
  part(wrist,'base_mount',0,7,steel);
  const base=part(wrist,'base',0,10.8);
  const sides=[0,pi].map(yaw=>{
    const side=put(base,group());
    side.rotation.z=yaw;
    const driver=part(side,'driver',30.6011,54.904,steel);
    const coupler=part(driver,'coupler',31.5,-4.1);
    const spring=part(side,'spring_link',13.2,60.9);
    const follower=part(spring,'follower',55,37.5);
    const pad=part(follower,'pad',-18.9,13.52,steel);
    part(pad,'silicone_pad',0,0);
    return {driver,coupler,spring,follower};
  });
  return angle=>{
    for(const {driver,coupler,spring,follower} of sides){
      driver.rotation.x=spring.rotation.x=angle;
      follower.rotation.x=-angle;
      coupler.rotation.x=-angle*.74;
    }
  };
}

export function table(scene,labels=true){
  const alloy=mat(0x86959c,.4,.58);
  put(scene,box(1470,52,960,alloy,9),485,-32,0);
  put(scene,box(1470,8,960,mat(0xd3d8d5),4),485,-4.1,0);
  let top;
  if(labels){
    const surface=texture(2940,1920,(c,w,h)=>{
      c.fillStyle='#d7dad5';c.fillRect(0,0,w,h);
      for(let x=70;x<w;x+=100)for(let y=60;y<h;y+=100){
        c.fillStyle='#f2f0ea';c.beginPath();c.arc(x,y+2,7,0,pi*2);c.fill();
        c.fillStyle='#6d797f';c.beginPath();c.arc(x,y,6,0,pi*2);c.fill();
        c.fillStyle='#3f474b';c.beginPath();c.arc(x,y,4,0,pi*2);c.fill();
      }
      c.fillStyle='#253d42';
      c.font='bold 44px sans-serif';c.fillText('ProBE   /   UR10e',74,1812);
      c.strokeStyle='#8d999a';c.lineWidth=4;
      c.strokeRect(1370,300,1370,1360);
    });
    top=decal(scene,surface,485,.05,0,1470,960);
  }
  for(const x of [-170,1140])for(const z of [-405,405]){
    put(scene,box(72,750,72,alloy,6),x,-430,z);
    put(scene,box(82,20,82,black,7),x,-808,z);
  }
  put(scene,box(15000,25,15000,mat(0xbac3c2)),0,-831,0);
  put(scene,cylinder(113,12,steel),0,0,0);
  for(let i=0;i<8;i++)put(scene,cylinder(7,6,black,6),100*Math.cos(i*pi/4),7,100*Math.sin(i*pi/4));
  return top;
}

export function robotWorld(ctx,geo,doc,kit) {
  const scene=ctx.world(1480);
  put(scene,box(128,40,228,black,6),-166,20,320);
  put(scene,kit.live,-166,40,294);
  const {pose,view}=loadArm(scene,doc,geo,kit);
  const grid=table(scene);
  const surface=put(scene,box(1468,5,958,kit.wood,2),485,-2.3,0);
  const hand=v(),lastHand=v();
  const board=taskBoard(scene,hand);
  const smooth=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastAngle,lastTilt,fromAngle,toAngle,changed;
  function angleAt(now){
    const t=smooth?clamp((now-changed)/230,0,1):1;
    return fromAngle+(toAngle-fromAngle)*t*t*(3-2*t);
  }
  function reset(task='stack'){
    grid.visible=task==='stack';
    surface.visible=!grid.visible;
    board.reset(task);
    fromAngle=toAngle=changed=0;
    ctx.changed();
  }
  function syncJaws(){
    if(board.angle!==toAngle){
      const now=performance.now();
      fromAngle=angleAt(now);
      toAngle=board.angle;
      changed=now;
    }
    ctx.changed();
  }
  function toggle(){
    board.toggle();
    syncJaws();
  }
  function tick(now){
    const angle=angleAt(now);
    if(!hand.equals(lastHand)||angle!==lastAngle||board.tilt!==lastTilt){
      pose(hand,angle,board.tilt*pi/180);
      lastAngle=angle;
      lastTilt=board.tilt;
      lastHand.copy(hand);
      ctx.changed();
    }
    if(board.tick(now)){
      ctx.changed();
      return true;
    }
    return smooth&&now-changed<230;
  }
  function move(x,y,z){
    board.move(v(clamp(x,510,1080),clamp(y,30,530),clamp(z,-265,285)));
    syncJaws();
  }
  reset();
  return {scene,view,hand,move,reset,toggle,tick,status:board.status,pitch:board.pitch,
    get level(){return board.level;},get tilt(){return board.tilt;},get locked(){return board.locked;},
    get returning(){return board.returning;},get closed(){return board.closed;},get won(){return board.won;},get falling(){return board.falling;}};
}
