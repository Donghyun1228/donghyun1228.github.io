import {group,put,mat,box,cylinder,texture,decal,black,steel,bone,mint} from './gello-art.js';

function mark(group,text,x,y,z,width){
  const map=texture(320,72,c=>{
    c.fillStyle='#fff';
    c.font='bold 58px monospace';
    c.textAlign='center';
    c.fillText(text,160,57);
  });
  decal(group,map,x,y,z,width,width*.225);
}

// Schematic combined power hub and U2D2 on the rear of the base plate.
export function controller(scene){
  const board=group();
  const pcb=mat(0x235549);
  put(board,box(66,3,52,pcb,1),0,1.5,0);
  put(board,box(22,10,43,black,2),-18,8,0);
  mark(board,'U2D2',-18,13.1,-5,17);
  mark(board,'TTL',7,3.15,0,13);
  mark(board,'POWER',19,3.15,13,13);
  for(const x of [-18,0,15]){
    put(board,box(11,6,7,bone,1),x,x===-18?13:6,-17);
    put(board,box(8,1,4,black),x,x===-18?16:9,-17);
  }
  for(const x of [-31,31])for(const z of [-23,23])put(board,cylinder(1.6,1.2,steel),x,3.5,z);
  for(const x of [1,8,15,22])put(board,cylinder(2.3,5,steel),x,5.5,-7);
  for(const z of [6,11,16])put(board,box(4,2,2,mint,.6),-18,13,z);
  put(board,box(11,5,7,steel,.8),-18,8,20);
  put(board,box(10,9,11,black,1),19,7.5,20);
  put(scene,box(63,21,40,black,3),33,10.5,186);
  put(scene,box(60,1,37,steel,.5),33,21,186);
  put(scene,box(52,1,25,black,.5),33,21.6,186);
  mark(scene,'HOST PC',33,22.2,186,39);
  put(scene,box(15,6,5,steel,.7),33,11,166);
  put(scene,box(44,26,55,black,4),97,13,190);
  mark(scene,'DC',97,26.1,190,15);
  return board;
}
