/**
 * A deliberately simplified 2-D packet-transport model, not a skin simulation.
 * A unit-thick slab has half-height 0.4. Absorption and scattering have constant
 * rates per model length. Absorption consumes a packet; scattering redirects it
 * uniformly in angle. Boundaries transmit without Fresnel reflection. Packets
 * carry equal energy; their seed is independent so parameter comparisons reuse
 * the same random draws. No wavelength, anatomy, or clinical dose is inferred.
 */
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function randomGenerator(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tracePhotons({ absorption = 0.6, scattering = 1.2, count = 240, seed = 3719 } = {}) {
  if (![absorption, scattering].every(Number.isFinite) || absorption < 0 || scattering < 0) throw new RangeError('Transport rates must be finite and nonnegative.');
  if (!Number.isInteger(count) || count < 1 || count > 10000) throw new RangeError('Packet count must be an integer from 1 to 10000.');
  const counts = { absorbed: 0, backscattered: 0, transmitted: 0, sideEscape: 0, unresolved: 0 };
  const photons = [];
  for (let i = 0; i < count; i++) {
    const rng = randomGenerator((seed + Math.imul(i + 1, 0x9E3779B9)) >>> 0);
    let x = 0, y = (rng() - 0.5) * 0.38, angle = 0;
    const absorptionDraw = Math.max(rng(), 1e-12);
    let absorptionDistance = absorption ? -Math.log(absorptionDraw) / absorption : Infinity;
    const path = [[x, y]];
    let fate = 'unresolved', scatterCount = 0, travelled = 0;
    for (let step = 0; step < 4096; step++) {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const tx = dx > 1e-12 ? (1 - x) / dx : dx < -1e-12 ? -x / dx : Infinity;
      const ty = dy > 1e-12 ? (0.4 - y) / dy : dy < -1e-12 ? (-0.4 - y) / dy : Infinity;
      const boundaryDistance = Math.max(0, Math.min(tx, ty));
      const scatteringDistance = scattering ? -Math.log(Math.max(rng(), 1e-12)) / scattering : Infinity;
      const distance = Math.min(absorptionDistance, scatteringDistance, boundaryDistance);
      x += distance * dx;
      y += distance * dy;
      travelled += distance;
      path.push([clamp(x, 0, 1), clamp(y, -0.4, 0.4)]);
      if (boundaryDistance <= absorptionDistance && boundaryDistance <= scatteringDistance) {
        fate = tx <= ty ? (dx > 0 ? 'transmitted' : 'backscattered') : 'sideEscape';
        break;
      }
      if (absorptionDistance <= scatteringDistance) {
        fate = 'absorbed';
        break;
      }
      absorptionDistance -= scatteringDistance;
      angle = rng() * Math.PI * 2;
      scatterCount++;
    }
    counts[fate]++;
    photons.push({ path, fate, scatterCount, travelled });
  }
  return { counts, photons, count, absorption, scattering, seed, halfHeight: 0.4 };
}

let labCount = 0;
export function mountLightLab(root, options = {}) {
  const id = `light-transport-${++labCount}`;
  const controller = new AbortController();
  const state = { absorption: 0, scattering: 0, count: 240, seed: 3719 };
  const guide = { stage: 0, tested: false, prediction: null, pending: 0.6, exploring: false };
  const controls = { absorption: { increment: 0.6, maximum: 3 }, scattering: { increment: 1.2, maximum: 6 } };
  const colors = { absorbed: '#ca5548', backscattered: '#7b60ae', transmitted: '#3974c4', sideEscape: '#6a7886', unresolved: '#b78327' };
  const labels = { absorbed: 'Absorbed inside', backscattered: 'Returned through entrance', transmitted: 'Reached the far surface', sideEscape: 'Escaped through an edge', unresolved: 'Stopped at model limit' };
  let savedGuide = null, result;
  root.classList.add('light-lab');
  root.innerHTML = `
    <nav class="light-lab__steps" aria-label="Light experiment steps">
      <button type="button" data-stage="0"><span>1</span> Clear slab</button>
      <button type="button" data-stage="1"><span>2</span> Absorption</button>
      <button type="button" data-stage="2"><span>3</span> Scattering</button>
    </nav>
    <div class="light-lab__guide">
      <p class="light-lab__question" data-guide-question></p>
      <p class="light-lab__context" data-guide-context></p>
      <div class="light-lab__prediction" data-predictions role="group" aria-label="Your prediction"></div>
      <label class="light-lab__guide-control" data-guide-control for="${id}-guide-rate" hidden>
        <span data-guide-label></span><output data-guide-value></output>
        <input id="${id}-guide-rate" data-guide-rate type="range" min="0" max="3" step="0.1" value="0.6">
        <span class="light-lab__control-note" data-guide-control-note></span>
      </label>
    </div>
    <p class="light-lab__trial" data-trial></p>
    <div class="light-lab__scene">
      <div class="light-lab__drawing">
        <div class="light-lab__surfaces"><span>Entrance</span><span>Far surface</span></div>
        <svg viewBox="0 0 420 320" role="img" aria-labelledby="${id}-title ${id}-desc">
          <title id="${id}-title">Light packet paths through a model slab</title>
          <desc id="${id}-desc">Fourteen paths from the current sample are drawn. Circles show absorption; other paths end where the packet escapes.</desc>
          <defs><clipPath id="${id}-clip"><rect x="60" y="28" width="330" height="264" /></clipPath></defs>
          <rect x="60" y="28" width="330" height="264" rx="1" fill="#f8f4f0" />
          <path d="M60 28V292M390 28V292" stroke="#a7acb4" stroke-width="1.5" />
          <path d="M60 28H390M60 292H390" stroke="#d9d4cd" stroke-width="1" stroke-dasharray="4 5" />
          <g data-photon-paths clip-path="url(#${id}-clip)"></g>
          <g fill="none" stroke="#ca5548" stroke-width="2"><path d="M9 145H47M40 139L47 145L40 151"/><path d="M9 175H47M40 169L47 175L40 181"/></g>
        </svg>
        <p class="light-lab__caption">14 example paths · 240 equal-energy packets</p>
      </div>
      <div class="light-lab__outcomes" aria-live="polite" aria-atomic="true"></div>
    </div>
    <p class="light-lab__feedback" data-feedback aria-live="polite"></p>
    <button class="light-lab__primary" type="button" data-guide-action></button>
    <details class="light-lab__explore" data-explore>
      <summary>Explore all settings</summary>
      <p>Change both processes together. Closing this section returns to your guided experiment.</p>
      <div class="light-lab__controls">
        <label for="${id}-absorption">Absorption <output data-value="absorption">0</output><input id="${id}-absorption" data-param="absorption" type="range" min="0" max="3" step="0.1" value="0"><span>Absorption rate per model length</span></label>
        <label for="${id}-scattering">Scattering <output data-value="scattering">0</output><input id="${id}-scattering" data-param="scattering" type="range" min="0" max="6" step="0.1" value="0"><span>Direction-change rate per model length</span></label>
      </div>
      <div class="light-lab__actions"><button type="button" data-preset="absorption">Increase absorption</button><button type="button" data-preset="scattering">Increase scattering</button><button type="button" data-new-sample>Trace a new sample</button><button type="button" data-reset>Reset settings</button></div>
    </details>
    <details class="light-lab__assumptions"><summary>Model units and assumptions</summary>
      <p>Both rates are per model length, not calibrated to human tissue or a wavelength. This is a flat, uniform slab with equally likely scattering directions. Real tissue has layers, wavelength-dependent optical properties and mostly forward-directed scattering. Boundary reflection is omitted.</p>
      <p>Scattering redirects a packet; absorption deposits its energy. A packet returned through the entrance has scattered back inside the slab. The model does not identify which molecule absorbs light or whether the absorption has a biological benefit.</p>
      <p>Guided comparisons reuse the same random draws. In Explore settings, “Trace a new sample” changes those draws to show sampling variation.</p>
    </details>`;
  const $ = selector => root.querySelector(selector);
  const explore = $('[data-explore]');
  function setStage(stage) {
    guide.stage = stage;
    guide.tested = false;
    guide.prediction = null;
    guide.pending = stage === 2 ? 2 : 0.6;
    guide.exploring = false;
    savedGuide = null;
    explore.open = false;
    Object.assign(state, { absorption: 0, scattering: 0, seed: 3719 });
    render();
  }
  function renderGuide() {
    root.querySelectorAll('[data-stage]').forEach(button => {
      const active = !guide.exploring && Number(button.dataset.stage) === guide.stage;
      button.setAttribute('aria-pressed', String(active));
      if (active) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
    });
    const control = $('[data-guide-control]');
    const predictionHost = $('[data-predictions]');
    const action = $('[data-guide-action]');
    control.hidden = guide.exploring || guide.stage === 0;
    action.hidden = guide.exploring;
    predictionHost.hidden = guide.exploring || guide.stage === 0 || guide.tested;
    if (guide.exploring) {
      $('[data-guide-question]').textContent = 'Explore absorption and scattering together';
      $('[data-guide-context]').textContent = 'The paths and counts use the settings in the open controls below.';
      return;
    }
    if (guide.stage === 0) {
      $('[data-guide-question]').textContent = 'Start with a clear slab.';
      $('[data-guide-context]').textContent = 'Nothing absorbs the light or changes its direction. Follow the paths to the far surface.';
      action.textContent = 'Introduce absorption';
      return;
    }
    const isAbsorption = guide.stage === 1;
    const param = isAbsorption ? 'absorption' : 'scattering';
    $('[data-guide-question]').textContent = guide.tested
      ? isAbsorption ? 'Some light can stop inside the slab.' : 'Changing direction does not absorb energy.'
      : isAbsorption ? 'What changes when we add absorption?' : 'Can scattering alone deposit energy?';
    $('[data-guide-context]').textContent = guide.tested
      ? isAbsorption ? 'Move the absorption slider. Compare packets absorbed inside with packets that reach the far surface.' : 'Move the scattering slider. Absorption stays at zero; every packet must leave somewhere.'
      : isAbsorption ? 'Predict whether energy will be absorbed, then trace the same sample with the rate below. Scattering stays at zero.' : 'We have removed absorption for this comparison. Predict what adding direction changes will do to the absorbed energy.';
    const answers = isAbsorption
      ? [['absorbed', 'Some energy is absorbed'], ['zero', 'Absorbed energy stays zero']]
      : [['zero', 'Absorbed energy stays zero'], ['absorbed', 'Some energy is absorbed']];
    predictionHost.innerHTML = answers.map(([value,label]) => `<button type="button" data-prediction="${value}" aria-pressed="${guide.prediction === value}">${label}</button>`).join('');
    $('[data-guide-label]').textContent = `${isAbsorption ? 'Absorption' : 'Scattering'}${guide.tested ? '' : ' to test'}`;
    const value = guide.tested ? state[param] : guide.pending;
    $('[data-guide-value]').textContent = value.toFixed(1);
    $('[data-guide-rate]').max = controls[param].maximum;
    $('[data-guide-rate]').value = value;
    $('[data-guide-control-note]').textContent = guide.tested ? 'Rate per model length · illustrative units' : 'The figure remains the clear reference until you run the test.';
    action.textContent = !guide.tested ? `Trace with ${param}` : isAbsorption ? 'Continue to scattering' : 'Explore both processes';
  }
  function render() {
    result = tracePhotons(state);
    renderGuide();
    for (const key of ['absorption', 'scattering']) {
      $(`[data-param="${key}"]`).value = state[key];
      $(`[data-value="${key}"]`).textContent = state[key].toFixed(1);
      const atMaximum = state[key] >= controls[key].maximum;
      const button = $(`[data-preset="${key}"]`);
      button.disabled = atMaximum;
      button.textContent = atMaximum ? `${key === 'absorption' ? 'Absorption' : 'Scattering'} at maximum` : `Increase ${key}`;
    }
    $('[data-trial]').textContent = `${guide.exploring ? 'Current settings' : guide.tested ? 'Test result' : 'Clear reference'}: absorption ${state.absorption.toFixed(1)} · scattering ${state.scattering.toFixed(1)}`;
    const selected = Array.from({ length: 14 }, (_, i) => result.photons[Math.floor(i * (result.count - 1) / 13)]);
    $('[data-photon-paths]').innerHTML = selected.map(packet => {
      const d = packet.path.map(([x,y], i) => `${i ? 'L' : 'M'}${(60+x*330).toFixed(2)} ${(160+y*330).toFixed(2)}`).join(' ');
      const [x,y] = packet.path.at(-1);
      const endpoint = packet.fate === 'absorbed' ? `<circle cx="${60+x*330}" cy="${160+y*330}" r="3.7" fill="${colors[packet.fate]}"/>` : '';
      return `<path d="${d}" fill="none" stroke="${colors[packet.fate]}" stroke-width="1.7" stroke-opacity=".68"/>${endpoint}`;
    }).join('');
    const showAll = guide.exploring || guide.stage === 2;
    const keys = showAll ? ['absorbed','backscattered','transmitted','sideEscape'] : ['absorbed','transmitted'];
    if (result.counts.unresolved) keys.push('unresolved');
    $('.light-lab__outcomes').innerHTML = keys.map(key => {
      const n = result.counts[key];
      return `<div class="light-lab__outcome"><div><span class="light-lab__key" style="--outcome-color:${colors[key]}"></span><span>${labels[key]}</span><strong>${n}</strong></div><div class="light-lab__track"><span style="width:${100*n/result.count}%;background:${colors[key]}"></span></div></div>`;
    }).join('') + `<p class="light-lab__total">${Object.values(result.counts).reduce((a,b)=>a+b,0)} of ${result.count} packets accounted for</p>`;
    const n = result.counts.absorbed;
    const pct = (100*n/result.count).toFixed(1);
    let feedback;
    if (guide.exploring) feedback = `${pct}% of the packet energy is absorbed inside. Scattering changes the route and the opportunity for absorption; a direction change does not itself deposit energy.`;
    else if (guide.stage === 0) feedback = 'All 240 packets reach the far surface. No energy is deposited in the slab.';
    else if (!guide.tested) feedback = 'Select a prediction, or run the test to check the paths.';
    else if (guide.stage === 1) {
      const actual = n ? 'absorbed' : 'zero';
      const prediction = guide.prediction && guide.prediction !== actual ? 'The trace gives a different result from your prediction. ' : '';
      feedback = `${prediction}${n} packets are absorbed (${pct}% of the incoming energy); ${result.counts.transmitted} reach the far surface. ${n ? 'The absorbed packets deposit their energy inside the slab.' : 'At a zero absorption rate, none deposits energy inside.'}`;
    } else {
      const prediction = guide.prediction === 'absorbed' ? 'The trace gives a different result from your prediction. ' : '';
      feedback = `${prediction}Absorbed energy stays at zero. ${result.counts.transmitted} packets reach the far surface; ${result.counts.backscattered + result.counts.sideEscape} leave through the entrance or an edge. Less transmission does not necessarily mean more absorption.`;
    }
    $('[data-feedback]').textContent = feedback;
    options.onChange?.({ ...state, counts: { ...result.counts }, stage: guide.stage, tested: guide.tested, exploring: guide.exploring });
  }
  explore.addEventListener('toggle', () => {
    if (explore.open && !guide.exploring) {
      savedGuide = { state: { ...state }, guide: { ...guide } };
      guide.exploring = true;
      render();
    } else if (!explore.open && guide.exploring) {
      if (savedGuide) { Object.assign(state, savedGuide.state); Object.assign(guide, savedGuide.guide); }
      guide.exploring = false;
      savedGuide = null;
      render();
    }
  }, { signal: controller.signal });
  root.addEventListener('input', event => {
    if (event.target.hasAttribute('data-guide-rate')) {
      guide.pending = Number(event.target.value);
      if (guide.tested) { state[guide.stage === 1 ? 'absorption' : 'scattering'] = guide.pending; guide.prediction = null; }
      render();
      return;
    }
    const key = event.target.dataset.param;
    if (guide.exploring && Object.hasOwn(controls, key)) { state[key] = Number(event.target.value); render(); }
  }, { signal: controller.signal });
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-stage')) { setStage(Number(button.dataset.stage)); return; }
    if (button.hasAttribute('data-prediction')) {
      guide.prediction = button.dataset.prediction;
      root.querySelectorAll('[data-prediction]').forEach(choice => choice.setAttribute('aria-pressed', String(choice.dataset.prediction === guide.prediction)));
      return;
    }
    if (button.hasAttribute('data-guide-action')) {
      if (guide.stage === 0) setStage(1);
      else if (!guide.tested) { guide.tested = true; state[guide.stage === 1 ? 'absorption' : 'scattering'] = guide.pending; render(); }
      else if (guide.stage === 1) setStage(2);
      else explore.open = true;
      return;
    }
    if (!guide.exploring) return;
    if (button.hasAttribute('data-reset')) Object.assign(state, { absorption: 0.6, scattering: 1.2, seed: 3719 });
    else if (button.hasAttribute('data-new-sample')) state.seed += 173;
    else if (Object.hasOwn(controls, button.dataset.preset)) {
      const key = button.dataset.preset;
      state[key] = Math.min(controls[key].maximum, Number((state[key] + controls[key].increment).toFixed(1)));
    } else return;
    render();
  }, { signal: controller.signal });
  render();
  return { setPaused() {}, getState: () => ({ ...state, counts: { ...result.counts }, stage: guide.stage, tested: guide.tested, exploring: guide.exploring }), destroy() { controller.abort(); root.replaceChildren(); root.classList.remove('light-lab'); } };
}
