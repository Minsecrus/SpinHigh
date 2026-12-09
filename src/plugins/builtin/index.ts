import type { PluginRegistry } from '../../core/registry';
import { BUILTIN_PALETTES } from './palettes';
import { BUILTIN_WEIGHT_PRESETS } from './weightPresets';
import { BUILTIN_SOUND_PACKS } from './soundPacks';
import { webSpeechTtsPlugin } from './ttsWebSpeech';
import { BUILTIN_CONSTRAINTS } from './constraints';

export function registerBuiltinPlugins(registry: PluginRegistry): PluginRegistry {
  BUILTIN_PALETTES.forEach((p) => registry.registerPalette(p));
  BUILTIN_WEIGHT_PRESETS.forEach((w) => registry.registerWeightPreset(w));
  BUILTIN_SOUND_PACKS.forEach((s) => registry.registerSoundPack(s));
  registry.registerTtsProvider(webSpeechTtsPlugin);
  BUILTIN_CONSTRAINTS.forEach((c) => registry.registerConstraint(c));
  return registry;
}

export {
  BUILTIN_PALETTES,
  BUILTIN_WEIGHT_PRESETS,
  BUILTIN_SOUND_PACKS,
  BUILTIN_CONSTRAINTS,
  webSpeechTtsPlugin,
};
export { VIDEO_RAINBOW } from './palettes';
