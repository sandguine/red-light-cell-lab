/*
 * Original visualizations of the factual means in data/evidence.json.
 * No interpolation, error-bar inference, or biological response model is used.
 * A difference of sample means is descriptive; it is not a significance test.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const PALETTE = { atp: '#7b60ae', rlt: '#ca5548', elt: '#3974c4', control: '#586475' };
let instanceNumber = 0;

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const fixed = value => Number(value).toFixed(2).replace('-', '−');
const signed = value => (value > 0 ? '+' : '') + fixed(value);

function link(url, label) {
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return escapeHTML(label);
    return `<a href="${escapeHTML(parsed.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)}</a>`;
  } catch { return escapeHTML(label); }
}

/** Descriptive arithmetic only. The ratio is undefined for a zero reference. */
export function compareMeans(first, reference) {
  if (!Number.isFinite(first?.value) || !Number.isFinite(reference?.value)) throw new TypeError('Two finite means are required.');
  return { difference: first.value - reference.value, ratio: reference.value === 0 ? null : first.value / reference.value };
}

/** Verify the assumptions behind the fixed axes; do not silently clip data. */
export function validateStudyData(data, chartId) {
  const chart = data?.charts?.find(item => item.id === chartId);
  const validValue = point => typeof point.group === 'string' && Number.isFinite(point.value) && Number.isInteger(point.n) && point.n > 0;
  if (chartId === 'atp') {
    const expectedGroups = ['Sham', '5 min', '3 h', '6 h', '24 h'];
    if (!chart || !Array.isArray(chart.series) || chart.series.length !== 2 || new Set(chart.series.map(series => series.id)).size !== 2 || !chart.series.every(series => ['soleus', 'gastrocnemius'].includes(series.id) && typeof series.label === 'string' && Array.isArray(series.values) && series.values.length === 5 && series.values.every((point, index) => validValue(point) && point.n === 5 && point.group === expectedGroups[index] && point.value >= 0 && point.value <= 180))) throw new Error('The ATP data do not match the documented chart axes and groups.');
  } else if (chartId === 'collagen') {
    const expectedGroups = ['Red light (RLT)', 'Broad spectrum (ELT)', 'Untreated control'];
    if (!chart || !Array.isArray(chart.values) || chart.values.length !== 3 || !chart.values.every((point, index) => validValue(point) && point.group === expectedGroups[index] && Number.isFinite(point.sd) && point.sd >= 0 && point.value - point.sd >= -6 && point.value + point.sd <= 14)) throw new Error('The collagen data do not match the documented chart axes and groups.');
  } else throw new Error('Unknown study chart.');
  return chart;
}

