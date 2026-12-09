/**
 * SpinHigh Core Contracts — 100% domain-agnostic types for wheels, pipelines,
 * profiles, storage adapters, and pluggable extensions.
 */

export type WheelCategoryId = string;

export interface WheelCategoryDef {
  id: WheelCategoryId;
  label: string;
  color: string;
  bg: string;
  order: number;
}

export const FALLBACK_CATEGORY: WheelCategoryDef = {
  id: 'custom',
  label: '自定义',
  color: '#64748B',
  bg: '#F1F5F9',
  order: 999,
};

export interface WheelOption {
  id: string;
  label: string;
  weight: number;
  color: string;
  meta?: Record<string, unknown>;
}

export type ConditionOp =
  | 'equals'
  | 'notEquals'
  | 'includes'
  | 'notIncludes'
  | 'in'
  | 'notIn'
  | 'exists';

export interface WheelCondition {
  wheelId: string;
  op: ConditionOp;
  value?: string | string[];
  reason?: string;
}

export interface DynamicDrawCount {
  /** Base draw count if no rule matches */
  defaultCount: number;
  /** Override count by matching a prior wheel's result */
  fromWheelId?: string;
  matchMap?: Array<{ includes?: string; equals?: string; count: number; label?: string }>;
  /** Parse an integer directly from a prior wheel result (e.g. "3次" -> 3) */
  parseNumberFromWheelId?: string;
  maxCount?: number;
}

/**
 * Pluggable custom rule invocation attached to a wheel (evaluated by registered RuleEvaluatorPlugin).
 */
export interface CustomRuleRef {
  type: string;
  params?: Record<string, unknown>;
  reason?: string;
}

/**
 * Pluggable reroll constraint (evaluated by registered ConstraintPlugin).
 */
export interface RerollConstraint {
  /** Registered constraint plugin id, e.g. 'timeBeforeWheel', 'timeAfterWheel', 'hs:mustBeSelectedSubject' */
  type: string;
  /** Optional target wheel referenced by the constraint */
  targetWheelId?: string;
  /** Constraint-specific parameters */
  params?: Record<string, unknown>;
  /** Human readable explanation shown when triggered */
  message: string;
  /** Max auto-rerolls before accepting fallback */
  maxRetries?: number;
}

export interface WheelRule {
  /** Whether to include in automatic pipeline execution (default true) */
  inPipeline?: boolean;
  /** Built-in declarative conditions (all must pass) */
  conditions?: WheelCondition[];
  /** Custom domain rule references dispatched through PluginRegistry */
  customRules?: CustomRuleRef[];
  /** Number of draws (fixed or dynamic based on prior wheel results) */
  drawCount?: number | DynamicDrawCount;
  /** Prevent drawing duplicate options across multi-draws for the same wheel */
  uniqueDraws?: boolean;
  /** Automatically re-spin if constraint is violated */
  rerollConstraint?: RerollConstraint;
  /** Short badge shown in list / pipeline UI */
  badge?: string;
  /** Arbitrary wheel metadata consumed by pack-specific charts / widgets */
  meta?: Record<string, unknown>;
}

export interface WheelDefinition {
  id: string;
  title: string;
  category: WheelCategoryId;
  description?: string;
  options: WheelOption[];
  rule?: WheelRule;
  order?: number;
  isPreset?: boolean;
  weightNote?: string;
}

export interface SpinRecord {
  wheelId: string;
  wheelTitle: string;
  category: WheelCategoryId;
  results: string[];
  colors: string[];
  timestamp: number;
  rerollCount?: number;
  rerollHistory?: string[];
  rerollReason?: string;
  skipped?: boolean;
  skipReason?: string;
  targetDrawCount?: number;
}

export interface ProfileArchetype {
  title: string;
  subtitle: string;
  tags: string[];
  accentColor: string;
  summary: string;
}

export interface ProfileSession {
  id: string;
  packId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  completed: boolean;
  records: Record<string, SpinRecord>;
  recordOrder: string[];
  archetype?: ProfileArchetype;
}

export type PipelineSpeed = 'record' | 'normal' | 'fast' | 'turbo';
export type MainTab = 'wheel' | 'pipeline' | 'profile' | 'discover' | 'number';

