/**
 * Agent-facing calculator contracts. Keyed by the canonical TOOLS ids, so the
 * record type fails the build when a calculator is added without an agent entry.
 * Every entry delegates to existing pure model functions; no formula is restated
 * here. Calculation uses only the values the caller passes and never reads stored
 * data. Saved records and stored workspace inputs are read by separate tools,
 * gated by the user's Browser agent access setting.
 */
import appManifest from '../../../package.json';
import { getTool, TOOLS } from '../site';
import { ACID_CANNABINOID_KEYS, cannabinoidChemistry, type AcidCannabinoid } from '../cannabinoids';
import {
  MAX_INPUT, UNITS, UNIT_KEYS, analyzeMassLoss, calculateBatch, convert, fromGrams,
  trackerSetup, trackerSnapshot, type Direction, type TrackerConfig, type UnitKey,
} from '../decarb';
import { analyzeTotalThc, type AssayBasis, type AssayFactor, type AssayUnit } from '../totalThc';
import { EDIBLE_COMPOUNDS, EDIBLE_UNITS, MAX_EDIBLE_ROWS, calculateEdibleFormula, type EdibleMode, type EdibleRow } from '../edibleFormula';
import { computePressure, convertTemp, type TempUnit } from '../pressure';
import { gaugeResolution, scaleResolution } from '../instrumentResolution';
import {
  PRESSURE_UNITS, TERPENES, boilingTemperature, pressurePa, saturationPressure,
  toKelvin as terpeneToKelvin, type EquilibriumPressureUnit, type EquilibriumTemperatureUnit,
} from '../terpeneEquilibrium';
import { calculateCartridge, calculateCartridgeFromInput, summarizeCartridgeStages, COMPOUND_TYPES, type AcidTreatment, type CompoundRow } from '../cartridge';
import { MAX_COMPOUND_ROWS } from '../workspacePayload';
import { pressureTracker, type PressureTrackerResult, type VentEvent } from '../pressureTracker';
import { MIXED_IDENTITIES, compositionSummary, observedChange, type MixedComponent } from '../mixedObservations';
import { MAX_MICRON_BOUNDARIES, nominalStack, summarizeFractions, type RecordedFraction } from '../micron';
import type { DecimalField, FieldIssue, FieldSpec, FieldSpecs } from './contract';

export const APP_VERSION: string = appManifest.version;
export type CalculatorId = (typeof TOOLS)[number]['id'];
type Values = Record<string, unknown>;
type Sources = Record<string, 'caller' | 'default'>;

export interface CalculationResult {
  id: string;
  label: string;
  value: number | null;
  unit: string | null;
}

export type RunOutcome =
  | {
    ok: true;
    results: CalculationResult[];
    warnings: string[];
    assumptions?: string[];
    /** Structured non-scalar output. Units are stated in key names or in the entry. */
    details?: Record<string, unknown>;
  }
  | { ok: false; message: string };

export interface AgentCalculatorSpec {
  /**
   * pure-model: formula inputs only. supplied-inputs: tracker or measurement logic
   * applied to values the caller passes in; nothing stored is read.
   */
  scope: 'pure-model' | 'supplied-inputs';
  /** Existing pure function(s) this entry delegates to, for provenance. */
  model: string;
  references: readonly string[];
  /**
   * Workspace storage key that get_current_workspace may read. Omitted for
   * calculators whose open workspace holds measurement or tracker records.
   */
  workspaceKey?: string;
  fields: FieldSpecs;
  example: Record<string, unknown>;
  assumptions: readonly string[];
  limitations: readonly string[];
  check?: (values: Values) => FieldIssue[];
  run: (values: Values, sources: Sources) => RunOutcome;
}

const num = (v: Values, key: string) => v[key] as number;
const str = (v: Values, key: string) => v[key] as string;
const grams = (v: Values, massKey: string) => num(v, massKey) * UNITS[str(v, 'unit') as UnitKey].toGrams;

const CANNABINOID: FieldSpec = {
  type: 'enum', values: ACID_CANNABINOID_KEYS,
  description: 'Acidic cannabinoid whose molar-mass ratio is applied. Required: results differ by cannabinoid, so no default is assumed.',
};
const MASS_UNIT: FieldSpec = { type: 'enum', values: UNIT_KEYS, description: 'Unit for mass inputs and mass outputs.' };
const massInput = (description: string): DecimalField => ({
  type: 'decimal', description, unit: 'selected mass unit (unit field)', min: 0, max: MAX_INPUT,
});
const percentInput = (description: string): DecimalField => ({ type: 'decimal', description, unit: '%', min: 0, max: 100 });
const positiveNumber = (description: string, unit: string, max: number = MAX_INPUT): DecimalField => ({
  type: 'decimal', description, unit, positive: true, max,
});
const nonNegativeNumber = (description: string, unit: string): DecimalField => ({
  type: 'decimal', description, unit, min: 0, max: MAX_INPUT,
});
const optionalNonNegative = (description: string, unit: string): DecimalField => ({
  type: 'decimal', description, unit, min: 0, max: MAX_INPUT, optional: true, defaultValue: null,
});

const CONVERSION_LIMITS = [
  'Theoretical mass balance at complete conversion, using mean molecular masses. Not reaction kinetics, not time or temperature dependence, and not guaranteed recovery.',
  'By-products, volatile losses, and incomplete conversion are not modeled.',
] as const;

function conversionCalculator(direction: Direction): AgentCalculatorSpec {
  const decarb = direction === 'decarb';
  return {
    scope: 'pure-model',
    model: 'src/lib/decarb.ts convert() with src/lib/cannabinoids.ts cannabinoidChemistry()',
    references: ['NRC Canada CBIS-1 (THCa, CBDa, CBGa, CBCa, CBNa mean molecular masses)'],
    workspaceKey: 'conversion',
    fields: {
      cannabinoid: CANNABINOID,
      unit: MASS_UNIT,
      mass: massInput(decarb
        ? 'Starting mass of the acidic cannabinoid.'
        : 'Target mass of the neutral cannabinoid. Output is the acidic starting mass needed for that target.'),
    },
    example: decarb ? { cannabinoid: 'THCa', unit: 'g', mass: 2 } : { cannabinoid: 'THCa', unit: 'g', mass: 1 },
    assumptions: decarb
      ? ['Complete conversion of the acidic form to its neutral form, applying the molar-mass ratio.']
      : ['Mass-equivalence planning: the acidic mass that would give the target neutral mass at complete conversion. This is not a reverse chemical reaction.'],
    limitations: decarb ? CONVERSION_LIMITS : [...CONVERSION_LIMITS, 'Neutral cannabinoids do not convert back to acidic forms.'],
    run: (v) => {
      const acid = str(v, 'cannabinoid') as AcidCannabinoid;
      const unit = str(v, 'unit') as UnitKey;
      const chem = cannabinoidChemistry(acid);
      const r = convert(grams(v, 'mass'), direction, acid);
      return {
        ok: true,
        results: [
          decarb
            ? { id: 'neutralMass', label: `${chem.neutral} produced at complete conversion (theoretical)`, value: fromGrams(r.outputGrams, unit), unit }
            : { id: 'acidMassEquivalent', label: `${chem.acid} starting mass equivalent to the target ${chem.neutral} mass`, value: fromGrams(r.outputGrams, unit), unit },
          { id: 'co2Mass', label: decarb ? 'Theoretical CO2 released' : 'Associated CO2 mass at complete conversion', value: fromGrams(r.co2Grams, unit), unit },
          { id: 'neutralMassFraction', label: `${chem.neutral} molar-mass ratio to ${chem.acid}`, value: chem.ratio * 100, unit: '%' },
        ],
        warnings: [],
      };
    },
  };
}

