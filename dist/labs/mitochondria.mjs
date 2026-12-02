/**
 * Original teaching models. These are qualitative, dimensionless systems, not
 * measurements or predictions of red-light therapy or mitochondrial kinetics.
 *
 * ATP pool model:
 *   A = ATP / (ATP + ADP), with ATP + ADP fixed at 1 and phosphate available.
 *   production = p(1 - A); use = dA; dA/dt = production - use.
 *   Exact integration preserves 0 <= A <= 1. At equilibrium A = p/(p+d).
 *
 * Membrane model:
 *   G = a normalized proton-motive gradient; A = normalized ATP pool.
 *   pump = 1.15 e(1-G)             (electron drive with gradient backpressure)
 *   synthase = 1.05 G(1-A)         (gradient and available ADP)
 *   leak = 0.65 lG                (a path that does not form ATP)
 *   production = 0.8 synthase; use = 0.65 dA
 *   dG/dt = pump - synthase - leak; dA/dt = production - use.
 *
 * Constants set readable teaching dynamics, not biological rate constants.
 * Gradient and ATP have different arbitrary scales. The 0.8 factor is a scale
 * conversion, NOT a proton:ATP stoichiometric ratio. A drawn proton does not
 * represent one ATP molecule. G combines electrical and chemical components
 * into one variable. Fuel, oxygen, phosphate, membrane area and other transport
 * are assumed available/constant; protein complexes and cristae are simplified.
 * There is no light variable, therapeutic response, or clinically useful dose.
 * Numerical integration uses small substeps to preserve physical bounds.
 */

export const ENERGY_PRESETS = Object.freeze({
  low: Object.freeze({ production: 0.25, demand: 0.25 }),
  high: Object.freeze({ production: 0.8, demand: 0.8 }),
  demand: Object.freeze({ production: 0.4, demand: 0.8 }),
});

export const MITO_PRESETS = Object.freeze({
  baseline: Object.freeze({ drive: 0.65, leak: 0.08, demand: 0.55 }),
  leak: Object.freeze({ drive: 0.65, leak: 0.8, demand: 0.55 }),
  supply: Object.freeze({ drive: 0.18, leak: 0.08, demand: 0.55 }),
});

export const ENERGY_INITIAL_STATE = Object.freeze({ atp: 0.5, time: 0 });
export const MITO_INITIAL_STATE = Object.freeze({
  gradient: 0.6065018588,
  atp: 0.5876403108,
  time: 0,
});

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const unit = (value, fallback = 0) => clamp(finite(value, fallback));
const elapsed = dt => Math.max(0, finite(dt, 0));
const pct = n => Math.round(n * 100);
const flux = n => (n * 100).toFixed(1);

export function energyRates(state = ENERGY_INITIAL_STATE, params = ENERGY_PRESETS.low) {
  const atp = unit(state.atp, 0.5);
  const production = unit(params.production, 0.25) * (1 - atp);
  const use = unit(params.demand, 0.25) * atp;
  return { production, use, balance: production - use, adp: 1 - atp };
}

export function stepEnergy(state = ENERGY_INITIAL_STATE, params = ENERGY_PRESETS.low, dt = 0.05) {
  const atp = unit(state.atp, 0.5);
  const production = unit(params.production, 0.25);
  const demand = unit(params.demand, 0.25);
  const total = production + demand;
  const duration = elapsed(dt);
  const equilibrium = total > 0 ? production / total : atp;
  return {
    atp: clamp(equilibrium + (atp - equilibrium) * Math.exp(-total * duration)),
    time: Math.max(0, finite(state.time, 0)) + duration,
  };
}

export function mitochondriaRates(state = MITO_INITIAL_STATE, params = MITO_PRESETS.baseline) {
  const gradient = unit(state.gradient, 0.6);
  const atp = unit(state.atp, 0.5);
  const pump = 1.15 * unit(params.drive, 0.65) * (1 - gradient);
  const synthase = 1.05 * gradient * (1 - atp);
  const leak = 0.65 * unit(params.leak, 0.08) * gradient;
  const production = 0.8 * synthase;
  const use = 0.65 * unit(params.demand, 0.55) * atp;
  return {
    pump, synthase, leak, production, use,
    gradientBalance: pump - synthase - leak,
    atpBalance: production - use,
    adp: 1 - atp,
  };
}

export function stepMitochondria(state = MITO_INITIAL_STATE, params = MITO_PRESETS.baseline, dt = 0.05) {
  const duration = elapsed(dt);
  let gradient = unit(state.gradient, 0.6);
  let atp = unit(state.atp, 0.5);
  // The inward/outward terms vanish at the corresponding state boundaries.
  // A <= 0.025 step is well below the inverse maximum outgoing rate.
  const count = Math.max(1, Math.ceil(duration / 0.025));
  const step = duration / count;
  for (let i = 0; i < count; i += 1) {
    const rates = mitochondriaRates({ gradient, atp }, params);
    gradient = clamp(gradient + step * rates.gradientBalance);
    atp = clamp(atp + step * rates.atpBalance);
  }
  return { gradient, atp, time: Math.max(0, finite(state.time, 0)) + duration };
}

let nextId = 0;
const colours = { atp: '#b78327', gradient: '#3974c4', production: '#278575', use: '#7b60ae' };

function controlsMarkup(id, fields, presets) {
  return `<div class="lab-controls">
    <h3>Change the model</h3>
    <div class="lab-presets" role="group" aria-label="Guided experiments">
      ${presets.map(([key, title, note]) => `<button type="button" data-preset="${key}" aria-pressed="false"><strong>${title}</strong><span>${note}</span></button>`).join('')}
    </div>
    <div class="lab-sliders">
      ${fields.map(([name, title, description]) => `<div class="lab-field">
        <label for="${id}-${name}">${title}<output for="${id}-${name}" data-output="${name}"></output></label>
        <input id="${id}-${name}" data-param="${name}" type="range" min="0" max="100" step="1" aria-describedby="${id}-${name}-note">
        <p id="${id}-${name}-note">${description}</p>
      </div>`).join('')}
    </div>
    <p class="lab-scale-note">Controls use an arbitrary 0–100 scale.</p>
    <div class="lab-run-controls" role="group" aria-label="Simulation playback">
      <button type="button" data-action="pause">Pause</button>
      <button type="button" data-action="step">Step</button>
      <button type="button" data-action="reset">Reset</button>
    </div>
    <p class="lab-clock" data-clock></p>
  </div>`;
}

