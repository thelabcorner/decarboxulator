import { describe, expect, it } from 'vitest';
import { TOOLS } from '../src/lib/site';
import { AGENT_CALCULATORS, calculatorEntries } from '../src/lib/agent/catalog';
import {
  calculatorForPath, createDecarboxulatorAgent, installDecarboxulatorAgent,
  type AgentEnvironment, type LibraryRecords,
} from '../src/lib/agent/api';
import { validateInputs } from '../src/lib/agent/contract';
import { publishAgentWorkspace } from '../src/lib/agent/workspaceRegistry';
import { convert, calculateBatch, analyzeMassLoss, trackerSetup, trackerSnapshot, UNITS } from '../src/lib/decarb';
import { analyzeTotalThc } from '../src/lib/totalThc';
import { calculateEdibleFormula } from '../src/lib/edibleFormula';
import { computePressure } from '../src/lib/pressure';
import { scaleResolution, gaugeResolution } from '../src/lib/instrumentResolution';
import { TERPENES, saturationPressure, toKelvin } from '../src/lib/terpeneEquilibrium';
import { pressureTracker } from '../src/lib/pressureTracker';
import { compositionSummary, observedChange } from '../src/lib/mixedObservations';
import { summarizeFractions, nominalStack } from '../src/lib/micron';
import { calculateCartridgeFromInput, summarizeCartridgeStages } from '../src/lib/cartridge';
import type { SavedCalculation } from '../src/lib/history';
import type { TrackerSession } from '../src/lib/trackerSessions';

type Envelope = Awaited<ReturnType<ReturnType<typeof createDecarboxulatorAgent>['call']>>;

function fakeEnv(overrides: Partial<AgentEnvironment> = {}): AgentEnvironment {
  const library: LibraryRecords = { calculations: [], sessions: [] };
  return {
    pathname: () => '/',
    accessEnabled: () => true,
    readLibrary: async () => library,
    readMixedSessions: () => [],
    readStoredWorkspace: () => null,
    ...overrides,
  };
}

const agent = (env: AgentEnvironment = fakeEnv()) => createDecarboxulatorAgent(env);

function calculate(calculator: string, inputs: Record<string, unknown>, env?: AgentEnvironment): Promise<Envelope> {
  return agent(env).call('decarboxulator_calculate', { calculator, inputs });
}

function assertOk(result: Envelope): asserts result is Extract<Envelope, { status: 'ok' }> {
  if (result.status !== 'ok') throw new Error('Expected ok, got ' + JSON.stringify(result));
}

function data(result: Envelope): Record<string, any> {
  assertOk(result);
  return result.data as Record<string, any>;
}

function value(result: Envelope, id: string): number | null {
  const found = (data(result).results as { id: string; value: number | null }[]).find(r => r.id === id);
  if (!found) throw new Error('Missing result ' + id);
  return found.value;
}

function errorOf(result: Envelope) {
  if (result.status !== 'error') throw new Error('Expected error, got ' + JSON.stringify(result));
  return result.error;
}

