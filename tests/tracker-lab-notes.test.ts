import { describe, expect, it } from 'vitest';
import { analyzeTrackerSeries, restoreTrackerPoints, trackerIntervalRates, trailingRateTrend,
  type TrackerPoint } from '../src/lib/trackerAnalytics';
import { buildCartridgeTrackerHandoff, buildEdibleTrackerHandoff, parseTrackerHandoff } from '../src/lib/trackerHandoff';
import { calculateCartridgeFromInput } from '../src/lib/cartridge';
import { calculateEdibleFormula, type EdibleRow } from '../src/lib/edibleFormula';
import type { TrackerConfig } from '../src/lib/decarb';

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
});
