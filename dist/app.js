import { mountEnergyLab, mountMitochondriaLab } from './labs/mitochondria.mjs';
import { mountLightLab } from './labs/light.mjs';
import { mountExposureLab } from './labs/exposure.mjs';
import { mountStudyLab } from './labs/studies.mjs';

const mounts = [];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let paused = reducedMotion.matches;

function mountSafely(id, mount, options = {}) {
  const root = document.getElementById(id);
  try {
    const result = mount(root, { paused, ...options });
    if (result instanceof Promise) {
      return result.then(handle => { mounts.push(handle); return handle; }).catch(error => showError(root, error));
    }
    mounts.push(result);
    return result;
  } catch (error) {
    return showError(root, error);
  }
}

function showError(root, error) {
  console.error('Lesson component could not load:', error);
  root.innerHTML = '<p class="load-error">This interactive section could not load. Reload the page to try again. The explanation and source links remain available.</p>';
  return null;
}

mountSafely('energy-lab', mountEnergyLab);
mountSafely('mitochondria-lab', mountMitochondriaLab);
mountSafely('light-lab', mountLightLab);
mountSafely('exposure-lab', mountExposureLab);
const studyData = fetch('data/evidence.json').then(response => {
  if (!response.ok) throw new Error('Study data request failed');
  return response.json();
});
for (const [id, chartId] of [['atp-study', 'atp'], ['collagen-study', 'collagen']]) {
  mountSafely(id, async (root, options) => mountStudyLab(root, { ...options, chartId, data: await studyData }));
}

const motionButton = document.getElementById('motion-toggle');
function updatePauseButton() {
  motionButton.setAttribute('aria-pressed', String(paused));
  motionButton.textContent = paused ? 'Resume models' : 'Pause models';
}
motionButton.addEventListener('click', () => {
  paused = !paused;
  for (const handle of mounts) handle?.setPaused(paused);
  updatePauseButton();
});
reducedMotion.addEventListener('change', event => {
  if (event.matches) {
    paused = true;
    for (const handle of mounts) handle?.setPaused(true);
    updatePauseButton();
  }
});
updatePauseButton();

/*
 * These scenes summarize experimental settings. They contain no invented
 * response magnitudes or rates. Displayed conclusions come from the cited
 * primary paper, and each scene retains its scope restriction.
 */
const experiments = {
  neurons: {
    label: 'Cultured neurons',
    title: 'Keep the whole cell',
    context: 'Wong-Riley et al. (2005) exposed cultured rat neurons to metabolic toxins and tested light under several conditions.',
    prediction: 'If mitochondrial metabolism contributes, what changes might you look for in enzyme activity and ATP content?',
    resultTitle: 'Some toxin-related changes were partly reversed.',
    result: 'Effects on enzyme activity, ATP content, and survival depended on the toxin and its concentration. ATP content was restored at the lowest tested cyanide concentration, but not at higher concentrations.',
    interpretation: 'The result supports a mitochondrial contribution in this cell system. Because many interacting processes remain inside a cell, it does not isolate a single light-sensitive molecular step.',
    source: 'source-2', sourceLabel: 'Wong-Riley et al. (2005)',
    caption: 'Cultured neuron',
    measured: 'ATP content and enzyme activity',
  },
  enzyme: {
    label: 'Isolated CCO',
    title: 'Isolate the proposed target',
    context: 'Quirk & Whelan (2021) measured oxygen consumption by isolated bovine CCO with 670 or 830 nm light, including conditions with a nitric-oxide donor.',
    prediction: 'If light directly stimulates CCO or relieves nitric-oxide inhibition here, what should happen to oxygen consumption?',
    resultTitle: 'The predicted increase was not detected.',
    result: 'Light did not significantly change oxygen-consumption kinetics. The nitric-oxide donor inhibited the enzyme, and irradiation did not relieve that inhibition.',
    interpretation: 'This challenges those direct explanations under the assay conditions. An isolated enzyme in nonphysiological conditions cannot represent every process in an intact cell or tissue.',
    source: 'source-3', sourceLabel: 'Quirk & Whelan (2021)',
    caption: 'Isolated enzyme assay',
    measured: 'Oxygen-consumption kinetics',
  },
  deficient: {
    label: 'Cells without CCO',
    title: 'Test whether the target is necessary',
    context: 'Lima et al. (2019) used mouse and human cell models with no assembled CCO, then tested 660 nm light.',
    prediction: 'If assembled CCO is required for every proliferation response to this light, could a response remain when it is absent?',
    resultTitle: 'A proliferation response remained.',
    result: 'Under several tested conditions, light enhanced proliferation in both control cells and cells lacking assembled CCO.',
    interpretation: 'CCO was not required for this effect in these models. This leaves room for other cellular pathways and does not establish which alternative mechanism was responsible.',
    source: 'source-7', sourceLabel: 'Lima et al. (2019)',
    caption: 'Cell without assembled CCO',
    measured: 'Cell proliferation',
  },
};

