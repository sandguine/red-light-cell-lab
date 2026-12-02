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
  const state = { absorption: 0.6, scattering: 1.2, count: 240, seed: 3719 };
  const controls = {
    absorption: { increment: 0.6, maximum: 3, label: 'absorption' },
    scattering: { increment: 1.2, maximum: 6, label: 'scattering' }
  };
  root.classList.add('light-lab');
  root.innerHTML = `
    <div class="light-lab__controls">
      <label for="${id}-absorption">Absorption <output data-value="absorption">0.6</output>
        <input id="${id}-absorption" data-param="absorption" type="range" min="0" max="3" step="0.1" value="0.6">
        <span>Chance of absorption along a path</span>
      </label>
      <label for="${id}-scattering">Scattering <output data-value="scattering">1.2</output>
        <input id="${id}-scattering" data-param="scattering" type="range" min="0" max="6" step="0.1" value="1.2">
        <span>How often the path changes direction</span>
      </label>
    </div>
    <p class="light-lab__units">Both controls are rates per model length. They are not calibrated to human tissue.</p>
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
        <p class="light-lab__caption">14 paths shown · <strong>240 equal-energy packets counted</strong></p>
      </div>
      <div class="light-lab__outcomes" aria-live="polite" aria-atomic="true"></div>
    </div>
    <p class="light-lab__feedback" data-feedback></p>
    <div class="light-lab__actions">
      <button type="button" data-preset="absorption">Increase absorption</button>
      <button type="button" data-preset="scattering">Increase scattering</button>
      <button type="button" data-new-sample>Trace a new sample</button>
      <button type="button" data-reset>Reset</button>
    </div>
    <details class="light-lab__assumptions"><summary>What this model leaves out</summary>
      <p>This is a flat, uniform slab in normalized units. Scattering is equally likely in any direction. Real tissue has layers, wavelength-dependent optical properties and mostly forward-directed scattering. Boundary reflection is omitted. A packet returned through the entrance has been scattered back inside the slab.</p>
      <p>Changing a control reuses the same random sample so you can compare paths. “Trace a new sample” shows sampling variation. Absorption is the only process here that deposits the packet’s energy in the slab; absorption alone does not establish a biological benefit.</p>
    </details>`;

  const pathHost = root.querySelector('[data-photon-paths]');
  const outcomes = root.querySelector('.light-lab__outcomes');
  const colors = { absorbed: '#ca5548', backscattered: '#7b60ae', transmitted: '#3974c4', sideEscape: '#6a7886', unresolved: '#b78327' };
  const labels = { absorbed: 'Absorbed inside', backscattered: 'Returned through entrance', transmitted: 'Reached the far surface', sideEscape: 'Escaped through an edge', unresolved: 'Stopped at model limit' };
  let result;
  function render() {
    result = tracePhotons(state);
    for (const key of ['absorption', 'scattering']) {
      root.querySelector(`[data-param="${key}"]`).value = state[key];
      root.querySelector(`[data-value="${key}"]`).textContent = state[key].toFixed(1);
      const button = root.querySelector(`[data-preset="${key}"]`);
      const atMaximum = state[key] >= controls[key].maximum;
      button.disabled = atMaximum;
      button.textContent = atMaximum ? `${key === 'absorption' ? 'Absorption' : 'Scattering'} at maximum` : `Increase ${controls[key].label}`;
    }
    const selected = Array.from({ length: 14 }, (_, i) => result.photons[Math.floor(i * (result.count - 1) / 13)]);
    pathHost.innerHTML = selected.map(packet => {
      const d = packet.path.map(([x,y], i) => `${i ? 'L' : 'M'}${(60+x*330).toFixed(2)} ${(160+y*330).toFixed(2)}`).join(' ');
      const [x,y] = packet.path.at(-1);
      const endpoint = packet.fate === 'absorbed' ? `<circle cx="${60+x*330}" cy="${160+y*330}" r="3.7" fill="${colors[packet.fate]}"/>` : '';
      return `<path d="${d}" fill="none" stroke="${colors[packet.fate]}" stroke-width="1.7" stroke-opacity=".68"/>${endpoint}`;
    }).join('');
    outcomes.innerHTML = Object.entries(result.counts).filter(([key,n]) => key !== 'unresolved' || n).map(([key,n]) => `<div class="light-lab__outcome"><div><span class="light-lab__key" style="--outcome-color:${colors[key]}"></span><span>${labels[key]}</span><strong>${n}</strong></div><div class="light-lab__track"><span style="width:${100*n/result.count}%;background:${colors[key]}"></span></div><small>${(100*n/result.count).toFixed(1)}% of the sample</small></div>`).join('');
    const absorbed = (100*result.counts.absorbed/result.count).toFixed(1);
    const escaped = result.count - result.counts.absorbed - result.counts.unresolved;
    root.querySelector('[data-feedback]').textContent = `${absorbed}% of the light energy is absorbed in this sample; ${escaped} packets leave the slab. Scattering changes the route and the opportunity for absorption. A direction change does not itself deposit energy.`;
    options.onChange?.({ ...state, counts: { ...result.counts } });
  }
  root.addEventListener('input', event => {
    const key = event.target.dataset.param;
    if (key === 'absorption' || key === 'scattering') { state[key] = Number(event.target.value); render(); }
  }, { signal: controller.signal });
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-reset')) Object.assign(state, { absorption: 0.6, scattering: 1.2, seed: 3719 });
    else if (button.hasAttribute('data-new-sample')) state.seed += 173;
    else if (Object.hasOwn(controls, button.dataset.preset)) {
      const key = button.dataset.preset;
      state[key] = Math.min(controls[key].maximum, Number((state[key] + controls[key].increment).toFixed(1)));
    }
    else return;
    render();
  }, { signal: controller.signal });
  render();
  return { setPaused() {}, getState: () => ({ ...state, counts: { ...result.counts } }), destroy() { controller.abort(); root.replaceChildren(); root.classList.remove('light-lab'); } };
}