describe('window.DecarboxulatorAgent global', () => {
  it('installs a frozen, enumerable, non-writable, non-configurable global exactly once', () => {
    const target: Record<string, unknown> = {};
    installDecarboxulatorAgent(target, fakeEnv());
    const first = target.DecarboxulatorAgent;
    installDecarboxulatorAgent(target, fakeEnv());
    expect(target.DecarboxulatorAgent).toBe(first);
    const descriptor = Object.getOwnPropertyDescriptor(target, 'DecarboxulatorAgent')!;
    expect(descriptor).toMatchObject({ enumerable: true, writable: false, configurable: false });
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.keys(target)).toContain('DecarboxulatorAgent');
  });

  it('exposes the stable surface with a versioned API', () => {
    const a = agent();
    expect(a.apiVersion).toBe('1.0.0');
    expect(a.name).toBe('DecarboxulatorAgent');
    expect(typeof a.status).toBe('function');
    expect(typeof a.help).toBe('function');
    expect(typeof a.list).toBe('function');
    expect(typeof a.describe).toBe('function');
    expect(typeof a.call).toBe('function');
    expect(Object.isFrozen(a)).toBe(true);
  });

  it('status and help are read-only and carry no user data', () => {
    const status = agent().status();
    expect(status).toMatchObject({ readOnly: true, access: 'enabled', calculators: { total: TOOLS.length } });
    const serialized = JSON.stringify(agent().help());
    expect(serialized).toContain('decarboxulator_calculate');
    expect(serialized).not.toMatch(/localStorage|IndexedDB|token|secret/i);
  });

  it('lists every tool and describes each with a schema', () => {
    const list = agent().list() as { tools: { name: string; readOnly: boolean }[] };
    expect(list.tools.map(t => t.name)).toEqual([
      'decarboxulator_list_calculators',
      'decarboxulator_describe_calculator',
      'decarboxulator_calculate',
      'decarboxulator_get_current_workspace',
      'decarboxulator_list_saved_records',
      'decarboxulator_get_saved_record',
    ]);
    expect(list.tools.every(t => t.readOnly)).toBe(true);
    const described = agent().describe('decarboxulator_calculate');
    expect(described.status).toBe('ok');
    expect(agent().describe('decarboxulator_write_everything').status).toBe('error');
  });
});

