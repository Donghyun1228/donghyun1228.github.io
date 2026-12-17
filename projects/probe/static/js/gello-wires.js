import * as T from './vendor/three.module.js';
import {v,pi,group,mesh,mat,box,put,black} from './gello-art.js';

const insulation=[mat(0x211f22),mat(0xca3225),mat(0xfdba30)];
const ivory=mat(0xf2efe5);
const radial=7, samples=8;

// Route guides in each servo's local CAD frame (mm). Each list runs from
// the socket towards free space. The last two guides bend round the link.
// Keeping the guides on the motors also works on the moving leader.
const routes=[
  [
    [[3,8,-17],[3,8,-19],[3,11,-20],[3,12.3,-18],[3,12.5,-14],[3,15,-9],[3,20,-2],[5,36,-1],[5,65,-8]],
    [[2,8,-17],[2,8,-24],[2,8,-30],[-3,11,-36],[-15,16,-36]]
  ],
  [
    [[2,-8,-17],[2,-8,-24],[2,-8,-30],[9,-9,-35],[28,-9,-32],[93,-10,-28]],
    [[2,8,-17],[2,8,-24],[2,8,-30],[9,9,-35],[28,9,-32],[83,10,-28]]
  ],
  [
    [[2,-8,-17],[2,-8,-24],[2,-8,-33],[-9,-15,-39],[-25,-19,-29],[-37,-25,2]],
    [[3,8,-17],[3,8,-22],[3,8,-28],[14,12,-30],[42,17,-24],[105,19,-19],[158,24,-16],[202,44,-15]]
  ],
  [
    [[3,-8,-17],[3,-8,-22],[3,-8,-29],[-10,-9,-36],[-33,3,-30],[-42,24,-5]],
    [[3,-8,-17],[3,-8,-24],[3,-8,-31],[9,-16,-37],[24,-24,-32]]
  ],
  [
    [[3,8,-17],[3,8,-24],[3,8,-31],[0,18,-38],[-5,34,-29]],
    [[3,8.7,-17],[3,8.7,-24],[3,8.7,-32],[13,10,-38],[33,10,-39]]
  ],
  [
    [[3,-8.7,-17],[3,-8.7,-24],[3,-8.7,-32],[1,-19,-38],[-1,-34,-29]],
    [[3,8,-17],[3,8,-22],[3,8,-30],[3,0,-37],[3,-21,-37],[3,-46,-31]]
  ]
];

// One tube frame per bundle, reused across the three insulated conductors.
// Sample each span separately so a long run can't skip a short slot guide.
function harness(parent,mini,count){
  const n=(count-1)*samples;
  const path=new T.CatmullRomCurve3([v(),v(1,0,0)]);
  const tubes=(mini?[black]:insulation).map(material=>{
    const geo=new T.TubeGeometry(path,n,1,radial,false);
    parent.add(mesh(geo,material));
    return geo;
  });
  const point=v(),tangent=v(),normal=v(),binormal=v(),offset=v(),dir=v();
  function bend(points){
    path.points=points;
    normal.set(0,1,0);
    for(let j=0;j<=n;j++){
      const t=j/n;
      path.getPoint(t,point);
      path.getTangent(t,tangent);
      if(j===0 && Math.abs(tangent.y)>.9)normal.set(1,0,0);
      binormal.crossVectors(tangent,normal).normalize();
      normal.crossVectors(binormal,tangent);
      tubes.forEach(({attributes},i)=>{
        const phase=i*2*pi/3;
        offset.copy(point);
        if(!mini)offset.addScaledVector(normal,.78*Math.cos(phase)).addScaledVector(binormal,.78*Math.sin(phase));
        for(let k=0;k<=radial;k++){
          const a=k*2*pi/radial,r=mini?1.36:.64;
          dir.copy(normal).multiplyScalar(-Math.cos(a)).addScaledVector(binormal,Math.sin(a));
          const index=j*(radial+1)+k;
          attributes.normal.setXYZ(index,dir.x,dir.y,dir.z);
          attributes.position.setXYZ(index,offset.x+r*dir.x,offset.y+r*dir.y,offset.z+r*dir.z);
        }
      });
    }
    for(const geo of tubes){
      geo.attributes.position.needsUpdate=geo.attributes.normal.needsUpdate=true;
      geo.computeBoundingSphere();
    }
  }
  return bend;
}

function plug(parent,position,q){
  const body=put(parent,group(),...position);
  body.quaternion.copy(q);
  put(body,box(7.2,3.0,3.4,ivory,.35));
  put(body,box(4,.6,2,ivory,.22),0,1.46,0);
  return body;
}

