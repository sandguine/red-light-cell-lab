import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  energyRates,
  stepEnergy,
  mitochondriaRates,
  stepMitochondria,
  ENERGY_PRESETS,
  MITO_PRESETS,
  MITO_INITIAL_STATE,
} from '../dist/labs/mitochondria.mjs';
import { tracePhotons } from '../dist/labs/light.mjs';
import { calculateExposure } from '../dist/labs/exposure.mjs';
import { compareMeans, validateStudyData } from '../dist/labs/studies.mjs';

const evidence = JSON.parse(await readFile(new URL('../dist/data/evidence.json', import.meta.url), 'utf8'));

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`);
}

function settleMembrane(params) {
  let state = { ...MITO_INITIAL_STATE };
  for (let step = 0; step < 1600; step += 1) state = stepMitochondria(state, params, 0.05);
  return { state, rates: mitochondriaRates(state, params) };
}

test('Equal ATP pools can have different turnover: the higher preset has 3.2 times the flux', () => {
  const lowState = stepEnergy({ atp: 0.5, time: 0 }, ENERGY_PRESETS.low, 40);
  const highState = stepEnergy({ atp: 0.5, time: 0 }, ENERGY_PRESETS.high, 40);
  near(lowState.atp, 0.5);
  near(highState.atp, lowState.atp);
  const low = energyRates(lowState, ENERGY_PRESETS.low);
  const high = energyRates(highState, ENERGY_PRESETS.high);
  near(low.production, low.use);
  near(high.production, high.use);
  near(high.production / low.production, 3.2);
  near(high.use / low.use, 3.2);
});

test('The ATP pool stays bounded and depletes with continuing use and no production', () => {
  for (const atp of [0, 0.25, 0.5, 0.75, 1]) {
    for (const production of [0, 0.2, 1]) {
      for (const demand of [0, 0.2, 1]) {
        for (const dt of [0, 0.05, 1, 50]) {
          const state = stepEnergy({ atp, time: 0 }, { production, demand }, dt);
          assert.ok(Number.isFinite(state.atp) && state.atp >= 0 && state.atp <= 1);
          near(state.atp + energyRates(state, { production, demand }).adp, 1);
        }
      }
    }
  }
  const depleted = stepEnergy({ atp: 0.8, time: 0 }, { production: 0, demand: 0.5 }, 40);
  assert.ok(depleted.atp < 1e-8);
  const stopped = stepEnergy({ atp: 0.37, time: 0 }, { production: 0, demand: 0 }, 40);
  near(stopped.atp, 0.37);
});

test('More proton leak lowers equilibrium ATP and gradient while relieving pumping backpressure', () => {
  const baseline = settleMembrane(MITO_PRESETS.baseline);
  const increasedLeak = settleMembrane(MITO_PRESETS.leak);
  assert.equal(MITO_PRESETS.leak.drive, MITO_PRESETS.baseline.drive);
  assert.equal(MITO_PRESETS.leak.demand, MITO_PRESETS.baseline.demand);
  assert.ok(increasedLeak.state.gradient < baseline.state.gradient);
  assert.ok(increasedLeak.state.atp < baseline.state.atp);
  assert.ok(increasedLeak.rates.production < baseline.rates.production);
  assert.ok(increasedLeak.rates.pump > baseline.rates.pump);
  for (const { state, rates } of [baseline, increasedLeak]) {
    assert.ok(state.atp >= 0 && state.atp <= 1 && state.gradient >= 0 && state.gradient <= 1);
    near(rates.atpBalance, 0, 1e-8);
    near(rates.gradientBalance, 0, 1e-8);
  }
});

test('Photon outcomes account for every packet, with finite paths inside the slab', () => {
  for (const absorption of [0, 0.6, 3]) {
    for (const scattering of [0, 1.2, 6]) {
      const result = tracePhotons({ absorption, scattering, count: 240 });
      assert.equal(Object.values(result.counts).reduce((sum, count) => sum + count, 0), result.count);
      assert.equal(result.photons.length, result.count);
      assert.equal(result.counts.unresolved, 0);
      for (const packet of result.photons) {
        assert.ok(Number.isFinite(packet.travelled) && packet.travelled >= 0);
        for (const [x, y] of packet.path) {
          assert.ok(Number.isFinite(x) && Number.isFinite(y));
          assert.ok(x >= 0 && x <= 1 && y >= -result.halfHeight && y <= result.halfHeight);
        }
      }
    }
  }
});

test('A repeated photon seed reproduces the same comparison sample', () => {
  const settings = { absorption: 0.6, scattering: 1.2, count: 240, seed: 3719 };
  const first = tracePhotons(settings);
  assert.deepEqual(tracePhotons(settings), first);
  assert.notDeepEqual(tracePhotons({ ...settings, seed: settings.seed + 173 }).photons, first.photons);
});

test('Scattering alone never absorbs energy, and a clear slab transmits every packet', () => {
  const scatteringOnly = tracePhotons({ absorption: 0, scattering: 6 });
  assert.equal(scatteringOnly.counts.absorbed, 0);
  const clear = tracePhotons({ absorption: 0, scattering: 0 });
  assert.equal(clear.counts.transmitted, clear.count);
  assert.equal(clear.counts.absorbed + clear.counts.backscattered + clear.counts.sideEscape + clear.counts.unresolved, 0);
});

test('Both continuous-light comparison presets deliver exactly 6 J/cm²', () => {
  const longer = calculateExposure({ irradiance: 20, seconds: 300, mode: 'continuous' });
  const shorter = calculateExposure({ irradiance: 50, seconds: 120, mode: 'continuous' });
  assert.equal(longer.exposure, 6);
  assert.equal(shorter.exposure, 6);
  assert.equal(longer.averageIrradiance, 20);
  assert.equal(shorter.averageIrradiance, 50);
});

test('10 Hz and 40 Hz deliver the same 3 J/cm² at fixed peak, duty cycle and duration', () => {
  const settings = { irradiance: 50, seconds: 120, mode: 'pulsed', dutyCycle: 50 };
  const slower = calculateExposure({ ...settings, frequency: 10 });
  const faster = calculateExposure({ ...settings, frequency: 40 });
  for (const result of [slower, faster]) {
    assert.equal(result.exposure, 3);
    assert.equal(result.averageIrradiance, 25);
    assert.equal(result.onTime, 60);
  }
  near(slower.pulseWidth / faster.pulseWidth, 4);
});

test('The study charts retain the transcribed means, SDs and group sizes within their documented axes', () => {
  const atp = validateStudyData(evidence, 'atp');
  const groups = ['Sham', '5 min', '3 h', '6 h', '24 h'];
  const expected = {
    soleus: [27.48, 36.62, 57.92, 85.8, 45.54],
    gastrocnemius: [18.71, 23.3, 87.67, 142.3, 39.72],
  };
  for (const series of atp.series) {
    assert.deepEqual(series.values.map(point => point.group), groups);
    assert.deepEqual(series.values.map(point => point.value), expected[series.id]);
    assert.deepEqual(series.values.map(point => point.n), [5, 5, 5, 5, 5]);
    // The source's undefined ± quantity must not silently become an SD or SE.
    assert.ok(series.values.every(point => point.sd === undefined && point.se === undefined));
  }
  const collagen = validateStudyData(evidence, 'collagen');
  assert.deepEqual(collagen.values.map(({ group, value, sd, n }) => ({ group, value, sd, n })), [
    { group: 'Red light (RLT)', value: 5.75, sd: 4.54, n: 57 },
    { group: 'Broad spectrum (ELT)', value: 6.4, sd: 5.17, n: 48 },
    { group: 'Untreated control', value: -0.26, sd: 5.09, n: 23 },
  ]);
});

test('Mean comparisons preserve direction and units, and do not divide by a zero reference', () => {
  const collagen = validateStudyData(evidence, 'collagen');
  const [rlt, elt, control] = collagen.values;
  near(compareMeans(rlt, control).difference, 6.01);
  near(compareMeans(elt, control).difference, 6.66);
  near(compareMeans(rlt, elt).difference, -0.65);
  const soleus = validateStudyData(evidence, 'atp').series.find(series => series.id === 'soleus');
  const sixHourVsSham = compareMeans(soleus.values[3], soleus.values[0]);
  near(sixHourVsSham.difference, 58.32);
  near(sixHourVsSham.ratio, 85.8 / 27.48);
  assert.equal(compareMeans({ value: 5 }, { value: 0 }).ratio, null);
});
