import { describe, expect, it } from 'vitest';
import { analyzeTrackerSeries, restoreTrackerPoints, smoothedEtaUnavailableReason, trackerIntervalRates, trailingRateTrend,
  type TrackerPoint } from '../src/lib/trackerAnalytics';
import { buildCartridgeTrackerHandoff, buildEdibleTrackerHandoff, parseTrackerHandoff, storeTrackerHandoff } from '../src/lib/trackerHandoff';
import { calculateCartridgeFromInput } from '../src/lib/cartridge';
import { calculateEdibleFormula, type EdibleRow } from '../src/lib/edibleFormula';
import { trackerSetup, type TrackerConfig } from '../src/lib/decarb';

// Synthetic anonymized series with the shapes from real lab use: irregular
// gaps, a repeated displayed mass, and one slight rebound.
const CFG: TrackerConfig = { tareG: 50, thcaG: 4, otherG: 1, cannabinoid: 'THCa' };
const T0 = 1_700_000_000_000;
const MIN = 60000;
function points(): TrackerPoint[] {
  const readings = [
    { at: 5 * MIN, weightG: 54.90 },
    { at: 9 * MIN, weightG: 54.80 },
    { at: 12 * MIN, weightG: 54.80 },
    { at: 20 * MIN, weightG: 54.82 },
    { at: 30 * MIN, weightG: 54.60 },
    { at: 45 * MIN, weightG: 54.55 },
    { at: 60 * MIN, weightG: 54.52 },
  ].map(row => ({ timestamp: T0 + row.at, weightG: row.weightG }));
  return restoreTrackerPoints(readings, CFG);
}

