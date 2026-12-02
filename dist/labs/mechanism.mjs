/*
 * A qualitative map of a proposed mechanism and three primary experiments.
 * No light-to-ATP response, molecular rate, or response magnitude is simulated.
 * Solid arrows show ordinary respiratory relationships, not measured treatment
 * effects. Dashed arrows distinguish proposed light interactions.
 */
const PAGES = [
  {
    key: 'respiration', label: 'Respiration', title: 'Locate the two different proteins',
    text: 'Cytochrome c oxidase (CCO, complex IV) transfers electrons to oxygen and contributes to proton pumping. ATP synthase is a separate protein that uses proton return to help regenerate ATP.',
    question: 'CCO does not make ATP directly. The connection runs through the proton gradient you explored in the previous model.',
    caption: 'Solid arrows show established respiratory relationships. Other respiratory complexes also contribute to the gradient and are omitted here.',
    source: 'source-1', sourceLabel: 'Mitochondrial respiration and ATP synthesis',
  },
  {
    key: 'proposal', label: 'Light hypothesis', title: 'Add the proposed light-sensitive step',
    text: 'One explanation proposes that absorbed light changes CCO activity. Another proposes that light releases inhibitory nitric oxide (NO) from CCO. Either claim needs an experimental link between illumination and enzyme function.',
    question: 'If light changes this enzyme, what would you measure before concluding that ATP production increased?',
    answer: 'Enzyme activity or oxygen consumption can probe respiration. ATP content probes the size of a pool. They are different measurements, and neither establishes a universal response to light.',
    caption: 'The dashed arrow is a hypothesis. It does not mean that illuminating CCO always accelerates respiration or increases ATP.',
    source: 'source-3', sourceLabel: 'A direct test of CCO and the NO proposal',
  },
  {
    key: 'neurons', label: 'Intact neurons', title: 'Keep the whole cell',
    text: 'Wong-Riley et al. (2005) exposed cultured rat neurons to metabolic toxins, then tested light under several conditions.',
    question: 'If mitochondrial metabolism contributes to the effect, would you expect enzyme activity and ATP content to change together in some conditions?',
    resultTitle: 'Some toxin-related changes were partly reversed.',
    result: 'Effects on enzyme activity, ATP content, and survival depended on the toxin and concentration. ATP content was restored at the lowest tested cyanide concentration, but not at higher concentrations.',
    interpretation: 'This supports a mitochondrial contribution in this cell system. It does not isolate the molecule that absorbed the light or a single causal step.',
    caption: 'Measured in intact cultured neurons: enzyme activity, ATP content, and survival. The entire cell can influence these outcomes.',
    source: 'source-2', sourceLabel: 'Wong-Riley et al. (2005)',
  },
  {
    key: 'enzyme', label: 'Isolated CCO', title: 'Isolate the proposed target',
    text: 'Quirk & Whelan (2021) measured oxygen consumption by isolated bovine CCO under 670 or 830 nm light, including assays with a nitric-oxide donor.',
    question: 'If light directly stimulates CCO or relieves NO inhibition here, what should happen to oxygen consumption?',
    resultTitle: 'The predicted increase was not detected.',
    result: 'Light did not significantly change oxygen-consumption kinetics. The NO donor inhibited the enzyme, and irradiation did not relieve that inhibition.',
    interpretation: 'This challenges those direct explanations under these assay conditions. An isolated enzyme at 22°C cannot represent every process in an intact cell.',
    caption: 'Only the enzyme reaction was assayed. Faded components provide anatomical context; they were not part of an ATP-producing membrane in this experiment.',
    source: 'source-3', sourceLabel: 'Quirk & Whelan (2021)',
  },
  {
    key: 'deficient', label: 'CCO absent', title: 'Test whether the target is necessary',
    text: 'Lima et al. (2019) studied mouse and human cell models lacking assembled CCO, then tested 660 nm light.',
    question: 'If assembled CCO is required for every proliferation response to this light, could a response remain when it is absent?',
    resultTitle: 'A proliferation response remained.',
    result: 'Under several tested conditions, light enhanced proliferation in both control cells and cells lacking assembled CCO.',
    interpretation: 'Assembled CCO was not required for this effect in these cell models. This does not identify the alternative pathway or establish an ATP-production mechanism.',
    caption: 'The outcome was cell proliferation. Other possible cellular routes remain unspecified; the diagram does not infer ATP production from that result.',
    source: 'source-7', sourceLabel: 'Lima et al. (2019)',
  },
];

let instance = 0;

