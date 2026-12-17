// CAD geometry is stored in metres. The workbench uses millimetres with Y up.
import * as T from './vendor/three.module.js';
import {softwareRenderer} from './gello-software.js';

export const v = (x,y,z) => new T.Vector3(x,y,z);
export const pi = Math.PI;
export const group = () => new T.Group();
export const mat = (color,roughness=.65,metalness=0) => new T.MeshStandardMaterial({color,roughness,metalness});
export const black = mat(0x25272b,.42,.15);
export const steel = mat(0xa5adb4,.32,.78);
export const bone = mat(0xf1e4c9);
export const orange = mat(0xe57832);
export const mint = mat(0x7bbdb0);
export function mesh(geometry,material) {
  const m = new T.Mesh(geometry,material);
  m.receiveShadow = m.castShadow = true;
  return m;
}
export function put(parent,obj,x=0,y=0,z=0) {
  parent.add(obj);
  obj.position.set(x,y,z);
  return obj;
}
export function box(x,y,z,material,r=0) {
  return mesh(r ? new T.RoundedBoxGeometry(x,y,z,2,r) : new T.BoxGeometry(x,y,z),material);
}
export function cylinder(r,h,material,segments=32) {
  return mesh(new T.CylinderGeometry(r,r,h,segments),material);
}
export function texture(w,h,draw) {
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1440/Math.max(w,h));
  canvas.width=Math.round(w*scale);
  canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.scale(canvas.width/w,canvas.height/h);
  draw(ctx,w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=2;
  return map;
}
export function decal(parent,map,x,y,z,width,depth) {
  const face=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshStandardMaterial({map,transparent:true}));
  face.rotation.x=-pi/2;
  face.receiveShadow=true;
  return put(parent,face,x,y,z);
}
const url = name => new URL('../models/gello/'+name,import.meta.url);
export async function assets(file) {
  const response=await fetch(url(file+'.glb.gz'));
  if (!response.ok) throw Error('Missing model '+file);
  const data=await response.arrayBuffer();
  const bytes=new Uint8Array(data);
  const buffer=bytes[0]===31
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : data;
  const {scene}=await new T.GLTFLoader().parseAsync(buffer,'');
  const geometries={};
  scene.traverse(child=>{
    if (!child.isMesh) return;
    const geometry=child.geometry.scale(1000,1000,1000);
    geometry.computeBoundingBox();
    geometries[child.name]=geometry;
  });
  return geometries;
}
export async function urdf() {
  const response=await fetch(url('ur10e.urdf'));
  if(!response.ok)throw Error('Missing URDF');
  const doc=new DOMParser().parseFromString(await response.text(),'text/xml');
  if(!doc.querySelector('robot > joint'))throw Error('Invalid URDF');
  return doc;
}

function gpuRenderer(layer){
  const renderer=new T.WebGLRenderer({canvas:layer,antialias:false,alpha:false});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  let environment;
  try{
    const pmrem=new T.PMREMGenerator(renderer);
    const room=new T.RoomEnvironment();
    try{environment=pmrem.fromScene(room,.045);}
    finally{room.dispose();pmrem.dispose();}
  }catch(error){
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }
  return {
    setSize:(w,h)=>renderer.setSize(w,h,false),
    render(scene,camera,dirty){
      scene.environment=environment.texture;
      renderer.shadowMap.needsUpdate=dirty;
      renderer.render(scene,camera);
    },
    dispose(scenes,lost){
      // Release Three's geometry/material listeners as well as render targets.
      // The CPU-side data stays usable by either renderer.
      const resources=new Set();
      for(const scene of scenes){
        scene.environment=null;
        scene.traverse(obj=>{
          if(obj.geometry)resources.add(obj.geometry);
          if(obj.material)resources.add(obj.material);
          if(obj.material?.map)resources.add(obj.material.map);
          if(obj.shadow?.map){
            resources.add(obj.shadow.map);
            obj.shadow.map=null;
          }
        });
      }
      for(const resource of resources)resource.dispose();
      environment.dispose();
      renderer.dispose();
      if(!lost)renderer.forceContextLoss();
    }
  };
}

