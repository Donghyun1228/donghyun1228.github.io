import {assemblyRate} from './gello-session.js';

// The preview ends at the last captured observation.
const probing=600, hz=30;
const pad=n=>String(n).padStart(2,'0');
export function probeState(seconds){
  const elapsed=Math.floor(Math.min(seconds,probing));
  return {
    phase:seconds<probing?'Probing':'Done',
    clock:pad(Math.floor(elapsed/60))+':'+pad(elapsed%60),
    frames:Math.floor(Math.min(seconds,probing)*hz)
  };
}

// The clip is encoded at 10×. The session clock stays authoritative if
// playback is blocked, the panel is collapsed, or the user skips assembly.
export function probeMonitor(get,timer,reduced){
  const panel=get('probe'),toggle=get('probe-toggle'),body=get('probe-body');
  const video=get('probe-view'),caption=get('probe-caption');
  let timeout,visible=false,blocked=false;
  let requested=false,syncOnResume=true;
  // The small local copy is seekable even on hosts without byte ranges.
  // It is shared across collapses and retries for the life of the page.
  async function loadClip(){
    requested=true;
    try{
      const response=await fetch(new URL('../videos/gello-probe.mp4?v=2',import.meta.url));
      if(!response.ok)throw Error('Missing ProBE preview');
      video.preload='auto';
      video.src=URL.createObjectURL(await response.blob());
    }catch{
      blocked=true;
      draw();
    }
  }
  panel.hidden=false;
  toggle.onclick=()=>{
    body.hidden=!body.hidden;
    toggle.setAttribute('aria-expanded',String(!body.hidden));
    draw();
  };
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    draw();
  }).observe(panel);
  video.onloadedmetadata=draw;
  video.onerror=()=>{blocked=true;draw();};
  reduced.addEventListener('change',draw);

  function set(el,value){
    if(el.textContent!==value)el.textContent=value;
  }
  function draw(){
    clearTimeout(timeout);
    const {seconds,running}=timer.comparison();
    const {phase,clock,frames}=probeState(seconds);
    const done=phase==='Done';
    const shown=visible&&!document.hidden&&!done;
    const play=shown&&!body.hidden&&!reduced.matches&&!blocked&&running;
    if(!play){
      syncOnResume=true;
      if(!video.paused)video.pause();
    }
    set(get('probe-clock'),clock);
    set(get('probe-phase'),done?phase:phase+' · '+assemblyRate+'×');
    get('probe-done').hidden=!done;
    caption.hidden=done;
    video.hidden=done||blocked||reduced.matches;
    if(!shown)return;
    if(running)timeout=setTimeout(draw,body.hidden?500:200);
    if(body.hidden)return;
    set(caption,'Frames   '+frames.toLocaleString('en-US')+' / 18,000');
    if(video.hidden)return;
    if(!requested)loadClip();
    if(!video.readyState)return;
    // A seek can take longer than a caption refresh. Never keep issuing
    // seeks from that loop, or replay from the start on a natural end.
    if(syncOnResume&&(play||seconds===0)){
      const target=seconds/10;
      if(Math.abs(video.currentTime-target)>.04)video.currentTime=target;
      syncOnResume=!play;
    }
    if(play&&video.paused&&!video.ended){
      video.play().catch(error=>{
        if(error.name!=='AbortError'){blocked=true;draw();}
      });
    }
  }
  return {draw};
}
