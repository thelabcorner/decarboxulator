import { isAcidCannabinoid, type AcidCannabinoid } from './cannabinoids';
import type { CartridgeResult, AcidTreatment } from './cartridge';
import type { EdibleFormulaResult, EdibleMode } from './edibleFormula';

/**
 * One-time, same-device handoff from a formulation result into a fresh
 * progress tracker draft. It carries starting masses only. Vessel tare and
 * actual readings are always entered by the user in the tracker, and a run
 * is never started or modified by this payload.
 */
export const TRACKER_HANDOFF_KEY = 'decarboxulator-v4:tracker-handoff-v1';

export interface TrackerHandoffPayload {
  version: 1;
  source: 'cartridge' | 'extract' | 'edible';
  /** Starting acidic cannabinoid mass already in the vessel, g. */
  thcaG: number;
  /** Starting non-acid mass already in the vessel, g. Later additions such as terpenes are excluded. */
  otherG: number;
  cannabinoid: AcidCannabinoid;
  note: string;
}

export type TrackerHandoffResult =
  | { ok: true; payload: TrackerHandoffPayload }
  | { ok: false; reason: string };

function unsupported(reason: string): TrackerHandoffResult { return { ok: false, reason }; }

function build(source: TrackerHandoffPayload['source'], acidType: string, acidG: number,
  otherG: number, note: string): TrackerHandoffResult {
  if (!isAcidCannabinoid(acidType)) return unsupported('The selected acid is not supported by the progress tracker.');
  if (![acidG, otherG].every(Number.isFinite) || !(acidG > 0) || otherG < 0)
    return unsupported('The starting masses are not valid positive amounts.');
  return { ok: true, payload: { version: 1, source, thcaG: acidG, otherG, cannabinoid: acidType, note } };
}

/**
 * Cartridge and extract share this workbench. Starting compounds are the
 * modeled weigh-out masses. Terpenes are modeled as a later addition after
 * decarboxylation, so they are not carried into the tracker starting mass.
 */
export function buildCartridgeTrackerHandoff(result: CartridgeResult, acidTreatment: AcidTreatment,
  source: 'cartridge' | 'extract'): TrackerHandoffResult {
  if (acidTreatment !== 'convert')
    return unsupported('This formulation retains acidic cannabinoids, so there is no decarboxylation mass loss for the progress tracker to follow. Switch the formulation to assume full decarb to use this handoff.');
  const acidMasses = new Map<string, number>();
  let otherG = 0;
  for (const compound of result.compounds) {
    if (!(compound.inputWeightG > 0)) continue;
    if (isAcidCannabinoid(compound.type)) {
      acidMasses.set(compound.type, (acidMasses.get(compound.type) ?? 0) + compound.inputWeightG);
    } else if (compound.type !== 'Terpenes') {
      otherG += compound.inputWeightG;
    }
  }
  if (acidMasses.size === 0)
    return unsupported('This formulation has no acidic cannabinoid starting mass, so there is nothing for the progress tracker to follow.');
  if (acidMasses.size > 1)
    return unsupported(`This formulation contains more than one acidic cannabinoid (${[...acidMasses.keys()].join(', ')}). The progress tracker follows a single acid, so set up that run manually.`);
  const [acidType, acidG] = [...acidMasses.entries()][0];
  return build(source, acidType, acidG, otherG,
    `Started from the ${source} formulation starting weigh-out. Terpenes modeled as a later addition were not carried into the tracker. Enter the vessel tare and readings in the tracker.`);
}

/**
 * Edible handoff distinguishes labeled compound mass from gross ingredient
 * mass. In concentration mode the labeled acid amount is carried as the
 * starting acid and the remaining gross mass as other mass. In weight mode
 * the weighed compound masses are carried. Target-dose mode has no actual
 * weighed starting material, so it is not carried.
 */
export function buildEdibleTrackerHandoff(mode: EdibleMode, result: EdibleFormulaResult): TrackerHandoffResult {
  if (mode === 'desired')
    return unsupported('Target-dose mode back-solves an amount from a dose target. It does not specify an actual weighed starting material or its purity, so enter the tracker setup manually.');
  const acidMasses = new Map<string, number>();
  for (const [type, mg] of Object.entries(result.totals)) {
    if (mg > 0 && isAcidCannabinoid(type)) acidMasses.set(type, mg);
  }
  if (acidMasses.size === 0)
    return unsupported('This recipe has no acidic cannabinoid starting mass, so there is nothing for the progress tracker to follow.');
  if (acidMasses.size > 1)
    return unsupported(`This recipe contains more than one acidic cannabinoid (${[...acidMasses.keys()].join(', ')}). The progress tracker follows a single acid, so set up that run manually.`);
  const grossG = result.rows.reduce((sum, row) => sum + row.inputMaterialMg, 0) / 1000;
  const [acidType, acidMg] = [...acidMasses.entries()][0];
  const otherG = grossG - acidMg / 1000;
  if (otherG < -1e-9) return unsupported('The ingredient masses do not reconcile with the labeled compound amounts. Set up the tracker manually.');
  return build('edible', acidType, acidMg / 1000, Math.max(0, otherG),
    'Started from the edible formulation starting ingredients. Enter the vessel tare and readings in the tracker.');
}

export function parseTrackerHandoff(raw: string | null): TrackerHandoffPayload | null {
  if (!raw) return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const handoff = value as Partial<TrackerHandoffPayload>;
  if (handoff.version !== 1 || !['cartridge', 'extract', 'edible'].includes(handoff.source ?? '') ||
      !isAcidCannabinoid(handoff.cannabinoid) ||
      typeof handoff.thcaG !== 'number' || typeof handoff.otherG !== 'number' ||
      !Number.isFinite(handoff.thcaG) || !Number.isFinite(handoff.otherG) ||
      !(handoff.thcaG > 0) || handoff.otherG < 0 ||
      typeof handoff.note !== 'string' || handoff.note.length > 500) return null;
  return { version: 1, source: handoff.source as TrackerHandoffPayload['source'],
    thcaG: handoff.thcaG, otherG: handoff.otherG, cannabinoid: handoff.cannabinoid, note: handoff.note };
}

export function storeTrackerHandoff(payload: TrackerHandoffPayload): boolean {
  try { sessionStorage.setItem(TRACKER_HANDOFF_KEY, JSON.stringify(payload)); return true; }
  catch { return false; }
}
export function readTrackerHandoff(): TrackerHandoffPayload | null {
  try { return parseTrackerHandoff(sessionStorage.getItem(TRACKER_HANDOFF_KEY)); }
  catch { return null; }
}
export function clearTrackerHandoff(): void {
  try { sessionStorage.removeItem(TRACKER_HANDOFF_KEY); } catch { /* unavailable storage */ }
}