function experimentDiagram(key, revealed) {
  const e = experiments[key];
  const isEnzyme = key === 'enzyme';
  const isDeficient = key === 'deficient';
  return '<svg class="mechanism-diagram" viewBox="0 0 400 250" role="img" aria-label="' +
    e.caption + '. Light is applied and researchers measure ' + e.measured.toLowerCase() + '. The dashed link is a proposed interaction.">' +
    '<defs><marker id="mechanism-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1 8 5 1 9" fill="none" stroke="#ca5548" stroke-width="1.5"/></marker></defs>' +
    '<text x="23" y="37" fill="#ca5548" font-family="inherit" font-size="18">Light</text>' +
    '<path d="M25 77 Q35 61 45 77 T65 77 T85 77" fill="none" stroke="#ca5548" stroke-width="2.5"/>' +
    '<text x="200" y="229" text-anchor="middle" fill="#586475" font-family="inherit" font-size="17">' + e.caption + '</text>' +
    (isEnzyme
      ? '<path d="M164 53 V168 Q164 185 182 185 H323 Q341 185 341 168 V53" fill="#edf3fa" stroke="#8ba7c5" stroke-width="2"/><path d="M165 91 H340" stroke="#c4d5e7" stroke-width="2"/><rect x="202" y="115" width="70" height="44" rx="14" fill="#e0ebf7" stroke="#3974c4" stroke-width="2"/><text x="237" y="143" text-anchor="middle" fill="#2e639f" font-family="inherit" font-size="19">CCO</text><text x="303" y="139" text-anchor="middle" fill="#223047" font-family="inherit" font-size="21">O₂</text><path d="M91 77 Q145 78 199 119" fill="none" stroke="#ca5548" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#mechanism-arrow)"/>'
      : '<ellipse cx="254" cy="122" rx="117" ry="79" fill="#f1f5fa" stroke="#9bb1c9" stroke-width="2"/><path d="M172 133 C181 93 211 91 228 113 S257 153 281 122 S316 101 337 132" fill="none" stroke="#c4d5e7" stroke-width="8"/><rect x="203" y="104" width="65" height="43" rx="12" fill="' + (isDeficient ? '#f4f4f5' : '#e0ebf7') + '" stroke="' + (isDeficient ? '#a8afb9' : '#3974c4') + '" stroke-width="2"/><text x="235" y="132" text-anchor="middle" fill="' + (isDeficient ? '#858c97' : '#2e639f') + '" font-family="inherit" font-size="19">CCO</text>' +
        (isDeficient ? '<path d="M203 105 L268 148 M268 105 L203 148" stroke="#ca5548" stroke-width="2.5"/><text x="313" y="153" text-anchor="middle" fill="#7b60ae" font-family="inherit" font-size="29">?</text>' : '') +
        '<path d="M91 77 Q145 78 201 113" fill="none" stroke="#ca5548" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#mechanism-arrow)"/>') +
    '</svg>';
}