describe('tracker interval analytics', () => {
  it('produces one measured rate per interval and no synthetic first value', () => {
    const series = points();
    expect(series).toHaveLength(7);
    const intervals = trackerIntervalRates(series);
    expect(intervals).toHaveLength(6);
    expect(intervals[0].startTimestamp).toBe(series[0].timestamp);
    expect(intervals[0].endTimestamp).toBe(series[1].timestamp);
    expect(intervals[1].rateGph).toBe(0); // repeated displayed mass
    expect(intervals[2].rateGph).toBeLessThan(0); // rebound
  });

  it('reports signed change, windows, peak, milestones and ETA history from real timestamps', () => {
    const series = points();
    const analysis = analyzeTrackerSeries(series, CFG, T0);
    const intervals = trackerIntervalRates(series);
    expect(analysis.intervalThcRateGph).toBeCloseTo(intervals.at(-1)!.rateGph, 12);
    expect(analysis.previousIntervalThcRateGph).toBeCloseTo(intervals.at(-2)!.rateGph, 12);
    expect(analysis.intervalRateChangeGph).toBeCloseTo(
      intervals.at(-1)!.rateGph - intervals.at(-2)!.rateGph, 12);
    expect(analysis.intervalRateChangeGph).toBeLessThan(0);
    expect(analysis.peakIntervalRateGph).toBeCloseTo(Math.max(...intervals.map(i => i.rateGph)), 12);
    expect(analysis.peakIntervalEndTimestamp).toBe(T0 + 9 * MIN);

    const w15 = analysis.windowRates.find(w => w.targetMinutes === 15)!;
    expect(w15.spanHours).toBeCloseTo(15 / 60, 12);
    expect(w15.rateGph).toBeGreaterThan(0);
    const w30 = analysis.windowRates.find(w => w.targetMinutes === 30)!;
    expect(w30.spanHours).toBeCloseTo(30 / 60, 12);
    expect(w30.rateGph).not.toBeCloseTo(w15.rateGph, 6);
    expect(analysis.sinceFirstRateGph).toBeGreaterThan(0);
    expect(analysis.sinceFirstSpanHours).toBeCloseTo(55 / 60, 12);

    expect(analysis.milestones.map(m => m.percent)).toEqual([25, 50, 75]);
    expect(analysis.milestones[0].timestamp).toBe(T0 + 9 * MIN);

    // Zero and negative interval rates yield no linear ETA at those readings.
    expect(analysis.linearEtaHistory.map(e => e.timestamp)).not.toContain(T0 + 12 * MIN);
    expect(analysis.linearEtaHistory.map(e => e.timestamp)).not.toContain(T0 + 20 * MIN);
    expect(analysis.recentLinearEtaRange).not.toBeNull();
    expect(analysis.recentLinearEtaRange!.count).toBeLessThanOrEqual(5);
    expect(analysis.recentLinearEtaRange!.maxHours).toBeGreaterThanOrEqual(
      analysis.recentLinearEtaRange!.minHours);

    // Smoothed ETA: duration-weighted rate over the trailing 3 intervals (points index 3 to 6,
    // a 40-minute actual span here), extrapolated from the remaining modeled THC.
    const smoothedFrom = series[series.length - 4];
    const expectedSmoothedRate = (series.at(-1)!.snapshot.convertedThcG - smoothedFrom.snapshot.convertedThcG) /
      ((series.at(-1)!.timestamp - smoothedFrom.timestamp) / 3600000);
    expect(analysis.smoothedThcRateGph).toBeCloseTo(expectedSmoothedRate, 12);
    expect(analysis.smoothedSpanHours).toBeCloseTo(40 / 60, 12);
    expect(analysis.smoothedEstimatedRemainingHours).toBeCloseTo(
      (trackerSetup(CFG).expectedFinalThcG - series.at(-1)!.snapshot.convertedThcG) / expectedSmoothedRate, 12);
    // Distinct from the latest-interval ETA, which uses only the final 15-minute interval.
    expect(analysis.smoothedEstimatedRemainingHours).not.toBeCloseTo(analysis.estimatedRemainingHours!, 6);
  });

  it('leaves the smoothed ETA unavailable without a defensible trailing signal', () => {
    const mk = (rows: Array<[number, number]>) => restoreTrackerPoints(
      rows.map(([minutes, weightG]) => ({ timestamp: T0 + minutes * MIN, weightG })), CFG);
    // Fewer than 3 intervals.
    const two = analyzeTrackerSeries(mk([[5, 54.9], [10, 54.8]]), CFG, T0);
    expect(two.smoothedThcRateGph).toBeNull();
    expect(two.smoothedEstimatedRemainingHours).toBeNull();
    // Trailing 3 intervals net negative (rebound across the whole window).
    const rebound = analyzeTrackerSeries(mk([[5, 54.9], [10, 54.85], [15, 54.9], [20, 54.95]]), CFG, T0);
    expect(rebound.smoothedSpanHours).toBeCloseTo(15 / 60, 12);
    expect(rebound.smoothedThcRateGph).toBeNull();
    expect(rebound.smoothedEstimatedRemainingHours).toBeNull();
    // Positive change but the trailing span is under 5 minutes (annualizing rounding noise).
    const rapid = analyzeTrackerSeries(mk([[5, 54.9], [6, 54.85], [7, 54.8], [8, 54.75]]), CFG, T0);
    expect(rapid.smoothedThcRateGph).toBeNull();
    expect(rapid.smoothedEstimatedRemainingHours).toBeNull();
    // Modeled endpoint reached: rate exists, but there is nothing remaining to estimate.
    const finalWeight = 55 - trackerSetup(CFG).expectedCo2LossG;
    const done = analyzeTrackerSeries(mk([[5, 54.9], [15, 54.7], [25, (54.7 + finalWeight) / 2], [35, finalWeight]]), CFG, T0);
    expect(done.smoothedThcRateGph).toBeGreaterThan(0);
    expect(done.smoothedEstimatedRemainingHours).toBeNull();
  });

  it('gives the specific reason when a smoothed ETA is unavailable', () => {
    expect(smoothedEtaUnavailableReason({ intervalCount: 2, spanHours: null, rateGph: null, completionPercent: 50 }))
      .toContain('at least 3 recorded intervals');
    expect(smoothedEtaUnavailableReason({ intervalCount: 3, spanHours: 4 / 60, rateGph: null, completionPercent: 50 }))
      .toContain('less than 5 minutes');
    expect(smoothedEtaUnavailableReason({ intervalCount: 3, spanHours: 15 / 60, rateGph: 0, completionPercent: 50 }))
      .toContain('no positive net change');
    expect(smoothedEtaUnavailableReason({ intervalCount: 3, spanHours: 15 / 60, rateGph: 0.2, completionPercent: 100 }))
      .toContain('modeled endpoint is reached');
  });

  it('returns empty descriptive outputs for a single reading', () => {
    const single = restoreTrackerPoints([{ timestamp: T0 + MIN, weightG: 54.9 }], CFG);
    const analysis = analyzeTrackerSeries(single, CFG, T0);
    expect(analysis.intervalThcRateGph).toBeNull();
    expect(analysis.intervalRateChangeGph).toBeNull();
    expect(analysis.peakIntervalRateGph).toBeNull();
    expect(analysis.windowRates.every(w => w.rateGph === null)).toBe(true);
    expect(analysis.linearEtaHistory).toEqual([]);
    expect(analysis.recentLinearEtaRange).toBeNull();
    expect(analysis.smoothedThcRateGph).toBeNull();
    expect(analysis.smoothedEstimatedRemainingHours).toBeNull();
  });

  it('computes a trailing descriptive trend from measured intervals only', () => {
    const trend = trailingRateTrend([
      { startTimestamp: 0, endTimestamp: 60000, rateGph: 3 },
      { startTimestamp: 60000, endTimestamp: 120000, rateGph: 6 },
      { startTimestamp: 120000, endTimestamp: 180000, rateGph: 9 },
      { startTimestamp: 180000, endTimestamp: 240000, rateGph: 12 },
    ], 3);
    expect(trend.map(t => t.rateGph)).toEqual([3, 4.5, 6, 9]);
    expect(trend.map(t => t.timestamp)).toEqual([60000, 120000, 180000, 240000]);
  });
});

