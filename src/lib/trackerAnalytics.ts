import { trackerSetup, trackerSnapshot, type TrackerConfig, type TrackerSnapshot } from './decarb';
import type { TrackerReading } from './workspacePayload';
import { isAcidCannabinoid, type AcidCannabinoid } from './cannabinoids';

export type TrackerPoint = TrackerReading & { snapshot: TrackerSnapshot };
export type TrackerInputMode = 'manual' | 'percentage';
export type TrackerGraph = 'completion' | 'composition' | 'loss' | 'rate';

/** Minimal gravimetric baseline: apparent CO2 progress requires only the
 * initial complete scale reading and known THCa mass. Any vessel weight and
 * non-THCa material are included in the non-reacting remainder; they are
 * deliberately not interpreted as a chemical composition measurement.
 */
export function trackerConfigFromScale(startingScaleG: number, thcaG: number, cannabinoid?: AcidCannabinoid): TrackerConfig | null {
  if (![startingScaleG,thcaG].every(Number.isFinite) ||
      !(startingScaleG > 0) || !(thcaG > 0) || thcaG > startingScaleG) return null;
  return {tareG:0,thcaG,otherG:startingScaleG-thcaG,cannabinoid};
}

export function trackerConfigFromPercent(tareG: number, totalContentG: number, thcaPct: number, otherPct: number, cannabinoid?: AcidCannabinoid): TrackerConfig | null {
  if (![tareG,totalContentG,thcaPct,otherPct].every(Number.isFinite) ||
      tareG < 0 || !(totalContentG > 0) || thcaPct <= 0 || thcaPct > 100 ||
      otherPct < 0 || otherPct > 100 || Math.abs(thcaPct + otherPct - 100) > 1e-7) return null;
  return {tareG,thcaG:totalContentG*thcaPct/100,otherG:totalContentG*otherPct/100,cannabinoid};
}
export function validatedTrackerConfig(cfg: TrackerConfig | null): TrackerConfig | null {
  if (!cfg || ![cfg.tareG,cfg.thcaG,cfg.otherG].every(Number.isFinite) ||
    cfg.tareG < 0 || !(cfg.thcaG > 0) || cfg.otherG < 0 ||
    (cfg.cannabinoid !== undefined && !isAcidCannabinoid(cfg.cannabinoid))) return null;
  return cfg;
}
export function restoreTrackerPoints(readings: TrackerReading[], cfg: TrackerConfig): TrackerPoint[] {
  const setup = trackerSetup(cfg);
  let previous = 0;
  return readings.flatMap(p => {
    if (!Number.isSafeInteger(p.timestamp) || p.timestamp < previous) return [];
    previous = p.timestamp;
    const snapshot = trackerSnapshot(p.weightG,cfg,setup);
    return snapshot ? [{...p,snapshot}] : [];
  });
}
export interface TrackerIntervalRate {
  startTimestamp: number;
  endTimestamp: number;
  /** Average THC formation over the interval; the interval has no measured rate before it starts. */
  rateGph: number;
}/** One measured average rate per adjacent pair. No synthetic value is invented for the first reading. */
export function trackerIntervalRates(points: TrackerPoint[]): TrackerIntervalRate[] {
  const rates: TrackerIntervalRate[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1], cur = points[i];
    const spanHours = (cur.timestamp - prev.timestamp) / 3600000;
    if (!(spanHours > 0) || !Number.isFinite(spanHours)) continue;
    rates.push({ startTimestamp: prev.timestamp, endTimestamp: cur.timestamp,
      rateGph: (cur.snapshot.convertedThcG - prev.snapshot.convertedThcG) / spanHours });
  }
  return rates;
}
/** Trailing mean of measured interval rates, placed at the end of the latest interval in each window. Descriptive only. */
export function trailingRateTrend(intervals: TrackerIntervalRate[], windowSize = 3): Array<{ timestamp: number; rateGph: number }> {
  const size = Math.max(1, Math.floor(windowSize));
  return intervals.map((interval, i) => {
    const window = intervals.slice(Math.max(0, i - size + 1), i + 1);
    return { timestamp: interval.endTimestamp,
      rateGph: window.reduce((sum, item) => sum + item.rateGph, 0) / window.length };
  });
}
export interface TrackerWindowRate {
  targetMinutes: number;
  spanHours: number | null;
  rateGph: number | null;
}
export interface TrackerMilestone { percent: number; timestamp: number }
export interface TrackerEtaPoint { timestamp: number; remainingHours: number }
export interface TrackerAnalysis {
  elapsedHours: number | null;
  avgThcRateGph: number | null;
  intervalThcRateGph: number | null;
  previousIntervalThcRateGph: number | null;
  intervalRateChangeGph: number | null;
  intervalLossRateGph: number | null;
  estimatedRemainingHours: number | null;
  lastIntervalHours: number | null;
  massRebound: boolean;
  /** Descriptive rates over real lookback windows ending at the latest reading. Spans use actual timestamps. */
  windowRates: TrackerWindowRate[];
  sinceFirstRateGph: number | null;
  sinceFirstSpanHours: number | null;
  peakIntervalRateGph: number | null;
  peakIntervalEndTimestamp: number | null;
  milestones: TrackerMilestone[];
  /** Latest-interval linear ETA recomputed at each reading where it was defined. */
  linearEtaHistory: TrackerEtaPoint[];
  recentLinearEtaRange: { count: number; minHours: number; maxHours: number } | null;
  /** Duration-weighted average THC rate over the trailing 3 intervals. Null unless that window
   * spans at least 5 minutes and nets a positive change (near-zero spans would annualize
   * scale rounding into spurious rates, as with the run average above). */
  smoothedThcRateGph: number | null;
  smoothedSpanHours: number | null;
  /** Descriptive extrapolation from the smoothed rate. Distinct from the latest-interval ETA
   * and from the nonlinear modeled milestones; null whenever the smoothed rate is unavailable. */
  smoothedEstimatedRemainingHours: number | null;
}
export function smoothedEtaUnavailableReason(input: {
  intervalCount: number;
  spanHours: number | null;
  rateGph: number | null;
  completionPercent: number | null;
}): string {
  if (input.intervalCount < 3) return 'Needs at least 3 recorded intervals.';
  if (input.spanHours === null) return 'No smoothed estimate: a valid trailing time span is unavailable.';
  if (input.spanHours < 5 / 60) return 'No smoothed estimate: the trailing 3 intervals span less than 5 minutes.';
  if (input.rateGph === null || input.rateGph <= 0)
    return 'No smoothed estimate: the trailing 3 intervals show no positive net change.';
  if (input.completionPercent !== null && input.completionPercent >= 100)
    return 'No smoothed ETA: the modeled endpoint is reached, so no remaining amount is available to extrapolate.';
  return 'No smoothed ETA is available for this reading set.';
}
export function analyzeTrackerSeries(points: TrackerPoint[], cfg: TrackerConfig, startedAt: number): TrackerAnalysis {
  const setup = trackerSetup(cfg);
  const last = points.at(-1);
  const prev = points.at(-2);
  const elapsedHours = last && startedAt > 0 && last.timestamp > startedAt
    ? (last.timestamp - startedAt)/3600000 : null;
  // A single post-start measurement does not establish a trend: it may have
  // been taken after conversion already began. Never annualize near-zero
  // elapsed times into spurious six-figure g/h rates from one observation.
  const avgThcRateGph = last && prev && elapsedHours && elapsedHours > 0
    ? last.snapshot.convertedThcG/elapsedHours : null;
  const lastIntervalHours = last && prev && last.timestamp > prev.timestamp
    ? (last.timestamp-prev.timestamp)/3600000 : null;
  const intervalThcRateGph = last && prev && lastIntervalHours && lastIntervalHours > 0
    ? (last.snapshot.convertedThcG-prev.snapshot.convertedThcG)/lastIntervalHours : null;
  const intervalLossRateGph = last && prev && lastIntervalHours && lastIntervalHours > 0
    ? (last.snapshot.weightLossG-prev.snapshot.weightLossG)/lastIntervalHours : null;
  // A linear extrapolation, not an Arrhenius/first-order kinetic model.
  const estimatedRemainingHours = last && intervalThcRateGph !== null &&
    Number.isFinite(intervalThcRateGph) && intervalThcRateGph > 0 && last.snapshot.completion < 100
    ? (setup.expectedFinalThcG - last.snapshot.convertedThcG)/intervalThcRateGph : null;
  const intervals = trackerIntervalRates(points);
  const latestInterval = intervals.at(-1) ?? null;
  const previousInterval = intervals.at(-2) ?? null;
  const previousIntervalThcRateGph = previousInterval?.rateGph ?? null;
  const intervalRateChangeGph = latestInterval && previousInterval
    ? latestInterval.rateGph - previousInterval.rateGph : null;
  const peak = intervals.reduce<TrackerIntervalRate | null>((best, item) =>
    best && best.rateGph >= item.rateGph ? best : item, null);
  const windowRates = [15, 30].map(targetMinutes => {
    if (!last) return { targetMinutes, spanHours: null, rateGph: null };
    const anchor = last.timestamp - targetMinutes * 60000;
    const from = points.find(p => p.timestamp >= anchor) ?? null;
    if (!from || from.timestamp === last.timestamp) return { targetMinutes, spanHours: null, rateGph: null };
    const spanHours = (last.timestamp - from.timestamp) / 3600000;
    return { targetMinutes, spanHours,
      rateGph: (last.snapshot.convertedThcG - from.snapshot.convertedThcG) / spanHours };
  });
  const firstPoint = points[0];
  const sinceFirstSpanHours = firstPoint && last && last.timestamp > firstPoint.timestamp
    ? (last.timestamp - firstPoint.timestamp) / 3600000 : null;
  const sinceFirstRateGph = firstPoint && last && sinceFirstSpanHours && sinceFirstSpanHours > 0
    ? (last.snapshot.convertedThcG - firstPoint.snapshot.convertedThcG) / sinceFirstSpanHours : null;
  const milestones = [25, 50, 75].flatMap(percent => {
    const hit = points.find(p => p.snapshot.completion >= percent);
    return hit ? [{ percent, timestamp: hit.timestamp }] : [];
  });
  const linearEtaHistory = intervals.flatMap(interval => {
    const at = points.find(p => p.timestamp === interval.endTimestamp);
    if (!at || !(interval.rateGph > 0) || at.snapshot.completion >= 100) return [];
    const remainingHours = (setup.expectedFinalThcG - at.snapshot.convertedThcG) / interval.rateGph;
    return Number.isFinite(remainingHours) && remainingHours >= 0
      ? [{ timestamp: interval.endTimestamp, remainingHours }] : [];
  });
  // Smoothed rate: duration-weighted mean of the last 3 intervals, i.e. net converted change
  // from the reading 3 intervals back to the latest reading over their actual timestamp span.
  // Longer intervals therefore carry proportionally more weight; no literature rate is imposed.
  const smoothedFrom = intervals.length >= 3 ? points[points.length - 4] : undefined;
  const smoothedSpanHours = smoothedFrom && last && last.timestamp > smoothedFrom.timestamp
    ? (last.timestamp - smoothedFrom.timestamp) / 3600000 : null;
  const smoothedThcRateGph = smoothedFrom && last && smoothedSpanHours !== null &&
    smoothedSpanHours >= 5 / 60
    ? (last.snapshot.convertedThcG - smoothedFrom.snapshot.convertedThcG) / smoothedSpanHours : null;
  const smoothedEstimatedRemainingHours = last && smoothedThcRateGph !== null &&
    Number.isFinite(smoothedThcRateGph) && smoothedThcRateGph > 0 && last.snapshot.completion < 100
    ? (setup.expectedFinalThcG - last.snapshot.convertedThcG) / smoothedThcRateGph : null;
  const recent = linearEtaHistory.slice(-5);
  const recentLinearEtaRange = recent.length ? {
    count: recent.length,
    minHours: Math.min(...recent.map(item => item.remainingHours)),
    maxHours: Math.max(...recent.map(item => item.remainingHours)),
  } : null;
  return { elapsedHours,avgThcRateGph,intervalThcRateGph,previousIntervalThcRateGph,intervalRateChangeGph,intervalLossRateGph,
    estimatedRemainingHours,lastIntervalHours,
    massRebound: Boolean(last && prev && last.weightG > prev.weightG),
    windowRates, sinceFirstRateGph, sinceFirstSpanHours,
    peakIntervalRateGph: peak?.rateGph ?? null, peakIntervalEndTimestamp: peak?.endTimestamp ?? null,
    milestones, linearEtaHistory, recentLinearEtaRange,
    smoothedThcRateGph: smoothedThcRateGph !== null && smoothedThcRateGph > 0 ? smoothedThcRateGph : null,
    smoothedSpanHours, smoothedEstimatedRemainingHours };
}
export function trackerCSV(points: TrackerPoint[]): string {
  const header = 'index,timestamp_utc,vessel_mass_g,loss_g,completion_percent,remaining_thca_g,converted_thc_g,thca_percent,thc_percent,measured_temperature_c,technician_note';
  const csvCell=(value:string)=>{
    // Quote every free-text field; neutralize formulas when opened as spreadsheets.
    const safe=/^[=+@-]/.test(value.trimStart())?"'"+value:value;
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  return [header,...points.map((p,i)=>[
    i+1,new Date(p.timestamp).toISOString(),p.weightG,p.snapshot.weightLossG,
    p.snapshot.completion,p.snapshot.remainingThcaG,p.snapshot.convertedThcG,
    p.snapshot.thcaPct,p.snapshot.thcPct,
    p.temperatureC??'',csvCell(p.note??''),
    ].join(','))].join('\r\n')+'\r\n';
}

/** Preserve every measured balance value, including out-of-model observations. */
export function trackerRawCSV(readings:TrackerReading[],cfg:TrackerConfig|null,
  includeCompositionPercent=true):string {
  const setup=cfg?trackerSetup(cfg):null;
  const quote=(value:string)=>{
    const safe=/^[=+@-]/.test(value.trimStart())?"'"+value:value;
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  const header='index,timestamp_utc,vessel_mass_g,loss_g,completion_percent,remaining_thca_g,converted_thc_g,thca_percent,thc_percent,measured_temperature_c,technician_note,model_status,acidic_cannabinoid';
  return [header,...readings.map((r,i)=>{
    const snapshot=cfg&&setup?trackerSnapshot(r.weightG,cfg,setup):null;
    return [i+1,new Date(r.timestamp).toISOString(),r.weightG,
      setup?Number((setup.initialTotalG-r.weightG).toPrecision(12)):'',
      snapshot?.completion??'',snapshot?.remainingThcaG??'',snapshot?.convertedThcG??'',
       includeCompositionPercent?(snapshot?.thcaPct??''):'',
       includeCompositionPercent?(snapshot?.thcPct??''):'',r.temperatureC??'',
      quote(r.note??''),snapshot?'within_CO2_model':cfg?'outside_CO2_model':'baseline_unavailable',cfg?.cannabinoid??'THCa',
    ].join(',');
  })].join('\r\n')+'\r\n';
}