const TRACKER_CANNABINOID_LIMIT = 'Completion is inferred from CO2-equivalent mass loss only. Weight loss alone cannot confirm chemical conversion or completed processing.';

const CARTRIDGE_LIMITS = [
  'Theoretical decarboxylation and transfer loss are planning assumptions, not measured process yields.',
  'Warning flags are model outputs, not analytical tests of the blend.',
] as const;

function formulationCalculator(kind: 'cartridge' | 'extract'): AgentCalculatorSpec {
  const unitWord = kind === 'extract' ? 'extract portion' : 'cartridge';
  return {
    scope: 'pure-model',
    model: 'src/lib/cartridge.ts calculateCartridge() and calculateCartridgeFromInput()',
    references: ['Mass balance with per-compound parts; acidic-to-neutral conversion by molar-mass ratio'],
    workspaceKey: 'cartridge',
    fields: {
      batchMode: { type: 'enum', values: ['target', 'available'], description: 'target = solve the starting blend for a count of fills; available = fill count from a given starting blend.' },
      rows: {
        type: 'list', description: `Compound rows (1 to ${MAX_COMPOUND_ROWS}). Parts are relative ratios.`, minItems: 1, maxItems: MAX_COMPOUND_ROWS,
        item: {
          type: { type: 'enum', values: COMPOUND_TYPES, description: 'Compound type for this row.' },
          parts: nonNegativeNumber('Relative parts for this compound. Ratios; need not sum to 100.', 'parts'),
        },
      },
      cartCount: { type: 'integer', min: 1, max: 1_000_000_000, requiredWhen: { field: 'batchMode', equals: 'target' }, description: `Number of complete ${unitWord}s requested (target mode only).` },
      startingBatchG: { ...positiveNumber('Starting blend mass in grams (available mode only).', 'g'), requiredWhen: { field: 'batchMode', equals: 'available' } },
      cartCapacityG: positiveNumber(`Fill mass of one ${unitWord} in grams.`, 'g'),
      acidTreatment: { type: 'enum', values: ['convert', 'retain'], description: 'convert = acidic rows fully converted to neutral form; retain = acidic rows kept unconverted.' },
      transferLossPercent: { type: 'decimal', description: 'Proportional post-formulation handling loss (not reaction CO2 loss). Required; enter 0 to assume none.', unit: '%', min: 0, max: 99.99 },
    },
    example: {
      batchMode: 'available', startingBatchG: 10, cartCapacityG: 1, acidTreatment: 'convert', transferLossPercent: 0,
      rows: [{ type: 'THCa', parts: 85 }, { type: 'Terpenes', parts: 10 }, { type: 'CBN', parts: 5 }],
    },
    assumptions: [
      'Acidic rows are fully converted when acidTreatment is convert; they are kept unconverted when it is retain.',
      'Transfer loss is applied after formulation and is separate from reaction CO2 loss.',
    ],
    limitations: [...CARTRIDGE_LIMITS, 'Terpene volatility and retention during processing are not modeled.'],
    run: (v) => {
      const rows = v.rows as CompoundRow[];
      const treatment = str(v, 'acidTreatment') as AcidTreatment;
      const capacity = num(v, 'cartCapacityG');
      const loss = num(v, 'transferLossPercent');
      const result = str(v, 'batchMode') === 'target'
        ? calculateCartridge(rows, num(v, 'cartCount'), capacity, treatment, loss)
        : calculateCartridgeFromInput(rows, num(v, 'startingBatchG'), capacity, treatment, loss);
      if (!result) return { ok: false, message: 'The formulation model rejected these rows or quantities, for example when all parts are zero.' };
      const stages = summarizeCartridgeStages(result.compounds);
      const warnings: string[] = [];
      if (result.warnings.crystallization) warnings.push('Model warning flag: crystallization risk for this composition.');
      if (result.warnings.cbdCryst) warnings.push('Model warning flag: CBD crystallization risk for this composition.');
      if (result.warnings.terpenes) warnings.push('Model warning flag: terpene content for this composition.');
      return {
        ok: true,
        results: [
          { id: 'requiredOrAvailableBlend', label: 'Starting blend mass (target mode) or recoverable finished blend (available mode)', value: str(v, 'batchMode') === 'target' ? result.totalInputWeightG : result.recoverableWeightG, unit: 'g' },
          { id: 'effectiveCount', label: `Complete ${unitWord}s fillable`, value: result.effectiveCarts, unit: 'count' },
          { id: 'recoverableBlend', label: 'Recoverable finished blend after transfer loss', value: result.recoverableWeightG, unit: 'g' },
          { id: 'transferLoss', label: 'Transfer loss', value: result.transferLossG, unit: 'g' },
          { id: 'preTerpeneStarting', label: 'Starting mass before terpene addition', value: stages.preTerpeneStartingG, unit: 'g' },
          { id: 'terpeneAddition', label: 'Terpene mass to add', value: stages.terpeneAdditionG, unit: 'g' },
          { id: 'co2Released', label: 'Theoretical CO2 released by acidic conversion', value: stages.co2ReleasedG, unit: 'g' },
        ],
        warnings,
        details: {
          compounds: result.compounds.map(c => ({ type: c.type, finalType: c.finalType, inputWeightG: c.inputWeightG, finalWeightG: c.finalWeightG, finalPct: c.finalPct })),
          acidBreakdown: result.acidBreakdown,
        },
      };
    },
  };
}

const PRESSURE_LIMITS = [
  'Idealized screening model. Not a design pressure, vessel rating, or safe operating limit.',
  'Condensable vapors, temperature gradients, and changing pressure boundaries are excluded.',
] as const;