describe('catalog consistency', () => {
  it('has exactly one agent contract per canonical TOOLS id', () => {
    expect(Object.keys(AGENT_CALCULATORS).sort()).toEqual(TOOLS.map(t => t.id).sort());
    expect(calculatorEntries()).toHaveLength(TOOLS.length);
  });

  it('gives every calculator provenance, assumptions, limitations, and a passing example', async () => {
    for (const tool of TOOLS) {
      const spec = AGENT_CALCULATORS[tool.id];
      expect(spec.model, tool.id).toMatch(/src\/lib\//);
      expect(spec.references.length, tool.id).toBeGreaterThan(0);
      expect(spec.assumptions.length, tool.id).toBeGreaterThan(0);
      expect(spec.limitations.length, tool.id).toBeGreaterThan(0);
      expect(validateInputs(spec.fields, spec.example).ok, tool.id).toBe(true);
      const result = await calculate(tool.id, spec.example);
      expect(result.status, tool.id + ' ' + JSON.stringify(result)).toBe('ok');
    }
  });

  it('maps every route back to its calculator id', () => {
    for (const tool of TOOLS) {
      expect(calculatorForPath(tool.path)?.id).toBe(tool.id);
      expect(calculatorForPath('/basepath' + tool.path + '/')?.id).toBe(tool.id);
    }
    expect(calculatorForPath('/')).toBeNull();
  });

  it('describes each calculator with required and optional inputs', async () => {
    for (const tool of TOOLS) {
      const result = await agent().call('decarboxulator_describe_calculator', { calculator: tool.id });
      const described = data(result);
      expect(described.id).toBe(tool.id);
      expect(described.inputs.type).toBe('object');
      expect(Array.isArray(described.limitations)).toBe(true);
    }
  });

  it('keeps conversion direction and cannabinoid as explicit, required fields', async () => {
    const described = data(await agent().call('decarboxulator_describe_calculator', { calculator: 'conversion' }));
    expect(described.inputs.required).toEqual(expect.arrayContaining(['cannabinoid', 'unit', 'mass']));
  });
});

describe('input validation', () => {
  it('rejects unknown calculators with the allowed ids', async () => {
    const error = errorOf(await calculate('thca-magic', { mass: 1 }));
    expect(error.code).toBe('invalid_input');
    const unknown = errorOf(await agent().call('decarboxulator_describe_calculator', { calculator: '__proto__' }));
    expect(unknown.code).toBe('invalid_input');
  });

  it('names the missing field, not just the call', async () => {
    const error = errorOf(await calculate('conversion', { cannabinoid: 'THCa', unit: 'g' }));
    expect(error.issues).toEqual([expect.objectContaining({ field: 'mass', code: 'missing' })]);
  });

  it('requires cannabinoid explicitly rather than guessing THCa', async () => {
    const error = errorOf(await calculate('conversion', { unit: 'g', mass: 2 }));
    expect(error.issues?.map(i => i.field)).toContain('cannabinoid');
  });

  it('applies the UI parser rules to numbers and strings', async () => {
    expect((await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: '1e3' })).status).toBe('ok');
    expect((await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: 2 })).status).toBe('ok');
    const negative = errorOf(await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: -1 }));
    expect(negative.issues?.[0]).toMatchObject({ field: 'mass', code: 'invalid' });
    const text = errorOf(await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: '2 g' }));
    expect(text.issues?.[0].message).toBe('Enter a valid number');
    const nan = errorOf(await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: Number.NaN }));
    expect(nan.issues?.[0].field).toBe('mass');
  });

  it('enforces the same upper bound as the UI for percentages and assay units', async () => {
    const base = { assayBasis: 'as-received', assayFactor: 'molecular', thc: 1 };
    expect(errorOf(await calculate('total-thc', { ...base, assayUnit: 'percent', thca: 150 })).issues?.[0].field).toBe('thca');
    expect((await calculate('total-thc', { ...base, assayUnit: 'mg-g', thca: 150 })).status).toBe('ok');
    expect(errorOf(await calculate('total-thc', { ...base, assayUnit: 'mg-g', thca: 1500 })).issues?.[0].field).toBe('thca');
  });

  it('rejects unknown fields instead of ignoring them', async () => {
    const error = errorOf(await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: 2, extra: 1 }));
    expect(error.issues).toEqual([expect.objectContaining({ field: 'extra', code: 'unknown_field' })]);
  });

  it('enforces absolute-zero limits for signed temperatures', async () => {
    const inputs = {
      cannabinoid: 'THCa', massG: 28, thcaPercent: 85, temperatureUnit: 'F', temperature: -500,
      sealTemperature: 70, headspaceFloz: 16, ambientPsia: 14.7, initialPressurePsia: 14.7, conversionPercent: 100,
    };
    const error = errorOf(await calculate('pressure', inputs));
    expect(error.issues?.[0]).toMatchObject({ field: 'temperature', message: 'Must be above absolute zero' });
  });

  it('rejects resolution targets where the recommended value is not finer than the minimum', async () => {
    const error = errorOf(await calculate('scale-resolution', {
      cannabinoid: 'THCa', sampleMassG: 10, acidPercent: 80, minimumTargetPp: 0.1, recommendedTargetPp: 1,
    }));
    expect(error.issues?.[0].field).toBe('recommendedTargetPp');
  });

  it('bounds list inputs by item count and checks each item field', async () => {
    const rows = Array.from({ length: 25 }, () => ({ type: 'THCa', weight: 1, unit: 'g', percent: 100, target: 1 }));
    const tooMany = errorOf(await calculate('edibles', { mode: 'weight', servings: 2, conversionPercent: 100, recoveryPercent: 100, rows }));
    expect(tooMany.issues?.[0].field).toBe('rows');
    const badItem = errorOf(await calculate('edibles', {
      mode: 'weight', servings: 2, conversionPercent: 100, recoveryPercent: 100,
      rows: [{ type: 'Gummy', weight: 1, unit: 'g', percent: 100, target: 1 }],
    }));
    expect(badItem.issues?.[0].field).toBe('rows[0].type');
  });

  it('applies conditional requirements for terpene modes', async () => {
    const missing = errorOf(await calculate('terpene-equilibrium', { compound: 'myrcene', mode: 'vapor-pressure' }));
    expect(missing.issues?.map(i => i.field)).toEqual(expect.arrayContaining(['temperatureUnit', 'temperature']));
    const extra = errorOf(await calculate('terpene-equilibrium', {
      compound: 'myrcene', mode: 'vapor-pressure', temperatureUnit: 'C', temperature: 150, pressure: 1, pressureUnit: 'atm',
    }));
    expect(extra.issues?.map(i => i.field)).toEqual(expect.arrayContaining(['pressure']));
    expect(extra.issues?.every(i => i.code === 'not_allowed')).toBe(true);
  });

  it('fails closed on malformed tool calls', async () => {
    const a = agent();
    expect(errorOf(await a.call('nope')).code).toBe('unknown_tool');
    expect(errorOf(await a.call('decarboxulator_calculate', 'string')).code).toBe('invalid_input');
    expect(errorOf(await a.call('decarboxulator_calculate', { calculator: 'conversion' })).code).toBe('invalid_input');
  });

  it('keeps errors inspectable without stack traces or internal names', async () => {
    const result = await calculate('conversion', { mass: 2 });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toMatch(/stack|at \w+ \(/);
    expect(Object.keys(errorOf(result)).every(k => ['code', 'message', 'issues', 'allowed'].includes(k))).toBe(true);
  });
});

