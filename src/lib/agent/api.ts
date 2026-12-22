/**
 * Page-local browser agent API. Installed as a frozen, enumerable
 * window.DecarboxulatorAgent. No network surface, no credentials, no writes.
 *
 * Calculations use only supplied inputs. Reads of saved calculations, tracker
 * sessions, mixed-sample records, and stored workspace inputs are allowed by
 * default and disabled by the user's "Browser agent access" setting.
 */
import { TOOLS } from '../site';
import { readUnifiedLibrary } from '../unifiedLibrary';
import { MIXED_STORAGE, restoreMixedSessions, type MixedSession } from '../mixedObservations';
import type { SavedCalculation } from '../history';
import type { TrackerSession } from '../trackerSessions';
import {
  AGENT_CALCULATORS, APP_VERSION, calculatorName, calculatorPath, specFor,
  type CalculatorId, type CalculationResult, type RunOutcome,
} from './catalog';
import {
  AGENT_API_VERSION, AGENT_GLOBAL_NAME, describeFields, finiteOrNull, validateInputs,
  type AgentErrorBody, type ErrorCode, type FieldSpecs, type ToolResult,
} from './contract';
import { readAgentAccess } from './settings';
import { WORKSPACE_STORAGE_PREFIX, readAgentWorkspace } from './workspaceRegistry';

export interface LibraryRecords {
  calculations: SavedCalculation[];
  sessions: TrackerSession[];
}

/** Every browser read goes through this seam so the contract is testable without IndexedDB. */
export interface AgentEnvironment {
  pathname(): string;
  accessEnabled(): boolean;
  readLibrary(): Promise<LibraryRecords>;
  readMixedSessions(): MixedSession[];
  readStoredWorkspace(key: string): Record<string, unknown> | null;
}

function safeLocalStorageGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

export function browserEnvironment(): AgentEnvironment {
  return {
    pathname: () => window.location.pathname,
    accessEnabled: readAgentAccess,
    readLibrary: async () => {
      const snapshot = await readUnifiedLibrary();
      return { calculations: snapshot.calculations, sessions: snapshot.sessions };
    },
    readMixedSessions: () => restoreMixedSessions(safeLocalStorageGet(MIXED_STORAGE)),
    readStoredWorkspace: (key) => {
      const raw = safeLocalStorageGet(WORKSPACE_STORAGE_PREFIX + key);
      if (!raw) return null;
      try {
        const value: unknown = JSON.parse(raw);
        return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
      } catch { return null; }
    },
  };
}

type Envelope<T> = ToolResult<T>;
interface ToolDefinition {
  name: string;
  description: string;
  requiresAccess: boolean;
  input: FieldSpecs;
  run: (input: Record<string, unknown>, env: AgentEnvironment) => Promise<Envelope<unknown>>;
}

const CALCULATOR_IDS = TOOLS.map(tool => tool.id) as [CalculatorId, ...CalculatorId[]];

function ok<T>(tool: string, data: T): Envelope<T> {
  return { apiVersion: AGENT_API_VERSION, tool, status: 'ok', data };
}
function fail(tool: string, code: ErrorCode, message: string, extra: Partial<AgentErrorBody> = {}): Envelope<never> {
  return { apiVersion: AGENT_API_VERSION, tool, status: 'error', error: { code, message, ...extra } };
}

/** Strips anything JSON cannot carry (NaN, undefined, functions) so results are safe to serialize. */
function jsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value ?? null)) as T;
}

/** Route match on the open page. Base-path prefixes (GitHub Pages) are tolerated. */
export function calculatorForPath(pathname: string) {
  const path = pathname.replace(/\/+$/, '');
  return TOOLS.find(tool => path === tool.path || path.endsWith(tool.path)) ?? null;
}

const ACCESS_MESSAGE = 'Browser agent access to saved records and stored workspaces is turned off in Settings.';