function plotMarkup(id, title, keys, max = 1) {
  const top = Math.round(max * 100);
  return `<figure class="lab-plot" data-plot="${id}" data-max="${max}">
    <figcaption>${title}</figcaption>
    <div class="lab-plot-key">${keys.map(key => `<span><i style="--series-colour:${colours[key]}" class="${key === 'use' ? 'is-dashed' : ''}"></i>${key === 'atp' ? 'ATP pool' : key === 'gradient' ? 'Gradient' : key === 'production' ? 'ATP formed' : 'ATP used'}</span>`).join('')}</div>
    <svg viewBox="0 0 480 190" role="img" aria-labelledby="${id}-title ${id}-description">
      <title id="${id}-title">${title}</title>
      <desc id="${id}-description">A live history of the model. Current values and the direction of change are also given in text.</desc>
      <g class="lab-grid"><path d="M48 24H462 M48 80H462 M48 136H462"/></g>
      <g class="lab-chart-labels"><text x="39" y="31" text-anchor="end">${top}</text><text x="39" y="87" text-anchor="end">${top / 2}</text><text x="39" y="143" text-anchor="end">0</text><text data-x-start x="48" y="169">0</text><text data-x-end x="462" y="169" text-anchor="end">20</text><text x="255" y="187" text-anchor="middle">Model time</text></g>
      ${keys.map(key => `<path data-series="${key}" class="lab-series ${key === 'use' ? 'is-dashed' : ''}" stroke="${colours[key]}"/>`).join('')}
      ${keys.map(key => `<circle data-endpoint="${key}" r="4" fill="${colours[key]}"/>`).join('')}
    </svg>
  </figure>`;
}

function updatePlot(figure, history) {
  const latest = history[history.length - 1];
  const end = Math.max(20, latest.time);
  const start = Math.max(0, end - 20);
  const max = Number(figure.dataset.max);
  // Retain one sample just outside the visible range for a continuous left edge.
  const points = history.filter(item => item.time >= start);
  figure.querySelector('[data-x-start]').textContent = Math.round(start);
  figure.querySelector('[data-x-end]').textContent = Math.round(end);
  figure.querySelectorAll('[data-series]').forEach(path => {
    const key = path.dataset.series;
    const coords = points.map(item => [48 + (item.time - start) / 20 * 414, 136 - clamp(item[key] / max) * 112]);
    path.setAttribute('d', coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' '));
    const endpoint = figure.querySelector(`[data-endpoint="${key}"]`);
    const last = coords[coords.length - 1];
    if (last) { endpoint.setAttribute('cx', last[0]); endpoint.setAttribute('cy', last[1]); }
  });
}

function createClock(root, initialPaused, tick, render) {
  const win = root.ownerDocument.defaultView;
  const request = win.requestAnimationFrame ? fn => win.requestAnimationFrame(fn) : fn => win.setTimeout(() => fn(Date.now()), 32);
  const cancel = win.cancelAnimationFrame ? id => win.cancelAnimationFrame(id) : id => win.clearTimeout(id);
  let paused = Boolean(initialPaused);
  let visible = true;
  let destroyed = false;
  let frame = null;
  let previous = null;
  let lastRender = 0;
  function loop(now) {
    frame = null;
    if (destroyed || paused || !visible) return;
    if (previous !== null) tick(Math.min(0.08, Math.max(0, (now - previous) / 1000)) * 1.8);
    previous = now;
    if (now - lastRender > 70) { render(); lastRender = now; }
    frame = request(loop);
  }
  function schedule() {
    if (!destroyed && !paused && visible && frame === null) { previous = null; frame = request(loop); }
  }
  let observer;
  if (win.IntersectionObserver) {
    observer = new win.IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (!visible && frame !== null) { cancel(frame); frame = null; previous = null; }
      schedule();
    }, { rootMargin: '100px' });
    observer.observe(root);
  }
  schedule();
  return {
    get paused() { return paused; },
    setPaused(next) {
      if (destroyed) return;
      paused = Boolean(next);
      if (paused && frame !== null) { cancel(frame); frame = null; previous = null; }
      schedule();
      render();
    },
    destroy() { destroyed = true; if (frame !== null) cancel(frame); observer?.disconnect(); },
  };
}

function makeHistory(state, rates) { return { ...state, ...rates }; }

function recordHistory(history, state, rates, force = false) {
  const last = history[history.length - 1];
  if (force && last.time === state.time) history[history.length - 1] = makeHistory(state, rates);
  else if (force || state.time - last.time >= 0.12) history.push(makeHistory(state, rates));
  while (history.length > 1 && history[1].time < state.time - 21) history.shift();
}

