import {fasteners} from './gello-fasteners.js';
import {controller} from './gello-hub.js';
import {wiring} from './gello-wires.js';
import * as T from './vendor/three.module.js';
import {v,pi,group,mat,mesh,box,put,cylinder,texture,decal,bench,tray,black,steel,bone,orange,mint} from './gello-art.js';

const X=v(1,0,0), Y=v(0,1,0), Z=v(0,0,1);
const rotation=(axis,angle)=>new T.Quaternion().setFromAxisAngle(axis,angle);
const basis=(x,z)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,v().crossVectors(z,x),z));
const neg=a=>a.clone().negate();
const plugMat=mat(0xf2efe5);

function tools(scene) {
  const driver=put(scene,group(),258,10,25);
  driver.rotation.set(pi/2,-.24,0,'YXZ');
  put(driver,cylinder(2,95,steel),0,-52,0);
  put(driver,cylinder(1.5,6,black,6),0,-102,0);
  put(driver,cylinder(6,24,black),0,0,0);
  put(driver,cylinder(9,81,orange),0,48,0);
  for(let i=0;i<14;i++) put(driver,cylinder(1.4,59,black,8),8.1*Math.cos(i*.45),47,8.1*Math.sin(i*.45));
  for(const y of [10,85,91])put(driver,cylinder(10,4,black),0,y,0);
  const bin=tray(scene,154,104,102,50);
  for(let i=0;i<17;i++){
    const bolt=put(bin,group(),(i%6-2.5)*14,7.8,(Math.floor(i/6)-1)*12);
    bolt.rotation.set(pi/2,i*.6,i*.34);
    put(bolt,cylinder(1.1,7,steel,10));
    put(bolt,cylinder(2.2,1.6,black,12),0,4,0);
  }
  const card=put(scene,group(),124,1,-149);
  card.rotation.y=-.13;
  put(card,box(138,2,85,bone,1));
  const manual=texture(690,425,c=>{
    c.fillStyle='#f1e9d7';c.fillRect(0,0,690,425);
    c.fillStyle='#153950';c.font='bold 62px sans-serif';c.fillText('GELLO',35,82);
    c.font='26px monospace';c.fillText('UR SERIES    /    01',35,128);
    c.fillRect(35,164,620,4);
    c.fillStyle='#bc4c22';c.fillRect(35,335,130,48);
    c.fillStyle='white';c.font='bold 26px monospace';c.fillText('BUILD',58,368);
    c.strokeStyle='#264457';c.lineWidth=9;
    c.beginPath();c.moveTo(270,378);c.lineTo(440,378);c.moveTo(345,376);c.lineTo(345,325);c.lineTo(427,203);c.lineTo(570,265);c.lineTo(599,330);c.stroke();
    for(const [x,y] of [[345,325],[427,203],[570,265],[599,330]]){
      c.beginPath();c.arc(x,y,15,0,2*pi);c.fill();c.stroke();
    }
  });
  decal(card,manual,0,1.1,0,138,85);
  return driver;
}

