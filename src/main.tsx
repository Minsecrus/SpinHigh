import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { defaultRegistry } from './core/registry';
import { defaultStorageRepo } from './core/storage';
import { registerBuiltinPlugins } from './plugins/builtin';
import { registerDefaultPacks } from './plugins/packs';
import './styles.css';
import App from './App';

// Bootstrap pluggable SpinHigh kernel once at app startup.
// Add or swap any palette, weight preset, sound pack, TTS provider, constraint,
// rule evaluator, or theme pack right here — zero edits required inside App or core.
registerBuiltinPlugins(defaultRegistry);
registerDefaultPacks(defaultRegistry, defaultStorageRepo);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App registry={defaultRegistry} storage={defaultStorageRepo} />
  </StrictMode>
);