describe('formulation to tracker handoff', () => {
  it('carries cartridge starting masses and excludes terpenes added later', () => {
    const result = calculateCartridgeFromInput([
      { type: 'THCa', parts: 80 }, { type: 'CBD', parts: 15 }, { type: 'Terpenes', parts: 5 },
    ], 10, 1, 'convert', 0);
    expect(result).not.toBeNull();
    const handoff = buildCartridgeTrackerHandoff(result!, 'convert', 'cartridge');
    expect(handoff.ok).toBe(true);
    if (handoff.ok) {
      expect(handoff.payload.cannabinoid).toBe('THCa');
      expect(handoff.payload.thcaG).toBeCloseTo(8, 10);
      expect(handoff.payload.otherG).toBeCloseTo(1.5, 10);
    }
  });

  it('rejects retained acids, missing acids and multiple acids honestly', () => {
    const retained = calculateCartridgeFromInput([{ type: 'THCa', parts: 100 }], 10, 1, 'retain', 0)!;
    expect(buildCartridgeTrackerHandoff(retained, 'retain', 'extract')).toMatchObject({ ok: false });

    const multi = calculateCartridgeFromInput([
      { type: 'THCa', parts: 50 }, { type: 'CBDa', parts: 50 },
    ], 10, 1, 'convert', 0)!;
    const multiHandoff = buildCartridgeTrackerHandoff(multi, 'convert', 'cartridge');
    expect(multiHandoff.ok).toBe(false);
    if (!multiHandoff.ok) expect(multiHandoff.reason).toContain('more than one acidic cannabinoid');

    const neutral = calculateCartridgeFromInput([{ type: 'THC', parts: 100 }], 10, 1, 'convert', 0)!;
    expect(buildCartridgeTrackerHandoff(neutral, 'convert', 'cartridge')).toMatchObject({ ok: false });
  });

  it('distinguishes labeled edible composition from gross ingredient mass', () => {
    const rows: EdibleRow[] = [
      { type: 'THCa', weight: 3.5, unit: 'g', percent: 18, target: 0 },
      { type: 'CBD', weight: 1, unit: 'g', percent: 50, target: 0 },
    ];
    const result = calculateEdibleFormula('concentration', rows, 12, 100, 100)!;
    const handoff = buildEdibleTrackerHandoff('concentration', result);
    expect(handoff.ok).toBe(true);
    if (handoff.ok) {
      expect(handoff.payload.thcaG).toBeCloseTo(0.63, 10);
      expect(handoff.payload.otherG).toBeCloseTo(4.5 - 0.63, 10);
    }
  });

  it('carries weighed edible compounds and rejects target-dose mode', () => {
    const rows: EdibleRow[] = [
      { type: 'THCa', weight: 2, unit: 'g', percent: 100, target: 0 },
      { type: 'THC', weight: 1, unit: 'g', percent: 100, target: 0 },
    ];
    const weighed = calculateEdibleFormula('weight', rows, 6, 100, 100)!;
    const handoff = buildEdibleTrackerHandoff('weight', weighed);
    expect(handoff.ok).toBe(true);
    if (handoff.ok) {
      expect(handoff.payload.thcaG).toBeCloseTo(2, 10);
      expect(handoff.payload.otherG).toBeCloseTo(1, 10);
    }

    const desired = calculateEdibleFormula('desired', [
      { type: 'THCa', weight: 0, unit: 'g', percent: 100, target: 10 },
    ], 2, 100, 100)!;
    const desiredHandoff = buildEdibleTrackerHandoff('desired', desired);
    expect(desiredHandoff.ok).toBe(false);
    if (!desiredHandoff.ok) expect(desiredHandoff.reason).toContain('Target-dose');
  });

  it('parses only well-formed handoff payloads', () => {
    const payload = { version: 1, source: 'edible', thcaG: 0.63, otherG: 3.87, cannabinoid: 'THCa', note: 'test' };
    expect(parseTrackerHandoff(JSON.stringify(payload))).toEqual(payload);
    expect(parseTrackerHandoff(JSON.stringify({ ...payload, thcaG: 0 }))).toBeNull();
    expect(parseTrackerHandoff(JSON.stringify({ ...payload, cannabinoid: 'THC' }))).toBeNull();
    expect(parseTrackerHandoff(JSON.stringify({ ...payload, source: 'unknown' }))).toBeNull();
    expect(parseTrackerHandoff('not json')).toBeNull();
    expect(parseTrackerHandoff(null)).toBeNull();
  });

  it('reports unavailable session storage instead of claiming a handoff was stored', () => {
    const payload = { version: 1, source: 'edible', thcaG: 0.63, otherG: 3.87, cannabinoid: 'THCa', note: 'test' } as const;
    const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
    try {
      Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
      expect(storeTrackerHandoff(payload)).toBe(false);
    } finally {
      if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
      else Reflect.deleteProperty(globalThis, 'sessionStorage');
    }
  });
});
