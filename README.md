# Red light therapy: mitochondria and ATP

An interactive educational module about ATP supply and use, mitochondrial proton gradients, light transport, and the evidence behind proposed effects of red light therapy. The continuous reading sequence is inspired by [Seeing Theory](https://seeing-theory.brown.edu/): make a prediction, change a meaningful variable, and examine connected changes in a diagram and graph.

[Open the live lesson](https://red-light-cell-lab-8m4q.sandy815324.chatgpt.site) — private access. Public GitHub publication is pending; the intended repository is `sandguine/red-light-cell-lab`.

## Run locally

No package installation, bundler, or build step is required. Serve the `dist/` directory with a static HTTP server:

```sh
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. Use HTTP rather than a `file:` URL because the application loads native ES modules and fetches its study dataset.

The page uses HTML, CSS, SVG, and JavaScript. It has no application backend, analytics, account system, or collection of personal health data. The hosted Site's access control is separate from the educational application.

## Curriculum

The six sections form one continuous page, with chapter links for navigation. Descriptive headings, visible explanations, and nearby experiments replace the previous tabbed overview.

| Section | Learner's action | Relationship made visible |
| --- | --- | --- |
| **1. ATP supply and use** | Change production capacity and demand; compare lower and higher turnover. | ATP amount depends on production minus use. A similar pool can support different rates of turnover. |
| **2. ATP production across a membrane** | Change electron-transport drive, proton leak, and cellular demand. | Proton pumping, the gradient, ATP formation, and ATP use change together over model time. |
| **3. Light absorption and scattering** | Change absorption and scattering independently; repeat the same seeded sample or draw a new one. | Absorption ends a packet's path; scattering changes its direction. Returned, transmitted, absorbed, and escaped packets account for the sample. |
| **4. Testing a cellular mechanism** | Compare intact neurons, isolated CCO, and cells without assembled CCO; predict before revealing reported results. Then inspect the mouse ATP experiment. | Different experimental settings test different parts of a proposed explanation. ATP content does not identify ATP-production rate. |
| **5. Irradiance, time, and radiant exposure** | Compare equal-energy examples and alter pulse frequency, duty cycle, and duration. | Incident energy is the area under irradiance over time. Equal energy does not make every exposure pattern or biological outcome equivalent. |
| **6. From a measured change to a clinical claim** | Compare treatment and control means; show and hide standard deviations; consider a new claim. | Average changes, participant variation, study design, and applicability answer different questions. |

The global motion control pauses or resumes the dynamic models. The page respects a reduced-motion preference, and the ATP models provide explicit stepping. Sources and model assumptions remain available in expandable disclosures. Study controls, chart marks, and exact-value tables are keyboard accessible.

## Files and module interfaces

| File | Purpose |
| --- | --- |
| `dist/index.html` | Reading sequence, lesson explanations, source notes, and mount points. |
| `dist/styles.css` | Shared typography, navigation, continuous-page layout, and mechanism comparison styles. |
| `dist/app.js` | Module mounting, global motion state, mechanism experiments, chapter navigation, and source disclosures. |
| `dist/labs/mitochondria.mjs` and `.css` | ATP-pool and mitochondrial membrane models, diagrams, controls, and live histories. |
| `dist/labs/light.mjs` and `.css` | Seeded photon-packet transport model and fate counts. |
| `dist/labs/exposure.mjs` and `.css` | Exact exposure arithmetic, accumulated energy, and pulse waveform. |
| `dist/labs/studies.mjs` and `.css` | Original interactive charts, descriptive comparisons, exact values, and provenance. |
| `dist/data/evidence.json` | Published study numbers, units, sample sizes, protocol notes, sources, and discovery trails. |
| `.openai/hosting.json` | Static Site configuration; the published directory is `dist/`. |

The mount functions are `mountEnergyLab`, `mountMitochondriaLab`, `mountLightLab`, `mountExposureLab`, and asynchronous `mountStudyLab`. Each takes a root element and options, and returns a handle with `setPaused(boolean)` and `destroy()`. Static visualizations need no animation to pause. Study mounts take `chartId: 'atp'` or `'collagen'`; an optional `data` object supplies the parsed dataset directly, otherwise `dataUrl` is fetched.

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

Focused model validation has been completed for pool and gradient bounds, the intended effects of parameter changes, seeded photon reproducibility and fate accounting, exposure-unit arithmetic, and exact study values and descriptive comparisons. Dataset validation guards the group order and fixed chart-axis assumptions rather than silently clipping incompatible data.

The integrated page was checked in the browser at desktop width and in 360 px and 820 px frames. Model controls, pause/step/reset, both muscle datasets, collagen comparisons and SD visibility, mechanism results, source disclosures, keyboard chart selection, and responsive navigation were exercised. No page-wide horizontal overflow was found at the checked sizes. The narrow-screen comparison selects use a full-width layout so their selected labels remain readable.

Run the ten reproducible model and dataset checks with:

```sh
node --test tests/models.test.mjs
```

They cover conservation and bounds, the pool-versus-turnover distinction, coupled leak behavior, photon limits and reproducibility, exposure arithmetic, and exact published observations. These checks validate the teaching implementation and transcription; they do not validate the teaching equations as a predictive biological model.