export function mountMechanismLab(root) {
  const document = root.ownerDocument;
  const view = document.defaultView;
  const id = `mechanism-${++instance}`;
  let page = 0;
  let observer;
  let destroyed = false;
  const revealed = new Set();
  root.classList.add('mechanism-guide');
  root.innerHTML = `<div class="me-steps" role="group" aria-label="Mechanism and experimental settings">${PAGES.map((item, i) => `<button type="button" data-me-page="${i}" aria-pressed="${i === 0}"><span>${i + 1}</span>${item.label}</button>`).join('')}</div>
    <div class="me-layout"><figure class="me-figure"><div class="me-diagram"></div><div class="me-legend"><span><i aria-hidden="true"></i>Respiratory relationship</span><span><i class="me-dashed" aria-hidden="true"></i>Proposed light interaction</span></div><figcaption class="me-caption"></figcaption></figure>
    <div class="me-story"><p class="me-count"></p><h3 class="me-title"></h3><p class="me-text"></p><div class="me-prediction"><strong class="me-prompt-label"></strong><p class="me-question"></p></div><button type="button" class="me-reveal" aria-expanded="false" aria-controls="${id}-result">Show the reported result</button><div id="${id}-result" class="me-result" hidden></div><p class="me-citation"></p></div></div>
    <div class="me-navigation"><button type="button" data-me-back>Previous</button><button type="button" data-me-next>Next: light hypothesis</button></div>`;
  const $ = selector => root.querySelector(selector);

  function draw() {
    if (destroyed) return;
    const key = PAGES[page].key;
    const width = Math.max(280, Math.round($('.me-diagram').getBoundingClientRect().width || 580));
    const cco = width * .26;
    const synthase = width * .75;
    const isolated = key === 'enzyme';
    const absent = key === 'deficient';
    const light = key !== 'respiration';
    const backgroundOpacity = isolated || absent ? '.19' : '1';
    const pumpOpacity = isolated || absent ? '0' : '1';
    const protonXs = [.10, .22, .39, .51, .67, .83, .93];
    // Labels retain their pixel size at narrow widths; geometry follows width.
    $('.me-diagram').innerHTML = `<svg viewBox="0 0 ${width} 415" width="${width}" height="415" role="img" aria-labelledby="${id}-diagram-title ${id}-diagram-desc">
      <title id="${id}-diagram-title">CCO, the proton gradient, and ATP synthase</title><desc id="${id}-diagram-desc">${PAGES[page].caption} CCO is on the left. ATP synthase is a separate protein on the right. Proton pumping goes from the matrix toward the intermembrane space; return through ATP synthase goes toward the matrix. ${light ? 'A dashed light interaction marks a proposed step, not an established treatment response.' : ''}</desc>
      <defs><marker id="${id}-blue" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M1 1 L6 3.5 L1 6" fill="none" stroke="#3974c4" stroke-width="1.5"/></marker><marker id="${id}-teal" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M1 1 L6 3.5 L1 6" fill="none" stroke="#278575" stroke-width="1.5"/></marker><marker id="${id}-red" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M1 1 L6 3.5 L1 6" fill="none" stroke="#ca5548" stroke-width="1.5"/></marker></defs>
      <g opacity="${backgroundOpacity}"><rect x="7" y="10" width="${width - 14}" height="175" rx="7" fill="#f0f7f6"/><text x="18" y="36" class="me-compartment">Intermembrane space</text>
      ${protonXs.map((x, i) => `<circle cx="${width * x}" cy="${65 + (i % 2) * 12}" r="4" fill="#278575"/>`).join('')}<text x="${width - 20}" y="106" text-anchor="end" class="me-proton">H⁺</text>
      <rect x="7" y="185" width="${width - 14}" height="62" fill="#e8edf3"/><line x1="7" y1="185" x2="${width - 7}" y2="185" stroke="#bac6d4" stroke-width="2"/><line x1="7" y1="247" x2="${width - 7}" y2="247" stroke="#bac6d4" stroke-width="2"/><text x="${width * .52}" y="208" text-anchor="middle" class="me-membrane-label"><tspan x="${width * .52}">Inner</tspan><tspan x="${width * .52}" dy="19">membrane</tspan></text><text x="18" y="399" class="me-compartment">Matrix</text></g>
      ${isolated ? `<rect x="${cco - 57}" y="158" width="114" height="214" rx="12" fill="#f3f6fb" stroke="#3974c4" stroke-dasharray="4 4"/><text x="${cco + 65}" y="164" class="me-assay-label">Enzyme assay</text>` : ''}
      <g opacity="${absent ? '.35' : '1'}"><rect x="${cco - 30}" y="178" width="60" height="76" rx="17" fill="#e4eefb" stroke="#3974c4" stroke-width="2"/><circle cx="${cco + 10}" cy="202" r="5" fill="#b78327"/><circle cx="${cco + 10}" cy="220" r="5" fill="#b78327"/><text x="${cco}" y="292" text-anchor="middle" class="me-protein-label">CCO</text><text x="${cco}" y="312" text-anchor="middle">Complex IV</text><text x="${cco}" y="353" text-anchor="middle">O₂ → H₂O</text></g>
      <g opacity="${pumpOpacity}"><path d="M${cco - 12} 273 V133" stroke="#3974c4" stroke-width="2.5" fill="none" marker-end="url(#${id}-blue)"/><text x="${cco + 4}" y="143" class="me-proton">H⁺</text><path d="M16 211 H${cco - 35}" fill="none" stroke="#3974c4" stroke-width="2" marker-end="url(#${id}-blue)"/><text x="17" y="176" class="me-electron">e⁻</text></g>
      <g opacity="${backgroundOpacity}"><rect x="${synthase - 22}" y="178" width="44" height="76" rx="12" fill="#fcf3df" stroke="#b78327" stroke-width="2"/><path d="M${synthase} 247 V270" stroke="#b78327" stroke-width="9"/><ellipse cx="${synthase}" cy="279" rx="34" ry="22" fill="#fcf3df" stroke="#b78327" stroke-width="2"/><path d="M${synthase + 5} 131 V245 Q${synthase + 5} 266 ${synthase + 50} 266" fill="none" stroke="#278575" stroke-width="2.5" marker-end="url(#${id}-teal)"/><text x="${synthase - 25}" y="143" class="me-proton">H⁺</text><text x="${synthase}" y="325" text-anchor="middle" class="me-protein-label">ATP synthase</text><text x="${synthase}" y="353" text-anchor="middle">ADP + Pᵢ → ATP</text></g>
      ${absent ? `<path d="M${cco - 36} 173 L${cco + 36} 260 M${cco + 36} 173 L${cco - 36} 260" stroke="#ca5548" stroke-width="3"/><text x="${cco}" y="377" text-anchor="middle" fill="#95443b">Not assembled</text>` : ''}
      ${light ? `<text x="17" y="101" class="me-light-label">Light</text><path d="M18 119 Q26 106 34 119 T50 119 T66 119" fill="none" stroke="#ca5548" stroke-width="2.5"/><path d="M70 119 Q${cco - 20} 122 ${absent ? `${width * .57} 132` : `${cco - 20} 178`}" fill="none" stroke="#ca5548" stroke-width="2" stroke-dasharray="5 5" marker-end="url(#${id}-red)"/><text x="${absent ? width * .62 : cco + 38}" y="${absent ? 141 : 177}" class="me-unknown">?</text>` : ''}
      </svg>`;
  }

  function updateResult() {
    const item = PAGES[page];
    const open = revealed.has(page);
    $('.me-reveal').hidden = !item.result && !item.answer;
    $('.me-reveal').setAttribute('aria-expanded', String(open));
    $('.me-reveal').textContent = item.answer ? (open ? 'Hide the explanation' : 'Compare the measurements') : (open ? 'Hide the reported result' : 'Show the reported result');
    const result = $(`#${id}-result`);
    result.hidden = !open;
    result.innerHTML = item.answer ? `<p>${item.answer}</p>` : item.result ? `<h4>${item.resultTitle}</h4><p>${item.result}</p><p class="me-scope">${item.interpretation}</p>` : '';
  }

  function render() {
    const item = PAGES[page];
    root.dataset.meSetting = item.key;
    root.querySelectorAll('[data-me-page]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.mePage) === page)));
    $('.me-count').textContent = `${page + 1} of ${PAGES.length}`;
    $('.me-title').textContent = item.title;
    $('.me-text').textContent = item.text;
    $('.me-prompt-label').textContent = page === 0 ? 'Follow the connection' : 'Consider before revealing';
    $('.me-question').textContent = item.question;
    $('.me-caption').textContent = item.caption;
    $('.me-citation').innerHTML = `<a href="#${item.source}">${item.sourceLabel} — source and scope</a>`;
    $('[data-me-back]').disabled = page === 0;
    $('[data-me-next]').disabled = page === PAGES.length - 1;
    $('[data-me-next]').textContent = page === PAGES.length - 1 ? 'End of comparison' : `Next: ${PAGES[page + 1].label.toLowerCase()}`;
    updateResult();
    draw();
  }

  function click(event) {
    const choice = event.target.closest('[data-me-page]');
    if (choice) { page = Number(choice.dataset.mePage); render(); return; }
    if (event.target.closest('[data-me-back]') && page > 0) { page--; render(); return; }
    if (event.target.closest('[data-me-next]') && page < PAGES.length - 1) { page++; render(); return; }
    if (event.target.closest('.me-reveal')) {
      if (revealed.has(page)) revealed.delete(page); else revealed.add(page);
      updateResult();
    }
  }
  root.addEventListener('click', click);
  if (view?.ResizeObserver) {
    let previous = 0;
    observer = new view.ResizeObserver(entries => {
      const width = Math.round(entries[0].contentRect.width);
      if (width && width !== previous) { previous = width; draw(); }
    });
    observer.observe($('.me-diagram'));
  }
  render();
  return {
    setPaused() {},
    destroy() { destroyed = true; observer?.disconnect(); root.removeEventListener('click', click); root.replaceChildren(); root.classList.remove('mechanism-guide'); delete root.dataset.meSetting; },
  };
}