function runCalculate(calculator: CalculatorId, inputs: unknown, tool: string): Envelope<unknown> {
  const spec = AGENT_CALCULATORS[calculator];
  const validated = validateInputs(spec.fields, inputs);
  if (!validated.ok) {
    return fail(tool, 'invalid_input', 'One or more inputs are invalid. See issues.', { issues: validated.issues });
  }
  const checkIssues = spec.check?.(validated.values) ?? [];
  if (checkIssues.length) {
    return fail(tool, 'invalid_input', 'One or more inputs are inconsistent. See issues.', { issues: checkIssues });
  }
  let outcome: RunOutcome;
  try {
    outcome = spec.run(validated.values, validated.sources);
  } catch (error) {
    // Model RangeErrors carry fixed, non-sensitive messages. Anything else stays private.
    if (error instanceof RangeError) return fail(tool, 'model_rejected', error.message);
    return fail(tool, 'internal_error', 'The calculation failed unexpectedly. No details are included.');
  }
  if (!outcome.ok) return fail(tool, 'model_rejected', outcome.message);

  const normalizedInputs = Object.fromEntries(
    Object.keys(spec.fields)
      .filter(key => key in validated.values)
      .map(key => [key, { value: validated.values[key], source: validated.sources[key] ?? 'caller' }]),
  );
  const defaulted = Object.entries(validated.sources)
    .filter(([, source]) => source === 'default')
    .map(([key]) => `Omitted ${key} used its documented default (${JSON.stringify(validated.values[key])}).`);
  const results: CalculationResult[] = outcome.results.map(r => ({ ...r, value: finiteOrNull(r.value) }));

  return ok(tool, jsonSafe({
    calculator,
    calculatorName: calculatorName(calculator),
    path: calculatorPath(calculator),
    normalizedInputs,
    results,
    warnings: [...defaulted, ...outcome.warnings],
    assumptions: [...spec.assumptions, ...(outcome.assumptions ?? [])],
    limitations: spec.limitations,
    details: outcome.details ?? null,
    provenance: {
      model: spec.model,
      references: spec.references,
      appVersion: APP_VERSION,
      apiVersion: AGENT_API_VERSION,
      scope: spec.scope,
    },
  }));
}

const RECORD_KINDS = ['calculation', 'tracker-session', 'mixed-session'] as const;
type RecordKind = (typeof RECORD_KINDS)[number];

interface RecordSummary {
  kind: RecordKind;
  id: string;
  title: string;
  updatedAt: number | null;
  detail: Record<string, unknown>;
}

