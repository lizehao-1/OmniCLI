import type { IProviderModels } from '@/shared/interfaces.js';
import type { ProviderModelsDefinition } from '@/shared/types.js';
import { buildDefaultProviderCurrentActiveModel } from '@/shared/utils.js';

/** Stub catalog used by the AGY model facet and the provider capability tests. */
export const AGY_PREDEFINED_MODELS: ProviderModelsDefinition = {
  OPTIONS: [{ value: 'auto', label: 'CLI default' }], DEFAULT: 'auto',
};

/** The AGY wrapper exposes a static catalog; model selection belongs to the CLI. */
export class AgyProviderModels implements IProviderModels {
  async getSupportedModels() { return AGY_PREDEFINED_MODELS; }
  async getCurrentActiveModel() { return buildDefaultProviderCurrentActiveModel(AGY_PREDEFINED_MODELS); }
}