export function wiring(scene,parts,live,ports){
  const views=[[1,.5],[-2.38,.3],[2.42,.32],[.7,.53],[.9,.95],[-1,.36],[2.4,.28]];
  const origin=new T.Matrix4();
  const transform=(list,motor)=>list.map(p=>v(...p).applyMatrix4(motor.matrixWorld).applyMatrix4(origin));
  const names=['Base','Shoulder','Elbow','Wrist 1','Wrist 2','Wrist 3','Trigger'];
  const leads=[];
  function end(title,dest,q,view,travel=39,type='TTL'){
    const home=dest.clone().add(v(0,0,-travel).applyQuaternion(q));
    const obj=type==='TTL'?plug(scene,home,q):put(scene,group(),...home);
    if(type!=='TTL'){
      const usb=type==='USB';
      put(obj,box(usb?11:8,usb?5:8,11,black,1.6));
      put(obj,box(usb?8:5,usb?3:5,3,ivory,1),0,0,6);
    }
    return {key:'wire',title,home,dest,obj,rest:q,q,view,type};
  }
  function connect(points,split,first,last){
    const cable=put(scene,group());
    const bend=harness(cable,last.type!=='TTL',points.length);
    function update(){
      const tail=last.obj.position.clone().sub(last.dest);
      const head=first?.obj.position.clone().sub(first.dest);
      const path=points.map((p,j)=>{
        const point=p.clone();
        if(head)point.addScaledVector(head,1-T.MathUtils.smoothstep(j,2,split));
        return point.addScaledVector(tail,T.MathUtils.smoothstep(j,split-1,points.length-3));
      });
      if(first?.base)first.base(path);
      bend(path);
    }
    if(first){
      last.paired=parts.length;
      parts.push({...first,cable,start:points.at(-1),update});
    }
    parts.push({...last,cable:first?null:cable,start:points[0],update});
  }
  // At the base the cable folds into the channel under the motor. Guide
  // the keyed connector down the side first, then in under the housing.
  function baseEnd(points,sign){
    const path=transform([[3,sign*33,-6],[3,sign*17,-8],[3,sign*12.45,-12],[3,sign*12.45,-17],[3,sign*8,-17]],ports[0]);
    const q=ports[0].getWorldQuaternion(new T.Quaternion());
    const item=end('Base motor',points[0],q,[1.02,sign===1?.9:.5]);
    item.home=path[0];
    item.place=t=>{
      const s=Math.min(t*4,3.99999),j=Math.floor(s);
      item.obj.position.copy(path[j]).lerp(path[j+1],s-j);
    };
    item.base=line=>{
      const dist=item.obj.position.distanceTo(item.dest);
      const t=T.MathUtils.clamp(dist/4.45,0,1);
      for(let j=1;j<=6;j++){
        const offset=points[6].clone().sub(points[0]).normalize();
        line[j].copy(points[j]).lerp(item.obj.position.clone().addScaledVector(offset,2*j),t);
      }
    };
    return item;
  }
  routes.forEach(([a,b],i)=>{
    const path=()=>[...transform(a,ports[i]),...transform(b,ports[i+1]).reverse()];
    const points=path();
    const endpoint=(j,p)=>end(names[j]+' motor',p,ports[j].getWorldQuaternion(new T.Quaternion()),views[j]);
    const first=i?endpoint(i,points[0]):baseEnd(points,1);
    const last=endpoint(i+1,points.at(-1));
    first.title='J'+(i+1)+' → J'+(i+2)+' · '+names[i];
    last.title='J'+(i+1)+' → J'+(i+2)+' · '+names[i+1];
    connect(points,a.length,first,last);
    // In the vertical-tool pose the last two wrist joints are turned
    // relative to the build jig. Wrap the slack around the outside corner.
    const mounted=()=>{
      const line=path();
      if(i===3)line.splice(3,3,...transform([[76,-23,-16],[65,-54,-12],[39,-54,-15],[26,-41,-29]],ports[4]));
      if(i===4)line.splice(4,1,...transform([[-19,21,-39],[-35,8,-30],[-35,-18,-17],[-26,-35,-6]],ports[4]));
      return line;
    };
    const follow=harness(live,true,mounted().length);
    leads.push(()=>follow(mounted()));
  });

  const up=new T.Quaternion().setFromAxisAngle(v(1,0,0),pi/2);
  const front=new T.Quaternion().setFromAxisAngle(v(0,1,0),pi);
  const header=(title,p)=>end(title,p,up,[.47,.68],26);
  const feed=transform(routes[0][0].slice(0,7).map(([x,y,z])=>[x,-y,z]),ports[0]);
  feed.push(v(62,21,13),v(68,27,30),v(67,23,45),v(67,19,51));
  connect(feed,7,baseEnd(feed,-1),header('Base → power hub',feed.at(-1)));
  const link=[v(34,26,51),v(34,35,51),v(39,40,51),v(48,36,51),v(52,27,51),v(52,19,51)];
  connect(link,3,header('TTL · U2D2',link[0]),header('TTL · power hub',link.at(-1)));
  // The host and adapter sit outside the robot's mounting plate.
  const usb=[v(33,11,157),v(33,10,146),v(27,8,131),v(34,16,110),v(34,16,98)];
  connect(usb,3,end('USB · host PC',usb[0],new T.Quaternion(),[-.76,.77],24,'USB'),end('USB · U2D2',usb.at(-1),front,[.85,.74],23,'USB'));
  const dc=[v(97,12,163),v(97,11,144),v(75,10,128),v(71,15.5,112),v(71,15.5,100)];
  connect(dc,3,null,end('DC · power hub',dc.at(-1),front,[.85,.74],26,'DC'));
  for(const line of [feed,link]){
    harness(live,true,line.length)(line.map(p=>p.clone().add(v(-52,24,20))));
  }
  return ()=>{
    origin.copy(live.matrixWorld).invert();
    for(const update of leads)update();
  };
}