function sourcesHTML(chart, dataUrl) {
  const source = chart.source;
  const reddit = chart.reddit;
  const trail = (reddit?.trail || []).map(item => `<li>${link(item.url, item.title)}</li>`).join('');
  return `<details class="st-sources"><summary>Sources, exact values, and data notes</summary>
    <div class="st-table-slot"></div>
    <p><a href="${escapeHTML(dataUrl)}" download="red-light-study-data.json">Download the source data (JSON)</a></p>
    <div class="st-source-columns">
      <div><h4>Primary study</h4><p>${link(source.url, source.title)}. ${escapeHTML(source.articleTitle)}</p>
      <p><strong>Data location:</strong> ${escapeHTML(source.locator)}.</p>
      <p>${link(`https://doi.org/${source.doi}`, `DOI: ${source.doi}`)}${source.pubmed ? ` · ${link(source.pubmed, 'PubMed')}` : ''}${source.fullText ? ` · ${link(source.fullText, 'Open full text')}` : ''}</p>
      <p>${escapeHTML(chart.transcription)} ${escapeHTML(chart.rights)}</p></div>
      <div><h4>How the study was found</h4><p>${link(reddit.url, reddit.title)}</p><p>Reddit discussion dated ${escapeHTML(reddit.date)}.</p>
      ${trail ? `<ol>${trail}</ol>` : ''}<p>${escapeHTML(reddit.provenance)} The study supplies the numerical evidence.</p></div>
    </div>
  </details>`;
}

function optionsHTML(values, selected) {
  return values.map((point, index) => `<option value="${index}"${index === selected ? ' selected' : ''}>${escapeHTML(point.group)}</option>`).join('');
}

function tableHTML(chart, series) {
  if (chart.id === 'atp') return `<table><caption>${escapeHTML(series.label)}: mean ATP content, nmol ATP / mg protein</caption><thead><tr><th scope="col">Group</th><th scope="col">Mice (n)</th><th scope="col">Mean</th></tr></thead><tbody>${series.values.map(point => `<tr><th scope="row">${escapeHTML(point.group)}</th><td>${point.n}</td><td>${fixed(point.value)}</td></tr>`).join('')}</tbody></table>`;
  return `<table><caption>Change in ultrasound collagen intensity score after 30 sessions, in score points</caption><thead><tr><th scope="col">Group</th><th scope="col">Participants (n)</th><th scope="col">Mean</th><th scope="col">SD</th></tr></thead><tbody>${chart.values.map(point => `<tr><th scope="row">${escapeHTML(point.group)}</th><td>${point.n}</td><td>${signed(point.value)}</td><td>${fixed(point.sd)}</td></tr>`).join('')}</tbody></table>`;
}

function svgNode(document, name, attributes = {}, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function add(parent, name, attributes, text) {
  const node = svgNode(parent.ownerDocument, name, attributes, text);
  parent.appendChild(node);
  return node;
}

/**
 * Mount one study in its relevant lesson. options.data can supply the same JSON
 * directly (useful for offline validation); otherwise dataUrl is fetched.
 * The component has no animation, so setPaused is deliberately a no-op.
 */
export async function mountStudyLab(root, options = {}) {
  const chartId = options.chartId || 'atp';
  const dataUrl = options.dataUrl || 'data/evidence.json';
  const document = root.ownerDocument;
  const view = document.defaultView;
  const id = `study-${chartId}-${++instanceNumber}`;
  const state = { muscle: 0, first: chartId === 'atp' ? 3 : 0, reference: chartId === 'atp' ? 0 : 2, showSD: true };
  let chart;
  let destroyed = false;
  let observer;
  let resizeFrame = null;
  let requestController;
  root.classList.add('study-lab');
  root.dataset.study = chartId;
  root.innerHTML = '<p class="st-loading" role="status">Loading the published study data…</p>';

  const series = () => chart.series?.[state.muscle];
  const values = () => chartId === 'atp' ? series().values : chart.values;

  function baseSVG(width, height, description) {
    const svg = svgNode(document, 'svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height, class: 'st-svg', role: 'group', 'aria-labelledby': `${id}-title ${id}-description` });
    add(svg, 'title', { id: `${id}-title` }, chart.title);
    add(svg, 'desc', { id: `${id}-description` }, description + ' Select a data mark to use it as the first comparison group. The exact values are also available in the table below.');
    return svg;
  }

  function mark(svg, point, index, label) {
    const selected = index === state.first || index === state.reference;
    const group = add(svg, 'g', { class: `st-mark${selected ? ' is-compared' : ''}`, role: 'button', tabindex: 0, 'aria-pressed': index === state.first, 'aria-label': label, 'data-st-point': index });
    add(group, 'title', {}, label);
    return group;
  }

  function drawATP(stage, width) {
    const height = 320;
    const left = 40, right = width - 12, top = 16, bottom = 269;
    const y = value => bottom - value / 180 * (bottom - top);
    const categoryWidth = (right - left) / 5;
    const svg = baseSVG(width, height, `${series().label} muscle. Mean ATP content in nmol ATP per mg protein. The vertical axis stays at 0 to 180 for both muscles. Separate groups, with five mice per group, were sampled at the indicated times; the horizontal axis is categorical, not a continuous time axis.`);
    [0, 30, 60, 90, 120, 150, 180].forEach(tick => {
      add(svg, 'line', { x1: left, x2: right, y1: y(tick), y2: y(tick), class: tick === 0 ? 'st-axis' : 'st-grid' });
      add(svg, 'text', { x: left - 9, y: y(tick) + 5, 'text-anchor': 'end', class: 'st-axis-text' }, tick);
    });
    values().forEach((point, index) => {
      const x = left + (index + 0.5) * categoryWidth;
      const barWidth = Math.min(60, categoryWidth * 0.56);
      const group = mark(svg, point, index, `${point.group}: mean ${fixed(point.value)} nmol ATP per mg protein; n = ${point.n} mice. Compare this group.`);
      add(group, 'rect', { x: x - categoryWidth / 2 + 1, y: 2, width: categoryWidth - 2, height: height - 7, rx: 5, class: 'st-hit' });
      add(group, 'rect', { x: x - barWidth / 2, y: y(point.value), width: barWidth, height: bottom - y(point.value), fill: PALETTE.atp, class: 'st-data-mark', rx: 2 });
      add(group, 'text', { x, y: y(point.value) - 8, 'text-anchor': 'middle', class: 'st-value-text' }, fixed(point.value));
      add(group, 'text', { x, y: bottom + 24, 'text-anchor': 'middle', class: 'st-category-text' }, point.group);
      if (index === state.reference) add(group, 'line', { x1: x - 13, x2: x + 13, y1: bottom + 33, y2: bottom + 33, stroke: '#586475', 'stroke-width': 2 });
    });
    stage.replaceChildren(svg);
  }

  function drawCollagen(stage, width) {
    const height = 326;
    const left = 24, right = width - 18;
    const x = value => left + (value + 6) / 20 * (right - left);
    const ticks = [-6, 0, 5, 10, 14];
    const colors = [PALETTE.rlt, PALETTE.elt, PALETTE.control];
    const labels = ['Red light (RLT)', 'Broad spectrum (ELT)', 'Untreated control'];
    const svg = baseSVG(width, height, 'Change in ultrasound collagen intensity score, after 30 sessions minus baseline. Fixed horizontal axis from minus 6 to plus 14 score points. Dots show group means. ' + (state.showSD ? 'Whiskers extend one standard deviation on either side of each mean. They describe participant variation, not uncertainty in the mean.' : 'Standard deviation whiskers are hidden.'));
    ticks.forEach(tick => add(svg, 'line', { x1: x(tick), x2: x(tick), y1: 30, y2: 264, class: tick === 0 ? 'st-zero' : 'st-grid' }));
    values().forEach((point, index) => {
      const rowTop = index * 86;
      const pointY = rowTop + 51;
      const group = mark(svg, point, index, `${labels[index]}: mean change ${signed(point.value)} score points, standard deviation ${fixed(point.sd)}; n = ${point.n}. Compare this group.`);
      add(group, 'rect', { x: 2, y: rowTop + 2, width: width - 4, height: 81, rx: 5, class: 'st-hit' });
      add(group, 'text', { x: left, y: rowTop + 20, class: 'st-category-text' }, labels[index]);
      add(group, 'text', { x: right, y: rowTop + 20, 'text-anchor': 'end', class: 'st-axis-text' }, `n = ${point.n}`);
      add(group, 'line', { x1: left, x2: right, y1: pointY, y2: pointY, class: 'st-grid' });
      const data = add(group, 'g', { class: 'st-data-mark' });
      if (state.showSD) {
        add(data, 'line', { x1: x(point.value - point.sd), x2: x(point.value + point.sd), y1: pointY, y2: pointY, stroke: colors[index], 'stroke-width': 3 });
        [point.value - point.sd, point.value + point.sd].forEach(endpoint => add(data, 'line', { x1: x(endpoint), x2: x(endpoint), y1: pointY - 7, y2: pointY + 7, stroke: colors[index], 'stroke-width': 2 }));
      }
      add(data, 'circle', { cx: x(point.value), cy: pointY, r: 6, fill: colors[index], stroke: '#fff', 'stroke-width': 2 });
      add(group, 'text', { x: x(point.value), y: pointY + 25, 'text-anchor': 'middle', class: 'st-value-text' }, signed(point.value));
    });
    add(svg, 'line', { x1: left, x2: right, y1: 281, y2: 281, class: 'st-axis' });
    ticks.forEach(tick => {
      add(svg, 'line', { x1: x(tick), x2: x(tick), y1: 281, y2: 286, class: 'st-axis' });
      add(svg, 'text', { x: x(tick), y: 307, 'text-anchor': 'middle', class: 'st-axis-text' }, String(tick).replace('-', '−'));
    });
    stage.replaceChildren(svg);
  }

  function draw(restoreFocusIndex) {
    if (destroyed || !chart) return;
    const stage = root.querySelector('.st-stage');
    if (!stage) return;
    const measured = stage.getBoundingClientRect().width;
    const width = Math.max(260, Math.round(measured || 600));
    if (chartId === 'atp') drawATP(stage, width);
    else drawCollagen(stage, width);
    if (restoreFocusIndex !== undefined) stage.querySelector(`[data-st-point="${restoreFocusIndex}"]`)?.focus({ preventScroll: true });
  }

  function interpretation() {
    if (state.first === state.reference) return 'Both controls select the same group. Choose two different groups to examine a difference.';
    if (chartId === 'atp') {
      const includes = index => state.first === index || state.reference === index;
      if (includes(0) && includes(4)) return series().id === 'soleus'
        ? 'At 24 hours, the soleus mean was higher than the sham mean, but the paper did not find a statistically significant difference (p = 0.158). A difference in sample means alone does not establish a treatment effect.'
        : 'At 24 hours, the gastrocnemius mean was higher than sham; the paper reported p = 0.028 for this comparison. The result is specific to this mouse experiment.';
      if (includes(3)) return 'Six hours had the highest mean ATP content among the sampled times in both muscles. Separate groups supplied each time point; these bars do not track ATP in the same animal.';
      return 'The bars compare ATP amounts measured in different groups. An ATP amount is the balance of ATP production and use; it does not identify either rate on its own.';
    }
    if ([state.first, state.reference].every(index => index < 2)) return 'The paper did not find a statistically significant difference between RLT and ELT. This does not prove the treatments are equivalent, and the difference between these sample means is not a significance test.';
    return 'The active groups had larger average score changes than the untreated group. Only the active arms were randomized; untreated controls were recruited separately, mainly from manufacturer employees.';
  }

  function update() {
    const first = values()[state.first];
    const reference = values()[state.reference];
    const result = compareMeans(first, reference);
    const resultNode = root.querySelector('.st-result');
    const ratio = chartId === 'atp' && result.ratio !== null && state.first !== state.reference
      ? `<p class="st-ratio">${fixed(result.ratio)} times the ${escapeHTML(reference.group.toLowerCase())} mean.</p>` : '';
    resultNode.innerHTML = `<div class="st-difference"><span>${escapeHTML(first.group)} − ${escapeHTML(reference.group)}</span><strong>${signed(result.difference)} <small>${chartId === 'atp' ? 'nmol ATP / mg protein' : 'score points'}</small></strong>${ratio}</div><p class="st-interpretation">${escapeHTML(interpretation())}</p>`;
    root.querySelector('.st-table-slot').innerHTML = tableHTML(chart, series());
    root.querySelector('[data-st-control="first"]').value = String(state.first);
    root.querySelector('[data-st-control="reference"]').value = String(state.reference);
    root.querySelectorAll('[data-st-preset]').forEach(button => {
      const [firstIndex, referenceIndex] = button.dataset.stPreset.split(',').map(Number);
      button.setAttribute('aria-pressed', String(firstIndex === state.first && referenceIndex === state.reference));
    });
    if (chartId === 'atp') root.querySelector('.st-chart-unit').textContent = `${series().label} · mean ATP content (nmol ATP / mg protein)`;
    else root.querySelector('.st-whisker-note').textContent = state.showSD ? 'Dots: group means. Whiskers: ±1 SD, showing variation between participants.' : 'Dots: group means. Standard deviation whiskers are hidden.';
    draw();
  }

  function render() {
    const atp = chartId === 'atp';
    const presets = atp ? [[3, 0, '6 h and sham'], [4, 0, '24 h and sham'], [1, 0, '5 min and sham']] : [[0, 2, 'RLT and control'], [1, 2, 'ELT and control'], [0, 1, 'RLT and ELT']];
    root.innerHTML = `<div class="st-heading"><h3>${atp ? 'ATP measured after light exposure' : 'Collagen intensity score after 30 sessions'}</h3><p>${atp ? 'Mouse muscle experiment · five animals per group' : 'Human controlled study · ultrasound score'} · ${link(chart.source.url, chart.source.title)}</p></div>
      <p class="st-instruction">${atp ? 'Switch muscles, then compare the sampled groups. The vertical scale stays fixed so the two muscles can be compared directly.' : 'Compare each treatment with the untreated group, then compare the two treatments. Turn the standard deviations off and on to separate the means from participant variation.'}</p>
      ${atp ? `<div class="st-controls st-muscle"><label for="${id}-muscle">Muscle measured<select id="${id}-muscle" data-st-control="muscle">${chart.series.map((item, index) => `<option value="${index}">${escapeHTML(item.label)}</option>`).join('')}</select></label></div>` : ''}
      <div class="st-presets" role="group" aria-label="Suggested comparisons">${presets.map(([first, reference, label]) => `<button type="button" data-st-preset="${first},${reference}" aria-pressed="false">${label}</button>`).join('')}</div>
      <figure class="st-figure"><div class="st-chart-toolbar"><p class="st-chart-unit">${atp ? '' : 'Change from baseline (score points)'}</p>${atp ? '' : `<label class="st-checkbox"><input type="checkbox" data-st-control="sd" checked> Show ±1 SD</label>`}</div><div class="st-stage"></div>
      <figcaption>${atp ? 'Means only; five mice per bar. Sham is a separate control group assessed after 5 minutes, not a pretreatment baseline. The reported ± quantity was not defined as SD or SEM in the inspected manuscript, so no error bars are inferred.' : '<span class="st-whisker-note"></span> SD is not a confidence interval. These are score points, not percentage changes in collagen.'}</figcaption></figure>
      <div class="st-result" role="status" aria-live="polite" aria-atomic="true"></div>
      <details class="st-explore"><summary>Choose another pair of groups</summary><div class="st-controls">
        <label for="${id}-first">Compare<select id="${id}-first" data-st-control="first">${optionsHTML(values(), state.first)}</select></label>
        <label for="${id}-reference">With<select id="${id}-reference" data-st-control="reference">${optionsHTML(values(), state.reference)}</select></label>
      </div></details>
      <details class="st-question"><summary>${atp ? 'Does a larger ATP pool prove that ATP production became faster?' : 'Can overlapping SD whiskers tell us whether the treatments differ?'}</summary><p>${atp ? 'No. A larger pool can result from faster production, slower use, or both. This experiment measured ATP content at selected times. It did not continuously measure ATP-production rate, and it cannot establish an optimal human treatment schedule.' : 'No. These whiskers describe the spread of individual changes, not the uncertainty in the group mean or in the difference between means. Statistical inference requires the study design and an appropriate analysis. The paper reports no statistically significant RLT–ELT difference; that is not evidence of equivalence.'}</p></details>
      <div class="st-context"><p><strong>Study setup.</strong> ${escapeHTML(chart.protocol)}</p>${atp ? '<p><strong>Scope.</strong> The experiment used small, independent groups of male mice. Six hours was one of the sampled times; it is not a demonstrated universal peak or a recommendation for human sessions.</p>' : '<p><strong>Scope.</strong> This was an industry-funded study using gas-discharge lamps. The ultrasound intensity score is a surrogate measure; results cannot be assumed for every consumer LED mask.</p>'}</div>
      ${sourcesHTML(chart, dataUrl)}`;
    update();
    if (view?.ResizeObserver) {
      let previousWidth = 0;
      observer = new view.ResizeObserver(entries => {
        const width = Math.round(entries[0]?.contentRect.width || 0);
        if (width > 0 && width !== previousWidth) { previousWidth = width; queueDraw(); }
      });
      observer.observe(root.querySelector('.st-stage'));
    }
  }

  function queueDraw() {
    if (resizeFrame !== null || destroyed) return;
    if (!view?.requestAnimationFrame) { draw(); return; }
    resizeFrame = view.requestAnimationFrame(() => { resizeFrame = null; draw(); });
  }

  function onChange(event) {
    const control = event.target.dataset.stControl;
    if (control === 'muscle') state.muscle = Number(event.target.value);
    else if (control === 'first') state.first = Number(event.target.value);
    else if (control === 'reference') state.reference = Number(event.target.value);
    else if (control === 'sd') state.showSD = event.target.checked;
    else return;
    update();
  }

  function onClick(event) {
    const preset = event.target.closest('[data-st-preset]');
    if (preset) { [state.first, state.reference] = preset.dataset.stPreset.split(',').map(Number); update(); return; }
    const point = event.target.closest('[data-st-point]');
    if (point) { const index = Number(point.dataset.stPoint); const focused = document.activeElement === point; state.first = index; update(); if (focused) draw(index); return; }
    if (event.target.closest('[data-st-retry]')) load();
  }

  function onKeydown(event) {
    const point = event.target.closest('[data-st-point]');
    if (point && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      state.first = Number(point.dataset.stPoint);
      update();
      draw(state.first);
    }
  }

  async function load() {
    root.innerHTML = '<p class="st-loading" role="status">Loading the published study data…</p>';
    try {
      let data = options.data;
      if (!data) {
        requestController = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
        const response = await fetch(dataUrl, requestController ? { signal: requestController.signal } : undefined);
        if (!response.ok) throw new Error(`Dataset HTTP ${response.status}`);
        data = await response.json();
      }
      if (destroyed) return;
      chart = validateStudyData(data, chartId);
      observer?.disconnect();
      render();
    } catch (error) {
      if (destroyed || error.name === 'AbortError') return;
      root.innerHTML = `<div class="st-loading" role="status"><p>The study data could not be loaded.</p><button type="button" data-st-retry>Try again</button> <a href="${escapeHTML(dataUrl)}">Open the data file</a></div>`;
    }
  }

  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);
  view?.addEventListener('resize', queueDraw, { passive: true });
  await load();

  return {
    setPaused() { /* Static study data: no animation or simulation to pause. */ },
    destroy() {
      destroyed = true;
      requestController?.abort();
      observer?.disconnect();
      if (resizeFrame !== null) view?.cancelAnimationFrame(resizeFrame);
      view?.removeEventListener('resize', queueDraw);
      root.removeEventListener('change', onChange);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeydown);
      root.replaceChildren();
      root.classList.remove('study-lab');
      delete root.dataset.study;
    }
  };
}
