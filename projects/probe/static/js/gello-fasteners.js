import * as T from './vendor/three.module.js';
import {v,pi,put,group,cylinder,box,black,steel} from './gello-art.js';

// Each driver pass seats a set of preloaded screws. Hole centres are in
// the link's STL coordinates, so the bit stays normal to the mounting face.
export function fasteners(scene,parts,tool){
  const along=v(0,1,0);
  const fixture=(index,title,normal,holes,view)=>{
    const part=parts[index];
    const axis=normal.applyQuaternion(part.q);
    const q=new T.Quaternion().setFromUnitVectors(along,axis);
    const screws=holes.map(coords=>{
      const point=v(...coords).sub(part.center).applyQuaternion(part.q).add(part.dest);
      const head=put(scene,group(),...point);
      head.quaternion.copy(q);
      put(head,cylinder(1,5,black,10),0,-2.5,0);
      put(head,cylinder(1.85,1.2,steel,18),0,.6,0);
      for(const angle of [0,pi/2])put(head,box(2.5,.16,.48,black),0,1.2,0).rotation.y=angle;
      return {head,point};
    });
    const obj=put(scene,group());
    put(obj,tool.clone(),0,105,0).rotation.set(0,0,0);
    const dest=screws[0].point.clone().addScaledVector(axis,4.2);
    const home=dest.clone().addScaledVector(axis,52);
    function set(index,t){
      const {head,point}=screws[index];
      head.position.copy(point).addScaledVector(axis,3*(1-t));
      head.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(along,-4*pi*t));
    }
    function stage(active,done){
      screws.forEach(({head},j)=>{
        head.visible=active||done;
        set(j,done?1:0);
      });
    }
    function tighten(t,from){
      const phase=t*screws.length;
      const j=Math.min(screws.length-1,Math.floor(phase));
      const u=phase-j;
      const turn=T.MathUtils.clamp((u-.3)/.7,0,1);
      for(let k=0;k<j;k++)set(k,1);
      set(j,turn);
      const {head,point}=screws[j];
      const prev=screws[j-1]?.point;
      obj.quaternion.copy(head.quaternion);
      if(u<.3){
        const k=u/.3;
        obj.position.copy(prev||from).lerp(dest.clone().sub(screws[0].point).add(point),k);
        if(prev)obj.position.addScaledVector(axis,1.2*(1-k)+Math.sin(k*pi)*12);
      }else obj.position.copy(head.position).addScaledVector(axis,1.2);
    }
    parts.push({key:'driver',title,obj,home,dest,q,rest:q,view,stage,tighten,duration:screws.length*410});
  };
  for(const [z,title] of [[7.5,'Shoulder'],[205,'Elbow']]){
    fixture(3,title+' screws',v(1,0,0),[z-15,z+15].flatMap(d=>[[74.6,36.58,d],[74.6,52.58,d]]),[2.24,.24]);
  }
  fixture(5,'Forearm screws',v(-1,0,0),[386.1,416.1].flatMap(d=>[[-8.48,36.58,d],[-8.48,52.58,d]]),[.86,.3]);
  fixture(7,'Wrist mount screws',v(0,1,0),[39.6,69.6].flatMap(x=>[[x,62.3,400.6],[x,62.3,416.6]]),[.94,.86]);
  fixture(9,'Wrist roll screws',v(-1,0,0),[-10.25,19.75].flatMap(y=>[[44.6,y,400.6],[44.6,y,416.6]]),[-.93,.31]);
  fixture(11,'Handle screws',v(0,0,1),[[-21.07,-5.32,21],[8.93,-5.32,21]],[2.26,.24]);
  fixture(13,'Trigger screws',v(0,1,0),[[0,16,6],[0,16,-6],[6,16,0]],[.8,.24]);
}
