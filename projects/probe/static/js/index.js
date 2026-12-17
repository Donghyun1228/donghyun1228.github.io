document.addEventListener('DOMContentLoaded', () => {
  // 1. Interactive 3-Panel Expanding Approach Strip
  const stages = {
    a: {
      badge: 'Stage 1',
      title: 'Source Preparation',
      desc: 'Before deployment, we co-train the source policy on random probing data and expert demonstrations through the same action expert.',
      bullets: [
        '<strong>Inverse dynamics:</strong> Predicts executed action chunks from observation pairs (<em>o<sub>t</sub></em>, <em>o<sub>t+H</sub></em>) collected via task-agnostic probing.',
        '<strong>Shared action expert:</strong> Co-training with expert demos equips one network to perform both manipulation and inverse dynamics.'
      ]
    },
    b: {
      badge: 'Stage 2',
      title: 'Measure Layer Sharing',
      desc: 'We identify which layers encode shared observation&ndash;action knowledge versus manipulation-specific skills.',
      bullets: [
        '<strong>Neuron overlap:</strong> Compare activation probabilities between probing (IDM) and manipulation forward passes on the prepared policy.',
        '<strong>Sharing ratio (<em>s<sub>l</sub></em>):</strong> High-<em>s<sub>l</sub></em> layers capture shared dynamics; low-<em>s<sub>l</sub></em> layers specialize in manipulation and should be protected.'
      ]
    },
    c: {
      badge: 'Stage 3',
      title: 'Target Adaptation',
      desc: 'In the new configuration, the robot autonomously collects random waypoint motions (no tasks, teleoperation, or source data) and adapts via inverse dynamics.',
      bullets: [
        '<strong>Direct policy update:</strong> Freezes the LLM and updates both the vision encoder and action expert directly on probing motions.',
        '<strong>Sharing-guided regularization:</strong> Anchors each layer <em>l</em> to the prepared weights with weight (1 &minus; <em>s<sub>l</sub><sup>k</sup></em>), letting shared layers adapt freely while preserving manipulation skills.'
      ]
    }
  };

  let activeStage = null;

  const stageContainer = document.getElementById('approach-stage-container');
  const detailPanel = document.getElementById('approach-detail-panel');
  const spotBadge = document.getElementById('spotlight-badge');
  const spotTitle = document.getElementById('spotlight-title');
  const spotDesc = document.getElementById('spotlight-desc');
  const spotBullets = document.getElementById('spotlight-bullets');
  const zoomBackBtn = document.getElementById('zoom-back-btn');
  const stageBtns = document.querySelectorAll('#approach-overview-grid [data-stage-select]');

  function openStage(key) {
    if (!stageContainer || !detailPanel) return;

    // Clicking the already-active stage toggles back to equal 3-panel overview
    if (!key || key === activeStage) {
      activeStage = null;
      stageContainer.classList.remove('has-selection');
      detailPanel.classList.remove('is-open');
      stageBtns.forEach((b) => {
        b.classList.remove('is-active', 'is-inactive');
        b.setAttribute('aria-selected', 'false');
      });
      return;
    }

    const data = stages[key];
    if (!data) return;
    activeStage = key;

    if (spotBadge) spotBadge.textContent = data.badge;
    spotTitle.textContent = data.title;
    spotDesc.innerHTML = data.desc;
    spotBullets.innerHTML = data.bullets.map((t) => `<li>${t}</li>`).join('');

    stageContainer.classList.add('has-selection');
    stageBtns.forEach((b) => {
      const isMatch = b.getAttribute('data-stage-select') === key;
      b.classList.toggle('is-active', isMatch);
      b.classList.toggle('is-inactive', !isMatch);
      b.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    // Open panel once; when switching between stages, keep box stationary and only swap content
    if (!detailPanel.classList.contains('is-open')) {
      detailPanel.classList.add('is-open');
    }
  }

  stageBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      openStage(btn.getAttribute('data-stage-select'));
    });
  });

  if (zoomBackBtn) zoomBackBtn.addEventListener('click', () => openStage(null));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeStage) openStage(null);
  });

  // 2. Generic Panel Tab Switcher (Quantitative Tables & Real-World Task Rollouts)
  document.querySelectorAll('[data-tab-group]').forEach((groupEl) => {
    const groupName = groupEl.getAttribute('data-tab-group');
    const buttons = groupEl.querySelectorAll('[data-tab-target]');
    const panels = document.querySelectorAll(`[data-tab-panel-group="${groupName}"]`);

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-tab-target');
        buttons.forEach((b) => b.classList.toggle('is-active', b === btn));
        panels.forEach((panel) => {
          const isMatch = panel.id === targetId;
          panel.classList.toggle('is-active', isMatch);
          panel.querySelectorAll('video').forEach((v) => {
            if (isMatch) {
              v.play().catch(() => {});
            } else {
              v.pause();
            }
          });
        });
      });
    });
  });
});

// The launcher is part of the project page. Keep the 3D modules out of the initial load.
{
  const stage=document.querySelector('#gello .sim');
  const intro=document.getElementById('sim-intro');
  const buttons=intro.querySelectorAll('button');
  const message=document.getElementById('sim-message');
  const graphics=document.getElementById('sim-graphics');
  const linux=/Linux/i.test(navigator.platform+' '+navigator.userAgent);
  graphics.value=linux?'cpu':'gpu';
  try{if(sessionStorage.getItem('gello-cpu'))graphics.value='cpu';}catch{}
  async function launch(driving){
    graphics.disabled=true;
    // Don't keep offscreen comparison videos decoding behind the workbench.
    for(const video of document.querySelectorAll('video')){
      if(video.getBoundingClientRect().bottom<=0)video.pause();
    }
    buttons.forEach(button=>button.disabled=true);
    intro.setAttribute('aria-busy','true');
    message.textContent='Loading the 3D workbench…';
    try{
      const {openWorkbench}=await import('./gello.js?v=3');
      const start=await openWorkbench(driving,graphics.value);
      stage.hidden=false;
      start();
      intro.hidden=true;
      stage.scrollIntoView({block:'center'});
    }catch(error){
      graphics.disabled=false;
      stage.hidden=true;
      message.textContent='Could not open the workbench. Check your connection and try again.';
      buttons.forEach(button=>button.disabled=false);
      console.error(error);
    }finally{
      intro.removeAttribute('aria-busy');
    }
  }
  for(const button of buttons)button.onclick=()=>launch(button.id==='sim-skip');
}

{
  const copyBtn = document.getElementById('bibtex-copy-btn');
  const codeEl = document.getElementById('bibtex-code');
  if (copyBtn && codeEl) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(codeEl.textContent);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
      } catch {}
    });
  }
}