function summarizeRecords(library: LibraryRecords, mixed: MixedSession[], kinds: readonly RecordKind[]): RecordSummary[] {
  const out: RecordSummary[] = [];
  if (kinds.includes('calculation')) {
    for (const c of library.calculations) out.push({
      kind: 'calculation', id: c.id, title: c.name || c.tool, updatedAt: c.updatedAt,
      detail: { tool: c.tool, savedAt: c.savedAt, favorite: c.favorite, automatic: Boolean(c.automatic), tags: c.tags },
    });
  }
  if (kinds.includes('tracker-session')) {
    for (const s of library.sessions) out.push({
      kind: 'tracker-session', id: s.id, title: s.title, updatedAt: s.updatedAt,
      detail: { status: s.status, createdAt: s.createdAt, readingCount: s.readings.length },
    });
  }
  if (kinds.includes('mixed-session')) {
    for (const s of mixed) out.push({
      kind: 'mixed-session', id: String(s.id), title: s.name, updatedAt: null,
      detail: { componentCount: s.components.length, readingCount: s.readings.length },
    });
  }
  return out.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'decarboxulator_list_calculators',
    description: 'List every calculator with its id, route, summary, scope, and whether a workspace is readable.',
    requiresAccess: false,
    input: {},
    run: async () => ok('decarboxulator_list_calculators', {
      count: TOOLS.length,
      calculators: TOOLS.map(tool => {
        const spec = AGENT_CALCULATORS[tool.id];
        return {
          id: tool.id, name: tool.name, path: tool.path, summary: tool.summary,
          scope: spec.scope, workspaceAvailable: Boolean(spec.workspaceKey),
        };
      }),
    }),
  },
  {
    name: 'decarboxulator_describe_calculator',
    description: 'Describe one calculator: its inputs (types, units, bounds, required rules), assumptions, scientific limitations, model provenance, and example inputs.',
    requiresAccess: false,
    input: { calculator: { type: 'enum', values: CALCULATOR_IDS, description: 'Canonical calculator id from TOOLS.' } },
    run: async (input) => {
      const id = input.calculator as CalculatorId;
      const tool = TOOLS.find(t => t.id === id)!;
      const spec = AGENT_CALCULATORS[id];
      return ok('decarboxulator_describe_calculator', jsonSafe({
        id, name: tool.name, path: tool.path, summary: tool.summary, description: tool.description,
        scope: spec.scope,
        inputs: describeFields(spec.fields),
        example: spec.example,
        assumptions: spec.assumptions,
        limitations: spec.limitations,
        provenance: { model: spec.model, references: spec.references, appVersion: APP_VERSION },
        workspaceKey: spec.workspaceKey ?? null,
        outputs: {
          results: 'Array of { id, label, value (number or null), unit }',
          warnings: 'Array of strings; always reported, including omitted-default notices',
          assumptions: 'Array of strings',
          limitations: 'Array of strings',
          details: 'Optional structured output (per-reading, per-row, or interval data)',
        },
      }));
    },
  },
  {
    name: 'decarboxulator_calculate',
    description: 'Run one calculator on the inputs you supply. Returns normalized inputs, values with units, warnings, assumptions, limitations, and provenance. Stores nothing and reads no saved data.',
    requiresAccess: false,
    input: {
      calculator: { type: 'enum', values: CALCULATOR_IDS, description: 'Canonical calculator id from TOOLS.' },
      inputs: { type: 'any', description: 'Inputs for that calculator. See decarboxulator_describe_calculator.' },
    },
    run: async (input) => {
      const tool = 'decarboxulator_calculate';
      const calculator = input.calculator as CalculatorId;
      const spec = specFor(calculator);
      if (!spec) return fail(tool, 'unknown_calculator', 'Unknown calculator id.', { allowed: CALCULATOR_IDS });
      return runCalculate(calculator, input.inputs, tool);
    },
  },
  {
    name: 'decarboxulator_get_current_workspace',
    description: 'Read calculator inputs for the open page (live) or the stored inputs for any calculator. Requires Browser agent access.',
    requiresAccess: true,
    input: {
      calculator: { type: 'enum', values: CALCULATOR_IDS, description: 'Optional. Defaults to the calculator open on this page.', optional: true },
    },
    run: async (input, env) => {
      const tool = 'decarboxulator_get_current_workspace';
      const page = calculatorForPath(env.pathname());
      const id = (input.calculator as CalculatorId | undefined) ?? (page?.id as CalculatorId | undefined) ?? null;
      const pageInfo = { path: env.pathname(), calculator: page?.id ?? null };
      if (!id) {
        return ok(tool, { page: pageInfo, workspace: { available: false, reason: 'No calculator is open on this page. Pass calculator to read a stored workspace.' } });
      }
      const key = specFor(id)?.workspaceKey;
      if (!key) {
        return ok(tool, { page: pageInfo, calculator: id, workspace: { available: false, reason: 'This calculator has no workspace inputs. Its records are available through decarboxulator_list_saved_records.' } });
      }
      const live = readAgentWorkspace(key);
      if (live) {
        return ok(tool, jsonSafe({ page: pageInfo, calculator: id, workspace: { available: true, source: 'open-page', ready: live.ready, values: live.values, note: 'Raw field values as entered in the open calculator. Read-only; not saved records.' } }));
      }
      const stored = env.readStoredWorkspace(key);
      if (stored) {
        return ok(tool, jsonSafe({ page: pageInfo, calculator: id, workspace: { available: true, source: 'stored', ready: null, values: stored, note: 'Last inputs stored in this browser for this calculator. Read-only.' } }));
      }
      return ok(tool, { page: pageInfo, calculator: id, workspace: { available: false, reason: 'No inputs are stored for this calculator yet.' } });
    },
  },
  {
    name: 'decarboxulator_list_saved_records',
    description: 'List saved calculations, tracker sessions, and mixed-sample records as summaries, newest first. Read-only. Requires Browser agent access.',
    requiresAccess: true,
    input: {
      kind: { type: 'enum', values: RECORD_KINDS, description: 'Optional filter by record kind.', optional: true },
      limit: { type: 'integer', min: 1, max: 200, description: 'Maximum summaries to return (default 50).', optional: true },
    },
    run: async (input, env) => {
      const tool = 'decarboxulator_list_saved_records';
      const library = await env.readLibrary();
      const mixed = env.readMixedSessions();
      const kinds: readonly RecordKind[] = input.kind ? [input.kind as RecordKind] : RECORD_KINDS;
      const limit = typeof input.limit === 'number' ? input.limit : 50;
      const all = summarizeRecords(library, mixed, kinds);
      return ok(tool, jsonSafe({
        counts: { calculations: library.calculations.length, trackerSessions: library.sessions.length, mixedSessions: mixed.length },
        limitApplied: limit,
        returned: Math.min(limit, all.length),
        records: all.slice(0, limit),
      }));
    },
  },
  {
    name: 'decarboxulator_get_saved_record',
    description: 'Read one saved calculation, tracker session, or mixed-sample record by kind and id. Read-only. Requires Browser agent access.',
    requiresAccess: true,
    input: {
      kind: { type: 'enum', values: RECORD_KINDS, description: 'Record kind from decarboxulator_list_saved_records.' },
      id: { type: 'string', pattern: /^[^\r\n]{1,200}$/, maxLength: 200, description: 'Record id from decarboxulator_list_saved_records.' },
    },
    run: async (input, env) => {
      const tool = 'decarboxulator_get_saved_record';
      const kind = input.kind as RecordKind;
      const id = input.id as string;
      if (kind === 'mixed-session') {
        const session = env.readMixedSessions().find(s => String(s.id) === id);
        return session ? ok(tool, jsonSafe({ kind, record: session })) : fail(tool, 'not_found', 'No mixed-sample record has that id.');
      }
      const library = await env.readLibrary();
      if (kind === 'calculation') {
        const record = library.calculations.find(c => c.id === id);
        return record ? ok(tool, jsonSafe({ kind, record })) : fail(tool, 'not_found', 'No saved calculation has that id.');
      }
      const session = library.sessions.find(s => s.id === id);
      return session ? ok(tool, jsonSafe({ kind, record: session })) : fail(tool, 'not_found', 'No tracker session has that id.');
    },
  },
];

