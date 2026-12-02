/**
 * Optical arithmetic only, with ideal rectangular pulses that begin on.
 * Peak irradiance is mW/cm², time is seconds, and radiant exposure is J/cm².
 * The exact on-time also handles a final partial cycle. The UI uses durations
 * containing whole pulse cycles, so mean irradiance = peak × duty fraction.
 * No absorption, tissue temperature, biological response or safety is modeled.
 */
export function calculateExposure({ irradiance = 20, seconds = 300, mode = 'continuous', dutyCycle = 50, frequency = 10 } = {}) {
  if (![irradiance, seconds, dutyCycle, frequency].every(Number.isFinite) || irradiance < 0 || seconds < 0 || dutyCycle < 0 || dutyCycle > 100 || frequency <= 0 || !['continuous','pulsed'].includes(mode)) throw new RangeError('Invalid exposure parameters.');
  const duty = mode === 'continuous' ? 1 : dutyCycle / 100;
  const cycles = seconds * frequency;
  const wholeCycles = Math.floor(cycles + 1e-10);
  const partialCycle = Math.max(0, cycles - wholeCycles);
  const onTime = mode === 'continuous' ? seconds : Math.min(seconds, (wholeCycles * duty + Math.min(partialCycle, duty)) / frequency);
  const averageIrradiance = seconds ? irradiance * onTime / seconds : irradiance * duty;
  return { peakIrradiance: irradiance, averageIrradiance, nominalAverageIrradiance: irradiance * duty, seconds, duty, frequency, onTime, exposure: irradiance * onTime / 1000, period: 1/frequency, pulseWidth: duty/frequency, wholeCycles };
}

export function pulseWaveform({ irradiance = 50, mode = 'pulsed', dutyCycle = 50, frequency = 10, windowSeconds = 0.2 } = {}) {
  calculateExposure({irradiance, seconds:windowSeconds, mode, dutyCycle, frequency});
  const duty = mode === 'continuous' ? 1 : dutyCycle/100;
  if (mode === 'continuous' || duty === 1) return [[0,irradiance],[windowSeconds,irradiance]];
  if (duty === 0) return [[0,0],[windowSeconds,0]];
  const points = [[0,irradiance]];
  for (let i=0; i/frequency < windowSeconds; i++) {
    const off = (i+duty)/frequency, next = (i+1)/frequency;
    if (off < windowSeconds) points.push([off,irradiance],[off,0]);
    else { points.push([windowSeconds,irradiance]); break; }
    if (next < windowSeconds) points.push([next,0],[next,irradiance]);
    else { points.push([windowSeconds,0]); break; }
  }
  return points;
}

