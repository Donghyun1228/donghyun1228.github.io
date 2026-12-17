import {v,pi,group,mat,box,put,cylinder,black,steel,bone} from './gello-art.js';

function strut(parent,a,b,r,material){
  const shaft=put(parent,cylinder(r,a.distanceTo(b),material,18),...a.clone().lerp(b,.5));
  shaft.quaternion.setFromUnitVectors(v(0,1,0),b.clone().sub(a).normalize());
}

function sensor(parent){
  const body=put(parent,group());
  const glass=mat(0x203c52,.12,.6);
  const rim=mat(0x515964,.23,.58);
  put(body,box(106,30,26,bone,8));
  put(body,box(103,26,6,black,3),0,0,12);
  for(const x of [-38,-15,0,38]){
    const r=x===0?8:6;
    put(body,cylinder(r,3,rim),x,0,16).rotation.x=pi/2;
    put(body,cylinder(r-1.5,3,glass),x,0,17).rotation.x=pi/2;
  }
  put(body,cylinder(1.6,2,mat(0x8ee576)),22,1,15).rotation.x=pi/2;
  return put(body,group(),0,0,20);
}

// Both lenses are attached to the same objects used for the visible rigs.
export function cameras(scene,wrist,rearMount=false){
  const stand=put(scene,group(),1084,0,-338);
  for(let i=0;i<3;i++){
    const angle=i*2*pi/3;
    const foot=v(122*Math.cos(angle),7,122*Math.sin(angle));
    const pivot=v(0,362,0);
    strut(stand,foot,pivot,8,steel);
    strut(stand,foot.clone().lerp(pivot,.45),pivot,10,black);
    strut(stand,foot.clone().lerp(pivot,.37),v(0,192,0),3.4,black);
    put(stand,cylinder(12,14,black),...foot);
  }
  put(stand,cylinder(8,260,steel),0,316,0);
  put(stand,cylinder(26,31,black),0,362,0);
  put(stand,cylinder(22,24,black),0,441,0);
  strut(stand,v(0,442,0),v(101,407,12),6,black);
  put(stand,box(64,12,49,black,4),0,458,0);
  const tripod=sensor(stand);
  put(stand,cylinder(8,65,steel),0,488,0);
  put(stand,cylinder(14,18,black),0,516,0);
  tripod.parent.position.y=538;
  tripod.parent.lookAt(v(775,145,15));

  const bracket=put(wrist,group());
  // Keep the grasp visible from the operator side of the table.
  if(rearMount)bracket.rotation.z=pi;
  put(bracket,box(99,26,6,steel,2),54,0,5);
  put(bracket,box(8,26,45,black,2),103,0,24);
  const tool=sensor(bracket);
  tool.parent.position.set(100,0,48);
  tool.parent.rotation.set(0,-Math.atan2(100,170),pi/2,'YXZ');
  return function view(camera,mode){
    const lens=mode==='Wrist'?tool:tripod;
    lens.getWorldPosition(camera.position);
    camera.lookAt(lens.getWorldDirection(v()).add(camera.position));
  };
}