export interface AppSettings {
  spinDurationMs: number;
  soundPackId: string;
  winChime: boolean;
  ttsEnabled: boolean;
  ttsProviderId: string;
  ttsRate: number;
  ttsVolume: number;
  noRepeatSession: boolean;
  showPointerLabel: boolean;
  showWeightHints: boolean;
  dimNonWinners: boolean;
  pureRecordMode: boolean;
  pipelineSpeed: PipelineSpeed;
  pipelinePauseMs: number;
  pipelineWaitTts: boolean;
  pipelineAutoReroll: boolean;
  pipelineSkipCompleted: boolean;
  autoRecordManualSpin: boolean;
  dynamicWeightLinkage: boolean;
  confettiOnRare: boolean;
  desktopPhoneFrame: boolean;
}

export interface PipelineStepState {
  wheel: WheelDefinition;
  index: number;
  status: 'pending' | 'active' | 'done' | 'skipped';
  skipReason?: string;
  requiredDraws: number;
  completedDraws: number;
  record?: SpinRecord;
}

// ==================== Plugin Interfaces ====================

export interface RuleEvalContext {
  wheel: WheelDefinition;
  records: Record<string, SpinRecord>;
  params?: Record<string, unknown>;
}

export interface RuleEvalResult {
  /** 'ready' = pass, 'waiting' = prerequisite not drawn yet, 'skipped' = definitely skip */
  status: 'ready' | 'waiting' | 'skipped';
  reason?: string;
}

export interface RuleEvaluatorPlugin {
  id: string;
  name: string;
  description?: string;
  evaluate: (ctx: RuleEvalContext) => RuleEvalResult;
}

export interface ConstraintContext {
  wheel: WheelDefinition;
  drawnLabel: string;
  records: Record<string, SpinRecord>;
  constraint: RerollConstraint;
}

export interface ConstraintResult {
  violated: boolean;
  reason?: string;
}

export interface ConstraintPlugin {
  id: string;
  name: string;
  description?: string;
  check: (ctx: ConstraintContext) => ConstraintResult;
}

export interface PalettePlugin {
  id: string;
  name: string;
  colors: readonly string[];
}

export interface WeightPresetPlugin {
  id: string;
  label: string;
  desc: string;
  apply: (options: WheelOption[]) => WheelOption[];
}

export interface SoundContext {
  audioCtx: AudioContext;
  getNoiseBuffer: () => AudioBuffer;
  now: number;
}

export interface SoundPackPlugin {
  id: string;
  label: string;
  muted?: boolean;
  playTick: (ctx: SoundContext, speedRatio: number) => void;
  playWinChime?: (ctx: SoundContext, isRare: boolean) => void;
  playReroll?: (ctx: SoundContext) => void;
}

export interface TtsProviderPlugin {
  id: string;
  name: string;
  speak: (text: string, opts: { rate: number; volume: number }) => Promise<void>;
  stop: () => void;
}

/**
 * Generic data-driven profile visualization descriptors returned by a Pack's widgets.
 * Keeps ProfileTab & PNG exporter decoupled from any specific domain schema!
 */
export interface LineChartPoint {
  stage: string;
  label: string;
  value: number;
  max?: number;
}

export interface LineChartWidgetData {
  kind: 'lineChart';
  id: string;
  title: string;
  unit?: string;
  minBound?: number;
  maxBound?: number;
  accentColor?: string;
  points: LineChartPoint[];
}

export interface CompareBarItem {
  id: string;
  name: string;
  max: number;
  seriesA?: { label: string; value: number };
  seriesB?: { label: string; value: number };
}

export interface CompareBarsWidgetData {
  kind: 'compareBars';
  id: string;
  title: string;
  legendA: string;
  legendB: string;
  colorA?: string;
  colorB?: string;
  items: CompareBarItem[];
}

export type ProfileWidgetData = LineChartWidgetData | CompareBarsWidgetData;

export interface ProfileWidgetContext {
  wheels: WheelDefinition[];
  records: Record<string, SpinRecord>;
}

export interface DynamicWeightResult {
  options: WheelOption[];
  /** Optional labels excluded at pick time (e.g. antonym conflicts across multi-draws) */
  excludeLabels?: string[];
  /** Optional concise description of active linkage (e.g. "按一模 580 分联动") */
  reason?: string;
}

