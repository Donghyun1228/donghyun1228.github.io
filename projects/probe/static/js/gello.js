import {probeMonitor} from './gello-probe.js?v=2';
import {session} from './gello-session.js';
import * as T from './vendor/three.module.js';
import {studio,assets,urdf,v} from './gello-art.js';
import {buildKit} from './gello-kit.js?v=2';
async function loadRobot(){
  const [geo,doc,{robotWorld}]=await Promise.all([assets('ur10e'),urdf(),import('./gello-ur.js?v=3')]);
  return (ctx,kit)=>robotWorld(ctx,geo,doc,kit);
}

const get=name=>document.getElementById('sim-'+name);
const canvas=get('view');
const sim=canvas.closest('.sim');
const {clamp}=T.MathUtils;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const distance=([x,y],[u,w])=>Math.hypot(x-u,y-w);

const tutorials={
  stack:[
    ['Line up the gripper','Move the ring over a cube until it turns green. Lower to 3 cm.'],
    ['Pick up and move','Click to grip, lift to 9 cm or higher and drag over the other cube.'],
    ['Finish the stack','Lower to 9 cm and click to release.']
  ],
  hang:[
    ['Pinch one edge','Align with the gold mark on the right rim. Lower to 3 cm and click.'],
    ['Tilt the roll','Lift to 30 cm. Right-drag up to 60° or use the wrist slider. Q and E adjust by 5°.'],
    ['Thread the lower peg','Move to the gold ring. Once the peg enters the roll, drag right until the ring turns green and click to release.'],
    ['Back out of the roll','Once the tape settles, drag left or scroll up until the fingers clear the peg.']
  ],
  lemon:[
    ['Pick up the lemon','Move over the lemon, lower to 3 cm and click to grip.'],
    ['Clear the rim','Lift to 9 cm and move to the center of the plate.'],
    ['Release gently','Click to open at 9 cm. If the lemon rolls away, pick it up again.']
  ],
  stapler:[
    ['Make a pressing tip','Click to close the gripper above the table.'],
    ['Aim for the lever','Align the ring with the gold mark at the front of the blue lever.'],
    ['Push straight down','Scroll down until the lever bottoms out. Keep the jaws closed.'],
    ['Lift off the stapler','Scroll back up to 17 cm so the lever can spring back.']
  ]
};

let audio;
function clickSound(){
  if(!audio || audio.state!=='running')return;
  for(const [freq,delay] of [[1430,0],[610,.027]]){
    const oscillator=audio.createOscillator(),volume=audio.createGain();
    const time=audio.currentTime+delay;
    oscillator.type='triangle';
    oscillator.frequency.setValueAtTime(freq,time);
    oscillator.frequency.exponentialRampToValueAtTime(freq*.45,time+.035);
    volume.gain.setValueAtTime(.12,time);
    volume.gain.exponentialRampToValueAtTime(.0001,time+.055);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(time);
    oscillator.stop(time+.06);
  }
}

