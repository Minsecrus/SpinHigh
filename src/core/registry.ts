import type {
  ConstraintPlugin,
  PalettePlugin,
  RuleEvaluatorPlugin,
  SoundPackPlugin,
  TtsProviderPlugin,
  WeightPresetPlugin,
  WheelCategoryDef,
  WheelPackPlugin,
} from './types';
import { FALLBACK_CATEGORY } from './types';

type RegistryListener = () => void;

/**
 * Lightweight, observable PluginRegistry for SpinHigh.
 * All extension points (theme packs, custom pipeline rule evaluators, reroll constraints,
 * color palettes, weight presets, sound packs, and TTS providers) register here.
 */
export class PluginRegistry {
  private packs = new Map<string, WheelPackPlugin>();
  private ruleEvaluators = new Map<string, RuleEvaluatorPlugin>();
  private constraints = new Map<string, ConstraintPlugin>();
  private palettes = new Map<string, PalettePlugin>();
  private weightPresets = new Map<string, WeightPresetPlugin>();
  private soundPacks = new Map<string, SoundPackPlugin>();
  private ttsProviders = new Map<string, TtsProviderPlugin>();
  private listeners = new Set<RegistryListener>();

  subscribe(listener: RegistryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  // ---- Theme Packs ----
  registerPack(pack: WheelPackPlugin): this {
    this.packs.set(pack.id, pack);
    pack.ruleEvaluators?.forEach((ev) => this.ruleEvaluators.set(ev.id, ev));
    pack.constraints?.forEach((c) => this.constraints.set(c.id, c));
    this.emit();
    return this;
  }

  unregisterPack(packId: string): boolean {
    const deleted = this.packs.delete(packId);
    if (deleted) this.emit();
    return deleted;
  }

  getPack(packId: string): WheelPackPlugin | undefined {
    return this.packs.get(packId);
  }

  listPacks(): WheelPackPlugin[] {
    return Array.from(this.packs.values());
  }

  getDefaultPack(): WheelPackPlugin {
    const first = this.packs.values().next().value;
    if (!first) {
      throw new Error('PluginRegistry: at least one WheelPackPlugin must be registered.');
    }
    return first;
  }

  // ---- Rule Evaluators ----
  registerRuleEvaluator(plugin: RuleEvaluatorPlugin): this {
    this.ruleEvaluators.set(plugin.id, plugin);
    this.emit();
    return this;
  }

  getRuleEvaluator(id: string): RuleEvaluatorPlugin | undefined {
    return this.ruleEvaluators.get(id);
  }

  listRuleEvaluators(): RuleEvaluatorPlugin[] {
    return Array.from(this.ruleEvaluators.values());
  }

  // ---- Reroll Constraints ----
  registerConstraint(plugin: ConstraintPlugin): this {
    this.constraints.set(plugin.id, plugin);
    this.emit();
    return this;
  }

  getConstraint(id: string): ConstraintPlugin | undefined {
    return this.constraints.get(id);
  }

  listConstraints(): ConstraintPlugin[] {
    return Array.from(this.constraints.values());
  }

  // ---- Palettes ----
  registerPalette(plugin: PalettePlugin): this {
    this.palettes.set(plugin.id, plugin);
    this.emit();
    return this;
  }

  getPalette(id: string): PalettePlugin | undefined {
    return this.palettes.get(id);
  }

  listPalettes(): PalettePlugin[] {
    return Array.from(this.palettes.values());
  }

  getDefaultColors(): readonly string[] {
    const first = this.palettes.values().next().value;
    return first?.colors ?? ['#E53F45', '#F5AE09', '#8FD94A', '#22D488', '#19CED8', '#4F83E8', '#9B4AEE', '#E146B0'];
  }

  // ---- Weight Presets ----
  registerWeightPreset(plugin: WeightPresetPlugin): this {
    this.weightPresets.set(plugin.id, plugin);
    this.emit();
    return this;
  }

  getWeightPreset(id: string): WeightPresetPlugin | undefined {
    return this.weightPresets.get(id);
  }

  listWeightPresets(): WeightPresetPlugin[] {
    return Array.from(this.weightPresets.values());
  }

  // ---- Sound Packs ----
  registerSoundPack(plugin: SoundPackPlugin): this {
    this.soundPacks.set(plugin.id, plugin);
    this.emit();
    return this;
  }

  getSoundPack(id: string): SoundPackPlugin | undefined {
    return this.soundPacks.get(id) ?? this.soundPacks.values().next().value;
  }

  listSoundPacks(): SoundPackPlugin[] {
    return Array.from(this.soundPacks.values());
  }

  // ---- TTS Providers ----
  registerTtsProvider(plugin: TtsProviderPlugin): this {
    this.ttsProviders.set(plugin.id, plugin);
    this.emit();
    return this;
  }

  getTtsProvider(id: string): TtsProviderPlugin | undefined {
    return this.ttsProviders.get(id) ?? this.ttsProviders.values().next().value;
  }

  listTtsProviders(): TtsProviderPlugin[] {
    return Array.from(this.ttsProviders.values());
  }
}

/**
 * Build a fast lookup map for a pack's categories (always guaranteeing 'custom' fallback).
 */
export function buildCategoryMap(
  categories: WheelCategoryDef[]
): Record<string, WheelCategoryDef> {
  const map: Record<string, WheelCategoryDef> = {};
  for (const c of categories) {
    map[c.id] = c;
  }
  if (!map.custom) {
    map.custom = FALLBACK_CATEGORY;
  }
  return map;
}

export function getCategoryDef(
  categoryMap: Record<string, WheelCategoryDef>,
  categoryId: string
): WheelCategoryDef {
  return categoryMap[categoryId] ?? categoryMap.custom ?? FALLBACK_CATEGORY;
}

/**
 * Shared default registry instance used by the web app.
 * Tests or embedded hosts can instantiate isolated `new PluginRegistry()` instances.
 */
export const defaultRegistry = new PluginRegistry();
