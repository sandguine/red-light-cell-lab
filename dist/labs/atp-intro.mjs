import { energyRates, stepEnergy, ENERGY_PRESETS } from './mitochondria.mjs';

let nextIntroduction = 0;
const INITIAL = Object.freeze({ atp: 0.5, time: 0 });
const USE_ONLY = Object.freeze({ production: ENERGY_PRESETS.low.production, demand: ENERGY_PRESETS.high.demand });
const END_TIME = 8;
const clamp = value => Math.min(1, Math.max(0, value));
const amount = value => Math.round(value * 100);
const rate = value => (value * 100).toFixed(1);

// Fill a circle by area, so its colored share matches its labeled amount.
function fillHeight(fraction, radius = 50) {
  const target = clamp(fraction);
  let low = 0;
  let high = 2 * radius;
  for (let i = 0; i < 20; i += 1) {
    const height = (low + high) / 2;
    const distance = radius - height;
    const area = (radius * radius * Math.acos(distance / radius) - distance * Math.sqrt(Math.max(0, radius * radius - distance * distance))) / (Math.PI * radius * radius);
    if (area < target) low = height;
    else high = height;
  }
  return (low + high) / 2;
}

/**
 * Two guided experiments in a normalized ATP/ADP pool.
 * Uses the same exact stock-and-flow model as the optional energy laboratory.
 * Nothing in this component models light, a treatment response, or real time.
 */
