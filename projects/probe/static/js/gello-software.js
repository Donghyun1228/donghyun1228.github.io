// CPU renderer for the workbench's triangle meshes. Keeps the same CAD,
// joints, picking and camera transforms without creating a WebGL context.
import * as T from './vendor/three.module.js';

const maps=new WeakMap();
function pixels(map){
  if(!maps.has(map)){
    const image=map.image;
    const {width,height}=image;
    maps.set(map,image.getContext('2d').getImageData(0,0,width,height));
  }
  return maps.get(map);
}

// Projected vertex: x, y, inverse depth, light, u/z, v/z and eye depth.
// Perspective-correct UVs keep the grid and labels attached while orbiting.
const stride=7;
export function softwareRenderer(canvas,{shadows=true}={}){
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const eye=new T.Matrix4(),sun=new T.Matrix4();
  const light=new T.Vector3(-.53,1,.34).normalize();
  const normal=new T.Vector3();
  const side=512,shadow=shadows?new Float32Array(side*side):null;
  let output,depth,vertices=new Float64Array(0);
  let width,height,zBuffer,rgba,map,texture,red,green,blue,alpha,doubleSided;

  function triangle(a,b,c){
    const p=vertices;
    const x=p[a],y=p[a+1],bx=p[b]-x,by=p[b+1]-y,cx=p[c]-x,cy=p[c+1]-y;
    const det=bx*cy-by*cx;
    if(det>=-.005&&(!doubleSided||det<=.005))return;
    const left=Math.max(0,Math.ceil(Math.min(x,p[b],p[c])-.5));
    const right=Math.min(width-1,Math.floor(Math.max(x,p[b],p[c])-.5));
    const top=Math.max(0,Math.ceil(Math.min(y,p[b+1],p[c+1])-.5));
    const bottom=Math.min(height-1,Math.floor(Math.max(y,p[b+1],p[c+1])-.5));
    if(left>right||top>bottom)return;
    const db=cy/det,dc=-by/det;
    for(let j=top;j<=bottom;j++){
      let u=((left+.5-x)*cy-(j+.5-y)*cx)/det;
      let v=((j+.5-y)*bx-(left+.5-x)*by)/det;
      for(let i=left,k=j*width+i;i<=right;i++,k++,u+=db,v+=dc){
        const w=1-u-v;
        if(u<0||v<0||w<0)continue;
        const z=w*p[a+2]+u*p[b+2]+v*p[c+2];
        if(z<=zBuffer[k])continue;
        zBuffer[k]=z;
        if(!rgba)continue;
        const idx=k*4;
        const l=w*p[a+3]+u*p[b+3]+v*p[c+3];
        let r=red,g=green,bv=blue;
        if(texture){
          const s=(w*p[a+4]+u*p[b+4]+v*p[c+4])/z;
          const t=(w*p[a+5]+u*p[b+5]+v*p[c+5])/z;
          const offset=4*(Math.floor((s-Math.floor(s))*texture.width)+
            Math.floor((t-Math.floor(t))*texture.height)*texture.width);
          r=texture.data[offset];g=texture.data[offset+1];bv=texture.data[offset+2];
        }
        rgba[idx]=r*l*alpha+rgba[idx]*(1-alpha);
        rgba[idx+1]=g*l*alpha+rgba[idx+1]*(1-alpha);
        rgba[idx+2]=bv*l*alpha+rgba[idx+2]*(1-alpha);
      }
    }
  }
  // Clip faces crossing the camera plane (especially the desktop during
  // close-ups). Reconstruct eye-space values before interpolating the cut.
  function clip(a,b,c,near,scratch){
    const p=vertices;
    const insideA=p[a+6]>=near,insideB=p[b+6]>=near,insideC=p[c+6]>=near;
    if(insideA&&insideB&&insideC)return triangle(a,b,c);
    if(!insideA&&!insideB&&!insideC)return;
    const polygon=[];
    for(const [from,to] of [[a,b],[b,c],[c,a]]){
      if(p[from+6]>=near)polygon.push(from);
      if((p[from+6]>=near)===(p[to+6]>=near))continue;
      const t=(near-p[from+6])/(p[to+6]-p[from+6]);
      const l=(1-t)/p[from+2]/near,r=t/p[to+2]/near;
      p[scratch]=width/2+l*(p[from]-width/2)+r*(p[to]-width/2);
      p[scratch+1]=height/2+l*(p[from+1]-height/2)+r*(p[to+1]-height/2);
      p[scratch+2]=1/near;
      p[scratch+3]=(1-t)*p[from+3]+t*p[to+3];
      p[scratch+4]=l*p[from+4]+r*p[to+4];
      p[scratch+5]=l*p[from+5]+r*p[to+5];
      polygon.push(scratch);
      scratch+=stride;
    }
    triangle(polygon[0],polygon[1],polygon[2]);
    if(polygon.length===4)triangle(polygon[0],polygon[2],polygon[3]);
  }
  function mesh(obj,camera){
    const geo=obj.geometry,material=obj.material;
    const {position,uv,normal:n}=geo.attributes;
    const count=position.count;
    if(vertices.length<(count+2)*stride)vertices=new Float64Array((count+2)*stride);
    const p=vertices,m=eye.multiplyMatrices(camera.matrixWorldInverse,obj.matrixWorld).elements;
    const sx=camera.projectionMatrix.elements[0]*width*.5;
    const sy=camera.projectionMatrix.elements[5]*height*.5;
    const perspective=camera.isPerspectiveCamera;
    const e=obj.matrixWorld.elements;
    doubleSided=material.side===T.DoubleSide||!rgba;
    map=material.map;
    texture=rgba&&map?pixels(map):null;
    if(rgba){
      const color=material.color.clone();
      if(material.emissive)color.add(material.emissive);
      color.convertLinearToSRGB();
      red=255*color.r;green=255*color.g;blue=255*color.b;
      alpha=material.opacity;
    }
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,inFront=false,clipped=false;
    for(let i=0,k=0;i<count;i++,k+=stride){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const d=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
      p[k+6]=d;
      if(d>=camera.near)inFront=true;
      else if(perspective)clipped=true;
      const scale=perspective?1/Math.max(camera.near,d):1;
      const px=width*.5+(m[0]*x+m[4]*y+m[8]*z+m[12])*sx*scale;
      const py=height*.5-(m[1]*x+m[5]*y+m[9]*z+m[13])*sy*scale;
      p[k]=px;p[k+1]=py;p[k+2]=perspective?scale:camera.far-d;
      minX=Math.min(minX,px);maxX=Math.max(maxX,px);
      minY=Math.min(minY,py);maxY=Math.max(maxY,py);
      if(!rgba)continue;
      if(material.isMeshBasicMaterial)p[k+3]=1;
      else{
        const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
        normal.set(e[0]*nx+e[4]*ny+e[8]*nz,e[1]*nx+e[5]*ny+e[9]*nz,e[2]*nx+e[6]*ny+e[10]*nz);
        const diffuse=Math.max(0,normal.dot(light));
        p[k+3]=.69+.10*normal.y+.28*diffuse+.23*material.metalness*diffuse**8;
      }
      if(texture){
        p[k+4]=uv.getX(i)*map.repeat.x*scale;
        p[k+5]=(1-uv.getY(i))*map.repeat.y*scale;
      }
    }
    if(!inFront||(!clipped&&(minX>=width||minY>=height||maxX<0||maxY<0)))return;
    const indices=geo.index?.array;
    if(clipped){
      const length=indices?indices.length:count;
      for(let i=0;i<length;i+=3)clip((indices?indices[i]:i)*stride,
        (indices?indices[i+1]:i+1)*stride,(indices?indices[i+2]:i+2)*stride,camera.near,count*stride);
    }else if(indices){
      for(let i=0;i<indices.length;i+=3)triangle(indices[i]*stride,indices[i+1]*stride,indices[i+2]*stride);
    }else for(let i=0;i<count*stride;i+=3*stride)triangle(i,i+stride,i+2*stride);
  }

  function shade(camera,source){
    // Reconstruct visible points from depth and look up the sun's depth.
    const m=sun.multiplyMatrices(source.matrixWorldInverse,camera.matrixWorld).elements;
    const factor=side/(2*source.right),bias=2.5/factor;
    const fx=2/(width*camera.projectionMatrix.elements[0]),fy=2/(height*camera.projectionMatrix.elements[5]);
    for(let y=0,k=0;y<height;y++){
      const dy=(height*.5-y-.5)*fy;
      for(let x=0;x<width;x++,k++){
        if(depth[k]===0)continue;
        const d=1/depth[k],dx=(x+.5-width*.5)*fx;
        const u=Math.floor(side*.5+((m[0]*dx+m[4]*dy-m[8])*d+m[12])*factor);
        const v=Math.floor(side*.5-((m[1]*dx+m[5]*dy-m[9])*d+m[13])*factor);
        if(u<0||v<0||u>=side||v>=side)continue;
        if(shadow[v*side+u]>source.far+(m[2]*dx+m[6]*dy-m[10])*d+m[14]+bias){
          rgba[4*k]*=.79;rgba[4*k+1]*=.8;rgba[4*k+2]*=.82;
        }
      }
    }
  }

  function render(scene,camera,dirty=true){
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    const key=shadows&&scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
    if(key&&dirty){
      const source=key.shadow.camera;
      source.position.copy(key.position);
      source.lookAt(0,0,0);
      source.updateProjectionMatrix();
      source.updateMatrixWorld();
      width=height=side;zBuffer=shadow;shadow.fill(0);rgba=null;
      scene.traverseVisible(obj=>{if(obj.isMesh&&obj.castShadow)mesh(obj,source);});
    }
    width=canvas.width;height=canvas.height;
    if(!output||output.width!==width||output.height!==height){
      output=ctx.createImageData(width,height);
      depth=new Float32Array(width*height);
    }
    zBuffer=depth;depth.fill(0);
    rgba=output.data;
    new Uint32Array(rgba.buffer).fill(0xffe1e7e6);
    const overlay=[];
    scene.traverseVisible(obj=>{
      if(!obj.isMesh)return;
      if(obj.material.opacity<1)overlay.push(obj);
      else mesh(obj,camera);
    });
    if(key)shade(camera,key.shadow.camera);
    for(const obj of overlay)mesh(obj,camera);
    ctx.putImageData(output,0,0);
  }
  return {render};
}