describe('calculations delegate to the existing pure model', () => {
  it('conversion and reverse conversion match convert()', async () => {
    const forward = data(await calculate('conversion', { cannabinoid: 'CBDa', unit: 'mg', mass: 500 }));
    const expected = convert(500 * UNITS.mg.toGrams, 'decarb', 'CBDa');
    expect(value(await calculate('conversion', { cannabinoid: 'CBDa', unit: 'mg', mass: 500 }), 'neutralMass')).toBeCloseTo(expected.outputGrams * 1000, 9);
    expect(forward.provenance.model).toContain('src/lib/decarb.ts convert()');
    const reverse = convert(2 * UNITS.g.toGrams, 'reverse', 'CBGa');
    expect(value(await calculate('reverse-conversion', { cannabinoid: 'CBGa', unit: 'g', mass: 2 }), 'acidMassEquivalent')).toBeCloseTo(reverse.outputGrams, 12);
  });

  it('batch, analysis, and total THC match their model functions', async () => {
    const batch = calculateBatch(100, 85, 'THCa');
    expect(value(await calculate('batch', { cannabinoid: 'THCa', unit: 'g', mass: 100, acidPercent: 85 }), 'neutralMass')).toBeCloseTo(batch.thcGrams, 12);
    const loss = analyzeMassLoss(50, 46.25, 'THCa')!;
    expect(value(await calculate('analysis', { cannabinoid: 'THCa', unit: 'g', initialMass: 50, finalMass: 46.25 }), 'estimatedAcidPercent')).toBeCloseTo(loss.thcaPercent, 12);
    const assay = analyzeTotalThc(1, 20, 'percent', 'as-received', 'molecular', 10)!;
    expect(value(await calculate('total-thc', { assayUnit: 'percent', assayBasis: 'as-received', assayFactor: 'molecular', thc: 1, thca: 20, moisturePercent: 10 }), 'totalPotentialThc')).toBeCloseTo(assay.total, 12);
  });

  it('edibles and pressure match their model functions', async () => {
    const rows = [{ type: 'THCa', weight: 3.5, unit: 'g', percent: 100, target: 10 }];
    const formula = calculateEdibleFormula('weight', rows as never, 10, 100, 100)!;
    expect(value(await calculate('edibles', { mode: 'weight', servings: 10, conversionPercent: 100, recoveryPercent: 100, rows }), 'totalThcMg')).toBeCloseTo(formula.totalThcMg, 9);

    const pressure = computePressure({
      weightG: 28, thcaPct: 85, tempValue: 240, tempUnit: 'F', headspaceFloz: 16, sealTempF: 70,
      ambientPsi: 14.6959488, sealPsi: 14.6959488, efficiency: 1, cannabinoid: 'THCa',
    })!;
    const result = await calculate('pressure', {
      cannabinoid: 'THCa', massG: 28, thcaPercent: 85, temperatureUnit: 'F', temperature: 240, sealTemperature: 70,
      headspaceFloz: 16, ambientPsia: 14.6959488, initialPressurePsia: 14.6959488, conversionPercent: 100,
    });
    expect(value(result, 'pressureGauge')).toBeCloseTo(pressure.pGaugePsi, 9);
  });

  it('resolution models match scaleResolution() and gaugeResolution()', async () => {
    const scale = scaleResolution({ sampleMassG: 10, acidPercent: 80, minimumTargetPp: 1, recommendedTargetPp: 0.1, cannabinoid: 'THCa' })!;
    expect(value(await calculate('scale-resolution', { cannabinoid: 'THCa', sampleMassG: 10, acidPercent: 80, minimumTargetPp: 1, recommendedTargetPp: 0.1 }), 'minimumReadability')).toBeCloseTo(scale.minimumStep, 12);
    const gauge = gaugeResolution({
      sampleMassG: 10, acidPercent: 80, headspaceFloz: 16, initialTempC: 21, currentTempC: 110,
      minimumTargetPp: 1, recommendedTargetPp: 0.1, cannabinoid: 'THCa', vents: [],
    })!;
    expect(value(await calculate('gauge-resolution', {
      cannabinoid: 'THCa', sampleMassG: 10, acidPercent: 80, headspaceFloz: 16, initialTempC: 21, currentTempC: 110,
      minimumTargetPp: 1, recommendedTargetPp: 0.1,
    }), 'minimumReadability')).toBeCloseTo(gauge.minimumStep, 12);
  });

  it('terpene vapor pressure matches saturationPressure() on the stated kelvin conversion', async () => {
    const myrcene = TERPENES.find(t => t.id === 'myrcene')!;
    const expected = saturationPressure(myrcene, toKelvin(150, 'C'));
    expect(value(await calculate('terpene-equilibrium', { compound: 'myrcene', mode: 'vapor-pressure', temperatureUnit: 'C', temperature: 150 }), 'saturationVaporPressure')).toBeCloseTo(expected.value!, 6);
  });

  it('tracker, pressure tracker, mixed sample, and micron calculations match their model functions', async () => {
    const cfg = { tareG: 5, thcaG: 2, otherG: 0.5, cannabinoid: 'THCa' as const };
    const setup = trackerSetup(cfg);
    const snap = trackerSnapshot(7.3, cfg, setup)!;
    const tracker = data(await calculate('tracker', { cannabinoid: 'THCa', tareG: 5, thcaG: 2, otherG: 0.5, weighings: [{ weightG: 7.3 }] }));
    expect(tracker.details.readings[0].completionPercent).toBeCloseTo(snap.completion, 12);
    expect(tracker.details.readings[0].status).toBe('ok');

    const pt = pressureTracker({
      mode: 'seal', sampleG: 28, acidPercent: 85, cannabinoid: 'THCa', headspaceFloz: 16,
      initialPsi: 14.6959488, initialTempC: 21, currentPsi: 20, currentTempC: 110, targetPercent: 100,
    }, 14.6959488)!;
    expect(value(await calculate('pressure-tracker', {
      cannabinoid: 'THCa', mode: 'seal', sampleG: 28, acidPercent: 85, headspaceFloz: 16, ambientPsia: 14.6959488,
      initialPsia: 14.6959488, initialTempC: 21, currentPsia: 20, currentTempC: 110, targetPercent: 100,
    }), 'apparentPercent')).toBeCloseTo(pt.apparentPercent, 9);

    const summary = compositionSummary([{ id: 1, identity: 'THCa', fraction: '20' }, { id: 2, identity: 'CBDa', fraction: '5' }]);
    expect(value(await calculate('multi-cannabinoid-tracker', {
      components: [{ identity: 'THCa', fractionPercent: 20 }, { identity: 'CBDa', fractionPercent: 5 }],
      baselineG: 10, readingsG: [{ massG: 9.2 }],
    }), 'reportedTotal')).toBeCloseTo(summary.total, 12);
    expect(data(await calculate('multi-cannabinoid-tracker', {
      components: [{ identity: 'THCa', fractionPercent: 20 }], baselineG: 10, readingsG: [{ massG: 9.2 }],
    })).details.readings[0].changePercent).toBeCloseTo(observedChange(10, 9.2)!.percent, 12);

    const stack = nominalStack([220, 120, 45])!;
    const fractions = [{ id: 'f1', lower: 120, upper: 220, massG: 0.8, included: true }];
    const summarized = summarizeFractions(fractions.map(f => ({ ...f })));
    expect(value(await calculate('micron-calculator', { unit: 'um', apertures: [{ size: 220 }, { size: 120 }, { size: 45 }], fractions }), 'totalFractionMass')).toBeCloseTo(summarized.total, 12);
    expect(data(await calculate('micron-calculator', { unit: 'um', apertures: [{ size: 220 }, { size: 120 }, { size: 45 }], fractions })).details.nominalRanges).toEqual(stack.ranges);
  });

  it('cartridge and extract match calculateCartridgeFromInput() and its stage summary', async () => {
    const rows = [{ type: 'THCa' as const, parts: 85 }, { type: 'Terpenes' as const, parts: 10 }, { type: 'CBN' as const, parts: 5 }];
    const model = calculateCartridgeFromInput(rows, 10, 1, 'convert', 0)!;
    const stages = summarizeCartridgeStages(model.compounds);
    const inputs = {
      batchMode: 'available', startingBatchG: 10, cartCapacityG: 1, acidTreatment: 'convert', transferLossPercent: 0,
      rows: rows.map(r => ({ type: r.type, parts: r.parts })),
    };
    expect(value(await calculate('cartridge', inputs), 'recoverableBlend')).toBeCloseTo(model.recoverableWeightG, 12);
    expect(value(await calculate('extract', inputs), 'terpeneAddition')).toBeCloseTo(stages.terpeneAdditionG, 12);
  });
});

