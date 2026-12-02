import { mountMitochondriaLab } from './labs/mitochondria.mjs';
import { mountATPIntroduction } from './labs/atp-intro.mjs';
import { mountMechanismLab } from './labs/mechanism.mjs';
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

mountSafely('energy-lab', mountATPIntroduction);
mountSafely('mechanism-lab', mountMechanismLab);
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
