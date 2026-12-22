/**
 * Shared contract for the page-local browser agent API (window.DecarboxulatorAgent).
 *
 * Input rules delegate to the same parsers the calculator UI uses (parseAmount,
 * parseTemperature). Describe output and validation are generated from one
 * FieldSpec definition, so the advertised schema cannot drift from enforced rules.
 */
import { MAX_INPUT, parseAmount } from '../decarb';
import { parseTemperature, type TempUnit } from '../pressure';

export const AGENT_API_VERSION = '1.0.0';
export const AGENT_GLOBAL_NAME = 'DecarboxulatorAgent';

export type FieldIssueCode = 'missing' | 'invalid' | 'not_allowed' | 'unknown_field';

export interface FieldIssue {
  field: string;
  code: FieldIssueCode;
  message: string;
  allowed?: readonly string[];
}

export type ErrorCode =
  | 'invalid_input'
  | 'unknown_tool'
  | 'unknown_calculator'
  | 'access_disabled'
  | 'not_found'
  | 'model_rejected'
  | 'internal_error';

export interface AgentErrorBody {
  code: ErrorCode;
  message: string;
  issues?: FieldIssue[];
  allowed?: readonly string[];
}

export type ToolResult<T> =
  | { apiVersion: string; tool: string; status: 'ok'; data: T }
  | { apiVersion: string; tool: string; status: 'error'; error: AgentErrorBody };

/** Conditional requirement: the field is needed only when another enum field equals a value. */
export interface RequiredWhen {
  field: string;
  equals: string;
}

interface FieldBase {
  description: string;
  /** Omittable. Only structural choices with an explicit, reported default may be optional. */
  optional?: boolean;
  requiredWhen?: RequiredWhen;
}

export interface DecimalField extends FieldBase {
  type: 'decimal';
  unit?: string;
  /** Parser lower bound. `positive` mirrors the UI's Number.MIN_VALUE floor. */
  min?: number;
  positive?: boolean;
  /** Upper bound. A byField map selects the bound from an already-validated enum (e.g. assay unit). */
  max?: number | { byField: string; limits: Record<string, number> };
  defaultValue?: number | null;
}

export interface TemperatureField extends FieldBase {
  type: 'temperature';
  /** Sibling enum field supplying F, C or K. */
  unitField: string;
}

export interface IntegerField extends FieldBase {
  type: 'integer';
  min: number;
  max: number;
}

export interface EnumField extends FieldBase {
  type: 'enum';
  values: readonly string[];
}

export interface BooleanField extends FieldBase {
  type: 'boolean';
}

export interface StringField extends FieldBase {
  type: 'string';
  pattern: RegExp;
  maxLength: number;
}

export interface ListField extends FieldBase {
  type: 'list';
  minItems: number;
  maxItems: number;
  item: FieldSpecs;
  defaultValue?: readonly never[];
}

/** Pass-through value validated later by a dedicated contract (e.g. a calculator's own inputs). */
export interface AnyField extends FieldBase {
  type: 'any';
}

export type FieldSpec = DecimalField | TemperatureField | IntegerField | EnumField | BooleanField | StringField | ListField | AnyField;
export type FieldSpecs = Record<string, FieldSpec>;

export interface NormalizedValues {
  values: Record<string, unknown>;
  sources: Record<string, 'caller' | 'default'>;
}

export type ValidationOutcome =
  | ({ ok: true } & NormalizedValues)
  | { ok: false; issues: FieldIssue[] };

/** Enums first so units and modes are known before dependent numbers and temperatures. */
const KIND_ORDER: Record<FieldSpec['type'], number> = {
  enum: 0, boolean: 1, string: 1, any: 1, decimal: 1, integer: 1, list: 1, temperature: 2,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function textOf(raw: unknown): string | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? String(raw) : null;
  if (typeof raw === 'string') return raw;
  return null;
}