export function buildKit(ctx,geo) {
  // The supplied L2 pockets are 2 mm closer to each end than the XL330
  // housing centres. Shift both end features inward, preserving bore sizes.
  const upper=geo.L2.clone();
  const position=upper.attributes.position;
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i);
    position.setZ(i,z+2-4*T.MathUtils.smoothstep(z,35,177.5));
  }
  upper.computeBoundingBox();
  upper.computeBoundingSphere();
  geo={...geo,L2:upper};
  const scene=ctx.world(430);
  const wood=bench(scene);
  const driver=tools(scene);
  tray(scene,-146,28,266,314);
  for(const z of [-78,-3,65])put(scene,box(262,8,3,bone,1),-146,9,z);
  put(scene,box(3,8,113,bone,1),-111,9,123);
  const label=texture(240,150,c=>{
    c.fillStyle='#17191d';c.fillRect(0,0,240,150);
    c.fillStyle='#fafafa';c.font='bold 32px sans-serif';c.fillText('SERVO',15,48);
    c.fillStyle='#fc9a35';c.fillRect(16,63,207,9);
    c.fillStyle='#fafafa';c.font='bold 42px monospace';c.fillText('XL330',16,122);
  });
  const servo=group();
  put(servo,mesh(geo.XL,black));
  const horn=put(servo,group(),-6,0,0);
  horn.name='horn';
  put(horn,mesh(geo.XLHorn,black),6,0,0);
  const badge=decal(servo,label,10,0,7.55,13,10);
  badge.rotation.set(0,0,pi/2);
  const screw=put(servo,cylinder(1.9,.8,steel,12),-6,0,10.55);
  screw.rotation.x=pi/2;
  for(const sign of [-1,1]){
    put(servo,box(10,3,7,plugMat,.4),3,sign*7.8,-12);
    put(servo,box(8,2,.6,black),3,sign*7.8,-15.55);
  }
  // The UR STLs share a datum. Rotate their actual bearing centres, leaving
  // each servo housing on the link that carries it.
  const plate=put(scene,group(),52,8,-20);
  plate.rotation.y=pi/2;
  const root=put(scene,group(),52,11,-20);
  root.rotation.y=pi/2;
  const base=put(scene,mesh(geo.base,mat(0xe9d2aa)),52,8,-20);
  base.rotation.y=pi/2;
  function pivot(parent,point,axis,angle) {
    const g=put(parent,group(),...point);
    g.quaternion.copy(rotation(axis,angle));
    return put(g,group(),...neg(point));
  }
  const arm=pivot(root,v(0,44.58,0),X,-1.21);
  const fore=pivot(arm,v(0,44.58,212.5),X,1.51);
  const wrist=pivot(fore,v(0,44.58,408.6),X,-.3);
  const roll=pivot(wrist,v(62.1,44.58,408.6),Y,-pi/2);
  const flange=put(roll,group(),76.6,-2.75,408.6);
  const handle=put(flange,group());
  handle.quaternion.copy(basis(Y,neg(Z)));
  // The outer mounting face is tilted 3° relative to the motor pocket.
  // Centre the four through-holes on the wrist horn, not on the inner recess.
  handle.rotation.z+=pi/60;
  const grip=put(handle,group(),15.35,20.96,0);
  scene.updateMatrixWorld(true);
  const parts=[];
  function add(key,title,parent,at,orientation,x,z,rest,material=bone) {
    const motor=key==='XL';
    const center=geo[key].boundingBox.getCenter(v());
    const obj=put(scene,group());
    const model=motor?servo.clone():mesh(geo[key],material);
    // Give each selectable part independent highlight state.
    const finish=motor?model.children[0]:model;
    finish.material=finish.material.clone();
    put(obj,model,...neg(center));
    obj.quaternion.copy(rest);
    const bounds=new T.Box3().setFromObject(obj);
    obj.position.set(x,5.6-bounds.min.y,z);
    const q=parent.getWorldQuaternion(new T.Quaternion()).multiply(orientation);
    const dest=parent.localToWorld(center.clone().applyQuaternion(orientation).add(at));
    const part={key,title,obj,dest,q,parent,at,orientation,home:obj.position.clone(),rest,model,center,finish};
    parts.push(part);
  }
  const id=new T.Quaternion();
  const flat=rotation(X,-pi/2);
  function motor(title,parent,horn,along,axis,x,z) {
    const q=basis(along,axis);
    add('XL',title,parent,horn.clone().sub(v(-6,0,10.5).applyQuaternion(q)),q,x,z,title==='Trigger motor'?rotation(Y,pi/2).multiply(flat):flat);
  }
  motor('Base motor',plate,v(0,26,0),Z,Y,-248,157);
  add('L1','Shoulder mount',root,v(),id,-238,31,id,orange);
  motor('Shoulder motor',arm,v(41.5,44.58,0),Z,neg(X),-207,157);
  add('L2','Upper arm',arm,v(),id,-146,-101,rotation(Y,pi/2));
  motor('Elbow motor',arm,v(41.5,44.58,212.5),neg(Z),neg(X),-166,157);
  add('L3','Forearm',fore,v(),id,-146,-40,rotation(Y,pi/2).multiply(rotation(Z,-pi/2)));
  motor('Wrist motor 1',fore,v(21.52,44.58,408.6),neg(Z),X,-248,90);
  add('L4','Wrist mount',wrist,v(),id,-169,31,id,orange);
  motor('Wrist motor 2',wrist,v(62.1,30.08,408.6),neg(X),neg(Y),-207,90);
  add('L5','Wrist roll mount',roll,v(),id,-105,31,id,orange);
  motor('Wrist motor 3',roll,v(76.6,-2.75,408.6),Y,X,-166,90);
  add('handle','Handgrip',grip,v(),id,-62,124,rotation(Y,pi/2).multiply(flat),mint);
  motor('Trigger motor',grip,v(1.43,2.68,-8),neg(X),neg(Z),-132,122);
  const trigger=put(grip,group(),1.43,2.68,-.02);
  const openAngle=-pi/2;
  trigger.rotation.z=openAngle;
  trigger.updateWorldMatrix(true,false);
  add('trigger','Finger trigger',trigger,v(),basis(Y,neg(X)),-46,31,rotation(Y,pi/2),orange);

  // A second instance reuses the CAD and pivot hierarchy on the robot table.
  // Its joint angles follow the same six-axis solution as the UR arm.
  const live=group();
  // The table plate stays fixed as the first motor turns. Provide clearance
  // for the longer handle at the bottom of the follower workspace.
  put(live,box(103,24,215,black,5),0,12,26);
  put(live,base.clone(),0,32,0);

  const ports=[];
  for(const part of parts){
    const obj=put(part.parent,part.model.clone(),...part.at);
    obj.quaternion.copy(part.orientation);
    if(part.key==='XL')ports.push(obj);
  }
  const board=controller(scene);
  const dest=v(52,8,68),home=v(160,.1,-54);
  const boardPart={key:'board',title:'U2D2 & power hub',obj:put(scene,board,...home),dest,home,q:id,rest:id};
  put(live,board.clone(),0,32,88);
  parts.push(boardPart);
  fasteners(scene,parts,driver);
  scene.updateMatrixWorld(true);
  const moveWires=wiring(scene,parts,live,ports);
  put(live,plate,0,32,0);
  put(live,root,0,35,0);
  const triggerHorn=ports.at(-1).getObjectByName('horn');
  function follow(q,grasp){
    root.rotation.y=pi/2+q[0];
    arm.parent.rotation.x=q[1];
    fore.parent.rotation.x=q[2];
    // The wrist motor axis on the printed L5 bracket is reversed relative
    // to URDF wrist_2. These signs keep both output flanges facing down.
    wrist.parent.rotation.x=q[3];
    roll.parent.rotation.y=-q[4];
    flange.rotation.x=q[5];
    // The lever sits on the negative-Z shaft. Leave a small clearance
    // to the green grip at full pull, including when grasping a cube.
    const pull=T.MathUtils.clamp(grasp/.316,0,1)*pi/6;
    trigger.rotation.z=openAngle+pull;
    triggerHorn.rotation.z=-pull;
    live.updateWorldMatrix(true,true);
    moveWires();
  }

  const ghostMaterial=new T.MeshBasicMaterial({color:0x83ffda,transparent:true,opacity:.47,depthWrite:false});
  const ghost=mesh(geo.XL,ghostMaterial);
  ghost.castShadow=ghost.receiveShadow=false;
  scene.add(ghost);
  function updateCable(part) {
    part?.update?.();
  }
  function arrange(step) {
    const current=parts[step];
    driver.visible=!current?.tighten;
    parts.forEach((p,i)=>{
      p.obj.position.copy(i<step?p.dest:p.home);
      p.obj.visible=p.tighten ? i===step : !p.start || i<=step || p.paired===step;
      p.stage?.(i===step,i<step);
      p.obj.quaternion.copy(i<step?p.q:p.rest);
    });
    for(const [i,p] of parts.entries()){
      if(!p.cable)continue;
      p.cable.visible=i<=step;
      if(p.cable.visible)p.update();
    }
    ghost.visible=!!current?.model||current===boardPart;
    if(ghost.visible){
      ghost.geometry=geo[current.key]||board.children[0].geometry;
      ghost.quaternion.copy(current.q);
      ghost.position.copy(current.dest).sub((current.center?.clone()||v(0,-1.5,0)).applyQuaternion(current.q));
    }

    scene.updateMatrixWorld(true);
  }
  return {scene,wood,parts,arrange,updateCable,ghost,live,follow};
}
