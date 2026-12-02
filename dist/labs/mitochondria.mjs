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
  return `<svg class="mito-membrane" viewBox="0 0 480 390" role="img" aria-labelledby="${id}-diagram-title ${id}-diagram-desc">
    <title id="${id}-diagram-title">Proton movement across the inner mitochondrial membrane</title>
    <desc id="${id}-diagram-desc">The intermembrane space is above and the matrix is below. Electron transport pumps protons upward. Protons return downward through a leak or ATP synthase. The ATP synthase head faces the matrix. Solid teal paths represent protons; a dashed blue path represents energy from electron transfer.</desc>
    <defs>
      <marker id="${id}-proton-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#278575" stroke-width="1.7"/></marker>
      <marker id="${id}-electron-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="#3974c4" stroke-width="1.7"/></marker>
    </defs>
    <rect width="480" height="146" fill="#f0f6fb"/>
    <text x="18" y="31" class="mito-compartment">Intermembrane space</text>
    <g data-proton-cloud fill="#278575">${[[24,72],[51,102],[154,64],[181,108],[277,66],[310,111],[428,68],[454,111],[205,66],[328,62],[20,120],[450,50]].map(([x,y],i) => `<circle data-cloud="${i}" cx="${x}" cy="${y}" r="4.5"/>`).join('')}</g>
    <rect x="0" y="146" width="480" height="39" fill="#e8edf2"/>
    <path d="M0 148H480 M0 183H480" stroke="#aab8c8" stroke-width="5"/>
    <rect x="67" y="132" width="66" height="67" rx="14" fill="#dceafa" stroke="#3974c4" stroke-width="2.5"/>
    <path d="M226 146V185 M254 146V185" stroke="#9fb7ad" stroke-width="3" stroke-dasharray="4 4"/>
    <rect x="359" y="134" width="42" height="62" rx="12" fill="#e9e2f1" stroke="#7b60ae" stroke-width="2.5"/>
    <rect x="374" y="194" width="12" height="45" rx="4" fill="#b9a4d0"/>
    <ellipse cx="380" cy="249" rx="48" ry="29" fill="#e9e2f1" stroke="#7b60ae" stroke-width="2.5"/>
    <path data-flow="pump" d="M100 231V71" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-proton-arrow)"/>
    <path data-flow="leak" d="M240 71V230" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-proton-arrow)"/>
    <path data-flow="synthase" d="M380 71V185Q380 213 408 213H438" fill="none" stroke="#278575" stroke-width="3" marker-end="url(#${id}-proton-arrow)"/>
    <path data-electron-flow d="M31 274V201Q31 165 65 165" fill="none" stroke="#3974c4" stroke-width="3" stroke-dasharray="6 5" marker-end="url(#${id}-electron-arrow)"/>
    <g class="mito-proton-label" fill="#278575"><text x="100" y="61" text-anchor="middle">H⁺</text><text x="240" y="61" text-anchor="middle">H⁺</text><text x="380" y="61" text-anchor="middle">H⁺</text></g>
    <circle data-particle="pump" r="7" fill="#278575"/>
    <circle data-particle="leak" r="7" fill="#278575"/>
    <circle data-particle="synthase" r="7" fill="#278575"/>
    <text x="100" y="260" text-anchor="middle">Proton</text><text x="100" y="284" text-anchor="middle">pump</text>
    <text x="240" y="260" text-anchor="middle">Leak</text>
    <text x="380" y="309" text-anchor="middle">ATP</text><text x="380" y="333" text-anchor="middle">synthase</text>
    <text x="18" y="321" fill="#3974c4">Electron</text><text x="18" y="345" fill="#3974c4">energy</text>
    <text x="18" y="377" class="mito-compartment">Matrix</text>
  </svg>`;
}

