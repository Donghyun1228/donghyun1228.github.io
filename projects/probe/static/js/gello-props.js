// Tabletop props built in millimetres. Circular profiles run bottom to top.
import * as T from './vendor/three.module.js';
import {v,pi,put,box,cylinder,mesh,mat,group,black,steel} from './gello-art.js';

const cream=mat(0xfff6df,.33);
const birch=mat(0xe0ad72);
const blue=mat(0x26467a,.28);

function band(parent,r1,r2,y1,y2,finish,inside=false){
  const shape=new T.CylinderGeometry(r2,r1,y2-y1,56,1,true);
  if(inside){
    const indices=shape.index.array;
    for(let i=0;i<indices.length;i+=3)[indices[i],indices[i+1]]=[indices[i+1],indices[i]];
    const normals=shape.attributes.normal.array;
    for(let i=0;i<normals.length;i++)normals[i]*=-1;
  }
  return put(parent,mesh(shape,finish),0,(y1+y2)/2,0);
}
function rim(parent,outer,inner,y,finish){
  const disk=mesh(new T.RingGeometry(inner,outer,56),finish);
  disk.rotation.x=y>0?-pi/2:pi/2;
  return put(parent,disk,0,y,0);
}

export function tapeRoll(){
  const roll=group();
  const amber=mat(0xe7982b,.22,.16);
  const liner=mat(0x923d32);
  band(roll,54,54,-24,24,amber);
  band(roll,38,38,-24,24,liner,true);
  for(const sign of [-1,1]){
    rim(roll,54,41,sign*24,mat(0xffcc65));
    rim(roll,41,38,sign*24,cream);
    for(const r of [45,49,53])rim(roll,r,r-.45,sign*24.1,amber);
    band(roll,37.9,37.9,sign*16-2,sign*16+2,mat(0xffeac7),true);
  }
  put(roll,box(13,45,1,mat(0xeab348)),0,0,54);
  return roll;
}

export function hanger(parent,base,tip){
  const stand=put(parent,group(),...base);
  put(stand,cylinder(102,15,birch,56),0,7.5,0);
  put(stand,cylinder(96,3,cream,56),0,16,0);
  put(stand,cylinder(20,16,birch),0,25,0);
  put(stand,cylinder(13,376,birch),0,200,0);
  put(stand,cylinder(11,4,cream),0,389,0);
  function peg(y,end,r){
    const start=v(0,y,0);
    const rod=put(stand,cylinder(r,start.distanceTo(end),birch),...start.clone().lerp(end,.5));
    rod.quaternion.setFromUnitVectors(v(0,1,0),end.clone().sub(start).normalize());
    put(stand,mesh(new T.SphereGeometry(r,12,8),birch),...end);
  }
  peg(140,tip.clone().sub(base),8);
  peg(255,v(64,286,78),6);
  peg(335,v(41,372,-94),6);
}

export function lemonFruit(){
  const fruit=group();
  const skin=new T.SphereGeometry(1,44,30);
  const p=skin.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const bump=1+.009*Math.sin(x*79+y*21)*Math.sin(z*67-y*53);
    p.setXYZ(i,31*x*bump,31*y*bump,(40+6*z**18)*z);
  }
  skin.computeVertexNormals();
  put(fruit,mesh(skin,mat(0xffd118,.48)));
  put(fruit,cylinder(3,4,mat(0x778137),7),0,0,-45).rotation.x=pi/2;
  return fruit;
}

export function plate(parent,center){
  const dish=put(parent,group(),...center);
  const porcelain=mat(0xfffdf5,.23);
  put(dish,cylinder(83,9,porcelain,64),0,4.5,0);
  band(dish,80,111,3,17,porcelain);
  band(dish,82,107,9,19,mat(0xfbf5e8,.28),true);
  band(dish,111,111,17,19,porcelain);
  rim(dish,111,107,19,porcelain);
  rim(dish,110,109,19.2,blue);
  rim(dish,78,77,9.2,blue);
}

export function stapler(parent,target){
  const base=put(parent,group(),...target);
  const slate=mat(0x435164,.29,.5);
  put(base,box(175,6,49,black,3),-54,3,0);
  put(base,box(178,13,51,cream,5),-54,11,0);
  put(base,box(38,3,36,steel,1),2,18,0);
  for(const z of [-7,7])put(base,box(6,1,7,slate,1),1,20,z);
  for(const z of [-17,17])put(base,box(35,30,6,slate,3),-119,26,z);
  put(base,cylinder(7,46,steel),-118,33,0).rotation.x=pi/2;
  for(const z of [-24,24])put(base,cylinder(4,3,black),-118,33,z).rotation.x=pi/2;
  const lid=put(base,group(),-118,33,0);
  put(lid,box(151,12,26,steel,2),66,-5,0);
  put(lid,box(149,4,29,slate,1),66,-3,0);
  put(lid,box(169,17,43,blue,7),60,5,0);
  put(lid,box(74,4,38,blue,2),101,13,0);
  for(let i=0;i<6;i++)put(lid,box(1.6,1,29,slate),78+i*6,15,0);
  return lid;
}