function start(ctx,kit,ur,graphics) {
  const {camera,screen,pointer}=ctx;
  let task='stack';
  const taskButtons=[...get('tasks').querySelectorAll('button')];
  const taskName=()=>taskButtons.find(button=>button.dataset.task===task).textContent;
  const timer=session(get,{reset:()=>ur?.reset(task),get won(){return !!ur?.won;}});
  const probe=probeMonitor(get,timer,reduced);
  const display=get('display');
  let notice;
  function syncDisplay(failed){
    display.value=ctx.software?'cpu':'gpu';
    // Never opt a Linux user back into WebGL on a subsequent page load.
    try{
      if(ctx.software)sessionStorage.setItem('gello-cpu','1');
      else sessionStorage.removeItem('gello-cpu');
    }catch{}
    clearTimeout(notice);
    get('fallback').hidden=!failed;
    if(failed)notice=setTimeout(()=>get('fallback').hidden=true,5000);
  }
  ctx.onFallback(()=>{syncDisplay(true);invalidate();});
  syncDisplay(graphics==='gpu'&&ctx.software);
  display.onchange=()=>{
    const wanted=display.value;
    ctx.select(wanted);
    syncDisplay(wanted==='gpu'&&ctx.software);
    canvas.focus({preventScroll:true});
    invalidate();
  };
  const parts=kit.parts;
  const current=()=>parts[step];
  let step=0,driving=false,drag,selected=false;
  const cameraMenu=get('camera');
  const mounted=()=>driving&&['Tripod','Wrist'].includes(cameraMenu.value);
  let snap,flight,frame,hover,reportDelay,scroll=0;
  let view={target:v(),yaw:0,elevation:1,distance:700};
  function frameView(smooth=true){
    const part=current();
    let next;
    const preset=(target,yaw,elevation,distance,width)=>({
      target,yaw,elevation,distance:Math.max(distance,width/camera.aspect)
    });
    if(driving){
      const close=task==='hang'?preset(v(786,214,25),-.10,.72,1300,1370):
        task==='stapler'?preset(v(794,210,58),.28,.79,1160,1200):preset(v(790,165,25),.04,1.09,1200,1250);
      next=cameraMenu.value==='Close-up'?close:preset(v(420,357,0),.20,.38,2140,2740);
    }else if(!part){
      next=preset(v(204,126,-42),.48,.39,702,943);
    }else if(part.view){
      const center=part.dest.clone().lerp(part.home,part.tighten?1.23:.5);
      next=preset(center,...part.view,part.tighten?275:182,part.tighten?270:218);
    }else if(step<3){
      next=preset(v(-10,12,0),.14,.9,685,1120);
    }else{
      next=preset(v(38,83,0),.12,.58,813,1260);
    }
    if(!smooth||reduced.matches){view=next;flight=null;}
    else{
      next.yaw=view.yaw+Math.atan2(Math.sin(next.yaw-view.yaw),Math.cos(next.yaw-view.yaw));
      flight={from:view,to:next,time:performance.now()};
    }
    invalidate();
  }
  let previous=-Infinity,visible=true,focused=true,loading=false,paused=false;
  const guide=get('tutorial');
  function invalidate(){
    if(!frame&&!paused)frame=requestAnimationFrame(draw);
  }
  function activity(){
    paused=!visible||!focused||document.hidden||loading||guide.open||!get('result').hidden;
    sim.classList.toggle('inactive',paused);
    timer.suspend(paused);
    probe.draw();
    if(paused){
      cancelAnimationFrame(frame);
      frame=0;
    }else invalidate();
  }
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    activity();
  }).observe(canvas);
  document.addEventListener('visibilitychange',activity);
  window.addEventListener('blur',()=>{focused=false;activity();});
  window.addEventListener('focus',()=>{focused=true;activity();});
  function marker(name,point){
    const el=get(name);
    el.hidden=!point;
    if(!point)return;
    const [x,y]=screen(point);
    el.style.left=x+'px';
    el.style.top=y+'px';
  }
  function direction(part){
    const arrow=get('arrow');
    arrow.hidden=true;
    if(!part||selected||snap||flight)return;
    const [x,y]=screen(part.home),[u,w]=screen(part.dest);
    const len=Math.hypot(u-x,w-y);
    if(len<68)return;
    Object.assign(arrow.style,{
      left:x+24*(u-x)/len+'px',top:y+24*(w-y)/len+'px',
      width:len-49+'px',transform:'rotate('+Math.atan2(w-y,u-x)+'rad)'
    });
    arrow.hidden=false;
  }
  function draw(now){
    frame=0;
    if(paused)return;
    if(now-previous<(ctx.software?65:39)){invalidate();return;}
    previous=now;
    if(flight){
      const {from,to,time}=flight;
      const t=1-(1-clamp((now-time)/475,0,1))**3;
      view={target:from.target.clone().lerp(to.target,t)};
      for(const key of ['yaw','elevation','distance'])view[key]=T.MathUtils.lerp(from[key],to[key],t);
      if(t===1)flight=null;
      else invalidate();
    }
    const {target,yaw,elevation,distance:r}=view;
    camera.position.setFromSphericalCoords(r,Math.PI/2-elevation,yaw).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    if(snap){
      ctx.changed();
      const p=current();
      const t=reduced.matches?1:clamp((now-snap.time)/(p.duration||260),0,1);
      const k=1-(1-t)**3;
      if(p.tighten)p.tighten(t,snap.from);
      else if(p.place)p.place(T.MathUtils.lerp(snap.travel,1,k));
      else{
        p.obj.position.copy(snap.from).lerp(p.dest,k);
        if(!p.start)p.obj.position.y+=Math.sin(t*Math.PI)*4;
        p.obj.quaternion.copy(snap.q).slerp(p.q,k);
      }
      kit.updateCable(p);
      if(t===1){
        snap=null;
        clickSound();
        const old=step++;
        if(!current())timer.pause();
        arrange();
        if(old===2 || step>=14)frameView();
      }else invalidate();
    }
    if(driving){
      const falling=ur.falling;
      if(ur.tick(now))invalidate();
      if(falling&&!ur.falling)hud();
    }
    const fov=mounted()?(cameraMenu.value==='Wrist'?78:73):34;
    if(camera.fov!==fov){
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    if(mounted()){
      ur.view(camera,cameraMenu.value);
      camera.updateMatrixWorld();
    }
    const part=driving?null:current();
    marker('marker',part&&!snap&&!selected?part.home:null);
    marker('port',part&&!snap?part.dest:null);
    direction(part);
    ctx.render(driving?ur.scene:kit.scene);
  }
  function hud(){
    const p=current();
    const [progress,name,tip]=driving?ur.status():[step,p?.title||'GELLO assembled',
      !p?'Installation adds 30 min. Teleoperation starts on your first input.':
      snap&&p.tighten?'The driver tightens this group automatically.':
      selected?'Release at the mint ring, or click it to finish.':
      !step?'Drag the motor from the gold ring to the mint ring to start.':
      p.tighten?'Drag the tip to the screw in the mint ring. Release to tighten the set.':
      p.start?'Drag the plug along the arrow into the mint socket.':'Drag the gold-ringed part to the mint ring.'];
    get('pick-label').textContent=!step?'Start here':p?.tighten?'Driver tip':'';
    get('drop-label').textContent=!step?'Place here':selected?'Drop here':'';
    get('count').textContent=driving?'UR10e  /  '+taskName():p?(p.start?'Wiring':p.tighten?'Fasten':'Assembly')+'   '+String(step+1).padStart(2,'0')+' / '+parts.length:'Assembly complete';
    get('action').textContent=name;
    if(!driving && p?.key==='XL')get('count').textContent+=step===12?'   ·   XL330-M077':'   ·   XL330-M288';
    get('tip').textContent=tip;
    get('progress').max=driving?4:parts.length;
    get('progress').value=progress;
    get('percent').hidden=driving;
    get('percent').textContent=Math.round(100*step/parts.length)+'%';
    get('undo').hidden=driving;
    get('undo').disabled=step===0;
    get('controls').hidden=!driving;
    get('tasks').hidden=!driving;
    get('wrist').hidden=get('tilt-help').hidden=!driving||task!=='hang';
    if(driving&&task==='hang'){
      get('tilt').value=ur.tilt;
      get('tilt').disabled=ur.locked||ur.returning||ur.won;
      get('degrees').textContent=ur.tilt+'°';
    }
    // Keep the wrist and trigger visible while fitting the distal parts.
    get('probe').classList.toggle('clear-wrist',!driving&&step>=5&&step<14);
    get('next').hidden=driving||!!p;
    if(driving){
      get('grip').disabled=ur.won||ur.returning;
      get('grip').textContent=ur.closed?'Open jaws':'Close jaws';
      get('height').textContent=Math.round(ur.hand.y/10)+' cm';
      get('down').disabled=ur.won||ur.returning||ur.locked||ur.hand.y<=30;
      get('up').disabled=ur.won||ur.falling||ur.locked||ur.hand.y>=530;
    }
    const controls=driving?['Drag','to move','Click','to grip','for height']:
      !p?['Drag','to rotate','Enter','to install','to zoom']:
      ['Drag',p.tighten?'the driver tip':p.start?'the plug':'the part','Or click','gold, then mint','to zoom'];
    ['drag-key','drag-help','click-key','click-help','scroll-help'].forEach((id,i)=>{
      if(get(id).textContent!==controls[i])get(id).textContent=controls[i];
    });
  }
  function highlight(part){
    if(hover===part)return;
    if(hover?.finish)hover.finish.material.emissive.set(0);
    hover=part;
    if(hover?.finish)hover.finish.material.emissive.set(0x68501a);
    canvas.style.cursor=hover?'pointer':'grab';
    invalidate();
  }
  function arrange(){
    highlight(null);
    selected=false;
    snap=drag=null;
    get('port').classList.remove('matched');
    kit.arrange(step);
    ctx.changed();
    hud();
    invalidate();
  }
  function report(){
    timer.summary();
    get('result-task').textContent='UR10e  /  '+taskName();
    sim.classList.add('show-result');
    get('result').hidden=false;
    get('result').focus({preventScroll:true});
    get('home').disabled=true;
    activity();
  }
  async function mode(drive){
    if(loading)return;
    if(drive&&!ur){
      loading=true;
      activity();
      get('loading').textContent='Loading the UR10e…';
      get('loading').hidden=false;
      sim.inert=true;
      try{
        const create=await loadRobot();
        ur=create(ctx,kit);
      }catch(error){
        console.error(error);
        get('tip').textContent='Could not load the UR10e. Select Teleoperate to retry.';
        return;
      }finally{
        sim.inert=false;
        get('loading').hidden=true;
        loading=false;
        activity();
        canvas.focus({preventScroll:true});
      }
    }
    clearTimeout(reportDelay);
    sim.classList.remove('show-result');
    get('result').hidden=true;
    get('home').disabled=false;
    timer.mode(drive,!current());
    activity();
    driving=drive;
    cameraMenu.value=drive&&task!=='stack'?'Close-up':'Full view';
    scroll=0;
    get('build').setAttribute('aria-pressed',String(!drive));
    get('drive').setAttribute('aria-pressed',String(drive));
    canvas.setAttribute('aria-label',drive?'UR10e. Arrows to move, W and S for height, space to grip.':'GELLO workbench. Press Enter to pick up the highlighted part, then Enter to place it.');
    arrange();
    frameView(false);
    if(drive&&ur.won)report();
    else if(drive)sim.scrollIntoView({block:'nearest'});
  }
  function animateFit(){
    const p=current();
    snap={time:performance.now(),travel:p.travel||0,from:p.obj.position.clone(),q:p.obj.quaternion.clone()};
    selected=false;
    hud();
    invalidate();
  }
  function carry(point){
    ctx.changed();
    if(timer.begin())probe.draw();
    const p=current();
    const ray=pointer(...point).ray;
    // Drag on a camera-facing plane through the mating position. The approach
    // is offset towards the viewer to keep the loose part above the bench.
    const fraction=clamp(distance(point,screen(p.home))/Math.max(1,distance(screen(p.home),screen(p.dest))),0,1);
    const near=distance(point,screen(p.dest))<42;
    const t=near?1:fraction;
    if(p.view){
      // Constrain the plug to the slot axis, including during the snap.
      const a=screen(p.home),b=screen(p.dest);
      const u=((point[0]-a[0])*(b[0]-a[0])+(point[1]-a[1])*(b[1]-a[1]))/Math.max(1,distance(a,b)**2);
      p.travel=clamp(u,0,.95);
      if(p.place)p.place(p.travel);
      else p.obj.position.copy(p.home).lerp(p.dest,p.travel);
      kit.updateCable(p);
      get('port').classList.toggle('matched',near);
      invalidate();
      return;
    }
    const center=p.home.clone().lerp(p.dest,t);
    const plane=new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(v()),center);
    const here=ray.intersectPlane(plane,v());
    here.addScaledVector(ray.direction,near?-8:-22-32*Math.sin(t*Math.PI));
    here.y=Math.max(near?5:22,here.y);
    p.obj.position.copy(here);
    p.obj.quaternion.copy(p.rest).slerp(p.q,t);
    kit.updateCable(p);
    get('port').classList.toggle('matched',near);
    invalidate();
  }
  function pick(point){
    const part=current();
    if(!part)return;
    if(distance(point,screen(part.home))<23)return part;
    const candidates=part.view?[part]:parts.slice(step).filter(p=>p.obj.visible);
    const ray=pointer(...point);
    const hit=ray.intersectObjects(candidates.map(p=>p.obj),true)[0];
    return hit && candidates.find(p=>p.obj.getObjectById(hit.object.id));
  }
  function point(e){
    const rect=canvas.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  }
  // Dragging the driver by its handle should move the tip by the same
  // amount. A second click can still target the screw directly.
  function tipPoint(xy){
    if(!drag?.offset)return xy;
    return xy.map((value,i)=>value-drag.offset[i]);
  }
  function operate(action){
    if(ur.won||ur.falling)return;
    timer.input();
    action();
    if(ur.won){
      timer.pause();
      clickSound();
      reportDelay=setTimeout(report,reduced.matches?0:1250);
    }
    hud();invalidate();
  }
  const move=(x,y,z)=>operate(()=>ur.move(x,y,z));
  const grip=()=>operate(ur.toggle);
  const tilt=degrees=>operate(()=>ur.pitch(degrees));
  function lift(delta){
    const {x,y,z}=ur.hand;
    move(x,y+delta,z);
  }
  function slide(a,b,hand,level){
    // Project both cursor samples onto the ring's plane at pointer-down.
    const plane=new T.Plane(v(0,1,0),-level);
    const project=xy=>pointer(...xy).ray.intersectPlane(plane,v());
    const from=project(a),to=project(b);
    if(!from||!to)return;
    move(hand.x+to.x-from.x,ur.hand.y,hand.z+to.z-from.z);
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    const wrist=driving&&task==='hang'&&e.button===2&&!e.shiftKey;
    if(!e.isPrimary||snap||drag||(mounted()&&e.button!==0&&!wrist))return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    if(!ctx.software&&!audio&&window.AudioContext)audio=new AudioContext();
    if(audio?.state==='suspended')audio.resume();
    const xy=point(e);
    const carrying=selected;
    highlight(null);
    let kind=wrist?'tilt':'orbit',offset;
    if(e.button===0&&driving)kind='move';
    if(e.button===0&&!driving){
      const part=current();
      const hit=selected?part:pick(xy);
      if(hit&&hit.key===part.key){
        if(hit!==part){
          // The six arm servos are interchangeable.
          if((parts.indexOf(hit)===12)!==(step===12)){
            get('tip').textContent='Use the marked motor for this joint.';
            return;
          }
          [hit.home,part.home]=[part.home,hit.home];
          hit.obj.position.copy(hit.home);
        }
        kind='part';
        flight=null;
        selected=true;
        if(part.tighten&&!carrying){
          const origin=screen(part.home);
          offset=xy.map((value,i)=>value-origin[i]);
          carry(origin);
        }else carry(xy);
        hud();
      }else if(hit){
        get('tip').textContent='Pick up the part with the gold ring first.';
        return;
      }
    }
    drag={id:e.pointerId,kind,xy,offset,carrying,hand:ur?.hand.clone(),angle:ur?.tilt,level:ur?.level,view,moved:false};
  };
  canvas.onpointermove=e=>{
    const xy=point(e);
    if(!drag){
      if(selected)carry(xy);
      else if(!driving&&!snap)highlight(pick(xy));
      return;
    }
    if(drag.id!==e.pointerId)return;
    if(distance(xy,drag.xy)>4)drag.moved=true;
    if(!drag.moved)return;
    if(drag.kind==='part')carry(tipPoint(xy));
    else if(drag.kind==='tilt')tilt(drag.angle+(drag.xy[1]-xy[1])*.5);
    else if(drag.kind==='move')slide(drag.xy,xy,drag.hand,drag.level);
    else{
      flight=null;
      view={...drag.view,yaw:drag.view.yaw-(xy[0]-drag.xy[0])*.008,
        elevation:clamp(drag.view.elevation+(xy[1]-drag.xy[1])*.007,.1,1.54)};
      invalidate();
    }
  };
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const {kind,moved,carrying}=drag;
    const release=tipPoint(point(e));
    drag=null;
    if(kind==='part'){
      const p=current();
      get('port').classList.remove('matched');
      if((moved||carrying)&&distance(release,screen(p.dest))<Math.max(36,canvas.clientWidth*.047))animateFit();
      else if(moved){
        arrange();
        get('tip').textContent=p.tighten?'Try clicking the driver tip, then click the mint screw.':'Try clicking the gold ring, then click the mint ring.';
      }
      else get('tip').textContent='Click the mint ring to continue.';
    }
    if(kind==='move'&&!moved&&!ur.won)grip();
  };
  canvas.onpointerleave=()=>highlight(null);
  canvas.onpointercancel=()=>{if(!snap)arrange();};
  canvas.addEventListener('wheel',e=>{
    if(document.activeElement!==canvas||e.ctrlKey)return;
    e.preventDefault();
    if(driving&&!e.shiftKey){
      if(Math.sign(scroll)!==Math.sign(e.deltaY))scroll=0;
      scroll+=e.deltaY*(e.deltaMode===0?1:30);
      if(Math.abs(scroll)>=28){lift(-20*Math.sign(scroll));scroll=0;}
    }else{
      flight=null;
      view.distance=clamp(view.distance*Math.exp(clamp(e.deltaY*.0015,-.18,.18)),100,4800);
      invalidate();
    }
  },{passive:false});
  canvas.onkeydown=e=>{
    if(snap)return;
    if(!driving){
      if(e.key==='Escape')arrange();
      if(e.key==='Enter'&&!e.repeat){
        if(!current())mode(true);
        else if(selected)animateFit();
        else{selected=true;carry(screen(current().home));hud();}
      }
      return;
    }
    const {x,y,z}=ur.hand;
    const actions={ArrowUp:()=>move(x,y,z-10),ArrowDown:()=>move(x,y,z+10),
      ArrowLeft:()=>move(x-10,y,z),ArrowRight:()=>move(x+10,y,z),
      w:()=>lift(20),s:()=>lift(-20),' ':()=>{if(!e.repeat&&!ur.won)grip();}};
    if(task==='hang'){
      actions.q=()=>tilt(ur.tilt-5);
      actions.e=()=>tilt(ur.tilt+5);
    }
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();}
  };
  function restart(drive){
    timer.reset(drive);
    if(!drive)step=0;
    mode(drive);
    canvas.focus({preventScroll:true});
  }

  for(const button of taskButtons)button.onclick=()=>{
    if(task!==button.dataset.task){
      task=button.dataset.task;
      for(const option of taskButtons)option.setAttribute('aria-pressed',String(option===button));
      restart(true);
    }
    canvas.focus({preventScroll:true});
  };
  get('tilt').oninput=e=>tilt(Number(e.target.value));
  get('tilt').onpointerup=()=>canvas.focus({preventScroll:true});
  get('guide').onclick=()=>{
    if(selected)arrange();
    get('build-guide').hidden=driving;
    get('drive-guide').hidden=!driving;
    get('guide-title').textContent=driving?taskName():'Assemble GELLO';
    if(driving)get('steps').replaceChildren(...tutorials[task].map(([title,body])=>{
      const li=document.createElement('li'),strong=document.createElement('strong');
      strong.textContent=title;
      li.append(strong,body);
      return li;
    }));
    guide.showModal();
    activity();
  };
  guide.onclose=()=>{
    canvas.focus({preventScroll:true});
    sim.scrollIntoView({block:'nearest'});
    activity();
  };
  get('reset').onclick=()=>restart(driving);
  get('repeat').onclick=()=>restart(true);
  get('rebuild').onclick=()=>restart(false);
  get('home').onclick=()=>{if(selected)arrange();frameView();};
  // Re-selecting the current tab should keep the clock and camera running.
  function selectMode(drive){
    if(drive!==driving)mode(drive);
    canvas.focus({preventScroll:true});
  }
  get('drive').onclick=get('next').onclick=()=>selectMode(true);
  get('build').onclick=()=>selectMode(false);
  get('undo').onclick=()=>{if(step)step--;timer.mode(false,false);probe.draw();arrange();frameView();};
  cameraMenu.onchange=()=>{frameView(!mounted());hud();canvas.focus({preventScroll:true});};
  for(const [id,action] of [['grip',grip],['down',()=>lift(-20)],['up',()=>lift(20)]]){
    get(id).onclick=()=>{action();canvas.focus({preventScroll:true});};
  }
  get('expand').hidden=!document.fullscreenEnabled;
  get('expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():sim.requestFullscreen();
  ctx.resize();
  mode(!!ur);
  new ResizeObserver(()=>{
    if(canvas.clientWidth){ctx.resize();frameView(false);}
  }).observe(canvas);
  canvas.focus({preventScroll:true});
  get('loading').hidden=true;
}

export async function openWorkbench(driving,graphics){
  const styles=new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('../css/gello.css?v=2',import.meta.url);
    link.onload=resolve;
    link.onerror=()=>{link.remove();reject(new Error('Missing workbench styles'));};
    document.head.append(link);
  });
  const [leader,create]=await Promise.all([assets('leader'),driving?loadRobot():null,styles]);
  const ctx=studio(canvas,graphics);
  const kit=buildKit(ctx,leader);
  const ur=create?.(ctx,kit);
  return ()=>start(ctx,kit,ur,graphics);
}