/** Mount the coupled gradient/ATP exercise. options.paused defaults to reduced-motion preference. */
export function mountMitochondriaLab(root, options = {}) {
  if (!root?.ownerDocument) throw new TypeError('mountMitochondriaLab requires a DOM element');
  const id = `mito-${++nextId}`;
  root.classList.add('mito-lab');
  root.innerHTML = `<div class="lab-workspace">
    <div class="lab-observation">
      <h3>A proton gradient connects electron transport to ATP formation</h3>
      <p class="lab-intro">Change one process and follow the effects through the membrane, the gradient and the ATP pool.</p>
      ${membraneMarkup(id)}
      <div class="mito-legend"><span><i class="mito-proton-key"></i>Proton movement</span><span><i class="mito-electron-key"></i>Electron energy input</span><span><i class="mito-membrane-key"></i>Inner membrane</span></div>
      <p class="lab-caption">Protons return through the membrane part of ATP synthase. Its head faces the matrix, where ADP + Pᵢ → ATP is supported by this flow. Return through a leak does not form ATP. Shapes and movement are schematic.</p>
      <div class="lab-metrics mito-metrics">
        <div><span>Gradient</span><strong data-value="gradient">61</strong><small>normalized 0–100</small></div>
        <div><span>ATP pool</span><strong data-value="atp">59</strong><small>of 100 pool units</small></div>
        <div><span>ATP formed</span><strong data-value="production">21.0</strong><small>relative flux</small></div>
        <div><span>ATP used</span><strong data-value="use">21.0</strong><small>relative flux</small></div>
      </div>
      <p class="lab-feedback" data-feedback></p>
      <p class="mito-flow-balance" data-flow-balance></p>
    </div>
    ${controlsMarkup(id, [
      ['drive', 'Electron-transport drive', 'Capacity to move protons out of the matrix. A larger gradient opposes pumping.'],
      ['leak', 'Proton leak', 'Return across the membrane without ATP formation.'],
      ['demand', 'Cellular demand', 'ATP use that returns ADP to the pool.'],
    ], [
      ['baseline', 'Reference state', 'Pumping, return and ATP turnover balance.'],
      ['leak', 'Increase proton leak', 'Keep electron drive and demand fixed.'],
      ['supply', 'Reduce electron drive', 'Keep leak and demand fixed.'],
    ])}
  </div>
  <div class="lab-plots">
    ${plotMarkup(`${id}-pools`, 'Gradient and ATP pool (normalized 0–100)', ['gradient', 'atp'])}
    ${plotMarkup(`${id}-rates`, 'ATP formation and use (relative flux)', ['production', 'use'])}
  </div>
  <p class="lab-comparison">Each preset starts from the same reference state. Watch the <strong>initial imbalance</strong>, then the new balance that develops. Use Step to advance one unit of model time.</p>
  <details class="lab-assumptions"><summary>What this model assumes</summary><p>Electron transport supplies energy for proton pumping. The normalized gradient combines electrical and chemical differences across the membrane. ATP synthase requires both that gradient and available ADP. Demand consumes ATP and restores ADP.</p><p>The pool of ATP + ADP is fixed; fuel, oxygen and phosphate are treated as available. Shapes combine several proteins into a simple pump and omit cristae and other transport. The numerical scales and rates were chosen for teaching. They are not measurements, molecular stoichiometry or a model of red-light treatment.</p><p>Relative flux means a rate in the model’s arbitrary units. No plotted value predicts a person’s ATP, treatment response or ideal dose.</p></details>
  <p class="lab-model-note">Illustrative model, normalized units; not fitted to red-light therapy data.</p>
  <p class="lab-sr-only" role="status" data-announcement></p>`;

  let state = { ...MITO_INITIAL_STATE };
  let params = { ...MITO_PRESETS.baseline };
  let activePreset = 'baseline';
  let history = [makeHistory(state, mitochondriaRates(state, params))];
  let clock;
  function render() {
    const rates = mitochondriaRates(state, params);
    setValue(root, 'gradient', pct(state.gradient));
    setValue(root, 'atp', pct(state.atp));
    setValue(root, 'production', flux(rates.production));
    setValue(root, 'use', flux(rates.use));
    ['pump', 'leak', 'synthase'].forEach(key => {
      const path = root.querySelector(`[data-flow="${key}"]`);
      path.setAttribute('stroke-width', 1.5 + rates[key] * 8);
      path.style.opacity = rates[key] > 0.0005 ? '1' : '.18';
      const progress = (state.time * rates[key] * 1.6 + (key === 'leak' ? 0.3 : key === 'synthase' ? 0.65 : 0)) % 1;
      // Proton exit is beside the synthase stalk in the matrix, not through the catalytic head.
      const synthasePosition = progress < 0.65 ? [380, 71 + 114 * progress / 0.65]
        : progress < 0.85 ? quadraticPoint([380, 185], [380, 213], [408, 213], (progress - 0.65) / 0.2)
          : [408 + 30 * (progress - 0.85) / 0.15, 213];
      const position = key === 'pump' ? [100, 231 - 160 * progress] : key === 'leak' ? [240, 71 + 159 * progress] : synthasePosition;
      updateParticle(root.querySelector(`[data-particle="${key}"]`), position, rates[key]);
    });
    root.querySelector('[data-electron-flow]').style.opacity = rates.pump > 0.0005 ? '1' : '.18';
    root.querySelectorAll('[data-cloud]').forEach(dot => { dot.style.opacity = Number(dot.dataset.cloud) < Math.round(state.gradient * 12) ? '.75' : '.07'; });
    const atpDirection = Math.abs(rates.atpBalance) < 0.002 ? 'staying nearly constant' : rates.atpBalance > 0 ? 'increasing' : 'decreasing';
    const gradientDirection = Math.abs(rates.gradientBalance) < 0.002 ? 'nearly balanced' : rates.gradientBalance > 0 ? 'building' : 'falling';
    root.querySelector('[data-feedback]').textContent = `The gradient is ${gradientDirection}. ATP formation is ${flux(rates.production)} and use is ${flux(rates.use)} relative flux units, so the ATP pool is ${atpDirection}.`;
    const returnFlow = rates.synthase + rates.leak;
    root.querySelector('[data-flow-balance]').textContent = returnFlow > 0.0005
      ? `${pct(rates.leak / returnFlow)}% of proton return uses the leak path in the current model state. Pumping: ${flux(rates.pump)}; return through synthase: ${flux(rates.synthase)}; leak: ${flux(rates.leak)} (relative proton flux).`
      : 'There is essentially no proton return in the current model state.';
    root.querySelectorAll('[data-plot]').forEach(plot => updatePlot(plot, history));
    updatePlayback(root, clock, state);
  }
  function advance(amount) {
    const steps = Math.max(1, Math.ceil(amount / 0.05));
    for (let i = 0; i < steps; i += 1) {
      state = stepMitochondria(state, params, amount / steps);
      recordHistory(history, state, mitochondriaRates(state, params));
    }
  }
  function choosePreset(key) {
    params = { ...MITO_PRESETS[key] };
    activePreset = key;
    state = { ...MITO_INITIAL_STATE };
    history = [makeHistory(state, mitochondriaRates(state, params))];
    updateFields(root, params, activePreset);
    render();
    root.querySelector('[data-announcement]').textContent = `${root.querySelector(`[data-preset="${key}"] strong`).textContent} selected. The model starts from the reference gradient and ATP pool.`;
  }
  const removeListeners = bindListeners(root, {
    parameter(key, value) {
      params[key] = value; activePreset = null;
      recordHistory(history, state, mitochondriaRates(state, params), true);
      updateFields(root, params, activePreset); render();
    },
    preset: choosePreset,
    action(action) {
      if (action === 'pause') clock.setPaused(!clock.paused);
      if (action === 'step') { clock.setPaused(true); advance(1); recordHistory(history, state, mitochondriaRates(state, params), true); render(); }
      if (action === 'reset') choosePreset('baseline');
    },
  });
  updateFields(root, params, activePreset);
  clock = createClock(root, options.paused ?? root.ownerDocument.defaultView.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, advance, render);
  render();
  return {
    setPaused(value) { clock.setPaused(value); },
    destroy() { clock.destroy(); removeListeners(); root.replaceChildren(); root.classList.remove('mito-lab'); },
  };
}
