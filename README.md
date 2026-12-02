# Red light therapy: mitochondria and ATP

An interactive educational module about ATP supply and use, mitochondrial proton gradients, light transport, and the evidence behind proposed effects of red light therapy. The continuous reading sequence is inspired by [Seeing Theory](https://seeing-theory.brown.edu/): make a prediction, change a meaningful variable, and examine the result in a persistent diagram or comparison. Guided stages introduce the processes before exposing the full controls.

[Public GitHub repository](https://github.com/sandguine/red-light-cell-lab) · [Hosted lesson](https://red-light-cell-lab-8m4q.sandy815324.chatgpt.site) — the Site remains owner-private.

The preceding version is preserved at commit [`fd9bd3d4c4bbddf7a342cd01ccc5194859b59ae6`](https://github.com/sandguine/red-light-cell-lab/commit/fd9bd3d4c4bbddf7a342cd01ccc5194859b59ae6).

## Run locally

No package installation, bundler, or build step is required. Serve the `dist/` directory with a static HTTP server:

```sh
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. Use HTTP rather than a `file:` URL because the application loads native ES modules and fetches its study dataset.

The page uses HTML, CSS, SVG, and JavaScript. It has no application backend, analytics, account system, or collection of personal health data. The hosted Site's access control is separate from the educational application.

## Curriculum

The six sections form one continuous page, with chapter links for navigation. Each guided sequence keeps its diagram in place and introduces a limited comparison at each stage. Predictions are optional, and stages can be revisited.

| Section | Learner's action | Relationship made visible |
| --- | --- | --- |
| **1. ATP supply and use** | Run two experiments: increase formation and use together, then increase use capacity alone from the same 50/50 reference. | Both flows can become 3.2× faster while ATP stays at 50. Increasing use alone lowers the ATP amount. Before/current rate bars distinguish flow from amount. |
| **2. ATP production across a membrane** | Follow five stages: compartments, pumping, ATP synthase, demand, and leak. Predict and run each comparison before opening the full model. | Proton pumping builds a gradient; return through ATP synthase supports ATP formation. Demand and leak change the coupled flows in different ways. |
| **3. Light absorption and scattering** | Follow three stages: a clear slab, absorption alone, and scattering alone. Reuse the same seeded sample for each comparison. | Absorption deposits energy; scattering changes direction. Packet fates account for the complete sample, including side escape and any unresolved paths. |
| **4. Testing a cellular mechanism** | Locate CCO and ATP synthase, add the proposed light interaction, then compare intact neurons, isolated CCO, and cells without assembled CCO. Reveal the reported results and inspect the mouse ATP experiment. | Solid respiratory relationships and dashed hypotheses remain distinct. Different experiments test different causal claims; ATP content does not identify ATP-production rate. |
| **5. Irradiance, time, and radiant exposure** | Follow three stages: compare time and intensity, change pulse frequency at fixed duty cycle, then change duty cycle. | Equal-area continuous exposures can use different settings. Frequency can change pulse timing without changing energy; duty cycle changes total on-time. |
| **6. From a measured change to a clinical claim** | Compare treatment and control means; show and hide standard deviations; consider a new claim. | Average changes, participant variation, study design, and applicability answer different questions. |

Optional disclosures expose the full mitochondrial, light, and exposure controls. Opening the mitochondrial explorer resets to its full reference model; closing the light or exposure explorer restores the guided experiment. The ATP introduction stays focused on its two comparisons; the earlier full ATP laboratory remains available as an exported mount function.

The global motion control pauses or resumes dynamic models. The page respects reduced motion, and the ATP and membrane models provide explicit stepping. Sources and assumptions remain available in disclosures. Study controls, chart marks, and exact-value tables support keyboard access. These are implementation choices, not evidence that the lesson improves learning.

## Files and module interfaces

| File | Purpose |
| --- | --- |
| `dist/index.html` | Reading sequence, lesson explanations, source notes, and mount points. |
| `dist/styles.css` | Shared typography, navigation, and continuous-page layout. |
| `dist/app.js` | Module mounting, global motion state, chapter navigation, and source disclosures. |
| `dist/labs/atp-intro.mjs` and `.css` | Two guided ATP comparisons using the pure pool model, a persistent cycle, and before/current flow bars. |
| `dist/labs/mitochondria.mjs` and `.css` | Pure ATP and membrane models, five-stage membrane guide, optional full explorer and histories, and the retained full ATP laboratory. |
| `dist/labs/light.mjs` and `.css` | Three-stage light guide, seeded packet transport, fate counts, and optional combined controls. |
| `dist/labs/exposure.mjs` and `.css` | Three-stage exposure guide, exact physical arithmetic, area comparison, pulse waveform, and optional full controls. |
| `dist/labs/mechanism.mjs` and `.css` | Five-view qualitative mechanism map with source-linked experimental results; no simulated treatment response. |
| `dist/labs/studies.mjs` and `.css` | Original interactive charts, descriptive comparisons, exact values, and provenance. |
| `dist/data/evidence.json` | Published study numbers, units, sample sizes, protocol notes, sources, and discovery trails. |
| `.openai/hosting.json` | Static Site configuration; the published directory is `dist/`. |

The current application mounts `mountATPIntroduction`, `mountMitochondriaLab`, `mountLightLab`, `mountExposureLab`, `mountMechanismLab`, and asynchronous `mountStudyLab`. Each takes a root element and returns a handle with `setPaused(boolean)` and `destroy()`; applicable mounts also accept options. Static visualizations need no animation to pause. `mountEnergyLab` remains exported from `mitochondria.mjs` but is not mounted by the current application.

Study mounts take `chartId: 'atp'` or `'collagen'`; an optional `data` object supplies the parsed dataset directly, otherwise `dataUrl` is fetched.

The mathematical parts can be imported without a DOM:

| Module | Pure exports |
| --- | --- |
| `mitochondria.mjs` | `energyRates(state, params)`, `stepEnergy(state, params, dt)`, `mitochondriaRates(state, params)`, `stepMitochondria(state, params, dt)`; initial states and presets. |
| `light.mjs` | `tracePhotons({ absorption, scattering, count, seed })`. |
| `exposure.mjs` | `calculateExposure({ irradiance, seconds, mode, dutyCycle, frequency })`, `pulseWaveform(...)`. |
| `studies.mjs` | `compareMeans(first, reference)`, `validateStudyData(data, chartId)`. |

## What the numbers mean

The lesson deliberately distinguishes three kinds of numerical output.

### Normalized teaching models

The ATP and membrane models implement explicit coupled relationships. They are original illustrative models, not fitted biochemical kinetics or predictions of a response to light.

For the ATP pool, `A` is the ATP fraction of a fixed ATP + ADP pool:

```text
production = production_capacity × (1 − A)
use = demand × A
dA/dt = production − use
```

The exact update preserves the pool bounds. With positive combined production and demand, its equilibrium is `A = production_capacity / (production_capacity + demand)`. This allows the same pool fraction to coexist with different turnover rates.

The membrane model couples a normalized proton-motive gradient `G` to the ATP fraction `A`:

```text
pump = 1.15 × electron_drive × (1 − G)
synthase = 1.05 × G × (1 − A)
leak = 0.65 × leak_setting × G
ATP production = 0.8 × synthase
ATP use = 0.65 × demand × A
dG/dt = pump − synthase − leak
dA/dt = ATP production − ATP use
```

The constants make the teaching dynamics readable. The factor `0.8` is an arbitrary scale conversion, not a proton-to-ATP stoichiometric ratio. A drawn proton does not represent one ATP molecule. Fuel, oxygen, phosphate, membrane area, and other transport are assumed available or constant; several proteins are combined into a simplified pump. The diagram preserves compartment direction: pumping goes from matrix to intermembrane space, while proton return through ATP synthase goes toward the matrix. The underlying biological account is linked to [Alberts et al., *Molecular Biology of the Cell*](https://www.ncbi.nlm.nih.gov/books/NBK26894/).

The guided pumping stage isolates `dG/dt = 1.15 × electron_drive × (1 − G)`: both proton-return routes are closed and ATP is held fixed. Later stages use the coupled equations above with the processes explicitly disabled by that experiment set to zero. Each stage states its starting conditions; these controlled comparisons are not one continuous cell history.

The light model uses equal-energy packets in a flat, uniform, two-dimensional slab. Lengths and absorption/scattering rates are normalized. Scattering is isotropic; boundary reflection, tissue layers, and wavelength-dependent optical properties are omitted. It therefore supplies no penetration depth in centimeters or wavelength-specific treatment prediction. Its conceptual background is the [MCML photon-transport methods paper](https://pubmed.ncbi.nlm.nih.gov/7587160/); this teaching model is not an implementation or validation of MCML.

### Physical arithmetic

The exposure calculator uses physical units:

```text
radiant exposure (J/cm²) = irradiance (mW/cm²) × on-time (s) / 1000
```

For whole cycles of ideal rectangular pulses, average irradiance is peak irradiance multiplied by the duty fraction. The pure function also accounts for a final partial pulse cycle. Assumptions include constant output during each pulse and uniform illumination. The result is incident energy per area at the surface; it does not calculate mitochondrial absorbed energy, temperature, safety, or efficacy. The lesson links [Lanzafame et al. (2007)](https://pubmed.ncbi.nlm.nih.gov/17659591/) when discussing why equal incident energy need not imply the same biological response.

### Published observations

Study charts use the values in `dist/data/evidence.json`. They do not generate outcomes from the teaching models. Mean differences and ratios are descriptive arithmetic, not additional significance tests.

| Chart | Primary source and data location | Interpretation limits |
| --- | --- | --- |
| ATP content in mouse muscle | [Ferraresi et al. (2015)](https://doi.org/10.1007/s10103-015-1723-8), Results text and Figure 4a–b. | Five mice per independent group. Sham is a separate control assessed after five minutes. The assay measured ATP content, not production rate. Means are shown without error bars because the inspected manuscript does not define its reported ± quantity as SD or SEM. The fixed axis is 0–180 nmol ATP/mg protein. |
| Change in ultrasound collagen intensity score | [Wunsch & Matuschka (2014)](https://doi.org/10.1089/pho.2013.3616), Table 3. | Score points are not percentages. Whiskers show ±1 SD, not confidence intervals. Only active arms were randomized; untreated controls were recruited separately, mainly from manufacturer employees. The industry-funded study used gas-discharge lamps. The fixed axis is −6 to +14 score points. |

The chart numbers were manually transcribed from reported numerical results, without curve digitization or interpolation. Charts are original visualizations; no publisher or Reddit figure artwork is copied. Each includes exact values, group sizes, source locations, and downloadable data. Reddit discussions and any commercial intermediary are retained as discovery trails; the primary papers provide the evidence. These two examples are not a systematic review or a personal treatment recommendation.

Mechanism comparisons likewise retain their experimental scope. [Wong-Riley et al. (2005)](https://pubmed.ncbi.nlm.nih.gov/15557336/) examines cultured neurons; [Quirk & Whelan (2021)](https://doi.org/10.1089/photob.2020.4978) tests isolated CCO; [Lima et al. (2019)](https://doi.org/10.1016/j.jphotobiol.2019.03.015) tests cells without assembled CCO. Their reported outcomes are shown as evidence about particular hypotheses, without inventing a universal light-to-ATP response. The page contains the full source list and a disclosure explaining why the popular wavelength-to-condition infographic is not used as validated evidence.

## Reproducibility

Model equations and simplifications are documented in the source and in each lesson. ATP updates are deterministic for a given state, parameter set, and time step. Photon packets use a documented seed; unchanged settings and seed reproduce the same paths and counts. The default sample uses 240 packets and seed `3719`. A new-sample control changes the seed so sampling variation can be inspected independently of parameter changes.

For example, from the repository root:

```sh
node --input-type=module <<'NODE'
import { calculateExposure } from './dist/labs/exposure.mjs';
import { tracePhotons } from './dist/labs/light.mjs';

console.log(calculateExposure({ irradiance: 20, seconds: 300 }).exposure); // 6 J/cm²
console.log(calculateExposure({ irradiance: 50, seconds: 120 }).exposure); // 6 J/cm²
console.log(tracePhotons({ absorption: 0.6, scattering: 1.2, count: 240, seed: 3719 }).counts);
NODE
```

The photon output accounts for every packet, including an explicit unresolved category if the computational step limit is reached. This avoids silently discarding or reclassifying packets.

## Verification status

All 10 model and dataset tests pass. They check pool and gradient bounds, parameter effects, seeded photon reproducibility and fate accounting, exposure arithmetic, and exact study values and descriptive comparisons. Dataset validation guards group order and fixed chart-axis assumptions rather than silently clipping incompatible data.

Integrated browser QA exercised the guided ATP experiments, all five membrane stages, light absorption/scattering, continuous and pulsed exposure comparisons, mechanism result disclosures, study comparisons, keyboard chart selection, global pause, and return from optional exploration. The page was inspected at desktop width and in 345 px and 820 px frames; no page-wide horizontal overflow was found at these checked sizes. Two narrow-screen molecular-diagram labels were repositioned after review. No learner-effectiveness evaluation has been conducted.

Run the ten reproducible model and dataset checks with:

```sh
node --test tests/models.test.mjs
```

They cover conservation and bounds, the pool-versus-turnover distinction, coupled leak behavior, photon limits and reproducibility, exposure arithmetic, and exact published observations. These checks validate the teaching implementation and transcription; they do not validate the teaching equations as a predictive biological model.