export function mountATPIntroduction(root, { paused: initiallyPaused = false } = {}) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const id = `atp-introduction-${++nextIntroduction}`;
  const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let paused = Boolean(initiallyPaused) || Boolean(reducedMotion?.matches);
  let stage = 'turnover';
  let applied = false;
  let prediction = null;
  let state = { ...INITIAL };
  let params = { ...ENERGY_PRESETS.low };
  let destroyed = false;
  let visible = true;
  let frame = null;
  let previous = null;
  let lastRender = 0;
  const request = win.requestAnimationFrame
    ? callback => win.requestAnimationFrame(callback)
    : callback => win.setTimeout(() => callback(Date.now()), 32);
  const cancel = win.cancelAnimationFrame
    ? handle => win.cancelAnimationFrame(handle)
    : handle => win.clearTimeout(handle);

  root.classList.add('atp-intro');
  root.innerHTML = `
    <nav class="ai-stages" aria-label="ATP experiments">
      <button type="button" data-ai-stage="turnover" aria-pressed="true">1. Both rates</button>
      <button type="button" data-ai-stage="use" aria-pressed="false">2. Use only</button>
    </nav>
    <h3 class="ai-question" id="${id}-question" data-ai-question></h3>
    <fieldset class="ai-predictions" aria-describedby="${id}-question">
      <legend>Your prediction <span>(optional)</span></legend>
      <div>
        <button type="button" data-ai-predict="rise" aria-pressed="false">ATP rises</button>
        <button type="button" data-ai-predict="same" aria-pressed="false">Stays the same</button>
        <button type="button" data-ai-predict="fall" aria-pressed="false">ATP falls</button>
      </div>
    </fieldset>
    <figure class="ai-cycle-figure">
      <svg class="ai-cycle" viewBox="0 0 440 236" role="img" aria-labelledby="${id}-title ${id}-description">
        <title id="${id}-title">ATP formation and use</title>
        <desc id="${id}-description" data-ai-description></desc>
        <defs>
          <clipPath id="${id}-adp-clip"><circle cx="98" cy="121" r="50"/></clipPath>
          <clipPath id="${id}-atp-clip"><circle cx="342" cy="121" r="50"/></clipPath>
          <marker id="${id}-production-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="14" markerHeight="14" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0 0L10 5L0 10Z" fill="#278575"/></marker>
          <marker id="${id}-use-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="14" markerHeight="14" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0 0L10 5L0 10Z" fill="#7b60ae"/></marker>
        </defs>
        <path class="ai-flow ai-formation" data-ai-production-path d="M139 84C182 38 258 38 301 84" marker-end="url(#${id}-production-arrow)"/>
        <path class="ai-flow ai-use" data-ai-use-path d="M301 159C258 205 182 205 139 159" marker-end="url(#${id}-use-arrow)"/>
        <text class="ai-formation-label" x="220" y="25" text-anchor="middle">ATP formation</text>
        <text class="ai-use-label" x="220" y="229" text-anchor="middle">ATP use</text>
        <circle class="ai-pool-base" cx="98" cy="121" r="50"/>
        <rect class="ai-adp-fill" data-ai-adp-fill x="48" y="121" width="100" height="50" clip-path="url(#${id}-adp-clip)"/>
        <circle class="ai-pool-outline ai-adp-outline" cx="98" cy="121" r="50"/>
        <text class="ai-pool-label" x="98" y="112" text-anchor="middle">ADP</text>
        <text class="ai-pool-amount" data-ai-adp x="98" y="143" text-anchor="middle">50</text>
        <circle class="ai-pool-base" cx="342" cy="121" r="50"/>
        <rect class="ai-atp-fill" data-ai-atp-fill x="292" y="121" width="100" height="50" clip-path="url(#${id}-atp-clip)"/>
        <circle class="ai-pool-outline ai-atp-outline" cx="342" cy="121" r="50"/>
        <text class="ai-pool-label" x="342" y="112" text-anchor="middle">ATP</text>
        <text class="ai-pool-amount" data-ai-atp x="342" y="143" text-anchor="middle">50</text>
        <text class="ai-phosphate" x="98" y="197" text-anchor="middle">+ phosphate</text>
      </svg>
      <figcaption>Amounts are shares of a fixed 100-unit ATP + ADP pool.</figcaption>
    </figure>
    <div class="ai-actions" role="group" aria-label="Run the ATP experiment">
      <button class="ai-primary" type="button" data-ai-action="apply">Increase both rates</button>
      <button class="ai-primary" type="button" data-ai-action="next" hidden>Try increasing use only</button>
      <button class="ai-primary" type="button" data-ai-action="pause" hidden>Pause</button>
      <button type="button" data-ai-action="step" hidden>Step</button>
      <button type="button" data-ai-action="reset">Reset</button>
    </div>
    <p class="ai-observation" data-ai-observation></p>
    <p class="ai-playback-note" data-ai-playback-note hidden></p>
    <div class="ai-comparison" data-ai-comparison hidden>
      <table>
        <caption>Flow rates <span>— arbitrary units per unit of model time</span></caption>
        <thead><tr><th scope="col">Flow</th><th scope="col">Before</th><th scope="col">Now</th></tr></thead>
        <tbody>
          <tr class="ai-production-row"><th scope="row">Formation</th><td><span class="ai-bar-track"><span class="ai-bar" style="width:31.25%"></span></span><span>12.5</span></td><td><span class="ai-bar-track"><span class="ai-bar" data-ai-production-bar></span></span><span data-ai-production-rate></span></td></tr>
          <tr class="ai-use-row"><th scope="row">Use</th><td><span class="ai-bar-track"><span class="ai-bar" style="width:31.25%"></span></span><span>12.5</span></td><td><span class="ai-bar-track"><span class="ai-bar" data-ai-use-bar></span></span><span data-ai-use-rate></span></td></tr>
        </tbody>
      </table>
      <p class="ai-pool-comparison" data-ai-pool-comparison></p>
    </div>
    <details class="ai-assumptions">
      <summary>What this model assumes</summary>
      <p>ATP + ADP stays fixed at 100 units. Phosphate and the energy needed to form ATP are available. Formation depends on the available ADP; use depends on the available ATP. The second experiment changes use capacity only, so formation can still rise as ADP accumulates.</p>
      <p>With A as the ATP fraction: formation = p × (1 − A), use = d × A, and the change in A is formation minus use. Both capacities start at 0.25. The first experiment sets both to 0.80; the second sets only use to 0.80.</p>
      <p>Amounts, capacities, and time are normalized teaching quantities, not measurements of a cell. These equations do not model light or a treatment effect. The diagram omits intermediate reactions.</p>
    </details>
    <p class="ai-sr-only" role="status" aria-live="polite" data-ai-announcement></p>
  `;

  const find = selector => root.querySelector(selector);
  const refs = {
    question: find('[data-ai-question]'),
    predictions: find('.ai-predictions'),
    description: find('[data-ai-description]'),
    atp: find('[data-ai-atp]'),
    adp: find('[data-ai-adp]'),
    atpFill: find('[data-ai-atp-fill]'),
    adpFill: find('[data-ai-adp-fill]'),
    productionPath: find('[data-ai-production-path]'),
    usePath: find('[data-ai-use-path]'),
    observation: find('[data-ai-observation]'),
    playback: find('[data-ai-playback-note]'),
    comparison: find('[data-ai-comparison]'),
    productionBar: find('[data-ai-production-bar]'),
    useBar: find('[data-ai-use-bar]'),
    productionRate: find('[data-ai-production-rate]'),
    useRate: find('[data-ai-use-rate]'),
    poolComparison: find('[data-ai-pool-comparison]'),
    apply: find('[data-ai-action="apply"]'),
    next: find('[data-ai-action="next"]'),
    pause: find('[data-ai-action="pause"]'),
    step: find('[data-ai-action="step"]'),
    reset: find('[data-ai-action="reset"]'),
    announcement: find('[data-ai-announcement]'),
  };
  const stageButtons = [...root.querySelectorAll('[data-ai-stage]')];
  const predictionButtons = [...root.querySelectorAll('[data-ai-predict]')];
  const baselineRates = energyRates(INITIAL, ENERGY_PRESETS.low);
  const finished = () => state.time >= END_TIME;

  function observation(rates) {
    if (!applied) return 'The model starts with 50 ATP and 50 ADP. Formation and use are balanced.';
    if (stage === 'turnover') {
      const multiple = (rates.production / baselineRates.production).toFixed(1);
      return `ATP stays at ${amount(state.atp)}, even though both flows are ${multiple}× faster. Equal formation and use keep the amount steady.`;
    }
    if (Math.abs(rates.balance) < 0.001) {
      return `The flows nearly match again at about ${amount(state.atp)} ATP and ${100 - amount(state.atp)} ADP. A steady amount can be lower than the starting amount.`;
    }
    return 'ATP is falling because use is faster than formation. More ADP then allows formation to increase, with its capacity unchanged.';
  }

  function render() {
    if (destroyed) return;
    const rates = energyRates(state, params);
    const atp = amount(state.atp);
    const adp = 100 - atp;
    const showPlayback = applied && stage === 'use';
    refs.question.textContent = stage === 'turnover'
      ? 'If production and use both speed up, must the ATP amount rise?'
      : 'Keep production capacity fixed. What happens if use increases?';
    refs.predictions.hidden = applied;
    refs.atp.textContent = String(atp);
    refs.adp.textContent = String(adp);
    refs.description.textContent = `The normalized pool contains ${atp} ATP and ${adp} ADP out of 100 total units. ATP formation is ${rate(rates.production)} and use is ${rate(rates.use)} arbitrary units per unit of model time. ${observation(rates)}`;
    for (const [element, fraction] of [[refs.atpFill, state.atp], [refs.adpFill, rates.adp]]) {
      const height = fillHeight(fraction);
      element.setAttribute('y', (171 - height).toFixed(2));
      element.setAttribute('height', height.toFixed(2));
    }
    refs.productionPath.style.strokeWidth = String(Math.max(1, rates.production * 20));
    refs.usePath.style.strokeWidth = String(Math.max(1, rates.use * 20));
    refs.productionBar.style.width = `${clamp(rates.production / 0.4) * 100}%`;
    refs.useBar.style.width = `${clamp(rates.use / 0.4) * 100}%`;
    refs.productionRate.textContent = rate(rates.production);
    refs.useRate.textContent = rate(rates.use);
    refs.observation.textContent = observation(rates);
    refs.poolComparison.innerHTML = `<strong>ATP amount:</strong> 50 before · ${atp} now`;
    refs.comparison.hidden = !applied;
    refs.apply.hidden = applied;
    refs.apply.textContent = stage === 'turnover' ? 'Increase both rates' : 'Increase use only';
    refs.next.hidden = !applied || stage !== 'turnover';
    refs.pause.hidden = !showPlayback;
    refs.pause.textContent = finished() ? 'Replay' : paused ? 'Play' : 'Pause';
    refs.step.hidden = !showPlayback;
    refs.step.disabled = finished();
    refs.reset.disabled = !applied && prediction === null;
    refs.playback.hidden = !showPlayback;
    refs.playback.textContent = finished()
      ? 'The example has settled near its new balance. Replay or reset to compare again.'
      : `${paused ? 'Paused' : 'Running'} · model time ${state.time.toFixed(1)}. Step advances one model time unit.`;
    stageButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.aiStage === stage)));
    predictionButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.aiPredict === prediction));
      button.disabled = applied;
    });
  }

  function announce(text) {
    refs.announcement.textContent = text;
  }

  function stopFrame() {
    if (frame !== null) cancel(frame);
    frame = null;
    previous = null;
  }

  function canRun() {
    return !destroyed && visible && !doc.hidden && !paused && applied && stage === 'use' && !finished();
  }

  function schedule() {
    if (canRun() && frame === null) {
      previous = null;
      frame = request(tick);
    }
  }

  function tick(now) {
    frame = null;
    if (!canRun()) { previous = null; return; }
    if (previous !== null) {
      const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000)) * 1.8;
      state = stepEnergy(state, params, Math.min(dt, END_TIME - state.time));
    }
    previous = now;
    if (now - lastRender >= 80 || finished()) {
      render();
      lastRender = now;
    }
    if (finished()) announce(observation(energyRates(state, params)));
    else frame = request(tick);
  }

  function reset(nextStage = stage) {
    stopFrame();
    stage = nextStage;
    applied = false;
    prediction = null;
    state = { ...INITIAL };
    params = { ...ENERGY_PRESETS.low };
    announce('Reset to 50 ATP and 50 ADP, with matching formation and use.');
    render();
  }

  function applyExperiment() {
    stopFrame();
    applied = true;
    state = { ...INITIAL };
    params = { ...(stage === 'turnover' ? ENERGY_PRESETS.high : USE_ONLY) };
    // A paused/reduced-motion learner gets an immediate, deliberate step.
    if (stage === 'turnover' || paused) state = stepEnergy(state, params, 1);
    render();
    const predictionText = prediction
      ? `You predicted ATP would ${prediction === 'same' ? 'stay the same' : prediction}. `
      : '';
    announce(predictionText + observation(energyRates(state, params)));
    (stage === 'turnover' ? refs.next : paused ? refs.step : refs.pause).focus({ preventScroll: true });
    schedule();
  }

  function onClick(event) {
    const button = event.target.closest?.('button');
    if (!button || !root.contains(button) || button.disabled || destroyed) return;
    if (button.dataset.aiStage) {
      reset(button.dataset.aiStage);
      return;
    }
    if (button.dataset.aiPredict && !applied) {
      prediction = button.dataset.aiPredict;
      render();
      return;
    }
    switch (button.dataset.aiAction) {
      case 'apply': applyExperiment(); break;
      case 'next':
        reset('use');
        refs.apply.focus({ preventScroll: true });
        break;
      case 'reset':
        reset();
        refs.apply.focus({ preventScroll: true });
        break;
      case 'pause':
        stopFrame();
        if (finished()) { state = { ...INITIAL }; paused = false; }
        else paused = !paused;
        render();
        schedule();
        break;
      case 'step':
        stopFrame();
        paused = true;
        state = stepEnergy(state, params, Math.min(1, END_TIME - state.time));
        render();
        announce(`${amount(state.atp)} ATP and ${100 - amount(state.atp)} ADP. ${observation(energyRates(state, params))}`);
        break;
      default: break;
    }
  }

  function onVisibilityChange() {
    if (doc.hidden) stopFrame();
    else schedule();
  }

  function onMotionChange(event) {
    if (event.matches) {
      paused = true;
      stopFrame();
      render();
    }
  }

  let observer;
  let fallbackVisibility;
  if (win.IntersectionObserver) {
    observer = new win.IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (!visible) stopFrame();
      else schedule();
    });
    observer.observe(root);
  } else {
    fallbackVisibility = () => {
      const bounds = root.getBoundingClientRect();
      visible = bounds.bottom > 0 && bounds.top < win.innerHeight;
      if (!visible) stopFrame();
      else schedule();
    };
    win.addEventListener('scroll', fallbackVisibility, { passive: true });
    win.addEventListener('resize', fallbackVisibility, { passive: true });
    fallbackVisibility();
  }
  root.addEventListener('click', onClick);
  doc.addEventListener('visibilitychange', onVisibilityChange);
  if (reducedMotion?.addEventListener) reducedMotion.addEventListener('change', onMotionChange);
  else reducedMotion?.addListener?.(onMotionChange);
  render();

  return {
    setPaused(next) {
      if (destroyed) return;
      paused = Boolean(next);
      if (paused) stopFrame();
      render();
      schedule();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopFrame();
      observer?.disconnect();
      root.removeEventListener('click', onClick);
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      if (fallbackVisibility) {
        win.removeEventListener('scroll', fallbackVisibility);
        win.removeEventListener('resize', fallbackVisibility);
      }
      if (reducedMotion?.removeEventListener) reducedMotion.removeEventListener('change', onMotionChange);
      else reducedMotion?.removeListener?.(onMotionChange);
      root.replaceChildren();
      root.classList.remove('atp-intro');
    },
  };
}
