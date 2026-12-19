// Preserve bookmarks from the original page without adding history entries.
function resolveSectionLink() {
  const aliases = { '#top': '#overview', '#method': '#approach', '#quantitative-results': '#results', '#quantative-results': '#results', '#BibTeX': '#citation', '#gello': '#data-collection', '#interactive-demo': '#data-collection' };
  const target = aliases[location.hash];
  if (target) location.replace(target);
}
resolveSectionLink();
window.addEventListener('hashchange', resolveSectionLink);

function enableSectionCopy(heading, id, label) {
  const button = document.getElementById('copy-section-link').content.firstElementChild.cloneNode(true);
  const status = button.querySelector('[role="status"]');
  button.setAttribute('aria-label', 'Copy link to ' + label);
  let timeout;
  button.addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = id;
    try {
      await navigator.clipboard.writeText(url.href);
    } catch {
      // Clipboard access can be unavailable on a local HTTP preview.
      window.prompt('Copy this section link', url.href);
      return;
    }
    clearTimeout(timeout);
    status.textContent = 'Copied!';
    button.classList.add('is-copied');
    timeout = setTimeout(() => {
      button.classList.remove('is-copied');
      status.textContent = 'Copy link';
    }, 1600);
  });
  heading.append(button);
}

function setupPageOutline() {
  const outline = document.querySelector('.page-outline');
  const toggle = document.getElementById('outline-toggle');
  const targets = [...document.querySelectorAll('body > section[id], .sub-heading[id]')];
  const links = [];
  for (const target of targets) {
    const sub = target.matches('.sub-heading');
    const heading = sub ? target : target.querySelector('.section-tag');
    const label = heading ? heading.textContent.trim() : target.id === 'overview' ? 'Overview' : 'Video';
    const link = document.createElement('a');
    link.href = '#' + target.id;
    link.textContent = target.dataset.outline || label;
    if (sub) {
      link.className = 'is-subsection';
      target.setAttribute('aria-label', label);
    }
    outline.append(link);
    links.push(link);
    if (heading) enableSectionCopy(heading, target.id, label);
  }

  // Use the reading position, including when tables or the workbench resize.
  // Only explicit link clicks should change the URL and browser history.
  let current;
  let frame;
  function update() {
    frame = null;
    if (!outline.offsetWidth) return;
    const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let index = targets.length - 1;
    if (bottom) {
      // On tall screens more than one destination can end at the scroll limit.
      const selected = targets.indexOf(document.querySelector(':target'));
      if (selected >= 0 && targets[selected].getBoundingClientRect().top >= -1) index = selected;
    } else {
      const line = Math.min(120, window.innerHeight * 0.2);
      while (index > 0 && targets[index].getBoundingClientRect().top > line) index--;
    }
    if (current === links[index]) return;
    current?.removeAttribute('aria-current');
    current = links[index];
    current.setAttribute('aria-current', 'location');
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function closeOutline() {
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      update();
      current?.scrollIntoView({ block: 'nearest' });
    }
  });
  document.addEventListener('click', (event) => {
    if (!toggle.contains(event.target) && (!outline.contains(event.target) || event.target.closest('a'))) closeOutline();
  });
  document.addEventListener('focusin', (event) => {
    if (!outline.contains(event.target) && event.target !== toggle) closeOutline();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      closeOutline();
      toggle.focus({ preventScroll: true });
    }
  });
  matchMedia('(min-width: 1024px) and (hover: hover)').addEventListener('change', closeOutline);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('hashchange', schedule);
  window.addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(document.body);
  schedule();
}
setupPageOutline();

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
  const compact = matchMedia('(max-width: 768px)');
  const figure = document.getElementById('stage-figure');
  const zoom = document.getElementById('stage-zoom');
  let desktopStage = null;

  function openStage(key) {
    if (!stageContainer || !detailPanel) return;

    // Phones always show one stage. Desktop allows returning to the overview.
    if (compact.matches && (!key || key === activeStage)) return;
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
      if (compact.matches && isMatch) {
        figure.querySelector('img')?.remove();
        figure.prepend(b.querySelector('img').cloneNode());
      }
    });

    // Open panel once; when switching between stages, keep box stationary and only swap content
    if (!detailPanel.classList.contains('is-open')) {
      detailPanel.classList.add('is-open');
    }
  }

  function syncStageLayout() {
    if (compact.matches) {
      desktopStage = activeStage;
      activeStage = null;
      openStage(desktopStage || 'a');
    } else {
      zoom.close();
      openStage(null);
      if (desktopStage) openStage(desktopStage);
    }
  }
  if (compact.matches) syncStageLayout();
  compact.addEventListener('change', syncStageLayout);
  figure.addEventListener('click', () => {
    zoom.querySelector('img')?.remove();
    zoom.append(figure.querySelector('img').cloneNode());
    zoom.showModal();
  });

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
  const stage=document.querySelector('#data-collection .sim');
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
      const {openWorkbench}=await import('./gello.js?v=5');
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