type ScalarStep = { ok: true; value: unknown } | { ok: false; message: string; allowed?: readonly string[] };

function checkScalar(spec: Exclude<FieldSpec, ListField>, raw: unknown, siblings: Record<string, unknown>): ScalarStep {
  switch (spec.type) {
    case 'any':
      return isPlainObject(raw) ? { ok: true, value: raw } : { ok: false, message: 'Must be a plain object' };
    case 'enum':
      if (typeof raw === 'string' && spec.values.includes(raw)) return { ok: true, value: raw };
      return { ok: false, message: `Must be one of: ${spec.values.join(', ')}`, allowed: spec.values };
    case 'boolean':
      return typeof raw === 'boolean' ? { ok: true, value: raw } : { ok: false, message: 'Must be true or false' };
    case 'string':
      return typeof raw === 'string' && raw.length <= spec.maxLength && spec.pattern.test(raw)
        ? { ok: true, value: raw }
        : { ok: false, message: `Use 1 to ${spec.maxLength} characters: letters, digits, underscore or hyphen` };
    case 'decimal': {
      const text = textOf(raw);
      if (text === null) return { ok: false, message: 'Enter a numeric value' };
      let max: number = MAX_INPUT;
      if (typeof spec.max === 'number') max = spec.max;
      else if (spec.max) {
        const key = siblings[spec.max.byField];
        if (typeof key === 'string' && key in spec.max.limits) max = spec.max.limits[key];
      }
      const parsed = parseAmount(text, { min: spec.positive ? Number.MIN_VALUE : spec.min, max });
      if (parsed.error !== null || parsed.value === null) return { ok: false, message: parsed.error ?? 'Enter a valid number' };
      return { ok: true, value: parsed.value };
    }
    case 'temperature': {
      const unit = siblings[spec.unitField];
      if (unit !== 'F' && unit !== 'C' && unit !== 'K') {
        return { ok: false, message: `Set ${spec.unitField} (F, C or K) before this temperature` };
      }
      const text = textOf(raw);
      if (text === null) return { ok: false, message: 'Enter a temperature' };
      const parsed = parseTemperature(text, unit as TempUnit);
      if (parsed.error !== null || parsed.value === null) return { ok: false, message: parsed.error ?? 'Enter a valid temperature' };
      return { ok: true, value: parsed.value };
    }
    case 'integer': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
      if (!Number.isSafeInteger(n) || n < spec.min || n > spec.max) {
        return { ok: false, message: `Enter a whole number from ${spec.min} to ${spec.max}` };
      }
      return { ok: true, value: n };
    }
  }
}

