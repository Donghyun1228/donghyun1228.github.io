// Fixed estimates in seconds. A partial build is preserved when switching
// tabs, but the estimate replaces it in the skipped route (never add both).
const print=6*3600, setup=30*60, estimatedAssembly=30*60;
export const assemblyRate=10;
const pad=n=>String(n).padStart(2,'0');
const format=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(pad).join(':');
const duration=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60]
  .map((n,i)=>n?n+['h','m','s'][i]:'').filter(Boolean).join(' ')||'0s';

export function session(get,ur,clock=()=>performance.now()){
  const elapsed={assembly:0,teleop:0};
  let suspended=false,active,since,interval,installed=false,estimated=false;
  // ProBE shares the first assembly action, but not the assembly finish
  // time or the estimated installation jump when switching to the UR10e.
  let probeSince=null,probeMs=0;
  function seconds(stage){
    const ms=elapsed[stage]+(active===stage&&!suspended?clock()-since:0);
    return ms*(stage==='assembly'?assemblyRate:1)/1000;
  }
  function result(){
    const assembly=estimated?estimatedAssembly:Math.floor(seconds('assembly'));
    const teleop=Math.floor(seconds('teleop'));
    return {print,assembly,setup:installed?setup:null,teleop,
      total:print+assembly+(installed?setup:0)+teleop};
  }
  function render(){
    const t=result();
    for(const key of ['print','assembly','setup','teleop','total']){
      const el=get(key+'-time');
      const value=t[key]===null?'—':format(t[key]);
      if(el.textContent!==value)el.textContent=value;
    }
    const label=estimated?'est.':assemblyRate+'×';
    if(get('assembly-rate').textContent!==label)get('assembly-rate').textContent=label;
  }
  function suspend(value){
    if(suspended===value)return;
    suspended=value;
    if(probeSince!==null){
      if(suspended)probeMs+=clock()-probeSince;
      else probeSince=clock();
    }
    if(!active)return;
    if(suspended){
      elapsed[active]+=clock()-since;
      clearInterval(interval);
    }else{
      since=clock();
      interval=setInterval(render,active==='assembly'?100:250);
    }
    render();
  }
  function pause(){
    if(active&&!suspended)elapsed[active]+=clock()-since;
    active=null;
    clearInterval(interval);
    render();
  }
  function start(stage){
    if(active===stage||ur.won)return false;
    pause();
    active=stage;
    since=clock();
    if(stage==='assembly'&&probeSince===null)probeSince=since;
    if(!suspended)interval=setInterval(render,stage==='assembly'?100:250);
    return true;
  }
  function reset(driving){
    pause();
    if(!driving){
      elapsed.assembly=0;
      probeSince=null;
      probeMs=0;
      installed=estimated=false;
    }
    elapsed.teleop=0;
    ur.reset();
    render();
  }
  function mode(driving,complete){
    pause();
    if(driving){
      installed=true;
      estimated=!complete;
    }else if(!complete){
      if(installed)reset(true);
      installed=estimated=false;
      if(elapsed.assembly>0)start('assembly');
    }
    render();
  }
  function summary(){
    const t=result();
    get('result-title').textContent='One demonstration complete';
    get('result-label').textContent='Total time for one demo';
    get('assembly-label').textContent=estimated?'Assembly (est.)':`Assembly (${assemblyRate}×)`;
    for(const key of ['print','assembly','setup','teleop','total']){
      get('result-'+key).textContent=t[key]===null?'—':duration(t[key]);
    }
    if(!t.teleop&&elapsed.teleop>0)get('result-teleop').textContent='<1s';
    get('result-note').textContent=estimated?
      'Printing, assembly and installation are estimates. Teleoperation uses your actual time.':
      'Printing and installation are estimates. Teleoperation uses your actual time.';
  }
  function comparison(){
    // Direct teleoperation assumes setup has already taken place.
    if(probeSince===null)return {seconds:estimated?estimatedAssembly+setup:0,running:false};
    const ms=probeMs+(suspended?0:clock()-probeSince);
    return {seconds:ms*assemblyRate/1000,running:!suspended};
  }
  return {mode,reset,pause,suspend,result,summary,comparison,begin:()=>start('assembly'),input:()=>start('teleop')};
}