const TOOL_BY_NAME = new Map(TOOL_DEFINITIONS.map(tool => [tool.name, tool] as const));

async function invoke(name: string, rawInput: unknown, env: AgentEnvironment): Promise<Envelope<unknown>> {
  const tool = TOOL_BY_NAME.get(name);
  if (!tool) {
    return fail(name, 'unknown_tool', 'Unknown tool name. Use DecarboxulatorAgent.list() for the available tools.', { allowed: [...TOOL_BY_NAME.keys()] });
  }
  const input: unknown = rawInput === undefined ? {} : rawInput;
  const validated = validateInputs(tool.input, input);
  if (!validated.ok) return fail(name, 'invalid_input', 'One or more inputs are invalid. See issues.', { issues: validated.issues });
  if (tool.requiresAccess && !env.accessEnabled()) return fail(name, 'access_disabled', ACCESS_MESSAGE);
  try {
    return await tool.run(validated.values, env);
  } catch {
    return fail(name, 'internal_error', 'The tool failed unexpectedly. No details are included.');
  }
}

export interface DecarboxulatorAgent {
  readonly apiVersion: string;
  readonly name: string;
  status(): Record<string, unknown>;
  help(): Record<string, unknown>;
  list(): Record<string, unknown>;
  describe(name: string): Envelope<unknown>;
  call(name: string, input?: unknown): Promise<Envelope<unknown>>;
}

