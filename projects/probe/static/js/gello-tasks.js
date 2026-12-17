import * as T from './vendor/three.module.js';
import {v,pi,group,mat,box,put,cylinder} from './gello-art.js';
import {tapeRoll,hanger,lemonFruit,plate,stapler} from './gello-props.js?v=2';

const {clamp}=T.MathUtils;
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const pegTip=v(884,230,-80),entry=v(854,300,-80),seat=v(974,231,-80);
const pegSlope=Math.tan(pi/6);
const clearPeg=v(entry.x-30,entry.y+30*pegSlope,entry.z);
const dish=v(644,0,-70),press=v(844,0,80);
const pressedHeight=74,raisedHeight=170;
const rad=pi/180;
function ring(scene,r,color){
  const hoop=put(scene,new T.Mesh(new T.RingGeometry(r-3,r,48),
    new T.MeshBasicMaterial({color,side:T.DoubleSide})));
  hoop.rotation.x=-pi/2;
  return hoop;
}

// Only the selected fixture participates in rendering and picking. The UR
// and its cameras never need to be rebuilt when changing tasks.
export function taskBoard(scene,hand){
  const stations={};
  function station(key){
    return stations[key]=put(scene,group());
  }
  const stack=station('stack');
  const cubes=[0xf6842b,0x3776cf].map(color=>put(stack,box(60,60,60,mat(color,.37),3.5)));
  const hang=station('hang'),roll=put(hang,tapeRoll());
  hanger(hang,v(1040,0,-80),pegTip);
  const lemon=station('lemon'),fruit=put(lemon,lemonFruit());
  plate(lemon,dish);
  const lid=stapler(station('stapler'),press);
  const guide=ring(scene,47,0x164943),target=ring(scene,24,0xffab19);
  const beam=put(scene,cylinder(1.4,1,mat(0x199778),8));
  beam.material.transparent=true;
  beam.material.opacity=.68;
  const pickup=v();
  let task,closed,won,held,aligned,gripOffset,tilt,threaded,fall,returning;
  function reset(key){
    task=key;
    for(const name in stations)stations[name].visible=name===task;
    hand.set(714,510,0);
    tilt=gripOffset=0;
    closed=won=threaded=returning=false;
    held=fall=null;
    cubes[0].position.set(612,30,183);
    cubes[1].position.set(935,30,-54);
    roll.position.set(614,24,160);
    roll.rotation.z=0;
    fruit.position.set(954,31,170);
    fruit.rotation.set(0,0,0);
    update();
  }
  function mark(point,height,radius){
    target.visible=!won&&!fall;
    target.position.set(point.x,height,point.z);
    target.scale.setScalar(radius/24);
  }
  function update(){
    target.visible=false;
    let level=1;
    if(task==='stack'){
      if(held)held.position.copy(hand).y=Math.max(30,hand.y-gripOffset);
      aligned=cubes.find(c=>c!==held&&distance(hand,c.position)<32);
      if(aligned)level=61;
      for(const cube of cubes)cube.material.emissive.set(cube===aligned&&!won?0x21552d:0);
    }else if(task==='hang'){
      if(returning){
        aligned=won;
        level=21;
        mark(clearPeg,level,32);
      }else if(held){
        roll.rotation.z=tilt*rad;
        roll.position.set(hand.x-46*Math.cos(tilt*rad),hand.y-46*Math.sin(tilt*rad)-6,hand.z);
        aligned=threaded&&hand.x>=seat.x-10;
        level=threaded?21:2;
        mark(threaded?seat:entry,level,32);
      }else{
        pickup.copy(roll.position).x+=46;
        aligned=distance(hand,pickup)<19;
        mark(pickup,50,20);
        level=50;
      }
    }else if(task==='lemon'){
      if(held)fruit.position.copy(hand).y=Math.max(31,hand.y-gripOffset);
      aligned=held?distance(hand,dish)<=48:distance(hand,fruit.position)<24;
      if(held)mark(dish,11,49);
      if(held)level=12;
    }else{
      aligned=Math.abs(hand.x-press.x)<=26&&Math.abs(hand.z-press.z)<=18;
      const compression=aligned&&closed?clamp((100-hand.y)/(100-pressedHeight),0,1):0;
      lid.rotation.z=.22*(1-compression);
      level=77-26*compression;
      mark(press,77-26*compression,20);
    }
    const small=task==='stapler'||(task==='hang'&&!held);
    guide.scale.setScalar(small ? .62 : 1);
    guide.position.set(hand.x,level,hand.z);
    guide.material.color.set(aligned?0x008055:0x164943);
    beam.position.set(hand.x,(level+hand.y)/2,hand.z);
    beam.scale.y=Math.abs(hand.y-level);
    beam.visible=guide.visible=!won;
    if(aligned)target.visible=false;
  }
  // After releasing the roll, the open fingers follow the peg back out.
  // Left drag and upward scroll both move along the same constrained path.
  function withdraw(next){
    if(task==='hang'){
      const lift=Math.max(0,next.y-hand.y);
      hand.x=clamp(next.x-lift/pegSlope,clearPeg.x,hand.x);
      hand.y=entry.y-(hand.x-entry.x)*pegSlope;
      won=hand.x<=clearPeg.x;
    }else{
      // A sideways move must not pop the tool up via the collision floor.
      hand.y=clamp(next.y,hand.y,raisedHeight);
      won=hand.y>=raisedHeight;
    }
    update();
  }
  function move(next){
    if(won||fall)return;
    if(returning)return withdraw(next);
    if(task==='stack'&&held){
      const other=cubes.find(c=>c!==held).position;
      const count=Math.ceil(hand.distanceTo(next)/8);
      for(let i=1;i<=count;i++){
        const p=hand.clone().lerp(next,i/count);
        if(p.y-gripOffset<90&&Math.abs(p.x-other.x)<60&&Math.abs(p.z-other.z)<60){
          if(hand.y-gripOffset<90)return;
          next.y=90+gripOffset;
          break;
        }
      }
    }
    if(task==='hang'){
      // Once the core clears the peg, constrain travel along its axis.
      // The user still controls insertion depth and can back out.
      if(threaded){
        if(next.x<entry.x)threaded=false;
        else{
          next.x=Math.min(seat.x,next.x);
          next.z=entry.z;
          next.y=entry.y-(next.x-entry.x)*pegSlope;
        }
      }
      if(!threaded){
        const floor=held?6+100*Math.sin(tilt*rad)+24*Math.cos(tilt*rad):30+25*Math.sin(tilt*rad);
        next.y=Math.max(next.y,floor);
        if(next.x>entry.x&&Math.abs(next.z-entry.z)<100)next.x=entry.x;
        if(held&&distance(next,entry)<30&&Math.abs(tilt-60)<=8&&Math.abs(next.y-300)<=32){
          threaded=true;
          next.copy(entry);
        }
      }
    }
    if(task==='lemon'&&held&&distance(next,dish)<155){
      if(hand.y-gripOffset<54&&distance(hand,dish)>=155)return;
      next.y=Math.max(next.y,54+gripOffset);
    }
    if(task==='stapler'){
      const over=Math.abs(next.x-press.x)<=26&&Math.abs(next.z-press.z)<=18;
      const near=Math.abs(next.x-press.x+55)<142&&Math.abs(next.z-press.z)<40;
      if(near){
        const pushing=closed&&aligned&&over;
        next.y=Math.max(next.y,pushing?pressedHeight:110);
        if(pushing&&next.y<=pressedHeight&&next.y<hand.y)returning=true;
      }
    }
    hand.copy(next);
    update();
  }
  function pitch(degrees){
    if(task!=='hang'||won||fall||threaded||returning)return;
    // Reject angles that would drive the rim through the table.
    if(hand.y<(held?120:55)&&degrees>tilt)return;
    tilt=clamp(Math.round(degrees),0,80);
    move(hand.clone());
  }
  function drop(obj,end,rollBy=0){
    fall={obj,start:performance.now(),from:obj.position.clone(),end,angle:obj.rotation.z,rollBy};
  }
  function toggle(){
    if(won||fall||returning)return;
    if(held){
      if(task==='stack'){
        const other=cubes.find(c=>c!==held).position;
        if(Math.abs(hand.x-other.x)<60&&Math.abs(hand.z-other.z)<60){
          if(!aligned||hand.y>110)return;
          held.position.copy(other).y=90;
          won=true;
        }else if(held.position.y>30)drop(held,v(hand.x,30,hand.z));
      }else if(task==='hang'){
        if(threaded&&!aligned)return;
        if(threaded){
          threaded=false;
          returning=true;
          drop(roll,v(945,160,entry.z));
        }else{
          const end=roll.position.clone();
          end.x=clamp(end.x,510,1025);
          end.y=24;
          if(Math.abs(end.z-entry.z)<125)end.x=Math.min(end.x,760);
          drop(roll,end);
        }
      }else{
        const end=fruit.position.clone();
        const onPlate=distance(end,dish)<=48&&end.y<=95;
        end.y=onPlate?40:31;
        if(onPlate){
          end.x+=(dish.x-end.x)*.36;
          end.z+=(dish.z-end.z)*.36;
          won=true;
        }else{
          // A high release bounces over the lip. Keep misses reachable.
          if(distance(end,dish)<155)end.x=dish.x+166;
          else end.x=clamp(end.x+(end.x>990?-42:42),510,1080);
        }
        drop(fruit,end,-(end.x-hand.x)/31);
      }
      held=null;
    }else if(!closed&&aligned&&hand.y<=50){
      if(task==='stack')held=aligned;
      if(task==='lemon')held=fruit;
      if(task==='hang'&&tilt<=5){
        held=roll;
        hand.x=pickup.x;
        hand.z=pickup.z;
      }
      if(held)gripOffset=hand.y-held.position.y;
    }
    closed=!closed;
    update();
  }
  function tick(now){
    if(!fall)return false;
    const {obj,start,from,end,angle,rollBy}=fall;
    const t=clamp((now-start)/470,0,1);
    const d=clamp((now-start-65)/Math.sqrt(Math.max(1,from.y-end.y)/.004905),0,1);
    obj.position.lerpVectors(from,end,1-(1-t)**2);
    obj.position.y=T.MathUtils.lerp(from.y,end.y,d*d);
    if(obj===fruit){
      // Roll on the table after contact, then decelerate to rest.
      const groundTime=65+Math.sqrt(Math.max(1,from.y-end.y)/.004905);
      const rollTime=clamp((now-start-groundTime)/(470-groundTime),0,1);
      const fraction=1-(1-rollTime)**2;
      obj.position.x=T.MathUtils.lerp(from.x,end.x,fraction);
      obj.rotation.z=angle+rollBy*fraction;
    }
    if(obj===roll)obj.rotation.z=T.MathUtils.lerp(angle,returning?pi/3:0,t);
    if(t===1){fall=null;update();}
    return true;
  }
  function status(){
    if(won)return [4,...{
      stack:['Stack complete','Both cubes are balanced.'],
      hang:['Tape hung','The roll is on the peg and the gripper is clear.'],
      lemon:['Lemon plated','The lemon has settled on the plate.'],
      stapler:['Stapler pressed','The lever is back up and the gripper is clear.']
    }[task]];
    if(returning){
      if(fall)return [3.25,'Tape released','Let the roll settle on the peg.'];
      if(task==='hang')return [3.5,'Back out of the roll','Drag left to the gold ring or scroll up to clear the peg.'];
      return [3.5,'Lift off the stapler','Scroll up to 17 cm to clear the lever.'];
    }
    if(fall)return [0,'Released','Let the object settle, then try again.'];
    if(task==='stapler'){
      if(!closed)return [0,'Close the jaws','Click to bring the fingertips together before pressing.'];
      if(!aligned)return [1,'Aim at the blue lever','Drag the ring over the gold mark until it turns green.'];
      return hand.y>110?[2,'Lower the gripper','Scroll down to 11 cm above the front of the lever.']:
        [3,'Press straight down','Keep scrolling down until the lever bottoms out.'];
    }
    if(closed&&!held)return [0,'Empty grip','Open the jaws and line up the ring.'];
    if(task==='hang'){
      if(!held&&tilt>5)return [0,'Straighten the wrist','Return the wrist to 0° before picking up the roll.'];
      if(!held&&!aligned)return [0,'Aim at the tape rim','Move the ring to the gold mark on the right edge.'];
      if(!held)return [1,'Pinch the rim',hand.y>50?'Scroll down to 3 cm.':'Click to grip the tape.'];
      if(threaded)return aligned?[3,'Release the tape','Click to leave the roll on the peg.']:
        [3,'Slide onto the peg','Drag right along the peg until the ring turns green.'];
      if(hand.y<268)return [2,'Lift the tape','Scroll up to about 30 cm to clear the peg.'];
      if(Math.abs(tilt-60)>8)return [2,'Tilt the wrist to 60°','Right-drag up or use the wrist slider.'];
      if(hand.y>332)return [2,'Lower to the peg','Scroll down to 30 cm.'];
      return [2,'Line up the opening','Drag to the gold ring to thread the lower peg.'];
    }
    if(task==='lemon'){
      if(!held&&!aligned)return [0,'Pick up the lemon','Drag the ring over the lemon until it turns green.'];
      if(!held)return [1,'Grip the lemon',hand.y>50?'Scroll down to 3 cm.':'Click to close the jaws.'];
      if(hand.y-gripOffset<54)return [2,'Lift the lemon','Raise the gripper to 9 cm to clear the rim.'];
      if(!aligned)return [2,'Move over the plate','Center the ring inside the plate.'];
      return [3,'Set the lemon down',fruit.position.y>95?'Lower to 9 cm. A high drop can roll off.':'Click to release gently.'];
    }
    const placeHeight=(90+gripOffset)/10;
    if(held&&held.position.y<90)return [2,'Lift the cube',`Raise the gripper to at least ${placeHeight} cm.`];
    if(!aligned)return held?[2,'Move over the other cube','Center the ring until it turns green.']:[0,'Pick up either cube','Drag to align the ring with a cube.'];
    if(held)return [3,'Place the cube',hand.y>110?`Lower to ${placeHeight} cm.`:'Open the jaws to finish the stack.'];
    return [1,'Pick up the cube',hand.y>50?'Lower the gripper to 3 cm.':'Close the jaws now.'];
  }
  return {reset,move,toggle,tick,pitch,status,get level(){return guide.position.y;},get tilt(){return tilt;},get locked(){return threaded;},
    get returning(){return returning;},
    get falling(){return !!fall;},get closed(){return closed;},get won(){return won;},
    get angle(){
      // Leave space for the peg inside the roll during withdrawal.
      if(task==='hang'&&returning&&!won)return .53;
      if(held===roll)return .67;
      if(held)return .316;
      return closed ? .79 : 0;
    }};
}