let labCount = 0;
export function mountExposureLab(root, options = {}) {
  const id = `exposure-${++labCount}`;
  const controller = new AbortController();
  const state = { irradiance:20, seconds:300, mode:'continuous', dutyCycle:50, frequency:10 };
  let revealed = false;
  root.classList.add('exposure-lab');
  root.innerHTML = `
    <fieldset class="exposure-lab__mode"><legend>Light delivery</legend><label><input type="radio" name="${id}-mode" value="continuous" checked> Continuous</label><label><input type="radio" name="${id}-mode" value="pulsed"> Pulsed</label></fieldset>
    <div class="exposure-lab__controls">
      <label for="${id}-irradiance"><span data-intensity-label>Irradiance</span> <output data-value="irradiance"></output><input id="${id}-irradiance" data-param="irradiance" type="range" min="5" max="120" step="5" value="20"></label>
      <label for="${id}-seconds">Duration <output data-value="seconds"></output><input id="${id}-seconds" data-param="seconds" type="range" min="10" max="600" step="10" value="300"></label>
      <label for="${id}-duty" data-pulse-control>Duty cycle <output data-value="dutyCycle"></output><input id="${id}-duty" data-param="dutyCycle" type="range" min="10" max="90" step="10" value="50"><span>Fraction of each cycle with the light on</span></label>
      <label for="${id}-frequency" data-pulse-control>Pulse frequency <output data-value="frequency"></output><input id="${id}-frequency" data-param="frequency" type="range" min="5" max="40" step="5" value="10"><span>Cycles per second</span></label>
    </div>
    <div class="exposure-lab__equation" aria-live="polite" aria-atomic="true"><div><strong data-average></strong><span>average irradiance</span></div><span class="exposure-lab__operator">×</span><div><strong data-duration></strong><span>exposure time</span></div><span class="exposure-lab__operator">=</span><div><strong data-dose></strong><span>incident radiant exposure</span></div></div>
    <div class="exposure-lab__graphs">
      <div><h4>Average irradiance over the session</h4><svg viewBox="0 0 440 300" role="img" aria-labelledby="${id}-area-title ${id}-area-desc"><title id="${id}-area-title">Average irradiance multiplied by duration</title><desc id="${id}-area-desc">The shaded area represents incident radiant exposure. The axes stay fixed as settings change.</desc><g data-area></g></svg><p>The shaded area is average irradiance × time. The full graph uses fixed axes.</p></div>
      <div><h4>Light delivery over 0.2 seconds</h4><svg viewBox="0 0 440 300" role="img" aria-labelledby="${id}-wave-title ${id}-wave-desc"><title id="${id}-wave-title">Instantaneous irradiance</title><desc id="${id}-wave-desc">The coral line shows whether light is on or off. A dashed blue line marks its average.</desc><g data-wave></g></svg><p><span class="exposure-lab__legend exposure-lab__legend--peak"></span>Instantaneous irradiance <span class="exposure-lab__legend exposure-lab__legend--average"></span>Average</p></div>
    </div>
    <p class="exposure-lab__feedback" data-feedback></p>
    <div class="exposure-lab__comparisons"><h4>Compare equal incident energy</h4><div><button type="button" data-preset="low">20 mW/cm² · 300 s</button><button type="button" data-preset="high">50 mW/cm² · 120 s</button></div><p>Both continuous examples deliver 6 J/cm². Watch the rectangle change shape while its area stays the same.</p></div>
    <div class="exposure-lab__prediction"><p><strong>Try a prediction.</strong> At the same peak irradiance and duty cycle, will changing 10 Hz to 40 Hz change the incident energy?</p><div><button type="button" data-preset="10hz">Set 10 Hz</button><button type="button" data-preset="40hz">Set 40 Hz</button><button type="button" data-reveal aria-expanded="false">Show explanation</button></div><p data-answer hidden></p></div>
    <details class="exposure-lab__assumptions"><summary>What this calculation means</summary><p>Radiant exposure is energy delivered per unit area at the surface: mW/cm² × seconds ÷ 1,000 = J/cm². These examples assume constant output, uniform illumination and ideal rectangular pulses. They use whole pulse cycles.</p><p>The calculation does not tell us how much energy a mitochondrion absorbs, how tissue responds, or whether an exposure is safe or effective. Equal incident energy can still produce different biological responses.</p></details>`;

  function axes(xLabels, xTitle) {
    return `<g fill="none" stroke="#e1e6eb" stroke-width="1">${[0,60,120].map(v=>`<path d="M65 ${235-v*1.5}H415"/>`).join('')}</g><path d="M65 43V235H415" fill="none" stroke="#8995a4" stroke-width="1.2"/><g fill="#586475" font-family="inherit" font-size="21">${[0,60,120].map(v=>`<text x="53" y="${242-v*1.5}" text-anchor="end">${v}</text>`).join('')}${xLabels.map(([x,label])=>`<text x="${x}" y="263" text-anchor="middle">${label}</text>`).join('')}<text x="65" y="24">mW/cm²</text><text x="240" y="294" text-anchor="middle">${xTitle}</text></g>`;
  }
  function render() {
    const calc = calculateExposure(state);
    const pulsed = state.mode === 'pulsed';
    for (const key of ['irradiance','seconds','dutyCycle','frequency']) {
      root.querySelector(`[data-param="${key}"]`).value = state[key];
      const unit = key==='irradiance' ? 'mW/cm²' : key==='seconds' ? 's' : key==='frequency' ? 'Hz' : '%';
      root.querySelector(`[data-value="${key}"]`).textContent = `${state[key]}${unit==='%' ? '' : ' '}${unit}`;
    }
    root.querySelectorAll('[data-pulse-control]').forEach(el => { el.hidden=!pulsed; el.querySelector('input').disabled=!pulsed; });
    root.querySelectorAll(`input[name="${id}-mode"]`).forEach(el=>el.checked=el.value===state.mode);
    root.querySelector('[data-intensity-label]').textContent = pulsed ? 'Peak irradiance' : 'Irradiance';
    const average = Number(calc.averageIrradiance.toFixed(2));
    root.querySelector('[data-average]').textContent = `${average} mW/cm²`;
    root.querySelector('[data-duration]').textContent = `${state.seconds} s`;
    root.querySelector('[data-dose]').textContent = `${Number(calc.exposure.toFixed(3))} J/cm²`;
    const width = state.seconds/600*350, height=calc.averageIrradiance*1.5;
    root.querySelector('[data-area]').innerHTML = axes([[65,'0'],[240,'300'],[415,'600']],'Time (s)') + `<rect x="65" y="${235-height}" width="${width}" height="${height}" fill="#3974c4" fill-opacity=".19"/><path d="M65 ${235-height}H${65+width}V235" fill="none" stroke="#3974c4" stroke-width="2.5"/>`;
    const points = pulseWaveform(state).map(([x,y],i)=>`${i?'L':'M'}${65+x/.2*350} ${235-y*1.5}`).join(' ');
    root.querySelector('[data-wave]').innerHTML = axes([[65,'0'],[240,'0.1'],[415,'0.2']],'Time (s)') + `<path d="M65 ${235-height}H415" fill="none" stroke="#3974c4" stroke-width="2" stroke-dasharray="6 5"/><path d="${points}" fill="none" stroke="#ca5548" stroke-width="2.5"/>`;
    root.querySelector('[data-feedback]').textContent = pulsed ? `The light is on for ${state.dutyCycle}% of each cycle. Peak irradiance is ${state.irradiance} mW/cm², but average irradiance is ${average} mW/cm². At ${state.frequency} Hz, each pulse lasts ${Number((calc.pulseWidth*1000).toFixed(2))} milliseconds.` : `Continuous light stays on throughout the exposure, so peak and average irradiance are both ${state.irradiance} mW/cm². Changing irradiance or duration changes the energy reaching the surface.`;
    root.querySelector('[data-answer]').hidden=!revealed;
    root.querySelector('[data-reveal]').setAttribute('aria-expanded',String(revealed));
    root.querySelector('[data-reveal]').textContent=revealed?'Hide explanation':'Show explanation';
    root.querySelector('[data-answer]').textContent = 'No. Both examples use 50 mW/cm² peak irradiance, a 50% duty cycle and 120 seconds. Each delivers 3 J/cm². At 40 Hz the pulses are shorter and more frequent, with the same total time on. Equal energy does not prove equal biological effects.';
    options.onChange?.({ ...state, ...calc });
  }
  root.addEventListener('input', event => {
    const key = event.target.dataset.param;
    if (['irradiance','seconds','dutyCycle','frequency'].includes(key)) { state[key]=Number(event.target.value); render(); }
    else if (event.target.name===`${id}-mode`) { state.mode=event.target.value; render(); }
  },{signal:controller.signal});
  root.addEventListener('click', event=>{
    const button=event.target.closest('button'); if(!button)return;
    if(button.hasAttribute('data-reveal')) revealed=!revealed;
    else if(button.dataset.preset==='low') Object.assign(state,{mode:'continuous',irradiance:20,seconds:300});
    else if(button.dataset.preset==='high') Object.assign(state,{mode:'continuous',irradiance:50,seconds:120});
    else if(button.dataset.preset==='10hz'||button.dataset.preset==='40hz') Object.assign(state,{mode:'pulsed',irradiance:50,seconds:120,dutyCycle:50,frequency:button.dataset.preset==='10hz'?10:40});
    else return;
    render();
  },{signal:controller.signal});
  render();
  return { setPaused() {}, getState:()=>({...state,...calculateExposure(state)}), destroy(){controller.abort();root.replaceChildren();root.classList.remove('exposure-lab');} };
}
