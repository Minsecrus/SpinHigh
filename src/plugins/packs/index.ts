import type { PluginRegistry } from '../../core/registry';
import type { PackStorageRepo } from '../../core/storage';
import { createPluginFromSerializedPack } from '../../core/packSerializer';
import { highSchoolPack } from './highSchool';
import { xiuxianMiniPack } from './xiuxianMini';
import { dailyDecisionsPack } from './dailyDecisions';

export function registerDefaultPacks(
  registry: PluginRegistry,
  storage?: PackStorageRepo
): PluginRegistry {
  registry.registerPack(highSchoolPack);
  registry.registerPack(xiuxianMiniPack);
  registry.registerPack(dailyDecisionsPack);

  if (storage) {
    for (const ext of storage.getExternalPacks()) {
      registry.registerPack(createPluginFromSerializedPack(ext));
    }
  }
  return registry;
}

export { highSchoolPack, xiuxianMiniPack, dailyDecisionsPack };
export * from '../../core/packSerializer';