const CALCULATORS: Record<CalculatorId, AgentCalculatorSpec> = {
  conversion: conversionCalculator('decarb'),
  'reverse-conversion': conversionCalculator('reverse'),

  'total-thc': {
    scope: 'pure-model',
    model: 'src/lib/totalThc.ts analyzeTotalThc() with src/lib/decarb.ts potentialTotalThcPercent()',
    references: ['Molar-mass ratio 314.46 / 358.47 (NRC Canada CBIS-1)', '0.877 reporting convention used in published laboratory methods'],
    workspaceKey: 'total-thc',
    fields: {
      assayUnit: { type: 'enum', values: ['percent', 'mg-g'] satisfies AssayUnit[], description: 'Unit of both measured concentrations: % w/w or mg/g.' },
      assayBasis: { type: 'enum', values: ['as-received', 'dry'] satisfies AssayBasis[], description: 'Sample basis of both measured concentrations. Labels the measurements; does not convert them.' },
      assayFactor: { type: 'enum', values: ['molecular', 'reporting'] satisfies AssayFactor[], description: 'molecular = 314.46/358.47 ratio; reporting = 0.877 convention. Required: the two differ.' },
      thc: { type: 'decimal', description: 'Measured neutral delta-9 THC on the stated basis. Not a value already labeled total THC.', min: 0, max: { byField: 'assayUnit', limits: { percent: 100, 'mg-g': 1000 } } },
      thca: { type: 'decimal', description: 'Measured THCa on the same sample basis.', min: 0, max: { byField: 'assayUnit', limits: { percent: 100, 'mg-g': 1000 } } },
      moisturePercent: { type: 'decimal', description: 'Measured moisture of the as-received sample, used only to normalize to dry weight. Omit when unknown; the dry-weight total is then reported as unavailable.', unit: '%', min: 0, max: 100, optional: true, defaultValue: null },
    },
    example: { assayUnit: 'percent', assayBasis: 'as-received', assayFactor: 'molecular', thc: 1, thca: 20, moisturePercent: 10 },
    assumptions: [
      'Total potential THC = measured THC + THCa x conversion ratio, on a single sample basis.',
      'Dry-weight normalization divides by (1 - moisture) only when a moisture value is supplied and the basis is as received.',
    ],
    limitations: [
      'Calculates potential total THC from entered measurements. It is not a measured process yield, a legal compliance determination, or a measurement uncertainty.',
      'Below-quantitation results are not zero by default; enter measured values only.',
    ],
    check: (v) => typeof v.moisturePercent === 'number' && v.moisturePercent >= 100
      ? [{ field: 'moisturePercent', code: 'invalid', message: 'Moisture must be below 100%' }] : [],
    run: (v) => {
      const unit = str(v, 'assayUnit') as AssayUnit;
      const basis = str(v, 'assayBasis') as AssayBasis;
      const factor = str(v, 'assayFactor') as AssayFactor;
      const moisture = typeof v.moisturePercent === 'number' ? v.moisturePercent : null;
      const r = analyzeTotalThc(num(v, 'thc'), num(v, 'thca'), unit, basis, factor, basis === 'dry' ? null : moisture);
      if (!r) return { ok: false, message: 'THC and THCa cannot exceed 100% of the sample basis in combination.' };
      const warnings: string[] = [];
      if (basis === 'dry' && moisture !== null) warnings.push('Moisture was ignored because the report basis is dry weight.');
      if (basis === 'as-received' && moisture === null) warnings.push('No moisture supplied: dry-weight total is unavailable.');
      if (r.dryInconsistent) warnings.push('The measured cannabinoids exceed the stated dry matter. Check the report basis and moisture value.');
      return {
        ok: true,
        results: [
          { id: 'totalPotentialThc', label: 'Total potential delta-9 THC on the report basis', value: r.total, unit: '%' },
          { id: 'measuredThc', label: 'Measured delta-9 THC contribution', value: r.neutral, unit: '%' },
          { id: 'thcaEquivalent', label: 'THCa contribution as THC equivalent', value: r.equivalent, unit: '%' },
          { id: 'dryWeightTotal', label: 'Total potential delta-9 THC normalized to dry weight', value: r.dryTotal, unit: '%' },
        ],
        warnings,
      };
    },
  },

  batch: {
    scope: 'pure-model',
    model: 'src/lib/decarb.ts calculateBatch()',
    references: ['NRC Canada CBIS-1 (mean molecular masses)'],
    workspaceKey: 'batch',
    fields: {
      cannabinoid: CANNABINOID,
      unit: MASS_UNIT,
      mass: massInput('Starting batch mass.'),
      acidPercent: percentInput('Measured mass percentage of the acidic cannabinoid before heating.'),
    },
    example: { cannabinoid: 'THCa', unit: 'g', mass: 100, acidPercent: 85 },
    assumptions: [
      'Complete conversion of the acidic cannabinoid; only the CO2 from that conversion is subtracted from the batch.',
      'No neutral cannabinoid is present before heating; all other mass is unchanged.',
    ],
    limitations: [
      'Theoretical mass balance only. Not a kinetics prediction.',
      'Additional volatile losses, degradation, and by-products are not modeled.',
    ],
    run: (v) => {
      const unit = str(v, 'unit') as UnitKey;
      const b = calculateBatch(grams(v, 'mass'), num(v, 'acidPercent'), str(v, 'cannabinoid') as AcidCannabinoid);
      return {
        ok: true,
        results: [
          { id: 'acidMassBefore', label: 'Acidic cannabinoid mass before heating', value: fromGrams(b.thcaGrams, unit), unit },
          { id: 'neutralMass', label: 'Neutral cannabinoid produced at complete conversion (theoretical)', value: fromGrams(b.thcGrams, unit), unit },
          { id: 'co2Mass', label: 'Theoretical CO2 released', value: fromGrams(b.co2Grams, unit), unit },
          { id: 'finalBatchMass', label: 'Final batch mass after CO2 loss', value: fromGrams(b.finalWeightGrams, unit), unit },
          { id: 'finalNeutralPercent', label: 'Neutral cannabinoid concentration in the final batch', value: b.finalThcPercent, unit: '%' },
        ],
        warnings: [],
      };
    },
  },

  analysis: {
    scope: 'pure-model',
    model: 'src/lib/decarb.ts analyzeMassLoss()',
    references: ['NRC Canada CBIS-1 (mean molecular masses)'],
    workspaceKey: 'analysis',
    fields: {
      cannabinoid: CANNABINOID,
      unit: MASS_UNIT,
      initialMass: massInput('Sample mass before heating.'),
      finalMass: massInput('Sample mass after heating. Must not exceed the initial mass.'),
    },
    example: { cannabinoid: 'THCa', unit: 'g', initialMass: 50, finalMass: 46.25 },
    assumptions: ['All measured mass loss is CO2 from the selected acidic cannabinoid.'],
    limitations: [
      'Mass-loss estimate, not a validated potency assay.',
      'Water, terpenes, solvents, other acidic cannabinoids, and incomplete reactions confound mass loss. Results are invalid when the loss exceeds the maximum CO2 loss.',
    ],
    run: (v) => {
      const unit = str(v, 'unit') as UnitKey;
      const acid = str(v, 'cannabinoid') as AcidCannabinoid;
      const a = analyzeMassLoss(grams(v, 'initialMass'), grams(v, 'finalMass'), acid);
      if (!a) {
        return {
          ok: false,
          message: `The mass change cannot be explained by ${cannabinoidChemistry(acid).acid} CO2 loss alone. Check the sample masses (zero initial mass, final mass above initial, or loss above the maximum CO2 loss) and other volatile losses.`,
        };
      }
      return {
        ok: true,
        results: [
          { id: 'estimatedAcidPercent', label: 'Estimated acidic cannabinoid in the original sample', value: a.thcaPercent, unit: '%' },
          { id: 'acidMassEstimate', label: 'Estimated acidic cannabinoid mass in the original sample', value: fromGrams(a.thcaGrams, unit), unit },
          { id: 'neutralMassEstimate', label: 'Estimated neutral cannabinoid after conversion', value: fromGrams(a.thcGrams, unit), unit },
          { id: 'observedLoss', label: 'Observed mass loss', value: fromGrams(a.lossGrams, unit), unit },
          { id: 'maxCo2Loss', label: 'Maximum CO2 loss explainable by the acid', value: fromGrams(a.maxLossGrams, unit), unit },
          { id: 'finalNeutralPercent', label: 'Estimated neutral cannabinoid in the final sample', value: a.thcPercentAfter, unit: '%' },
        ],
        warnings: ['This is not a validated potency assay. Assumes all lost mass was CO2 from the selected acid.'],
      };
    },
  },

  edibles: {
    scope: 'pure-model',
    model: 'src/lib/edibleFormula.ts calculateEdibleFormula()',
    references: ['NRC Canada CBIS-1 (mean molecular masses)'],
    workspaceKey: 'edibles',
    fields: {
      mode: { type: 'enum', values: ['weight', 'concentration', 'desired'] satisfies EdibleMode[], description: 'weight = material mass; concentration = material mass x percent; desired = input material required for a target dose per batch.' },
      servings: { type: 'integer', description: 'Number of servings the batch is divided into.', min: 1, max: 1_000_000_000 },
      conversionPercent: percentInput('Assumed percentage of acidic cannabinoid converted to neutral form. A user assumption, not transferable kinetics.'),
      recoveryPercent: percentInput('Assumed post-processing recovery percentage for THCa and THC rows.'),
      rows: {
        type: 'list', description: `Ingredient rows (1 to ${MAX_EDIBLE_ROWS}).`, minItems: 1, maxItems: MAX_EDIBLE_ROWS,
        item: {
          type: { type: 'enum', values: EDIBLE_COMPOUNDS, description: 'Compound type for this row.' },
          weight: nonNegativeNumber('Material mass in the row unit (weight and concentration modes).', 'row unit'),
          unit: { type: 'enum', values: Object.keys(EDIBLE_UNITS), description: 'Unit for this row weight.' },
          percent: percentInput('Percentage of the material that is the compound (concentration mode); 100 otherwise.'),
          target: nonNegativeNumber('Target dose in mg per batch (desired mode).', 'mg'),
        },
      },
    },
    example: {
      mode: 'weight', servings: 10, conversionPercent: 100, recoveryPercent: 100,
      rows: [{ type: 'THCa', weight: 3.5, unit: 'g', percent: 100, target: 10 }],
    },
    assumptions: [
      'The conversion percentage is a caller-supplied assumption. Each acidic row applies its molar-mass ratio.',
      'Recovery applies to THCa and THC rows only; other acidic rows do not inherit THC retention.',
    ],
    limitations: [
      'Modeled potential THC, not measured dose. Not a dosing or safety recommendation.',
      'Kinetic conversion during cooking or baking is not modeled.',
    ],
    run: (v) => {
      const mode = str(v, 'mode') as EdibleMode;
      const r = calculateEdibleFormula(mode, v.rows as EdibleRow[], num(v, 'servings'), num(v, 'conversionPercent'), num(v, 'recoveryPercent'));
      if (!r) {
        return { ok: false, message: 'The edible formula rejected these inputs, for example a positive desired-dose target on a row whose conversion or recovery is zero.' };
      }
      return {
        ok: true,
        results: [
          { id: 'totalThcMg', label: 'Modeled total active THC per batch', value: r.totalThcMg, unit: 'mg' },
          { id: 'perServingThcMg', label: 'Modeled active THC per serving', value: r.perServingThcMg, unit: 'mg' },
          { id: 'thcaDerivedThcMg', label: 'THC modeled from acidic rows', value: r.thcaDerivedThcMg, unit: 'mg' },
          { id: 'directThcMg', label: 'THC from neutral rows', value: r.directThcMg, unit: 'mg' },
          { id: 'rawThcaMg', label: 'Raw THCa mass in all rows', value: r.rawThcaMg, unit: 'mg' },
          ...r.rows.flatMap((row, i) => [
            { id: `row${i}.inputMaterialMg`, label: `Input material for row ${i + 1} (${row.type})`, value: row.inputMaterialMg, unit: 'mg' },
            { id: `row${i}.outputMg`, label: `Modeled neutral output for row ${i + 1} (${row.outputType})`, value: row.outputMg, unit: 'mg' },
          ]),
        ],
        warnings: mode === 'desired' ? ['Desired mode reports the input material required for the target; it is not a measured dose.'] : [],
      };
    },
  },

  pressure: {
    scope: 'pure-model',
    model: 'src/lib/pressure.ts computePressure() with src/lib/cannabinoids.ts cannabinoidChemistry()',
    references: ['Ideal gas law with R = 8.31446261815324 J/(mol K)', 'NRC Canada CBIS-1 (mean molecular masses)'],
    workspaceKey: 'pressure',
    fields: {
      cannabinoid: CANNABINOID,
      massG: positiveNumber('Sample mass in grams.', 'g'),
      thcaPercent: percentInput('Acidic cannabinoid percentage of the sample.'),
      temperatureUnit: { type: 'enum', values: ['F', 'C', 'K'], description: 'Unit for the process and seal temperatures.' },
      temperature: { type: 'temperature', unitField: 'temperatureUnit', description: 'Process temperature of the sealed headspace. Must be above absolute zero.' },
      sealTemperature: { type: 'temperature', unitField: 'temperatureUnit', description: 'Temperature when the headspace was sealed. Required; the model is sensitive to it.' },
      headspaceFloz: positiveNumber('Free gas volume at process conditions in US fluid ounces. Not the nominal container capacity.', 'fl oz', 1_000_000),
      ambientPsia: positiveNumber('Ambient absolute pressure used as the gauge reference.', 'psia'),
      initialPressurePsia: nonNegativeNumber('Absolute pressure of the sealed gas at seal temperature. Below ambient indicates a vacuum seal.', 'psia'),
      conversionPercent: percentInput('Assumed percentage of the acidic cannabinoid that converts and releases CO2.'),
    },
    example: {
      cannabinoid: 'THCa', massG: 28, thcaPercent: 85, temperatureUnit: 'F', temperature: 240, sealTemperature: 70,
      headspaceFloz: 16, ambientPsia: 14.6959488, initialPressurePsia: 14.6959488, conversionPercent: 100,
    },
    assumptions: [
      'Ideal gas in a rigid, fixed, sealed headspace with no gas exchange.',
      'The specified fraction of acid converts and releases CO2 by stoichiometry; no other gas generation, condensable vapor, or sample displacement is modeled.',
      'Temperature is uniform across the headspace and the pressure boundary does not change. Optional Henry-law dissolution is not included in V1.',
    ],
    limitations: PRESSURE_LIMITS,
    run: (v) => {
      const unit = str(v, 'temperatureUnit') as TempUnit;
      const cannabinoid = str(v, 'cannabinoid') as AcidCannabinoid;
      const p = computePressure({
        weightG: num(v, 'massG'), thcaPct: num(v, 'thcaPercent'),
        tempValue: num(v, 'temperature'), tempUnit: unit,
        headspaceFloz: num(v, 'headspaceFloz'),
        sealTempF: convertTemp(num(v, 'sealTemperature'), unit, 'F'),
        ambientPsi: num(v, 'ambientPsia'), sealPsi: num(v, 'initialPressurePsia'),
        efficiency: num(v, 'conversionPercent') / 100, cannabinoid,
      });
      if (!p) return { ok: false, message: 'The pressure model rejected these inputs, for example a non-physical temperature or a non-positive headspace.' };
      const acid = cannabinoidChemistry(cannabinoid).acid;
      return {
        ok: true,
        results: [
          { id: 'pressureGauge', label: 'Gauge pressure relative to the ambient reference', value: p.pGaugePsi, unit: 'psi' },
          { id: 'pressureAbsolute', label: 'Absolute pressure at process temperature', value: p.pAbsPsi, unit: 'psia' },
          { id: 'thermalRiseGauge', label: 'Heating-only rise of the trapped gas', value: p.pThermalGaugePsi, unit: 'psi' },
          { id: 'co2PartialPressure', label: 'CO2 partial pressure', value: p.pCo2Psi, unit: 'psi' },
          { id: 'initialGasAbsolute', label: 'Trapped-gas absolute pressure at process temperature', value: p.pAirPsi, unit: 'psia' },
          { id: 'acidMass', label: `${acid} mass in the sample`, value: p.thcaG, unit: 'g' },
          { id: 'co2Mass', label: 'CO2 mass evolved after the conversion assumption', value: p.co2G, unit: 'g' },
          { id: 'co2Moles', label: 'CO2 moles evolved after the conversion assumption', value: p.nCo2Mol, unit: 'mol' },
        ],
        warnings: ['Idealized screening estimate. Not a design pressure, vessel rating, or safe operating limit.'],
      };
    },
  },

  'scale-resolution': {
    scope: 'pure-model',
    model: 'src/lib/instrumentResolution.ts scaleResolution()',
    references: ['Worst-case half-increment quantization of a digital balance reading'],
    workspaceKey: 'scale-resolution',
    fields: {
      cannabinoid: CANNABINOID,
      sampleMassG: positiveNumber('Sample mass in grams.', 'g'),
      acidPercent: positiveNumber('Acidic cannabinoid percentage of the sample.', '%', 100),
      minimumTargetPp: positiveNumber('Minimum apparent-progress sensitivity to resolve, in percentage points.', 'pp', 100),
      recommendedTargetPp: positiveNumber('Recommended apparent-progress sensitivity, in percentage points. Must be smaller than the minimum.', 'pp', 100),
    },
    example: { cannabinoid: 'THCa', sampleMassG: 10, acidPercent: 80, minimumTargetPp: 1, recommendedTargetPp: 0.1 },
    assumptions: ['A digital reading with increment d is taken as plus or minus d/2 around the rounded value.'],
    limitations: [
      'Bounds display quantization only. Not metrological accuracy, precision, noise, or temperature uncertainty.',
      'Targets describe apparent CO2-based progress, not chemical conversion or completed processing.',
    ],
    check: (v) => num(v, 'recommendedTargetPp') >= num(v, 'minimumTargetPp')
      ? [{ field: 'recommendedTargetPp', code: 'invalid', message: 'Recommended target must be smaller than the minimum target' }] : [],
    run: (v) => {
      const r = scaleResolution({
        sampleMassG: num(v, 'sampleMassG'), acidPercent: num(v, 'acidPercent'),
        minimumTargetPp: num(v, 'minimumTargetPp'), recommendedTargetPp: num(v, 'recommendedTargetPp'),
        cannabinoid: str(v, 'cannabinoid') as AcidCannabinoid,
      });
      if (!r) return { ok: false, message: 'The resolution model rejected these inputs.' };
      return {
        ok: true,
        results: [
          { id: 'minimumReadability', label: 'Minimum balance increment for the minimum target', value: r.minimumStep, unit: 'g' },
          { id: 'recommendedReadability', label: 'Recommended balance increment for the recommended target', value: r.recommendedStep, unit: 'g' },
          { id: 'theoreticalCo2', label: 'Theoretical CO2 at complete conversion', value: r.theoreticalCo2G, unit: 'g' },
          { id: 'percentagePointsPerGram', label: 'Worst-case apparent progress change per 1 g increment', value: r.percentagePointsPerUnit, unit: 'pp/g' },
        ],
        warnings: [],
      };
    },
  },

  'gauge-resolution': {
    scope: 'pure-model',
    model: 'src/lib/instrumentResolution.ts gaugeResolution()',
    references: ['Ideal gas law; worst-case half-increment quantization of pressure and temperature readings'],
    workspaceKey: 'gauge-resolution',
    fields: {
      cannabinoid: CANNABINOID,
      sampleMassG: positiveNumber('Sample mass in grams.', 'g'),
      acidPercent: positiveNumber('Acidic cannabinoid percentage of the sample.', '%', 100),
      headspaceFloz: positiveNumber('Free gas volume in US fluid ounces.', 'fl oz', 1_000_000),
      initialTempC: nonNegativeNumber('Headspace temperature at seal, in degrees Celsius.', 'C'),
      currentTempC: nonNegativeNumber('Headspace temperature at the reading, in degrees Celsius.', 'C'),
      minimumTargetPp: positiveNumber('Minimum apparent-progress sensitivity to resolve, in percentage points.', 'pp', 100),
      recommendedTargetPp: positiveNumber('Recommended apparent-progress sensitivity, in percentage points. Must be smaller than the minimum.', 'pp', 100),
      vents: {
        type: 'list', optional: true, defaultValue: [], minItems: 0, maxItems: 100,
        description: 'Measured vent events. Omit for a sealed headspace (no vent events; reported as a default).',
        item: {
          count: { type: 'integer', description: 'Number of identical vents.', min: 1, max: 500 },
          beforeTempC: nonNegativeNumber('Temperature before the vent, in degrees Celsius.', 'C'),
          afterTempC: nonNegativeNumber('Temperature after the vent, in degrees Celsius.', 'C'),
        },
      },
    },
    example: {
      cannabinoid: 'THCa', sampleMassG: 10, acidPercent: 80, headspaceFloz: 16,
      initialTempC: 21, currentTempC: 110, minimumTargetPp: 1, recommendedTargetPp: 0.1,
    },
    assumptions: [
      'Ideal gas in a sealed headspace unless vent events are supplied; each vent reuses the supplied endpoint temperatures for its count.',
      'Worst-case bound: half-increment quantization at each independent reading, summed in absolute value.',
    ],
    limitations: [
      'Bounds pressure and temperature readout quantization only. Not gauge accuracy, sensor noise, or calibration uncertainty.',
      'Targets describe apparent CO2-based progress, not chemical conversion or completed processing.',
    ],
    check: (v) => num(v, 'recommendedTargetPp') >= num(v, 'minimumTargetPp')
      ? [{ field: 'recommendedTargetPp', code: 'invalid', message: 'Recommended target must be smaller than the minimum target' }] : [],
    run: (v, sources) => {
      const vents = v.vents as { count: number; beforeTempC: number; afterTempC: number }[];
      const r = gaugeResolution({
        sampleMassG: num(v, 'sampleMassG'), acidPercent: num(v, 'acidPercent'),
        headspaceFloz: num(v, 'headspaceFloz'),
        initialTempC: num(v, 'initialTempC'), currentTempC: num(v, 'currentTempC'),
        minimumTargetPp: num(v, 'minimumTargetPp'), recommendedTargetPp: num(v, 'recommendedTargetPp'),
        cannabinoid: str(v, 'cannabinoid') as AcidCannabinoid, vents: vents.map(vent => ({ ...vent })),
      });
      if (!r) return { ok: false, message: 'The gauge resolution model rejected these inputs, for example when vent events exceed 500 in total.' };
      return {
        ok: true,
        results: [
          { id: 'minimumReadability', label: 'Minimum gauge increment for the minimum target', value: r.minimumStep, unit: 'psi' },
          { id: 'recommendedReadability', label: 'Recommended gauge increment for the recommended target', value: r.recommendedStep, unit: 'psi' },
          { id: 'theoreticalCo2', label: 'Theoretical CO2 at complete conversion', value: r.theoreticalCo2G, unit: 'g' },
          { id: 'percentagePointsPerPsi', label: 'Worst-case apparent progress change per 1 psi increment', value: r.percentagePointsPerUnit, unit: 'pp/psi' },
        ],
        warnings: [],
        assumptions: sources.vents === 'default' ? ['No vent events supplied: sealed accounting was used.'] : [],
      };
    },
  },

  'terpene-equilibrium': {
    scope: 'pure-model',
    model: 'src/lib/terpeneEquilibrium.ts saturationPressure() and boilingTemperature()',
    references: [...new Set(TERPENES.map(t => t.source))],
    workspaceKey: 'terpene-equilibrium',
    fields: {
      compound: { type: 'enum', values: TERPENES.map(t => t.id), description: 'Pure terpene or oxygenated terpene with a published correlation.' },
      mode: { type: 'enum', values: ['vapor-pressure', 'boiling-point'], description: 'vapor-pressure: temperature in, saturation pressure out. boiling-point: pressure in, saturation temperature out.' },
      temperatureUnit: { type: 'enum', values: ['C', 'F', 'K'], description: 'Unit of the temperature input (vapor-pressure mode).', requiredWhen: { field: 'mode', equals: 'vapor-pressure' } },
      temperature: { type: 'temperature', unitField: 'temperatureUnit', description: 'Temperature for vapor-pressure mode.', requiredWhen: { field: 'mode', equals: 'vapor-pressure' } },
      pressureUnit: { type: 'enum', values: Object.keys(PRESSURE_UNITS), description: 'Unit of the pressure input (boiling-point mode).', requiredWhen: { field: 'mode', equals: 'boiling-point' } },
      pressure: { ...positiveNumber('Pressure for boiling-point mode, in the stated unit.', 'pressureUnit'), requiredWhen: { field: 'mode', equals: 'boiling-point' } },
    },
    example: { compound: 'myrcene', mode: 'vapor-pressure', temperatureUnit: 'C', temperature: 150 },
    assumptions: ['Pure-liquid saturation correlation for the named compound, applied only within its published temperature range.'],
    limitations: [
      'Pure-liquid vapor pressure only. No mixture equilibrium, no extrapolation outside the published range, and no mass-loss prediction.',
      'Equality tolerances are numerical, not experimental uncertainty.',
    ],
    run: (v) => {
      const model = TERPENES.find(t => t.id === str(v, 'compound'));
      if (!model) return { ok: false, message: 'Unknown terpene correlation.' };
      const rangeWarning = (status: string) => status === 'in-range'
        ? []
        : [`Outside the published correlation range of ${model.minK} to ${model.maxK} K for ${model.name} (status: ${status}); no value is reported.`];
      if (str(v, 'mode') === 'vapor-pressure') {
        const tK = terpeneToKelvin(num(v, 'temperature'), str(v, 'temperatureUnit') as EquilibriumTemperatureUnit);
        const r = saturationPressure(model, tK);
        return {
          ok: true,
          results: [
            { id: 'saturationVaporPressure', label: `${model.name} pure-liquid saturation vapor pressure`, value: r.value, unit: 'Pa' },
            { id: 'temperature', label: 'Evaluated temperature', value: tK, unit: 'K' },
          ],
          warnings: rangeWarning(r.status),
        };
      }
      const p = pressurePa(num(v, 'pressure'), str(v, 'pressureUnit') as EquilibriumPressureUnit);
      if (p === null) return { ok: false, message: 'Pressure must be a positive value in the selected unit.' };
      const r = boilingTemperature(model, p);
      return {
        ok: true,
        results: [
          { id: 'saturationTemperature', label: `${model.name} pure-liquid saturation temperature at the entered pressure`, value: r.value, unit: 'K' },
          { id: 'saturationTemperatureC', label: `${model.name} saturation temperature`, value: r.value === null ? null : r.value - 273.15, unit: 'C' },
        ],
        warnings: rangeWarning(r.status),
      };
    },
  },

  tracker: {
    scope: 'supplied-inputs',
    model: 'src/lib/decarb.ts trackerSetup() and trackerSnapshot()',
    references: ['Theoretical CO2 loss from the molar-mass ratio'],
    fields: {
      cannabinoid: CANNABINOID,
      tareG: nonNegativeNumber('Container (tare) mass in grams.', 'g'),
      thcaG: positiveNumber('Initial acidic cannabinoid mass in grams.', 'g'),
      otherG: nonNegativeNumber('Other non-volatile mass in grams.', 'g'),
      weighings: {
        type: 'list', description: 'Vessel weighings in order (container plus contents). Each is evaluated independently; none is stored.',
        minItems: 1, maxItems: 100,
        item: { weightG: positiveNumber('Vessel weight in grams, including the tare.', 'g') },
      },
    },
    example: { cannabinoid: 'THCa', tareG: 5, thcaG: 2, otherG: 0.5, weighings: [{ weightG: 7.45 }, { weightG: 7.3 }] },
    assumptions: ['The initial mass is the tare plus acidic cannabinoid plus other mass; all weight lost is CO2 from the acidic cannabinoid.'],
    limitations: [TRACKER_CANNABINOID_LIMIT, 'Readings outside the physical bounds of the model are rejected rather than clamped.'],
    run: (v: Values) => {
      const cfg: TrackerConfig = {
        tareG: num(v, 'tareG'), thcaG: num(v, 'thcaG'), otherG: num(v, 'otherG'),
        cannabinoid: str(v, 'cannabinoid') as AcidCannabinoid,
      };
      const setup = trackerSetup(cfg);
      const weighings = v.weighings as { weightG: number }[];
      const rejected: number[] = [];
      const readings = weighings.map((w, index) => {
        const snap = trackerSnapshot(w.weightG, cfg, setup);
        if (!snap) { rejected.push(index); return { index, weightG: w.weightG, status: 'rejected' }; }
        return {
          index, weightG: w.weightG, status: 'ok',
          completionPercent: snap.completion, weightLossG: snap.weightLossG,
          remainingAcidG: snap.remainingThcaG, convertedNeutralG: snap.convertedThcG,
        };
      });
      return {
        ok: true,
        results: [
          { id: 'initialTotal', label: 'Expected initial vessel weight (tare + acid + other)', value: setup.initialTotalG, unit: 'g' },
          { id: 'expectedCo2Loss', label: 'Theoretical CO2 loss at complete conversion', value: setup.expectedCo2LossG, unit: 'g' },
          { id: 'expectedNeutral', label: 'Expected neutral cannabinoid at complete conversion', value: setup.expectedFinalThcG, unit: 'g' },
        ],
        warnings: rejected.length
          ? [`${rejected.length} weighing(s) rejected (index ${rejected.join(', ')}): weight above the expected initial total, or loss above the theoretical CO2 loss.`]
          : [],
        details: { readings },
      };
    },
  },

  'pressure-tracker': {
    scope: 'supplied-inputs',
    model: 'src/lib/pressureTracker.ts pressureTracker()',
    references: ['Ideal gas law with temperature-corrected inventories', 'Well-mixed vent discharge model'],
    workspaceKey: 'pressure-tracker',
    fields: {
      cannabinoid: CANNABINOID,
      mode: { type: 'enum', values: ['seal', 'vent'], description: 'seal = sealed headspace; vent = measured vent events are included.' },
      sampleG: positiveNumber('Sample mass in grams.', 'g'),
      acidPercent: positiveNumber('Acidic cannabinoid percentage of the sample.', '%', 100),
      headspaceFloz: positiveNumber('Free gas volume in US fluid ounces.', 'fl oz', 1_000_000),
      ambientPsia: positiveNumber('Measured ambient absolute pressure.', 'psia'),
      initialPsia: nonNegativeNumber('Absolute pressure at seal.', 'psia'),
      initialTempC: nonNegativeNumber('Temperature at seal, degrees Celsius.', 'C'),
      currentPsia: nonNegativeNumber('Absolute pressure at the reading.', 'psia'),
      currentTempC: nonNegativeNumber('Temperature at the reading, degrees Celsius.', 'C'),
      targetPercent: percentInput('Target apparent progress for the target pressure calculation.'),
      vents: {
        type: 'list', optional: true, defaultValue: [], minItems: 0, maxItems: 100,
        description: 'Vent events (vent mode only). Omit for seal mode.',
        item: {
          beforePsia: nonNegativeNumber('Absolute pressure before the vent.', 'psia'),
          afterPsia: nonNegativeNumber('Absolute pressure after the vent.', 'psia'),
          beforeTempC: nonNegativeNumber('Temperature before the vent, degrees Celsius.', 'C'),
          afterTempC: nonNegativeNumber('Temperature after the vent, degrees Celsius.', 'C'),
          count: { type: 'integer', min: 1, max: 500, description: 'Number of identical vent cycles; counts above 1 are an explicit approximation.' },
        },
      },
    },
    example: {
      cannabinoid: 'THCa', mode: 'seal', sampleG: 28, acidPercent: 85, headspaceFloz: 16, ambientPsia: 14.6959488,
      initialPsia: 14.6959488, initialTempC: 21, currentPsia: 20, currentTempC: 110, targetPercent: 100,
    },
    assumptions: [
      'Ideal gas in a fixed headspace; the initial trapped gas is CO2-free.',
      'Dissolved CO2 equilibrium is not included in V1 (the UI default is off).',
    ],
    limitations: [
      'Apparent CO2-equivalent progress only. Not a safety model and not a vessel rating.',
      'Instrument step sizes describe readout resolution, not accuracy.',
    ],
    check: (v) => v.mode === 'seal' && Array.isArray(v.vents) && v.vents.length > 0
      ? [{ field: 'vents', code: 'not_allowed', message: 'Vent events apply only when mode is vent' }] : [],
    run: (v) => {
      const mode = str(v, 'mode') as 'seal' | 'vent';
      const ventRows = v.vents as { beforePsia: number; afterPsia: number; beforeTempC: number; afterTempC: number; count: number }[];
      const vents: VentEvent[] = ventRows.map(e => ({
        beforePsi: e.beforePsia, afterPsi: e.afterPsia, beforeTempC: e.beforeTempC, afterTempC: e.afterTempC, count: e.count,
      }));
      const r: PressureTrackerResult | null = pressureTracker({
        mode, sampleG: num(v, 'sampleG'), acidPercent: num(v, 'acidPercent'),
        cannabinoid: str(v, 'cannabinoid') as AcidCannabinoid, headspaceFloz: num(v, 'headspaceFloz'),
        initialPsi: num(v, 'initialPsia'), initialTempC: num(v, 'initialTempC'),
        currentPsi: num(v, 'currentPsia'), currentTempC: num(v, 'currentTempC'),
        targetPercent: num(v, 'targetPercent'), vents: mode === 'vent' ? vents : undefined,
      }, num(v, 'ambientPsia'));
      if (!r) {
        return { ok: false, message: 'The pressure tracker rejected these readings, for example a vent that did not reduce pressure or a total of more than 500 vent cycles.' };
      }
      const warnings: string[] = ['Screening estimate. Not a safety limit.'];
      if (r.status === 'below-baseline') warnings.push('Apparent progress is below the baseline. The readings are inconsistent with the initial gas state or the vent accounting.');
      if (r.status === 'above-theoretical') warnings.push('Apparent progress exceeds 100% of theoretical CO2. The readings are inconsistent with the stated sample or conversion.');
      if (r.isCountedApproximation) warnings.push('Counted vent events assume identical cycles; this is an approximation.');
      return {
        ok: true,
        results: [
          { id: 'apparentPercent', label: 'Apparent CO2-equivalent progress', value: r.apparentPercent, unit: '%' },
          { id: 'theoreticalCo2', label: 'Theoretical CO2 at complete conversion', value: r.theoreticalCo2G, unit: 'g' },
          { id: 'co2Equivalent', label: 'CO2-equivalent mass generated (inferred)', value: r.co2EquivalentG, unit: 'g' },
          { id: 'targetPressureGauge', label: 'Gauge pressure at the target progress, if no further vents', value: r.targetPressureGaugePsi, unit: 'psi' },
          { id: 'percentagePointsPerPsi', label: 'Readout sensitivity: apparent progress per current-pressure psi', value: r.percentagePointsPerPsi, unit: 'pp/psi' },
          { id: 'co2PartialPressure', label: 'Inferred CO2 partial pressure at the reading', value: r.co2PartialPressurePsi, unit: 'psi' },
        ],
        warnings,
        details: { status: r.status, eventCount: r.eventCount, ventedMol: r.ventedMol, generatedMol: r.generatedMol },
      };
    },
  },

  'multi-cannabinoid-tracker': {
    scope: 'supplied-inputs',
    model: 'src/lib/mixedObservations.ts compositionSummary() and observedChange()',
    references: ['Descriptive gravimetry of a mixed sample'],
    fields: {
      components: {
        type: 'list', description: 'Reported composition rows. Identities must be unique; fractions must total at most 100%.',
        minItems: 1, maxItems: MIXED_IDENTITIES.length,
        item: {
          identity: { type: 'enum', values: MIXED_IDENTITIES, description: 'Reported identity of this component.' },
          fractionPercent: percentInput('Reported mass fraction of this component in the sample.'),
        },
      },
      baselineG: positiveNumber('Baseline sample mass in grams, before heating.', 'g'),
      readingsG: {
        type: 'list', description: 'Later measured masses in grams. Each is compared with the baseline; none is stored.',
        minItems: 0, maxItems: 200,
        item: { massG: nonNegativeNumber('Measured sample mass in grams.', 'g') },
      },
    },
    example: {
      components: [{ identity: 'THCa', fractionPercent: 20 }, { identity: 'CBDa', fractionPercent: 5 }],
      baselineG: 10, readingsG: [{ massG: 9.2 }, { massG: 8.9 }],
    },
    assumptions: ['Composition values are reported inputs; they are not verified by gravimetry.'],
    limitations: [
      'Descriptive gravimetry only. Neither mass loss nor starting composition identifies individual chemical conversion, recovery, or reaction completion.',
    ],
    check: (v) => {
      const rows = (v.components as { identity: string; fractionPercent: number }[]);
      const issues: FieldIssue[] = [];
      if (new Set(rows.map(r => r.identity)).size !== rows.length) {
        issues.push({ field: 'components', code: 'invalid', message: 'Each identity may appear only once' });
      }
      if (rows.reduce((sum, r) => sum + r.fractionPercent, 0) > 100 + 1e-9) {
        issues.push({ field: 'components', code: 'invalid', message: 'Reported fractions total more than 100%' });
      }
      return issues;
    },
    run: (v) => {
      const rows = v.components as { identity: string; fractionPercent: number }[];
      const components: MixedComponent[] = rows.map((r, i) => ({
        id: i + 1, identity: r.identity as MixedComponent['identity'], fraction: String(r.fractionPercent),
      }));
      const summary = compositionSummary(components);
      const baseline = num(v, 'baselineG');
      const readings = (v.readingsG as { massG: number }[]).map((r, index) => {
        const change = observedChange(baseline, r.massG);
        return { index, massG: r.massG, changeG: change?.difference ?? null, changePercent: change?.percent ?? null };
      });
      return {
        ok: true,
        results: [
          { id: 'reportedTotal', label: 'Sum of reported component fractions', value: summary.total, unit: '%' },
          { id: 'unreportedRemainder', label: 'Unreported remainder of the sample', value: summary.unreported, unit: '%' },
        ],
        warnings: [],
        details: { readings },
      };
    },
  },

  cartridge: formulationCalculator('cartridge'),
  extract: formulationCalculator('extract'),

  'micron-calculator': {
    scope: 'supplied-inputs',
    model: 'src/lib/micron.ts nominalStack() and summarizeFractions()',
    references: ['Nominal aperture ranges; independently recorded fraction masses'],
    workspaceKey: 'micron-calculator',
    fields: {
      unit: { type: 'enum', values: ['um', 'mm'], description: 'Unit of aperture sizes and interval bounds. Results are reported in micrometers.' },
      apertures: {
        type: 'list', description: `Nominal aperture sizes (1 to ${MAX_MICRON_BOUNDARIES}).`, minItems: 1, maxItems: MAX_MICRON_BOUNDARIES,
        item: { size: positiveNumber('Nominal aperture size in the stated unit.', 'selected unit', 1_000_000) },
      },
      fractions: {
        type: 'list', description: `Independently recorded fractions (0 to ${MAX_MICRON_BOUNDARIES}). Omit upper for an open-ended interval.`, minItems: 0, maxItems: MAX_MICRON_BOUNDARIES,
        item: {
          id: { type: 'string', pattern: /^[a-zA-Z0-9_-]{1,24}$/, maxLength: 24, description: 'Unique identifier for this fraction.' },
          lower: nonNegativeNumber('Lower bound of the interval, in the stated unit.', 'selected unit'),
          upper: { ...nonNegativeNumber('Upper bound of the interval, in the stated unit. Must exceed lower; omit or null for open-ended.', 'selected unit'), optional: true, defaultValue: null },
          massG: { ...optionalNonNegative('Recorded mass in grams. Null when not weighed.', 'g') },
          included: { type: 'boolean', description: 'Whether this fraction is included in the selected total.' },
        },
      },
    },
    example: {
      unit: 'um', apertures: [{ size: 220 }, { size: 120 }, { size: 45 }],
      fractions: [{ id: 'f1', lower: 120, upper: 220, massG: 0.8, included: true }, { id: 'f2', lower: 45, upper: 120, massG: 0.5, included: true }],
    },
    assumptions: ['Aperture-derived intervals are nominal labels; recorded fraction masses are taken as supplied.'],
    limitations: [
      'Combined interval labels do not imply a measured particle size distribution. No composition or material quality is inferred.',
    ],
    check: (v) => {
      const issues: FieldIssue[] = [];
      const rows = v.fractions as { id: string; lower: number; upper: number | null }[];
      if (new Set(rows.map(r => r.id)).size !== rows.length) issues.push({ field: 'fractions', code: 'invalid', message: 'Fraction ids must be unique' });
      rows.forEach((r, i) => {
        if (r.upper !== null && !(r.upper > r.lower)) issues.push({ field: `fractions[${i}].upper`, code: 'invalid', message: 'Upper bound must exceed lower bound' });
      });
      return issues;
    },
    run: (v) => {
      const scale = str(v, 'unit') === 'mm' ? 1000 : 1;
      const stack = nominalStack((v.apertures as { size: number }[]).map(a => a.size * scale));
      if (!stack) return { ok: false, message: 'Aperture sizes must be between 0.001 and 1,000,000 um, with at most 24 distinct values.' };
      const rows: RecordedFraction[] = (v.fractions as { id: string; lower: number; upper: number | null; massG: number | null; included: boolean }[]).map(f => ({
        id: f.id, lower: f.lower * scale, upper: f.upper === null ? null : f.upper * scale, massG: f.massG, included: f.included,
      }));
      let summary: ReturnType<typeof summarizeFractions>;
      try { summary = summarizeFractions(rows); }
      catch { return { ok: false, message: 'Fraction intervals could not be combined; check that each interval is valid.' }; }
      const warnings: string[] = [];
      if (summary.unweighed > 0) warnings.push(`${summary.unweighed} fraction(s) have no recorded mass and are excluded from mass totals.`);
      if (summary.overlaps.length) warnings.push('Overlapping fraction intervals were found. Overlapping mass is not partitioned between them.');
      return {
        ok: true,
        results: [
          { id: 'totalFractionMass', label: 'Total recorded fraction mass', value: summary.total, unit: 'g' },
          { id: 'selectedFractionMass', label: 'Recorded mass of included fractions', value: summary.selectedMass, unit: 'g' },
          { id: 'unweighedFractions', label: 'Fractions with no recorded mass', value: summary.unweighed, unit: 'count' },
          { id: 'overlapCount', label: 'Overlapping interval pairs', value: summary.overlaps.length, unit: 'count' },
        ],
        warnings,
        details: {
          intervalUnit: 'um',
          nominalRanges: stack.ranges,
          combinedIntervals: summary.intervals,
          overlaps: summary.overlaps,
          shares: summary.shares,
        },
      };
    },
  },
};

/** Canonical calculators in TOOLS order, each paired with its agent contract. */
export function calculatorEntries() {
  return TOOLS.map(tool => ({ tool, id: tool.id, spec: CALCULATORS[tool.id] }));
}

export function specFor(id: string): AgentCalculatorSpec | null {
  return TOOLS.some(tool => tool.id === id) ? CALCULATORS[id as CalculatorId] : null;
}

export function calculatorName(id: CalculatorId): string {
  return getTool(id).name;
}

export function calculatorPath(id: CalculatorId): string {
  return getTool(id).path;
}

export { CALCULATORS as AGENT_CALCULATORS };