const mechanismRoot = document.getElementById('mechanism-lab');
let selectedExperiment = 'neurons';
const revealedExperiments = new Set();
mechanismRoot.innerHTML = '<h3>Compare experimental settings</h3><div class="experiment-choice" role="group" aria-label="Experimental setting">' +
  Object.entries(experiments).map(([key, experiment]) => '<button type="button" data-experiment="' + key + '" aria-pressed="' + (key === selectedExperiment) + '">' + experiment.label + '</button>').join('') +
  '</div><div id="experiment-content"></div>';
const experimentContent = document.getElementById('experiment-content');
function renderExperiment() {
  const e = experiments[selectedExperiment];
  const revealed = revealedExperiments.has(selectedExperiment);
  mechanismRoot.querySelectorAll('[data-experiment]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.experiment === selectedExperiment)));
  experimentContent.innerHTML =
    experimentDiagram(selectedExperiment, revealed) +
    '<div class="mechanism-legend"><span><i class="legend-line proposed" aria-hidden="true"></i>Proposed light interaction</span><span>Illustration of the experimental setting</span></div>' +
    '<h3>' + e.title + '</h3><p class="mechanism-context">' + e.context + '</p>' +
    '<div class="mechanism-prediction"><strong>Before seeing the result</strong>' + e.prediction + '</div>' +
    '<button type="button" class="reveal-button" aria-expanded="' + revealed + '" aria-controls="experiment-result">' + (revealed ? 'Hide the reported result' : 'Show the reported result') + '</button>' +
    '<div id="experiment-result" class="mechanism-result"' + (revealed ? '' : ' hidden') + '><h4>' + e.resultTitle + '</h4><p>' + e.result + '</p><p class="mechanism-scope">' + e.interpretation + '</p></div>' +
    '<p class="mechanism-citation"><a href="#' + e.source + '">' + e.sourceLabel + ' — source and scope</a></p>';
}
mechanismRoot.addEventListener('click', event => {
  const choice = event.target.closest('[data-experiment]');
  if (choice) {
    selectedExperiment = choice.dataset.experiment;
    renderExperiment();
    return;
  }
  const reveal = event.target.closest('.reveal-button');
  if (reveal) {
    const showing = !revealedExperiments.has(selectedExperiment);
    if (showing) revealedExperiments.add(selectedExperiment);
    else revealedExperiments.delete(selectedExperiment);
    document.getElementById('experiment-result').hidden = !showing;
    reveal.setAttribute('aria-expanded', String(showing));
    reveal.textContent = showing ? 'Hide the reported result' : 'Show the reported result';
    if (showing) document.getElementById('announcer').textContent = experiments[selectedExperiment].resultTitle;
  }
});
renderExperiment();

// Keep source links useful even when the target disclosure is collapsed.
function openSource(hash = location.hash) {
  const id = hash.slice(1);
  if (!id.startsWith('source-')) return;
  const detail = document.getElementById(id);
  if (detail instanceof HTMLDetailsElement) detail.open = true;
}
document.addEventListener('click', event => {
  const sourceLink = event.target.closest('a[href^="#source-"]');
  if (sourceLink) openSource(sourceLink.getAttribute('href'));
});
window.addEventListener('hashchange', () => openSource());
openSource();

const chapterLinks = [...document.querySelectorAll('.contents nav a')];
const chapterSelect = document.getElementById('chapter-select');
chapterSelect.addEventListener('change', () => {
  location.hash = chapterSelect.value;
});
let navObserver;
if ('IntersectionObserver' in window) {
  navObserver = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting);
    if (!visible.length) return;
    const id = visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0].target.id;
    chapterSelect.value = id;
    for (const link of chapterLinks) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }, { rootMargin: '-15% 0px -70% 0px', threshold: 0 });
  document.querySelectorAll('.chapter').forEach(chapter => navObserver.observe(chapter));
}
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  navObserver?.disconnect();
  for (const handle of mounts) handle?.destroy();
});