/**
 * First-class Theme / Scenario Pack Plugin (e.g., "创造一个高中生", "修仙人生", "日常小决定",
 * or any user-imported `.pack.json`!).
 */
export interface WheelPackPlugin {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  badge?: string;
  version: string;
  author?: string;
  accentColor?: string;
  /** Whether this pack is primarily a sequential pipeline or a free-spin collection */
  mode: 'pipeline' | 'collection';
  /** Noun displayed in UI headers/buttons (e.g. "高中生", "修仙者", "决定") */
  entityLabel: string;
  /** Whether imported by user at runtime */
  isExternal?: boolean;
  /** Ordered category metadata */
  categories: WheelCategoryDef[];
  /** Factory returning fresh default wheels for this pack */
  createWheels: () => WheelDefinition[];
  /** Optional safe migration invoked once when cached pack version differs from plugin.version */
  migrateWheels?: (saved: WheelDefinition[], fromVersion: string | null) => WheelDefinition[];
  /** Optional pure runtime weight modifier linking a wheel's sector weights to prior records */
  resolveDynamicWeights?: (ctx: {
    wheel: WheelDefinition;
    records: Record<string, SpinRecord>;
    currentPicks?: string[];
  }) => DynamicWeightResult | null;
  /** Optional pack-scoped rule evaluators (auto-registered when pack is registered) */
  ruleEvaluators?: RuleEvaluatorPlugin[];
  /** Optional pack-scoped reroll constraints (auto-registered when pack is registered) */
  constraints?: ConstraintPlugin[];
  /** Optional custom archetype / ending evaluator */
  computeArchetype?: (
    wheels: WheelDefinition[],
    records: Record<string, SpinRecord>
  ) => ProfileArchetype;
  /** Optional visualization widgets rendered in ProfileTab (line chart also rendered in PNG export!) */
  buildProfileWidgets?: (ctx: ProfileWidgetContext) => ProfileWidgetData[];
  /** Optional quick starter wheels offered in the Discover tab */
  quickTemplates?: Array<{
    id: string;
    title: string;
    subtitle: string;
    create: () => WheelDefinition;
  }>;
  /** Default reroll hint shown in PipelineTab toggle */
  rerollToggleHint?: string;
}

/**
 * Serializable portable JSON format for importing/exporting whole theme packs without code.
 */
export interface SerializedWheelPack {
  format: 'spinhigh-pack';
  schemaVersion: 1;
  id: string;
  name: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  version?: string;
  author?: string;
  accentColor?: string;
  mode?: 'pipeline' | 'collection';
  entityLabel?: string;
  categories?: WheelCategoryDef[];
  wheels: WheelDefinition[];
  exportedAt?: string;
}

export interface StorageAdapter {
  getItem: <T>(key: string, fallback: T) => T;
  setItem: <T>(key: string, value: T) => void;
  removeItem: (key: string) => void;
}

export interface SpinWheelResult {
  index: number;
  option: WheelOption;
  percent: number;
}

export interface SpinWheelHandle {
  spin: (opts?: {
    durationMs?: number;
    excludeLabels?: Set<string>;
    minTurns?: number;
    maxTurns?: number;
    instant?: boolean;
    silent?: boolean;
  }) => Promise<SpinWheelResult | null>;
  cancel: () => void;
  resetHighlight: () => void;
  isSpinning: () => boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  spinDurationMs: 4200,
  soundPackId: 'classic',
  winChime: true,
  ttsEnabled: true,
  ttsProviderId: 'web-speech',
  ttsRate: 1.08,
  ttsVolume: 0.9,
  noRepeatSession: false,
  showPointerLabel: true,
  showWeightHints: false,
  dimNonWinners: true,
  pureRecordMode: false,
  pipelineSpeed: 'normal',
  pipelinePauseMs: 950,
  pipelineWaitTts: true,
  pipelineAutoReroll: true,
  pipelineSkipCompleted: true,
  autoRecordManualSpin: true,
  dynamicWeightLinkage: true,
  confettiOnRare: true,
  desktopPhoneFrame: true,
};