// Keep the input surface, camera and models alive when the renderer changes.
// Linux starts on CPU because some driver resets interrupt the whole desktop.
export function studio(canvas,mode=/Linux/i.test(navigator.platform+' '+navigator.userAgent)?'cpu':'gpu',createGPU=gpuRenderer) {
  const scenes=[];
  let renderer,layer,onFallback,dirty=true;
  function retire(lost){
    if(!layer)return;
    const old=layer;
    layer=null;
    old.remove();
    renderer?.dispose(scenes,lost);
  }
  function fallback(){
    // A lost context can also reject teardown calls.
    try{retire(true);}catch{}
    dirty=true;
    renderer=softwareRenderer(canvas);
    resize();
    onFallback?.();
  }
  function select(next){
    if(renderer&&next===(layer?'gpu':'cpu'))return;
    if(next==='cpu'){
      try{retire(false);}catch{fallback();return;}
      renderer=softwareRenderer(canvas);
    }else{
      const surface=document.createElement('canvas');
      surface.className='sim-gpu';
      surface.setAttribute('aria-hidden','true');
      // Ignore delayed events from a surface intentionally retired by the user.
      surface.addEventListener('webglcontextlost',event=>{
        event.stopImmediatePropagation();
        if(layer===surface)fallback();
      },{once:true});
      try{
        renderer=createGPU(surface);
        layer=surface;
        canvas.after(layer);
      }catch{
        fallback();
        return;
      }
    }
    dirty=true;
    resize();
  }
  const camera=new T.PerspectiveCamera(34,1,1,12000);
  const ray=new T.Raycaster();
  function world(size) {
    const scene=new T.Scene();
    scene.background=new T.Color(0xe6e7e1);
    scenes.push(scene);
    scene.environmentIntensity=.34;
    scene.add(new T.HemisphereLight(0xfffaff,0xc6b6a1,.72));
    const key=put(scene,new T.DirectionalLight(0xfff1dc,1.7),-.53*size,size,.34*size);
    key.castShadow=true;
    const s=key.shadow;
    Object.assign(s.camera,{left:-size,right:size,top:size,bottom:-size,near:1,far:3*size});
    s.mapSize.set(768,768);
    s.bias=-.00014;
    s.normalBias=size*.001;
    put(scene,new T.DirectionalLight(0xd6eaff,.58),.2*size,.65*size,-size);
    return scene;
  }
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(devicePixelRatio,1.25,Math.sqrt((layer?900000:490000)/(w*h)));
    const width=Math.floor(w*ratio),height=Math.floor(h*ratio);
    if(layer)renderer.setSize(width,height,false);
    else if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  function pointer(x,y) {
    ray.setFromCamera({x:x/canvas.clientWidth*2-1,y:1-y/canvas.clientHeight*2},camera);
    return ray;
  }
  function screen(point) {
    const p=point.clone().project(camera);
    return [(p.x+1)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2];
  }
  select(mode);
  return {camera,world,resize,pointer,screen,select,
    changed(){dirty=true;},
    render(scene){
      try{
        renderer.render(scene,camera,dirty);
        dirty=false;
      }catch(error){
        if(!layer)throw error;
        console.warn('WebGL rendering stopped',error);
        fallback();
      }
    },
    get software(){return !layer;},
    onFallback:fn=>{onFallback=fn;}
  };
}

// Fine grain and cutting-guide artwork are generated once on the material maps.
export function bench(scene) {
  const wood=mat(0xffffff,.64);
  wood.map=texture(1536,1024,(c,w,h)=>{
    c.fillStyle='#b28b68';c.fillRect(0,0,w,h);
    let seed=188;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let row=0;row<6;row++) {
      const y=row*h/6;
      c.fillStyle='rgba(100,49,17,'+rand()*.11+')';
      c.fillRect(0,y,w,h/6);
      for(let i=0;i<1300;i++) {
        const x=rand()*w,b=y+rand()*h/6;
        c.strokeStyle=rand()>.5?'#74381115':'#ffe7b92b';
        c.lineWidth=.2+rand()*.8;
        c.beginPath();
        c.moveTo(x,b);
        c.bezierCurveTo(x+70,b-4,x+220,b+5,x+rand()*600,b+Math.sin(b)*5);
        c.stroke();
      }
    }
  });
  wood.map.wrapS=wood.map.wrapT=T.RepeatWrapping;
  wood.map.repeat.set(4,4);
  put(scene,box(3600,32,2600,wood),0,-19,0);
  const pad=mat(0x235e58);
  put(scene,box(700,3,460,pad,1.45),0,-1.55,0);
  const grid=texture(2800,1840,(c,w,h)=>{
    c.fillStyle='#306f68';c.fillRect(0,0,w,h);
    c.translate(80,80);
    c.strokeStyle='#d6f3df';
    c.fillStyle='#ecf5df';
    c.font='bold 13px monospace';
    for(let i=0;i<=66;i++) {
      c.lineWidth=i%5===0?2:1;
      c.globalAlpha=i%5===0?.45:.24;
      c.beginPath();
      c.moveTo(40*i,0);c.lineTo(40*i,1680);
      if(i<=42){c.moveTo(0,40*i);c.lineTo(2640,40*i);}
      c.stroke();
      if(i%5===0) {
        c.fillText(i,i*40-4,-11);
        c.fillText(i,i*40-4,1702);
        if(i<42)c.fillText(i,-25,i*40+5);
      }
    }
    c.globalAlpha=.75;
    c.lineWidth=3;
    c.strokeRect(-44,-44,2728,1768);
    c.font='bold 22px monospace';
    c.fillText('ProBE   /   ROBOTICS LAB',14,1662);
    c.font='17px monospace';c.fillText('10 mm',2550,1662);
  });
  decal(scene,grid,0,.02,0,700,460);
  return wood;
}

export function tray(scene,x,z,w,d) {
  const frame=mat(0xe7ddc9,.52);
  const liner=mat(0xb9ad98,.9);
  const t=put(scene,group(),x,0,z);
  put(t,box(w,5,d,frame,2.3),0,2.6,0);
  put(t,box(w-5,1,d-5,liner),0,5,0);
  for(const s of [-1,1]) {
    put(t,box(w,13,4,frame,1.8),0,7,s*(d/2-2));
    put(t,box(4,13,d,frame,1.8),s*(w/2-2),7,0);
  }
  return t;
}