export function createDecarboxulatorAgent(env: AgentEnvironment = browserEnvironment()): Readonly<DecarboxulatorAgent> {
  const toolNames = TOOL_DEFINITIONS.map(tool => tool.name);
  return Object.freeze({
    apiVersion: AGENT_API_VERSION,
    name: AGENT_GLOBAL_NAME,
    status() {
      const page = calculatorForPath(env.pathname());
      return {
        apiVersion: AGENT_API_VERSION,
        name: AGENT_GLOBAL_NAME,
        app: { name: 'Decarboxulator', version: APP_VERSION },
        readOnly: true,
        access: env.accessEnabled() ? 'enabled' : 'disabled',
        page: { path: env.pathname(), calculator: page?.id ?? null },
        calculators: { total: TOOLS.length },
        tools: toolNames,
      };
    },
    help() {
      return {
        apiVersion: AGENT_API_VERSION,
        summary: 'Discover calculators, inspect their contracts, run calculations on supplied inputs, and read saved records or the open workspace when access is enabled.',
        usage: [
          'DecarboxulatorAgent.list()',
          'DecarboxulatorAgent.describe("decarboxulator_calculate")',
          'await DecarboxulatorAgent.call("decarboxulator_describe_calculator", { calculator: "conversion" })',
          'await DecarboxulatorAgent.call("decarboxulator_calculate", { calculator: "conversion", inputs: { cannabinoid: "THCa", unit: "g", mass: 2 } })',
        ],
        notes: [
          'Every result has apiVersion, tool, and status ("ok" or "error"). Errors carry error.code and error.message; invalid inputs also list issues.',
          'Calculations use only the inputs you pass. Units, assumptions, limitations, and provenance are returned with every result.',
          'Results are theoretical or screening estimates unless a result says otherwise. Mass balance is not kinetics, and weight loss alone does not confirm chemical conversion.',
          'Saved records and stored workspace inputs are readable unless the user turns off Browser agent access in Settings.',
          'No tool writes, saves, imports, exports, or edits anything.',
        ],
      };
    },
    list() {
      return {
        apiVersion: AGENT_API_VERSION,
        tools: TOOL_DEFINITIONS.map(tool => ({
          name: tool.name, description: tool.description, readOnly: true, requiresAccess: tool.requiresAccess,
        })),
      };
    },
    describe(name: string) {
      const tool = TOOL_BY_NAME.get(name);
      if (!tool) return fail(String(name), 'unknown_tool', 'Unknown tool name.', { allowed: toolNames });
      return ok(tool.name, {
        name: tool.name, description: tool.description, readOnly: true, requiresAccess: tool.requiresAccess,
        input: describeFields(tool.input),
        output: 'Envelope: { apiVersion, tool, status: "ok", data } or { apiVersion, tool, status: "error", error: { code, message, issues?, allowed? } }',
      });
    },
    call(name: string, input?: unknown) {
      return invoke(String(name), input, env);
    },
  });
}

/**
 * Installs window.DecarboxulatorAgent once per page. The property is enumerable,
 * non-writable, and non-configurable, so later scripts cannot replace it.
 */
export function installDecarboxulatorAgent(target: object = window, env?: AgentEnvironment): void {
  if (Object.prototype.hasOwnProperty.call(target, AGENT_GLOBAL_NAME)) return;
  Object.defineProperty(target, AGENT_GLOBAL_NAME, {
    value: createDecarboxulatorAgent(env),
    enumerable: true,
    writable: false,
    configurable: false,
  });
}
