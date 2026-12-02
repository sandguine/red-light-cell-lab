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
  const baselines = [
    { irradiance:20, seconds:300, mode:'continuous', dutyCycle:50, frequency:10 },
    { irradiance:50, seconds:120, mode:'pulsed', dutyCycle:50, frequency:10 },
    { irradiance:50, seconds:120, mode:'pulsed', dutyCycle:50, frequency:40 }
  ];
  const state = { ...baselines[0] };
  const guide = { stage:0, tested:false, prediction:null, pendingDuty:80, exploring:false };
  let savedGuide = null;
  root.classList.add('exposure-lab');
  root.innerHTML = `
    <nav class="exposure-lab__steps" aria-label="Exposure experiment steps">
      <button type="button" data-stage="0"><span>1</span> Time and intensity</button>
      <button type="button" data-stage="1"><span>2</span> Pulse frequency</button>
      <button type="button" data-stage="2"><span>3</span> Duty cycle</button>
    </nav>
    <div class="exposure-lab__guide">
      <p class="exposure-lab__question" data-guide-question></p>
      <p class="exposure-lab__context" data-guide-context></p>
      <div class="exposure-lab__prediction" data-predictions role="group" aria-label="Your prediction"></div>
      <label class="exposure-lab__guide-control" data-guide-control for="${id}-guide-duty" hidden>Duty cycle <output data-guide-duty-value>80%</output><input id="${id}-guide-duty" data-guide-duty type="range" min="10" max="90" step="10" value="80"><span data-guide-duty-note></span></label>
      <div class="exposure-lab__comparisons" data-comparisons role="group" aria-label="Compare the two settings" hidden></div>
    </div>
    <div class="exposure-lab__reading" aria-live="polite" aria-atomic="true"><div><span data-reading-label>Reference exposure</span><strong data-dose></strong></div><p data-equation></p></div>
    <div class="exposure-lab__graphs" data-graphs>
      <div class="exposure-lab__area-figure"><h4>Average irradiance × time</h4><svg viewBox="0 0 440 300" role="img" aria-labelledby="${id}-area-title ${id}-area-desc"><title id="${id}-area-title">Average irradiance multiplied by duration</title><desc id="${id}-area-desc">The shaded area represents incident radiant exposure. The axes stay fixed within the guided experiments.</desc><g data-area></g></svg><p>Shaded area: energy arriving per unit area.</p></div>
      <div class="exposure-lab__wave-figure" data-wave-figure hidden><h4>Light delivery over 0.2 seconds</h4><svg viewBox="0 0 440 300" role="img" aria-labelledby="${id}-wave-title ${id}-wave-desc"><title id="${id}-wave-title">Instantaneous irradiance</title><desc id="${id}-wave-desc">The coral line shows whether light is on or off. A dashed blue line marks average irradiance.</desc><g data-wave></g></svg><p><span class="exposure-lab__legend exposure-lab__legend--peak"></span>Instantaneous <span class="exposure-lab__legend exposure-lab__legend--average"></span>Average</p></div>
    </div>
    <p class="exposure-lab__feedback" data-feedback aria-live="polite"></p>
    <button class="exposure-lab__primary" type="button" data-guide-action></button>
    <details class="exposure-lab__explore" data-explore>
      <summary>Explore all settings</summary>
      <p>Change the exposure settings freely. Closing this section returns to your guided experiment.</p>
      <fieldset class="exposure-lab__mode"><legend>Light delivery</legend><label><input type="radio" name="${id}-mode" value="continuous" checked> Continuous</label><label><input type="radio" name="${id}-mode" value="pulsed"> Pulsed</label></fieldset>
      <div class="exposure-lab__controls">
        <label for="${id}-irradiance"><span data-intensity-label>Irradiance</span> <output data-value="irradiance"></output><input id="${id}-irradiance" data-param="irradiance" type="range" min="5" max="120" step="5" value="20"></label>
        <label for="${id}-seconds">Duration <output data-value="seconds"></output><input id="${id}-seconds" data-param="seconds" type="range" min="10" max="600" step="10" value="300"></label>
        <label for="${id}-duty" data-pulse-control>Duty cycle <output data-value="dutyCycle"></output><input id="${id}-duty" data-param="dutyCycle" type="range" min="10" max="90" step="10" value="50"><span>Fraction of each cycle with the light on</span></label>
        <label for="${id}-frequency" data-pulse-control>Pulse frequency <output data-value="frequency"></output><input id="${id}-frequency" data-param="frequency" type="range" min="5" max="40" step="5" value="10"><span>Cycles per second</span></label>
      </div>
      <div class="exposure-lab__presets"><button type="button" data-preset="low">20 mW/cm² · 300 s</button><button type="button" data-preset="high">50 mW/cm² · 120 s</button><button type="button" data-preset="10hz">50% duty · 10 Hz</button><button type="button" data-preset="40hz">50% duty · 40 Hz</button></div>
    </details>
    <details class="exposure-lab__assumptions"><summary>Units and assumptions</summary><p>Radiant exposure is energy delivered per unit area at the surface: mW/cm² × seconds ÷ 1,000 = J/cm². The rectangle uses average irradiance. The waveform shows instantaneous irradiance.</p><p>These examples assume constant output, uniform illumination and ideal rectangular pulses, with whole pulse cycles. The guided graphs use a fixed 0–60 mW/cm² axis; Explore settings expands it to 0–120 mW/cm².</p><p>This calculation does not tell us how much energy a mitochondrion absorbs, how tissue responds, or whether an exposure is safe or effective. Equal incident energy can still produce different biological responses.</p></details>`;
  const $ = selector => root.querySelector(selector);
  const explore = $('[data-explore]');
  const fmt = value => String(Number(value.toFixed(3)));
  function setStage(stage) {
    Object.assign(state, baselines[stage]);
    Object.assign(guide, { stage, tested:false, prediction:null, pendingDuty:80, exploring:false });
    savedGuide = null;
    explore.open = false;
    render();
  }
  function renderGuide() {
    root.querySelectorAll('[data-stage]').forEach(button => {
      const active = !guide.exploring && Number(button.dataset.stage) === guide.stage;
      button.setAttribute('aria-pressed', String(active));
      if (active) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
    });
    const predictions = $('[data-predictions]');
    predictions.hidden = guide.exploring || guide.tested;
    $('[data-guide-control]').hidden = guide.exploring || guide.stage !== 2;
    $('[data-guide-action]').hidden = guide.exploring;
    const comparisons = $('[data-comparisons]');
    comparisons.hidden = guide.exploring || !guide.tested || guide.stage === 2;
    if (guide.exploring) {
      $('[data-guide-question]').textContent = 'Explore the exposure settings';
      $('[data-guide-context]').textContent = 'The graphs and calculation use the controls below. These are incident-energy calculations, not a biological response model.';
      return;
    }
    if (!guide.tested) {
      predictions.innerHTML = [['increase','Energy increases'],['same','Energy stays the same'],['decrease','Energy decreases']].map(([value,label]) => `<button type="button" data-prediction="${value}" aria-pressed="${guide.prediction === value}">${label}</button>`).join('');
    }
    if (guide.stage === 0) {
      $('[data-guide-question]').textContent = guide.tested ? 'Different rectangles can contain the same energy.' : 'Will a higher irradiance deliver more energy here?';
      $('[data-guide-context]').textContent = guide.tested ? 'Switch between the two continuous examples. Follow both the height and the width of the shaded rectangle.' : 'The reference is 20 mW/cm² for 300 seconds. Predict what happens if we use 50 mW/cm² for 120 seconds instead.';
      $('[data-guide-action]').textContent = guide.tested ? 'Introduce pulsing' : 'Run the comparison';
      if (guide.tested) comparisons.innerHTML = `<button type="button" data-compare="low" aria-pressed="${state.irradiance===20}">20 mW/cm² · 300 s</button><button type="button" data-compare="high" aria-pressed="${state.irradiance===50}">50 mW/cm² · 120 s</button>`;
    } else if (guide.stage === 1) {
      $('[data-guide-question]').textContent = guide.tested ? 'Frequency changes the pulse pattern.' : 'Will more pulses per second change the energy?';
      $('[data-guide-context]').textContent = guide.tested ? 'Compare 10 Hz and 40 Hz. Peak irradiance, duty cycle and duration stay fixed.' : 'Now use 50 mW/cm² peak irradiance, a 50% duty cycle and 120 seconds. Predict what changes when frequency goes from 10 Hz to 40 Hz.';
      $('[data-guide-action]').textContent = guide.tested ? 'Compare duty cycles' : 'Compare 40 Hz';
      if (guide.tested) comparisons.innerHTML = `<button type="button" data-compare="10hz" aria-pressed="${state.frequency===10}">10 Hz</button><button type="button" data-compare="40hz" aria-pressed="${state.frequency===40}">40 Hz</button>`;
    } else {
      $('[data-guide-question]').textContent = guide.tested ? 'Duty cycle changes the total time on.' : 'What changes when each pulse stays on longer?';
      $('[data-guide-context]').textContent = guide.tested ? 'Move the duty-cycle slider. Peak irradiance stays at 50 mW/cm², frequency at 40 Hz and duration at 120 seconds.' : 'Keep peak irradiance, frequency and duration fixed. Predict what happens when duty cycle changes from 50% to the value below.';
      const duty = guide.tested ? state.dutyCycle : guide.pendingDuty;
      $('[data-guide-duty]').value = duty;
      $('[data-guide-duty-value]').textContent = `${duty}%`;
      $('[data-guide-duty-note]').textContent = guide.tested ? 'Percentage of each cycle with the light on' : 'The graphs remain at 50% until you run the comparison.';
      $('[data-guide-action]').textContent = guide.tested ? 'Explore other settings' : `Compare ${duty}% duty cycle`;
    }
  }
  function axes(xLabels, maximum) {
    const scale = 180/maximum;
    const ticks = [0,maximum/2,maximum];
    return `<g fill="none" stroke="#e1e6eb" stroke-width="1">${ticks.map(v=>`<path d="M65 ${235-v*scale}H415"/>`).join('')}</g><path d="M65 43V235H415" fill="none" stroke="#8995a4" stroke-width="1.2"/><g fill="#586475" font-family="inherit" font-size="21">${ticks.map(v=>`<text x="53" y="${242-v*scale}" text-anchor="end">${v}</text>`).join('')}${xLabels.map(([x,label])=>`<text x="${x}" y="263" text-anchor="middle">${label}</text>`).join('')}<text x="65" y="24">mW/cm²</text><text x="240" y="294" text-anchor="middle">Time (s)</text></g>`;
  }
  function render() {
    const calc = calculateExposure(state);
    const pulsed = state.mode === 'pulsed';
    renderGuide();
    for (const key of ['irradiance','seconds','dutyCycle','frequency']) {
      $(`[data-param="${key}"]`).value = state[key];
      const unit = key==='irradiance' ? 'mW/cm²' : key==='seconds' ? 's' : key==='frequency' ? 'Hz' : '%';
      $(`[data-value="${key}"]`).textContent = `${state[key]}${unit==='%' ? '' : ' '}${unit}`;
    }
    root.querySelectorAll('[data-pulse-control]').forEach(el => { el.hidden=!pulsed; el.querySelector('input').disabled=!pulsed; });
    root.querySelectorAll(`input[name="${id}-mode"]`).forEach(el=>el.checked=el.value===state.mode);
    $('[data-intensity-label]').textContent = pulsed ? 'Peak irradiance' : 'Irradiance';
    $('[data-reading-label]').textContent = guide.exploring ? 'Current incident energy' : guide.tested ? 'Comparison result' : 'Reference exposure';
    $('[data-dose]').textContent = `${fmt(calc.exposure)} J/cm²`;
    $('[data-equation]').textContent = `${fmt(calc.averageIrradiance)} mW/cm² ${pulsed?'average ×':'×'} ${state.seconds} s ÷ 1,000`;
    const maximum = guide.exploring ? 120 : 60;
    const scale = 180/maximum;
    const width = state.seconds/600*350, height=calc.averageIrradiance*scale;
    $('[data-area]').innerHTML = axes([[65,'0'],[240,'300'],[415,'600']],maximum) + `<rect x="65" y="${235-height}" width="${width}" height="${height}" fill="#3974c4" fill-opacity=".19"/><path d="M65 ${235-height}H${65+width}V235" fill="none" stroke="#3974c4" stroke-width="2.5"/>`;
    $('[data-wave-figure]').hidden = !pulsed;
    $('[data-graphs]').classList.toggle('exposure-lab__graphs--paired',pulsed);
    if (pulsed) {
      const points = pulseWaveform(state).map(([x,y],i)=>`${i?'L':'M'}${65+x/.2*350} ${235-y*scale}`).join(' ');
      $('[data-wave]').innerHTML = axes([[65,'0'],[240,'0.1'],[415,'0.2']],maximum) + `<path d="M65 ${235-height}H415" fill="none" stroke="#3974c4" stroke-width="2" stroke-dasharray="6 5"/><path d="${points}" fill="none" stroke="#ca5548" stroke-width="2.5"/>`;
    }
    let feedback;
    if (guide.exploring) {
      feedback = pulsed ? `At ${state.dutyCycle}% duty, average irradiance is ${fmt(calc.averageIrradiance)} mW/cm². The total time on is ${fmt(calc.onTime)} seconds, delivering ${fmt(calc.exposure)} J/cm² at the surface.` : `The light stays on for ${state.seconds} seconds. Multiplying irradiance by time gives ${fmt(calc.exposure)} J/cm² at the surface.`;
    } else if (!guide.tested) {
      feedback = guide.stage === 0 ? 'The shaded area combines irradiance and time. Predict first, then compare the two rectangles.' : guide.stage === 1 ? 'The pulse waveform is now visible. Its height is peak irradiance; the dashed line marks the average.' : 'Longer pulses change the fraction of each second spent on. Make a prediction, then compare.';
    } else {
      const reference = calculateExposure(baselines[guide.stage]).exposure;
      const difference = calc.exposure-reference;
      const actual = Math.abs(difference)<1e-9?'same':difference>0?'increase':'decrease';
      const prediction = guide.prediction && guide.prediction!==actual ? 'The calculation gives a different result from your prediction. ' : '';
      if (guide.stage===0) feedback = `${prediction}Both rectangles represent 6 J/cm². Higher irradiance is balanced by a shorter exposure. Equal incident energy alone does not establish equal biological effects.`;
      else if (guide.stage===1) feedback = `${prediction}Both frequencies deliver 3 J/cm². At 40 Hz, pulses are shorter and more frequent, but the light is still on for half of each second.`;
      else feedback = `${prediction}At ${state.dutyCycle}% duty, the light is on for ${fmt(calc.onTime)} of the 120 seconds. Average irradiance is ${fmt(calc.averageIrradiance)} mW/cm² and incident energy is ${fmt(calc.exposure)} J/cm², compared with 3 J/cm² at 50% duty.`;
    }
    $('[data-feedback]').textContent = feedback;
    options.onChange?.({ ...state, ...calc, stage:guide.stage, tested:guide.tested, exploring:guide.exploring });
  }
  function applyPreset(preset) {
    if (preset==='low') Object.assign(state,{mode:'continuous',irradiance:20,seconds:300});
    else if (preset==='high') Object.assign(state,{mode:'continuous',irradiance:50,seconds:120});
    else if (preset==='10hz'||preset==='40hz') Object.assign(state,{mode:'pulsed',irradiance:50,seconds:120,dutyCycle:50,frequency:preset==='10hz'?10:40});
  }
  explore.addEventListener('toggle', () => {
    if (explore.open && !guide.exploring) {
      savedGuide={state:{...state},guide:{...guide}};
      guide.exploring=true;
      render();
    } else if (!explore.open && guide.exploring) {
      if (savedGuide) { Object.assign(state,savedGuide.state); Object.assign(guide,savedGuide.guide); }
      guide.exploring=false;
      savedGuide=null;
      render();
    }
  },{signal:controller.signal});
  root.addEventListener('input', event => {
    if (event.target.hasAttribute('data-guide-duty')) {
      guide.pendingDuty=Number(event.target.value);
      if (guide.tested) { state.dutyCycle=guide.pendingDuty; guide.prediction=null; }
      render();
      return;
    }
    if (!guide.exploring) return;
    const key=event.target.dataset.param;
    if (['irradiance','seconds','dutyCycle','frequency'].includes(key)) { state[key]=Number(event.target.value); render(); }
    else if (event.target.name===`${id}-mode`) { state.mode=event.target.value; render(); }
  },{signal:controller.signal});
  root.addEventListener('click', event => {
    const button=event.target.closest('button'); if(!button||button.disabled)return;
    if (button.hasAttribute('data-stage')) { setStage(Number(button.dataset.stage)); return; }
    if (button.hasAttribute('data-prediction')) {
      guide.prediction=button.dataset.prediction;
      root.querySelectorAll('[data-prediction]').forEach(choice=>choice.setAttribute('aria-pressed',String(choice.dataset.prediction===guide.prediction)));
      return;
    }
    if (button.hasAttribute('data-guide-action')) {
      if (!guide.tested) {
        guide.tested=true;
        if (guide.stage===0) applyPreset('high');
        else if (guide.stage===1) state.frequency=40;
        else state.dutyCycle=guide.pendingDuty;
        render();
      } else if (guide.stage<2) setStage(guide.stage+1);
      else explore.open=true;
      return;
    }
    if (button.hasAttribute('data-compare')&&!guide.exploring) {
      const preset=button.dataset.compare;
      applyPreset(preset);
      render();
      $(`[data-compare="${preset}"]`)?.focus?.({preventScroll:true});
      return;
    }
    if (guide.exploring&&button.hasAttribute('data-preset')) { applyPreset(button.dataset.preset); render(); }
  },{signal:controller.signal});
  render();
  return { setPaused() {}, getState:()=>({...state,...calculateExposure(state),stage:guide.stage,tested:guide.tested,exploring:guide.exploring}), destroy(){controller.abort();root.replaceChildren();root.classList.remove('exposure-lab');} };
}