function updateFields(root, params, activePreset) {
  Object.entries(params).forEach(([key, value]) => {
    const input = root.querySelector(`[data-param="${key}"]`);
    if (input) { input.value = String(pct(value)); input.setAttribute('aria-valuetext', `${pct(value)} on an arbitrary 0 to 100 scale`); }
    const output = root.querySelector(`[data-output="${key}"]`);
    if (output) output.textContent = pct(value);
  });
  root.querySelectorAll('[data-preset]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.preset === activePreset)));
}

function updatePlayback(root, clock, state) {
  root.querySelector('[data-action="pause"]').textContent = clock?.paused ? 'Run' : 'Pause';
  root.querySelector('[data-clock]').textContent = `${clock?.paused ? 'Paused' : 'Running'} · model time ${state.time.toFixed(1)}`;
}

function setValue(root, key, value) { root.querySelector(`[data-value="${key}"]`).textContent = value; }

function quadraticPoint(start, control, end, t) {
  const a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t;
  return [a * start[0] + b * control[0] + c * end[0], a * start[1] + b * control[1] + c * end[1]];
}

function updateParticle(node, position, flow) {
  node.setAttribute('cx', position[0]);
  node.setAttribute('cy', position[1]);
  node.style.opacity = flow > 0.0005 ? '1' : '0';
}

function bindListeners(root, handlers) {
  const cleanup = [];
  function listen(node, type, callback) { node.addEventListener(type, callback); cleanup.push(() => node.removeEventListener(type, callback)); }
  root.querySelectorAll('[data-param]').forEach(input => listen(input, 'input', () => handlers.parameter(input.dataset.param, Number(input.value) / 100)));
  root.querySelectorAll('[data-preset]').forEach(button => listen(button, 'click', () => handlers.preset(button.dataset.preset)));
  root.querySelectorAll('[data-action]').forEach(button => listen(button, 'click', () => handlers.action(button.dataset.action)));
  return () => cleanup.forEach(fn => fn());
}

/** Mount the fixed ATP/ADP pool exercise. options.paused defaults to reduced-motion preference. */
export function mountEnergyLab(root, options = {}) {
  if (!root?.ownerDocument) throw new TypeError('mountEnergyLab requires a DOM element');
  const id = `energy-${++nextId}`;
  root.classList.add('energy-lab');
  root.innerHTML = `<div class="lab-workspace">
    <div class="lab-observation">
      <h3>ATP amount and ATP turnover</h3>
      <p class="lab-intro">ATP is continually formed and used. A pool can stay the same size while material moves through it.</p>
      <svg class="energy-cycle" viewBox="0 0 480 250" role="img" aria-labelledby="${id}-diagram-title ${id}-diagram-desc">
        <title id="${id}-diagram-title">ATP and ADP cycle through production and use</title>
        <desc id="${id}-diagram-desc">Production converts available ADP and phosphate into ATP. ATP use returns ADP and phosphate. Circle fills show the relative amounts; moving dots and line widths show relative flow.</desc>
        <defs>
          <marker id="${id}-formed-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#278575" stroke-width="1.7"/></marker>
          <marker id="${id}-used-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#7b60ae" stroke-width="1.7"/></marker>
          <clipPath id="${id}-atp-clip"><circle cx="369" cy="130" r="61"/></clipPath>
          <clipPath id="${id}-adp-clip"><circle cx="110" cy="130" r="61"/></clipPath>
        </defs>
        <circle cx="110" cy="130" r="61" fill="#f1f7f5" stroke="#b4d4cb" stroke-width="2"/>
        <rect data-adp-fill x="49" y="130" width="122" height="122" fill="#278575" opacity=".15" clip-path="url(#${id}-adp-clip)"/>
        <circle cx="369" cy="130" r="61" fill="#fcf8ee" stroke="#d9c391" stroke-width="2"/>
        <rect data-atp-fill x="308" y="130" width="122" height="122" fill="#b78327" opacity=".22" clip-path="url(#${id}-atp-clip)"/>
        <path data-production-path d="M163 99Q239 26 314 99" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-formed-arrow)"/>
        <path data-use-path d="M314 162Q239 230 163 162" fill="none" stroke="#7b60ae" stroke-width="3" marker-end="url(#${id}-used-arrow)"/>
        <circle data-production-dot r="6" fill="#278575"/>
        <circle data-use-dot r="6" fill="#7b60ae"/>
        <text x="240" y="27" text-anchor="middle" fill="#278575">ATP formation</text>
        <text x="240" y="243" text-anchor="middle" fill="#7b60ae">ATP use</text>
        <text x="110" y="120" text-anchor="middle">ADP + Pᵢ</text>
        <text data-value="adp-diagram" x="110" y="153" text-anchor="middle" class="energy-pool-amount">50 ADP</text>
        <text x="369" y="120" text-anchor="middle">ATP</text>
        <text data-value="atp-diagram" x="369" y="153" text-anchor="middle" class="energy-pool-amount">50 ATP</text>
      </svg>
      <p class="lab-caption">The pool contains 100 ATP + ADP units. Phosphate (Pᵢ) is assumed available. ATP use is coupled to cellular work.</p>
      <div class="lab-metrics energy-metrics">
        <div><span>ATP pool</span><strong data-value="atp">50</strong><small>of 100 pool units</small></div>
        <div><span>ATP formed</span><strong data-value="production">12.5</strong><small>relative flux</small></div>
        <div><span>ATP used</span><strong data-value="use">12.5</strong><small>relative flux</small></div>
      </div>
      <p class="lab-feedback" data-feedback></p>
    </div>
    ${controlsMarkup(id, [
      ['production', 'Production capacity', 'ATP formation also depends on how much ADP is available.'],
      ['demand', 'Energy demand', 'ATP use also depends on how much ATP is available.'],
    ], [
      ['low', 'Lower turnover', 'Production and use are both lower.'],
      ['high', 'Higher turnover', 'Production and use are both higher.'],
      ['demand', 'Increase demand', 'Use initially exceeds production.'],
    ])}
  </div>
  <div class="lab-plots">
    ${plotMarkup(`${id}-pool`, 'Amount in the ATP pool (0–100)', ['atp'])}
    ${plotMarkup(`${id}-rates`, 'ATP formation and use (relative flux)', ['production', 'use'])}
  </div>
  <p class="lab-comparison"><strong>Compare lower and higher turnover.</strong> Both settle at 50 ATP units. The higher-turnover pool forms and uses ATP 3.2 times as fast in this model.</p>
  <details class="lab-assumptions"><summary>What this model assumes</summary><p>ATP + ADP is fixed. ATP formation is proportional to production capacity and available ADP; ATP use is proportional to demand and available ATP. These relationships make the bookkeeping visible. They do not describe a particular cell, a real biochemical time scale, or a response to light.</p><p>Relative flux means pool units per unit of model time. The two charts distinguish an amount from the rate at which that amount is replenished.</p></details>
  <p class="lab-model-note">Illustrative model, normalized units; not fitted to red-light therapy data.</p>
  <p class="lab-sr-only" role="status" data-announcement></p>`;

  let state = { ...ENERGY_INITIAL_STATE };
  let params = { ...ENERGY_PRESETS.low };
  let activePreset = 'low';
  let history = [makeHistory(state, energyRates(state, params))];
  let clock;
  function render() {
    const rates = energyRates(state, params);
    setValue(root, 'atp', pct(state.atp));
    setValue(root, 'production', flux(rates.production));
    setValue(root, 'use', flux(rates.use));
    setValue(root, 'adp-diagram', `${pct(rates.adp)} ADP`);
    setValue(root, 'atp-diagram', `${pct(state.atp)} ATP`);
    root.querySelector('[data-atp-fill]').setAttribute('y', 191 - state.atp * 122);
    root.querySelector('[data-adp-fill]').setAttribute('y', 191 - rates.adp * 122);
    root.querySelector('[data-production-path]').setAttribute('stroke-width', 2 + rates.production * 7);
    root.querySelector('[data-use-path]').setAttribute('stroke-width', 2 + rates.use * 7);
    updateParticle(root.querySelector('[data-production-dot]'), quadraticPoint([163, 99], [239, 26], [314, 99], (state.time * rates.production * 1.7) % 1), rates.production);
    updateParticle(root.querySelector('[data-use-dot]'), quadraticPoint([314, 162], [239, 230], [163, 162], (state.time * rates.use * 1.7 + 0.3) % 1), rates.use);
    const balanced = Math.abs(rates.balance) < 0.002;
    root.querySelector('[data-feedback]').textContent = balanced
      ? rates.production < 0.001 ? 'Both flows have stopped. The pool keeps its current amount because ATP is neither formed nor used in this model.' : `Formation and use are balanced at about ${flux(rates.production)} relative flux units. The ATP pool stays near ${pct(state.atp)} even though ATP continues to turn over.`
      : rates.balance > 0 ? `Formation (${flux(rates.production)}) exceeds use (${flux(rates.use)}). The ATP pool is increasing; less ADP remains available for formation.`
        : `Use (${flux(rates.use)}) exceeds formation (${flux(rates.production)}). The ATP pool is decreasing; more ADP becomes available for formation.`;
    root.querySelectorAll('[data-plot]').forEach(plot => updatePlot(plot, history));
    updatePlayback(root, clock, state);
  }
  function advance(amount) {
    const steps = Math.max(1, Math.ceil(amount / 0.05));
    for (let i = 0; i < steps; i += 1) {
      state = stepEnergy(state, params, amount / steps);
      recordHistory(history, state, energyRates(state, params));
    }
  }
  function choosePreset(key) {
    params = { ...ENERGY_PRESETS[key] };
    activePreset = key;
    state = { ...ENERGY_INITIAL_STATE };
    history = [makeHistory(state, energyRates(state, params))];
    updateFields(root, params, activePreset);
    render();
    root.querySelector('[data-announcement]').textContent = `${root.querySelector(`[data-preset="${key}"] strong`).textContent} selected. The model starts with 50 ATP units.`;
  }
  const removeListeners = bindListeners(root, {
    parameter(key, value) {
      params[key] = value; activePreset = null;
      recordHistory(history, state, energyRates(state, params), true);
      updateFields(root, params, activePreset); render();
    },
    preset: choosePreset,
    action(action) {
      if (action === 'pause') clock.setPaused(!clock.paused);
      if (action === 'step') { clock.setPaused(true); advance(1); recordHistory(history, state, energyRates(state, params), true); render(); }
      if (action === 'reset') choosePreset('low');
    },
  });
  updateFields(root, params, activePreset);
  clock = createClock(root, options.paused ?? root.ownerDocument.defaultView.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, advance, render);
  render();
  return {
    setPaused(value) { clock.setPaused(value); },
    destroy() { clock.destroy(); removeListeners(); root.replaceChildren(); root.classList.remove('energy-lab'); },
  };
}

function membraneMarkup(id) {
  return `<svg class="mito-membrane" viewBox="0 0 480 450" role="img" aria-labelledby="${id}-diagram-title ${id}-diagram-desc">
    <title id="${id}-diagram-title">The inner mitochondrial membrane, introduced one process at a time</title>
    <desc id="${id}-diagram-desc" data-diagram-description>The inner membrane separates the intermembrane space above from the matrix below.</desc>
    <defs>
      <marker id="${id}-proton-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#278575" stroke-width="1.7"/></marker>
      <marker id="${id}-electron-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#3974c4" stroke-width="1.7"/></marker>
      <marker id="${id}-atp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#b78327" stroke-width="1.7"/></marker>
      <marker id="${id}-use-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#7b60ae" stroke-width="1.7"/></marker>
      <clipPath id="${id}-pool-clip"><circle cx="405" cy="348" r="31"/></clipPath>
    </defs>
    <rect data-ims-background width="480" height="146" fill="#f0f6fb"/>
    <text x="18" y="31" class="mito-compartment">Intermembrane space</text>
    <text x="18" y="431" class="mito-compartment">Matrix</text>
    <g data-part="cloud" fill="#278575" hidden>${[[24,72],[51,102],[154,64],[181,108],[277,66],[310,111],[428,68],[454,111],[205,66],[328,62],[20,120],[450,50]].map(([x,y],i) => `<circle data-cloud="${i}" cx="${x}" cy="${y}" r="4.5"/>`).join('')}</g>
    <rect x="0" y="146" width="480" height="39" fill="#e8edf2"/>
    <path d="M0 148H480 M0 183H480" stroke="#aab8c8" stroke-width="5"/>
    <text data-membrane-label x="240" y="174" text-anchor="middle">Inner membrane</text>
    <g data-part="pump" hidden>
      <rect x="67" y="132" width="66" height="67" rx="14" fill="#dceafa" stroke="#3974c4" stroke-width="2.5"/>
      <path data-flow="pump" d="M100 231V71" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-proton-arrow)"/>
      <circle data-particle="pump" r="7" fill="#278575"/>
      <path data-electron-flow d="M31 274V201Q31 165 65 165" fill="none" stroke="#3974c4" stroke-width="3" stroke-dasharray="6 5" marker-end="url(#${id}-electron-arrow)"/>
      <text x="100" y="61" text-anchor="middle" class="mito-proton-text">H⁺</text>
      <text x="100" y="260" text-anchor="middle">Proton</text><text x="100" y="284" text-anchor="middle">pump</text>
      <text x="18" y="321" fill="#3974c4">Electron</text><text data-electron-label x="18" y="345" fill="#3974c4">input</text>
    </g>
    <g data-part="synthase" hidden>
      <rect x="359" y="134" width="42" height="62" rx="12" fill="#e9e2f1" stroke="#7b60ae" stroke-width="2.5"/>
      <rect x="374" y="194" width="12" height="45" rx="4" fill="#b9a4d0"/>
      <ellipse cx="380" cy="249" rx="48" ry="29" fill="#e9e2f1" stroke="#7b60ae" stroke-width="2.5"/>
      <path data-flow="synthase" d="M380 71V185Q380 213 408 213H438" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-proton-arrow)"/>
      <circle data-particle="synthase" r="7" fill="#278575"/>
      <text x="380" y="61" text-anchor="middle" class="mito-proton-text">H⁺</text>
      <text x="378" y="302" text-anchor="middle">ATP synthase</text>
      <circle cx="405" cy="348" r="31" fill="#fcf8ee" stroke="#d9c391" stroke-width="1.5"/>
      <rect data-atp-pool-fill x="374" y="348" width="62" height="62" fill="#b78327" opacity=".27" clip-path="url(#${id}-pool-clip)"/>
      <text x="235" y="356" text-anchor="middle">ADP + Pᵢ</text>
      <path data-formation-flow d="M306 348H366" fill="none" stroke="#b78327" stroke-width="2.5" marker-end="url(#${id}-atp-arrow)"/>
      <text x="405" y="356" text-anchor="middle">ATP</text>
    </g>
    <g data-part="demand" hidden>
      <path data-flow="use" d="M405 382Q307 436 208 382" fill="none" stroke="#7b60ae" stroke-width="3" marker-end="url(#${id}-use-arrow)"/>
      <circle data-particle="use" r="5" fill="#7b60ae"/>
      <text x="309" y="437" text-anchor="middle" class="mito-use-text">ATP use</text>
    </g>
    <g data-part="leak" hidden>
      <path d="M226 146V185 M254 146V185" stroke="#9fb7ad" stroke-width="3" stroke-dasharray="4 4"/>
      <path data-flow="leak" d="M240 71V230" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-proton-arrow)"/>
      <circle data-particle="leak" r="7" fill="#278575"/>
      <text x="240" y="61" text-anchor="middle" class="mito-proton-text">H⁺</text>
      <text x="240" y="260" text-anchor="middle">Leak</text>
    </g>
  </svg>`;
}

const MITO_STAGES = [
  {
    short: 'Compartments', title: 'Two spaces separated by a membrane',
    introduction: 'The matrix lies inside this membrane. The intermembrane space is on its other side.',
    question: 'How can keeping these two spaces separate help a cell make ATP?',
    action: 'Introduce the pump',
    setup: 'Start with the boundary. Add one process at a time.',
  },
  {
    short: 'Pumping', title: 'Electron transport builds a proton gradient',
    introduction: 'Energy released by electron transfer drives proton pumping out of the matrix.',
    question: 'What happens when protons are pumped out, but cannot return?',
    action: 'Run pumping',
    setup: 'Isolated experiment: start with no gradient. Return routes are closed and ATP is held fixed.',
    duration: 4, speed: 1,
  },
  {
    short: 'ATP synthase', title: 'Proton return supports ATP formation',
    introduction: 'ATP synthase provides a return route. Its catalytic head faces the matrix, where ADP and phosphate form ATP.',
    question: 'Can a stored gradient support ATP formation after the pump stops?',
    action: 'Allow proton return',
    setup: 'New starting state: a strong gradient and a smaller ATP pool. Electron input, ATP use and leak are off.',
    duration: 15, speed: 3,
  },
  {
    short: 'Demand', title: 'Using ATP returns ADP to the pool',
    introduction: 'Cellular work uses ATP and returns ADP. ATP synthase can then use that ADP again.',
    question: 'If ATP use increases, how does ATP formation respond?',
    action: 'Increase ATP use',
    setup: 'Reset to a balance with low ATP use. Electron drive stays fixed; leak is off.',
    duration: 40, speed: 8,
  },
  {
    short: 'Leak', title: 'A leak separates pumping from ATP formation',
    introduction: 'Protons can return without passing through ATP synthase. This return route does not form ATP.',
    question: 'With electron drive fixed, will more leak make proton pumping slower or faster?',
    action: 'Increase proton leak',
    setup: 'Reset to the full model’s reference balance, with a small existing leak. Electron drive and demand stay fixed.',
    duration: 40, speed: 8,
  },
];

function settledMembraneState(params, initial = MITO_INITIAL_STATE) {
  let state = { ...initial, time: 0 };
  for (let i = 0; i < 1600; i += 1) state = stepMitochondria(state, params, 0.05);
  return { ...state, time: 0 };
}

/**
 * Guided introduction to the existing model. The pumping-only stage is a
 * separate, explicitly sealed-membrane case: dG/dt = 1.15 e(1-G), A held fixed.
 * All later experiments use stepMitochondria with disabled processes set to zero.
 * Opening the optional explorer resets to the complete reference model.
 */
export function mountMitochondriaLab(root, options = {}) {
  if (!root?.ownerDocument) throw new TypeError('mountMitochondriaLab requires a DOM element');
  const id = `mito-${++nextId}`;
  const win = root.ownerDocument.defaultView;
  root.classList.add('mito-lab');
  root.innerHTML = `<div class="mito-stage-bar">
    <p data-stage-position>1 of 5 · Compartments</p>
    <div class="mito-stage-navigation" role="group" aria-label="Mitochondrial lesson stages">
      <button type="button" data-guide="back">Back</button><button type="button" data-guide="next">Next</button>
    </div>
    <button type="button" class="mito-skip" data-guide="explore">Skip to full model</button>
  </div>
  <div class="mito-guide-grid">
    <div class="mito-stage-copy"><h3 data-stage-title></h3><p data-stage-introduction></p><p class="mito-stage-question" data-stage-question></p></div>
    <div class="mito-guide-diagram">
      ${membraneMarkup(id)}
      <div class="mito-guide-legend" data-guide-legend hidden><span><i></i>Proton movement</span><span><i class="mito-input-key"></i>Energy from electron transfer</span></div>
    </div>
    <div class="mito-stage-controls" data-guided-controls>
      <div class="mito-prediction" data-prediction-group hidden><p>Choose a prediction, or run the experiment directly.</p><div role="group" aria-label="Predict the change in proton pumping"><button type="button" data-prediction="slower" aria-pressed="false">Slower</button><button type="button" data-prediction="faster" aria-pressed="false">Faster</button><button type="button" data-prediction="same" aria-pressed="false">Unchanged</button></div></div>
      <div class="mito-stage-quantity" data-stage-quantity hidden><div><span data-quantity-label></span><output data-quantity-description></output></div><div class="mito-quantity-track" role="meter" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0" data-quantity-meter><span data-quantity-fill></span></div></div>
      <button type="button" class="mito-primary-action" data-guide="run"></button>
      <p class="mito-stage-setup" data-stage-setup></p>
      <p class="mito-stage-result" data-stage-result></p>
      <div class="mito-leak-comparison" data-leak-comparison hidden>
        <table><caption>Paired model comparison</caption><thead><tr><th scope="col">Quantity</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>
          ${[['gradient', 'Proton gradient'], ['production', 'ATP formation'], ['pump', 'Proton pumping']].map(([key, label]) => `<tr><th scope="row">${label}</th><td><span class="mito-pair-bar" aria-hidden="true"><i style="width:50%"></i></span>1.00</td><td><span class="mito-pair-bar mito-pair-after" aria-hidden="true"><i data-comparison-bar="${key}"></i></span><strong data-comparison="${key}"></strong></td></tr>`).join('')}
        </tbody></table><p>Each row is scaled to its own before value. These are ratios from the teaching model, not study measurements.</p>
      </div>
    </div>
  </div>
  <p class="lab-model-note">Illustrative model in normalized units; not fitted to red-light therapy data. Shapes and proton counts are schematic.</p>
  <details class="mito-explorer" data-explorer><summary>Explore the full model</summary>
    <p class="mito-explorer-intro">Opening this panel resets to the full reference model. All processes are active. Changing a slider continues from the current state; each preset starts again from the reference.</p>
    <div class="mito-full-grid">
      ${controlsMarkup(`${id}-full`, [
        ['drive', 'Electron-transport drive', 'Capacity for pumping; a larger gradient opposes proton movement outward.'],
        ['leak', 'Proton leak', 'Return across the membrane without ATP formation.'],
        ['demand', 'Cellular demand', 'ATP use that returns ADP to the pool.'],
      ], [
        ['baseline', 'Reference state', 'Pumping, return and ATP turnover balance.'],
        ['leak', 'Increase proton leak', 'Keep electron drive and demand fixed.'],
        ['supply', 'Reduce electron drive', 'Keep leak and demand fixed.'],
      ])}
      <div class="mito-full-observation">
        <div class="lab-metrics mito-metrics">
          <div><span>Gradient</span><strong data-value="gradient"></strong><small>normalized 0–100</small></div>
          <div><span>ATP pool</span><strong data-value="atp"></strong><small>of 100 pool units</small></div>
          <div><span>ATP formed</span><strong data-value="production"></strong><small>relative ATP flux</small></div>
          <div><span>ATP used</span><strong data-value="use"></strong><small>relative ATP flux</small></div>
        </div>
        <p class="lab-feedback" data-feedback></p><p class="mito-flow-balance" data-flow-balance></p>
        <div class="lab-plots">${plotMarkup(`${id}-pools`, 'Gradient and ATP pool (normalized 0–100)', ['gradient', 'atp'])}${plotMarkup(`${id}-rates`, 'ATP formation and use (relative ATP flux)', ['production', 'use'])}</div>
      </div>
    </div>
    <details class="lab-assumptions"><summary>Model assumptions</summary><p>The gradient combines electrical and chemical differences across the membrane. ATP synthase depends on the gradient and available ADP; demand consumes ATP and restores ADP. ATP + ADP is fixed, and fuel, oxygen and phosphate are treated as available. The rate constants and numerical scales are teaching choices, not measured kinetics or molecular stoichiometry.</p><p>The guided pumping stage closes both return routes and holds ATP fixed. Subsequent stages use the full equations with the explicitly disabled processes set to zero. No model variable represents light or a treatment response.</p></details>
  </details>
  <p class="lab-sr-only" role="status" aria-live="polite" data-announcement></p>`;

  let stage = 0;
  let exploring = false;
  let runStatus = 'ready';
  let prediction = null;
  let state = { gradient: 0, atp: 0.35, time: 0 };
  let params = { drive: 0, leak: 0, demand: 0 };
  let referenceState = { ...state };
  let referenceRates = {};
  let activePreset = 'baseline';
  let history = [makeHistory(MITO_INITIAL_STATE, mitochondriaRates(MITO_INITIAL_STATE, MITO_PRESETS.baseline))];
  let pausedPreference = Boolean(options.paused ?? win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  let phases = { pump: 0, synthase: 0, leak: 0, use: 0 };
  let clock;
  const explorer = root.querySelector('[data-explorer]');
  const query = selector => root.querySelector(selector);
  const visible = (selector, show) => query(selector).toggleAttribute('hidden', !show);
  const announce = text => { query('[data-announcement]').textContent = text; };

  function currentRates() {
    if (exploring || stage >= 2) return mitochondriaRates(state, params);
    const pump = stage === 1 ? 1.15 * params.drive * (1 - state.gradient) : 0;
    return { pump, synthase: 0, leak: 0, production: 0, use: 0, gradientBalance: pump, atpBalance: 0, adp: 1 - state.atp };
  }

  function resetStage() {
    runStatus = 'ready';
    prediction = null;
    phases = { pump: 0, synthase: 0, leak: 0, use: 0 };
    if (stage <= 1) {
      state = { gradient: 0, atp: 0.35, time: 0 };
      params = { drive: stage === 1 ? 0.65 : 0, leak: 0, demand: 0 };
    } else if (stage === 2) {
      state = { gradient: 0.8, atp: 0.25, time: 0 };
      params = { drive: 0, leak: 0, demand: 0 };
    } else if (stage === 3) {
      params = { drive: 0.65, leak: 0, demand: 0.15 };
      state = settledMembraneState(params);
    } else {
      params = { ...MITO_PRESETS.baseline };
      state = { ...MITO_INITIAL_STATE };
    }
    referenceState = { ...state };
    referenceRates = currentRates();
    clock?.setPaused(true);
    render();
  }

  function stageExplanation(rates) {
    if (stage === 0 || runStatus === 'ready') return '';
    if (stage === 1) return state.gradient < 0.45
      ? 'Protons accumulate outside the matrix. The gradient is building.'
      : 'The gradient grows, but pumping slows. A stronger gradient increasingly opposes further pumping.';
    if (stage === 2) return 'ATP accumulates while the stored gradient falls. Protons leave the membrane channel into the matrix; they do not pass through the catalytic head.';
    if (stage === 3) return rates.atpBalance < -0.003
      ? 'ATP use initially exceeds formation. As ATP is used, ADP becomes available and ATP formation speeds up.'
      : 'A new balance develops: ATP formation and use are faster, while the ATP pool is smaller. More returned ADP supports more turnover.';
    if (runStatus !== 'complete') return 'The leak lowers the gradient. Watch ATP formation and proton pumping respond differently.';
    const predictionFeedback = prediction === null ? '' : prediction === 'faster' ? 'Your prediction matches this model. ' : 'This model predicts faster pumping. ';
    return `${predictionFeedback}A lower gradient provides less drive for ATP formation, but also less resistance to proton pumping. The same electron drive therefore supports faster pumping and slower ATP formation.`;
  }

  function renderDiagram(rates) {
    const full = exploring;
    visible('[data-part="cloud"]', full || stage >= 1);
    visible('[data-part="pump"]', full || stage >= 1);
    visible('[data-part="synthase"]', full || stage >= 2);
    visible('[data-part="demand"]', full || stage >= 3);
    visible('[data-part="leak"]', full || stage >= 4);
    visible('[data-membrane-label]', !full && stage === 0);
    visible('[data-guide-legend]', full || stage >= 1);
    query('[data-diagram-description]').textContent = full
      ? 'All model processes are present. Protons are pumped from the matrix into the intermembrane space and return through ATP synthase or a leak. The synthase head faces the matrix. ATP use returns ADP.'
      : [
        'The inner membrane separates the intermembrane space above from the matrix below. No processes have been introduced yet.',
        'Energy from electron transfer supports proton pumping from the matrix up into the intermembrane space. This isolated experiment has no proton-return routes.',
        'The pump is off. Protons return through the membrane part of ATP synthase into the matrix, beside its stalk. Its catalytic head faces the matrix, where ADP and phosphate form ATP. ATP use and leak are off.',
        'Electron input is restored. ATP use returns ADP to ATP synthase. The leak path is absent in this experiment.',
        'The full model includes a leak path that returns protons without forming ATP. Electron drive and cellular demand remain fixed during this experiment.',
      ][stage];
    for (const key of ['pump', 'synthase', 'leak', 'use']) {
      const path = query(`[data-flow="${key}"]`);
      path.setAttribute('stroke-width', 1.5 + rates[key] * 8);
      path.style.opacity = rates[key] > 0.0005 ? '1' : '.16';
      const progress = phases[key];
      const synthasePosition = progress < 0.65 ? [380, 71 + 114 * progress / 0.65]
        : progress < 0.85 ? quadraticPoint([380, 185], [380, 213], [408, 213], (progress - 0.65) / 0.2)
          : [408 + 30 * (progress - 0.85) / 0.15, 213];
      const position = key === 'pump' ? [100, 231 - 160 * progress]
        : key === 'leak' ? [240, 71 + 159 * progress]
          : key === 'use' ? quadraticPoint([405, 382], [307, 436], [208, 382], progress) : synthasePosition;
      updateParticle(query(`[data-particle="${key}"]`), position, rates[key]);
    }
    query('[data-electron-flow]').style.opacity = params.drive > 0 ? '1' : '.18';
    query('[data-electron-label]').textContent = params.drive > 0 ? 'input' : 'input off';
    query('[data-formation-flow]').setAttribute('stroke-width', 1.5 + rates.production * 8);
    query('[data-formation-flow]').style.opacity = rates.production > 0.0005 ? '1' : '.18';
    query('[data-atp-pool-fill]').setAttribute('y', 379 - state.atp * 62);
    root.querySelectorAll('[data-cloud]').forEach(dot => { dot.style.opacity = Number(dot.dataset.cloud) < Math.round(state.gradient * 12) ? '.75' : '.06'; });
  }

  function renderGuide(rates) {
    const lesson = MITO_STAGES[stage];
    query('[data-stage-position]').textContent = exploring ? 'Full model' : `${stage + 1} of 5 · ${lesson.short}`;
    query('[data-stage-title]').textContent = exploring ? 'Explore the connected processes' : lesson.title;
    query('[data-stage-introduction]').textContent = exploring ? 'Use the controls below to change electron drive, leak or demand. The same membrane schematic now shows all processes together.' : lesson.introduction;
    query('[data-stage-question]').textContent = exploring ? 'The model starts again from its reference balance.' : lesson.question;
    visible('[data-guided-controls]', !exploring);
    visible('.mito-stage-navigation', !exploring);
    visible('[data-guide="explore"]', !exploring);
    query('[data-guide="back"]').disabled = stage === 0;
    query('[data-guide="next"]').textContent = stage === 4 ? 'Explore' : 'Next';
    query('[data-stage-setup]').textContent = lesson.setup;
    visible('[data-prediction-group]', !exploring && stage === 4 && runStatus === 'ready');
    root.querySelectorAll('[data-prediction]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.prediction === prediction)));
    const action = query('[data-guide="run"]');
    action.textContent = stage === 0 ? lesson.action
      : runStatus === 'running' ? clock?.paused ? 'Show completed result' : 'Pause experiment'
        : runStatus === 'paused' ? 'Continue experiment'
          : runStatus === 'complete' ? 'Run again' : pausedPreference ? 'Show experiment result' : lesson.action;
    query('[data-stage-result]').textContent = stageExplanation(rates);
    visible('[data-stage-result]', !exploring && runStatus !== 'ready' && stage > 0);
    visible('[data-stage-quantity]', !exploring && stage > 0 && !(stage === 4 && runStatus === 'complete'));
    const quantity = stage === 2 ? state.atp : stage === 3 ? rates.production / 0.84 : state.gradient;
    const label = stage === 2 ? 'ATP pool' : stage === 3 ? 'ATP formation' : 'Proton gradient';
    const description = stage === 2 ? state.atp > referenceState.atp + 0.02 ? 'Growing' : 'Initial pool'
      : stage === 3 ? rates.production > referenceRates.production * 1.05 ? 'Faster than before' : 'Reference rate'
        : state.gradient < 0.15 ? 'Weak' : state.gradient < 0.55 ? 'Moderate' : 'Strong';
    query('[data-quantity-label]').textContent = label;
    query('[data-quantity-description]').textContent = description;
    query('[data-quantity-fill]').style.width = `${clamp(quantity) * 100}%`;
    query('[data-quantity-fill]').style.background = stage === 2 ? colours.atp : stage === 3 ? colours.production : colours.gradient;
    query('[data-quantity-meter]').setAttribute('aria-label', label);
    query('[data-quantity-meter]').setAttribute('aria-valuenow', clamp(quantity).toFixed(3));
    query('[data-quantity-meter]').setAttribute('aria-valuetext', `${description}; normalized teaching-model value`);
    const showComparison = !exploring && stage === 4 && runStatus === 'complete';
    visible('[data-leak-comparison]', showComparison);
    if (showComparison) {
      const ratios = { gradient: state.gradient / referenceState.gradient, production: rates.production / referenceRates.production, pump: rates.pump / referenceRates.pump };
      for (const [key, ratio] of Object.entries(ratios)) {
        query(`[data-comparison="${key}"]`).textContent = `${ratio.toFixed(2)} ×`;
        query(`[data-comparison-bar="${key}"]`).style.width = `${clamp(ratio / 2) * 100}%`;
      }
    }
  }

  function renderExplorer(rates) {
    if (!exploring) return;
    setValue(root, 'gradient', pct(state.gradient));
    setValue(root, 'atp', pct(state.atp));
    setValue(root, 'production', flux(rates.production));
    setValue(root, 'use', flux(rates.use));
    const balance = Math.abs(rates.atpBalance) < 0.002 ? 'nearly balanced' : rates.atpBalance > 0 ? 'greater than use, so the ATP pool is growing' : 'less than use, so the ATP pool is shrinking';
    query('[data-feedback]').textContent = `ATP formation is ${balance}. The values and traces use arbitrary model scales.`;
    query('[data-flow-balance]').textContent = `Relative proton flux: pumping ${flux(rates.pump)}; return through synthase ${flux(rates.synthase)}; leak ${flux(rates.leak)}. Proton and ATP fluxes use different scales.`;
    root.querySelectorAll('[data-plot]').forEach(plot => updatePlot(plot, history));
    updatePlayback(root, clock, state);
  }

  function render() {
    const rates = currentRates();
    root.dataset.guideStage = String(stage + 1);
    root.dataset.mitoMode = exploring ? 'explore' : 'guided';
    renderDiagram(rates);
    renderGuide(rates);
    renderExplorer(rates);
  }

  function advance(amount) {
    const count = Math.max(1, Math.ceil(amount / 0.05));
    const dt = amount / count;
    for (let i = 0; i < count; i += 1) {
      const rates = currentRates();
      for (const key of Object.keys(phases)) phases[key] = (phases[key] + rates[key] * dt * 1.6) % 1;
      if (!exploring && stage === 1) {
        state = { ...state, gradient: 1 - (1 - state.gradient) * Math.exp(-1.15 * params.drive * dt), time: state.time + dt };
      } else state = stepMitochondria(state, params, dt);
      if (exploring) recordHistory(history, state, currentRates());
    }
  }

  function finishRun() {
    runStatus = 'complete';
    clock.setPaused(true);
    render();
    announce(stageExplanation(currentRates()));
  }

  function finishWithoutMotion() {
    const remaining = Math.max(0, MITO_STAGES[stage].duration - state.time);
    advance(remaining);
    finishRun();
  }

  function tick(amount) {
    if (exploring) { advance(amount); return; }
    if (runStatus !== 'running' || stage === 0) return;
    const lesson = MITO_STAGES[stage];
    advance(Math.min(amount * lesson.speed, Math.max(0, lesson.duration - state.time)));
    if (state.time >= lesson.duration - 1e-7) finishRun();
  }

  function startRun() {
    if (stage === 0) { stage = 1; resetStage(); announce(MITO_STAGES[stage].title); return; }
    if (runStatus === 'running') {
      if (clock.paused) finishWithoutMotion();
      else { runStatus = 'paused'; clock.setPaused(true); }
      return;
    }
    if (runStatus === 'paused') {
      runStatus = 'running';
      if (pausedPreference) finishWithoutMotion(); else clock.setPaused(false);
      return;
    }
    const savedPrediction = prediction;
    resetStage();
    prediction = savedPrediction;
    if (stage === 3) params.demand = 0.65;
    if (stage === 4) params.leak = MITO_PRESETS.leak.leak;
    runStatus = 'running';
    if (pausedPreference) finishWithoutMotion();
    else { clock.setPaused(false); render(); }
  }

  function chooseFullPreset(key) {
    params = { ...MITO_PRESETS[key] };
    state = { ...MITO_INITIAL_STATE };
    activePreset = key;
    phases = { pump: 0, synthase: 0, leak: 0, use: 0 };
    history = [makeHistory(state, mitochondriaRates(state, params))];
    updateFields(root, params, activePreset);
    render();
  }

  function setExploring(next) {
    if (exploring === next) return;
    clock.setPaused(true);
    exploring = next;
    if (next) {
      chooseFullPreset('baseline');
      if (!pausedPreference) clock.setPaused(false);
      announce('Full model opened at its reference balance. All processes are active.');
    } else {
      resetStage();
      announce(`Returned to stage ${stage + 1}. Its experiment has been reset.`);
    }
    render();
  }

  function onGuideClick(event) {
    const predictionButton = event.target.closest('[data-prediction]');
    if (predictionButton) { prediction = predictionButton.dataset.prediction; renderGuide(currentRates()); return; }
    const action = event.target.closest('[data-guide]')?.dataset.guide;
    if (!action) return;
    if (action === 'run') startRun();
    else if (action === 'back' || (action === 'next' && stage < 4)) {
      stage = clamp(stage + (action === 'back' ? -1 : 1), 0, 4);
      resetStage();
      announce(`Stage ${stage + 1}: ${MITO_STAGES[stage].title}`);
    } else if (action === 'explore' || action === 'next') {
      explorer.open = true;
      setExploring(true);
      explorer.querySelector('summary').focus({ preventScroll: true });
    }
  }

  function onExplorerToggle() { setExploring(explorer.open); }
  root.addEventListener('click', onGuideClick);
  explorer.addEventListener('toggle', onExplorerToggle);
  const removeFullListeners = bindListeners(root, {
    parameter(key, value) {
      if (!exploring) return;
      params[key] = value;
      activePreset = null;
      recordHistory(history, state, currentRates(), true);
      updateFields(root, params, activePreset);
      render();
    },
    preset(key) { if (exploring) chooseFullPreset(key); },
    action(action) {
      if (!exploring) return;
      if (action === 'pause') clock.setPaused(!clock.paused);
      else if (action === 'step') { clock.setPaused(true); advance(1); recordHistory(history, state, currentRates(), true); render(); }
      else if (action === 'reset') chooseFullPreset('baseline');
    },
  });
  clock = createClock(root, true, tick, render);
  resetStage();
  return {
    setPaused(value) {
      pausedPreference = Boolean(value);
      clock.setPaused(pausedPreference || (!exploring && runStatus !== 'running'));
    },
    destroy() {
      clock.destroy();
      removeFullListeners();
      root.removeEventListener('click', onGuideClick);
      explorer.removeEventListener('toggle', onExplorerToggle);
      root.replaceChildren();
      root.classList.remove('mito-lab');
      delete root.dataset.guideStage;
      delete root.dataset.mitoMode;
    },
  };
}