describe('warnings, assumptions, and model rejections survive the API', () => {
  it('reports every omitted default and never hides it', async () => {
    const result = data(await calculate('gauge-resolution', {
      cannabinoid: 'THCa', sampleMassG: 10, acidPercent: 80, headspaceFloz: 16, initialTempC: 21, currentTempC: 110,
      minimumTargetPp: 1, recommendedTargetPp: 0.1,
    }));
    expect(result.normalizedInputs.vents).toEqual({ value: [], source: 'default' });
    expect(result.warnings.join(' ')).toMatch(/Omitted vents used its documented default/);
    expect(result.assumptions.join(' ')).toMatch(/sealed accounting/);
  });

  it('warns when dry-weight normalization is inconsistent with the stated moisture', async () => {
    const result = data(await calculate('total-thc', {
      assayUnit: 'percent', assayBasis: 'as-received', assayFactor: 'molecular', thc: 10, thca: 40, moisturePercent: 60,
    }));
    expect(result.warnings.join(' ')).toMatch(/exceed the stated dry matter/);
  });

  it('always carries the pressure screening warning and scientific limits', async () => {
    const result = data(await calculate('pressure', {
      cannabinoid: 'THCa', massG: 28, thcaPercent: 85, temperatureUnit: 'F', temperature: 240, sealTemperature: 70,
      headspaceFloz: 16, ambientPsia: 14.6959488, initialPressurePsia: 14.6959488, conversionPercent: 100,
    }));
    expect(result.warnings.join(' ')).toMatch(/Not a design pressure, vessel rating, or safe operating limit/);
    expect(result.limitations.join(' ')).toMatch(/Idealized screening model/);
  });

  it('keeps the theoretical limit on conversion results', async () => {
    const result = data(await calculate('conversion', { cannabinoid: 'THCa', unit: 'g', mass: 2 }));
    expect(result.limitations.join(' ')).toMatch(/Not reaction kinetics/);
    expect(result.assumptions.join(' ')).toMatch(/Complete conversion/);
  });

  it('returns a model rejection instead of an impossible mass-loss value', async () => {
    const error = errorOf(await calculate('analysis', { cannabinoid: 'THCa', unit: 'g', initialMass: 10, finalMass: 1 }));
    expect(error.code).toBe('model_rejected');
    expect(error.message).toMatch(/cannot be explained/);
  });

  it('reports out-of-range terpene values as null with a range warning', async () => {
    const result = data(await calculate('terpene-equilibrium', { compound: 'myrcene', mode: 'vapor-pressure', temperatureUnit: 'K', temperature: 200 }));
    expect(value(await calculate('terpene-equilibrium', { compound: 'myrcene', mode: 'vapor-pressure', temperatureUnit: 'K', temperature: 200 }), 'saturationVaporPressure')).toBeNull();
    expect(result.warnings.join(' ')).toMatch(/Outside the published correlation range/);
  });

  it('flags counted vent approximations in the pressure tracker', async () => {
    const result = await calculate('pressure-tracker', {
      cannabinoid: 'THCa', mode: 'vent', sampleG: 28, acidPercent: 85, headspaceFloz: 16, ambientPsia: 14.6959488,
      initialPsia: 14.6959488, initialTempC: 21, currentPsia: 20, currentTempC: 110, targetPercent: 100,
      vents: [{ beforePsia: 30, afterPsia: 20, beforeTempC: 25, afterTempC: 25, count: 2 }],
    });
    expect(data(result).warnings.join(' ')).toMatch(/identical cycles/);
  });

  it('reports rejected weighings in the tracker without clamping them', async () => {
    const result = data(await calculate('tracker', {
      cannabinoid: 'THCa', tareG: 5, thcaG: 2, otherG: 0.5, weighings: [{ weightG: 7.3 }, { weightG: 6 }, { weightG: 99 }],
    }));
    expect(result.details.readings.map((r: any) => r.status)).toEqual(['ok', 'rejected', 'rejected']);
    expect(result.warnings.join(' ')).toMatch(/2 weighing\(s\) rejected \(index 1, 2\)/);
  });

  it('warns about unweighed micron fractions and excludes them from totals', async () => {
    const result = data(await calculate('micron-calculator', {
      unit: 'um', apertures: [{ size: 220 }], fractions: [{ id: 'f1', lower: 0, upper: 220, massG: null, included: true }],
    }));
    expect(result.warnings.join(' ')).toMatch(/no recorded mass/);
  });
});