function validateFields(specs: FieldSpecs, input: unknown, prefix = ''): ValidationOutcome {
  if (!isPlainObject(input)) {
    return { ok: false, issues: [{ field: prefix || 'inputs', code: 'invalid', message: 'Inputs must be a plain object' }] };
  }
  const issues: FieldIssue[] = [];
  for (const key of Object.keys(input)) {
    if (!Object.prototype.hasOwnProperty.call(specs, key)) {
      issues.push({ field: prefix + key, code: 'unknown_field', message: 'Not an accepted input for this calculator', allowed: Object.keys(specs) });
    }
  }
  const values: Record<string, unknown> = {};
  const sources: Record<string, 'caller' | 'default'> = {};
  const order = Object.keys(specs).sort((a, b) => KIND_ORDER[specs[a].type] - KIND_ORDER[specs[b].type]);
  for (const key of order) {
    const spec = specs[key];
    const field = prefix + key;
    const supplied = Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined && input[key] !== null;
    const requiredHere = spec.requiredWhen ? values[spec.requiredWhen.field] === spec.requiredWhen.equals : true;
    if (!supplied) {
      if (requiredHere && !spec.optional) {
        issues.push({ field, code: 'missing', message: 'Required input' });
      } else if (spec.optional) {
        // Only structural choices with an explicit, reported default may be omitted.
        const fallback = spec.type === 'list' ? spec.defaultValue ?? [] : spec.type === 'decimal' ? spec.defaultValue ?? null : null;
        values[key] = fallback;
        sources[key] = 'default';
      }
      continue;
    }
    if (spec.requiredWhen && !requiredHere) {
      issues.push({ field, code: 'not_allowed', message: `Only used when ${spec.requiredWhen.field} is ${spec.requiredWhen.equals}` });
      continue;
    }
    if (spec.type === 'list') {
      const raw = input[key];
      if (!Array.isArray(raw)) {
        issues.push({ field, code: 'invalid', message: 'Must be an array of objects' });
        continue;
      }
      if (raw.length < spec.minItems || raw.length > spec.maxItems) {
        issues.push({ field, code: 'invalid', message: `Provide from ${spec.minItems} to ${spec.maxItems} items` });
        continue;
      }
      const rows: Record<string, unknown>[] = [];
      let rowsValid = true;
      raw.forEach((row, i) => {
        const outcome = validateFields(spec.item, row, `${field}[${i}].`);
        if (outcome.ok) rows.push(outcome.values);
        else { rowsValid = false; issues.push(...outcome.issues); }
      });
      if (rowsValid) {
        values[key] = rows;
        sources[key] = 'caller';
      }
      continue;
    }
    const step = checkScalar(spec, input[key], values);
    if (!step.ok) {
      issues.push({ field, code: 'invalid', message: step.message, ...(step.allowed ? { allowed: step.allowed } : {}) });
      continue;
    }
    values[key] = step.value;
    sources[key] = 'caller';
  }
  if (issues.length) return { ok: false, issues };
  return { ok: true, values, sources };
}

/** Validates a calculator's inputs. Unknown keys fail closed rather than being ignored. */
export function validateInputs(specs: FieldSpecs, input: unknown): ValidationOutcome {
  return validateFields(specs, input);
}

/** JSON-Schema-like description generated from the same specs used for validation. */
export function describeFields(specs: FieldSpecs): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [key, spec] of Object.entries(specs)) {
    if (!spec.optional && !spec.requiredWhen) required.push(key);
    properties[key] = describeField(spec);
  }
  return { type: 'object', properties, required, additionalProperties: false };
}

function describeField(spec: FieldSpec): Record<string, unknown> {
  const base = {
    description: spec.description,
    ...(spec.optional ? { optional: true } : {}),
    ...(spec.requiredWhen ? { requiredWhen: spec.requiredWhen } : {}),
  };
  switch (spec.type) {
    case 'enum': return { ...base, type: 'string', enum: [...spec.values] };
    case 'any': return { ...base, type: 'object' };
    case 'boolean': return { ...base, type: 'boolean' };
    case 'string': return { ...base, type: 'string', pattern: spec.pattern.source, maxLength: spec.maxLength };
    case 'decimal': return {
      ...base,
      type: ['number', 'numeric string'],
      ...(spec.unit ? { unit: spec.unit } : {}),
      minimum: spec.positive ? 0 : spec.min ?? 0,
      ...(spec.positive ? { exclusiveMinimum: 0 } : {}),
      maximum: typeof spec.max === 'number' ? spec.max : spec.max ? `depends on ${spec.max.byField}` : MAX_INPUT,
      ...(spec.defaultValue !== undefined ? { default: spec.defaultValue } : {}),
    };
    case 'temperature': return {
      ...base, type: ['number', 'numeric string'], unitField: spec.unitField,
      note: 'Signed values allowed; must be above absolute zero in the stated unit',
    };
    case 'integer': return { ...base, type: 'integer', minimum: spec.min, maximum: spec.max };
    case 'list': return {
      ...base, type: 'array', minItems: spec.minItems, maxItems: spec.maxItems,
      items: describeFields(spec.item),
    };
  }
}

/** Keeps results strictly JSON-safe: no NaN, Infinity or undefined leaking to agents. */
export function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
