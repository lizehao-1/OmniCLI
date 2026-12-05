import { execFile } from 'node:child_process';
import { promisify, stripVTControlCharacters } from 'node:util';

import { buildDefaultProviderCurrentActiveModel, resolveAgyExecutable,
  type IProviderModels, type ProviderModelOption, type ProviderModelsDefinition } from '@/shared/index.js';

import { providerCapabilitiesService } from '../../services/provider-capabilities.service.js';

const execFileAsync = promisify(execFile);
const CACHE_MS = 5 * 60_000;

const FALLBACK_NEON_LEVELS = ['low', 'medium', 'high', 'xhigh'] as const;

function splitEffortSuffix(
  modelId: string,
  knownLevels: readonly string[],
): { family: string; level: string } | null {
  for (const level of knownLevels) {
    const suffix = `-${level}`;
    if (modelId.endsWith(suffix) && modelId.length > suffix.length) {
      return { family: modelId.slice(0, -suffix.length), level };
    }
  }
  return null;
}

function buildModelOption(
  value: string,
  label: string,
  familyLevels: readonly string[] | undefined,
  preset: string | undefined,
): ProviderModelOption {
  if (!preset || !familyLevels || familyLevels.length === 0) {
    return { value, label };
  }
  return {
    value,
    label,
    effort: {
      default: preset,
      values: familyLevels.map((level) => ({ value: level })),
    },
  };
}

/** Verified fallback used by the model adapter and provider capability tests. */
export const AGY_PREDEFINED_MODELS: ProviderModelsDefinition = {
  OPTIONS: [buildModelOption('gemini-4-neon-high', 'Gemini 4 Neon (High)', FALLBACK_NEON_LEVELS, 'high')],
  DEFAULT: 'gemini-4-neon-high',
};

async function readAgyModels(): Promise<string> {
  const { stdout } = await execFileAsync(resolveAgyExecutable(), ['models'], {
    encoding: 'utf8', shell: false, windowsHide: true, timeout: 15_000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
  });
  return stdout;
}

function parseModelListing(output: string): ProviderModelsDefinition | null {
  const knownLevels = providerCapabilitiesService.getProviderCapabilities('agy').effortLevels;
  const rawEntries: Array<{ id: string; label: string }> = [];
  const seen = new Set<string>();
  const familyLevelSets = new Map<string, Set<string>>();

  for (const line of stripVTControlCharacters(output).split(/\r?\n/)) {
    const fields = line.split('\t');
    if (fields.length !== 2) continue;
    const [id, label] = fields.map((field) => field.trim());
    if (!id || /\s/.test(id) || !label || seen.has(id)) continue;
    seen.add(id);
    rawEntries.push({ id, label });

    const parsed = splitEffortSuffix(id, knownLevels);
    if (parsed) {
      let set = familyLevelSets.get(parsed.family);
      if (!set) {
        set = new Set<string>();
        familyLevelSets.set(parsed.family, set);
      }
      set.add(parsed.level);
    }
  }

  if (rawEntries.length === 0) {
    return null;
  }

  const rows = rawEntries.map(({ id, label }) => {
    const parsed = splitEffortSuffix(id, knownLevels);
    if (!parsed) {
      return buildModelOption(id, label, undefined, undefined);
    }
    const present = familyLevelSets.get(parsed.family);
    const orderedLevels = knownLevels.filter((level) => present?.has(level));
    return buildModelOption(id, label, orderedLevels, parsed.level);
  });

  return { OPTIONS: rows, DEFAULT: rows[0].value };
}

/** Registry adapter used by model pickers and session model resolution. */
export class AgyProviderModels implements IProviderModels {
  private catalog = AGY_PREDEFINED_MODELS;
  private expiresAt = 0;
  private pending?: Promise<ProviderModelsDefinition>;

  constructor(private readonly readModels = readAgyModels, private readonly now = Date.now) {}

  async getSupportedModels(): Promise<ProviderModelsDefinition> {
    if (this.now() < this.expiresAt) return this.catalog;
    this.pending ??= this.refresh().finally(() => { this.pending = undefined; });
    return this.pending;
  }

  private async refresh(): Promise<ProviderModelsDefinition> {
    try {
      this.catalog = parseModelListing(await this.readModels()) ?? this.catalog;
    } catch {
      // Uninstalled, timed out, or temporarily offline: keep the last usable catalog.
    }
    this.expiresAt = this.now() + CACHE_MS;
    return this.catalog;
  }

  async getCurrentActiveModel() {
    return buildDefaultProviderCurrentActiveModel(await this.getSupportedModels());
  }
}