describe('results are structured and JSON-safe', () => {
  it('round-trips every calculator result through JSON without loss', async () => {
    for (const tool of TOOLS) {
      const result = await calculate(tool.id, AGENT_CALCULATORS[tool.id].example);
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
      const serialized = JSON.stringify(result);
      expect(serialized).not.toMatch(/"NaN"|NaN|Infinity/);
    }
  });

  it('includes status, calculator id, normalized inputs, units, assumptions, warnings, and provenance', async () => {
    const result = data(await calculate('batch', { cannabinoid: 'THCa', unit: 'g', mass: 100, acidPercent: 85 }));
    expect(result).toMatchObject({ calculator: 'batch', calculatorName: expect.any(String), path: '/tools/batch-yield' });
    expect(result.normalizedInputs.cannabinoid).toEqual({ value: 'THCa', source: 'caller' });
    expect(result.results.every((r: any) => typeof r.unit === 'string' || r.unit === null)).toBe(true);
    expect(result.provenance).toMatchObject({ model: expect.stringContaining('calculateBatch'), appVersion: expect.any(String), apiVersion: '1.0.0' });
  });
});

describe('record and workspace access', () => {
  const calculation: SavedCalculation = {
    id: 'calc-1', tool: 'batch', result: '42 g', url: '/tools/batch-yield', savedAt: 1000, updatedAt: 2000,
    name: 'Batch A', note: '', favorite: false, tags: ['x'],
  };
  const session = {
    id: 'sess-1', schemaVersion: 1, title: 'Run 1', notes: '', status: 'running', createdAt: 1, updatedAt: 3000,
    startedAt: 1, completedAt: null, fields: {}, readings: [{ id: 1 }],
  } as unknown as TrackerSession;

  it('reads saved records by default and lists them newest first', async () => {
    const env = fakeEnv({
      readLibrary: async () => ({ calculations: [calculation], sessions: [session] }),
      readMixedSessions: () => [{ id: 7, name: 'Mixed', baseline: '10', components: [{ id: 1, identity: 'THCa', fraction: '20' }], readings: [] }],
    });
    const listed = data(await agent(env).call('decarboxulator_list_saved_records', {}));
    expect(listed.counts).toEqual({ calculations: 1, trackerSessions: 1, mixedSessions: 1 });
    expect(listed.records.map((r: any) => r.id)).toEqual(['sess-1', 'calc-1', '7']);
    const filtered = data(await agent(env).call('decarboxulator_list_saved_records', { kind: 'calculation', limit: 1 }));
    expect(filtered.records).toHaveLength(1);
  });

  it('returns a full record by id and not_found otherwise', async () => {
    const env = fakeEnv({
      readLibrary: async () => ({ calculations: [calculation], sessions: [session] }),
      readMixedSessions: () => [{ id: 7, name: 'Mixed', baseline: '10', components: [], readings: [] }],
    });
    const record = data(await agent(env).call('decarboxulator_get_saved_record', { kind: 'calculation', id: 'calc-1' }));
    expect(record.record.result).toBe('42 g');
    expect(data(await agent(env).call('decarboxulator_get_saved_record', { kind: 'mixed-session', id: '7' })).record.name).toBe('Mixed');
    expect(errorOf(await agent(env).call('decarboxulator_get_saved_record', { kind: 'tracker-session', id: 'missing' })).code).toBe('not_found');
  });

  it('blocks saved records and stored workspace inputs when the user opts out', async () => {
    const env = fakeEnv({ accessEnabled: () => false, readLibrary: async () => { throw new Error('must not read'); } });
    const a = agent(env);
    expect(errorOf(await a.call('decarboxulator_list_saved_records', {})).code).toBe('access_disabled');
    expect(errorOf(await a.call('decarboxulator_get_saved_record', { kind: 'calculation', id: 'calc-1' })).code).toBe('access_disabled');
    expect(errorOf(await a.call('decarboxulator_get_current_workspace', { calculator: 'batch' })).code).toBe('access_disabled');
    expect(a.status()).toMatchObject({ access: 'disabled' });
  });

  it('keeps pure calculations available when the user opts out', async () => {
    const env = fakeEnv({ accessEnabled: () => false });
    const result = await agent(env).call('decarboxulator_calculate', {
      calculator: 'conversion', inputs: { cannabinoid: 'THCa', unit: 'g', mass: 2 },
    });
    expect(result.status).toBe('ok');
  });

  it('reads the live open-page workspace and reports the page calculator', async () => {
    const key = 'conversion';
    const unpublish = publishAgentWorkspace(key, { values: { direction: 'reverse', amount: '3', unit: 'g', cannabinoid: 'CBGa' }, ready: true });
    try {
      const env = fakeEnv({ pathname: () => '/decarboxulator/tools/thc-to-thca/' });
      const workspace = data(await agent(env).call('decarboxulator_get_current_workspace', {}));
      expect(workspace.calculator).toBe('reverse-conversion');
      expect(workspace.workspace).toMatchObject({ available: true, source: 'open-page', ready: true });
      expect(workspace.workspace.values.cannabinoid).toBe('CBGa');
    } finally {
      unpublish();
    }
  });

  it('falls back to the stored inputs for a calculator that is not open', async () => {
    const env = fakeEnv({ readStoredWorkspace: key => key === 'batch' ? { amount: '100', percent: '85' } : null });
    const workspace = data(await agent(env).call('decarboxulator_get_current_workspace', { calculator: 'batch' }));
    expect(workspace.workspace).toMatchObject({ available: true, source: 'stored', values: { amount: '100' } });
  });

  it('reports no workspace on pages without calculator inputs', async () => {
    const env = fakeEnv({ pathname: () => '/' });
    const none = data(await agent(env).call('decarboxulator_get_current_workspace', {}));
    expect(none.workspace.available).toBe(false);
    const tracker = data(await agent(env).call('decarboxulator_get_current_workspace', { calculator: 'tracker' }));
    expect(tracker.workspace.available).toBe(false);
  });

  it('never reads storage from an unrelated calculator page', async () => {
    const seen: string[] = [];
    const env = fakeEnv({ readStoredWorkspace: key => { seen.push(key); return null; } });
    await agent(env).call('decarboxulator_get_current_workspace', { calculator: 'pressure' });
    expect(seen).toEqual(['pressure']);
  });
});
