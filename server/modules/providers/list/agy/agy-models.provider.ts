import { execFile } from 'node:child_process';
import { promisify, stripVTControlCharacters } from 'node:util';

import { buildDefaultProviderCurrentActiveModel, resolveAgyExecutable,
  type IProviderModels, type ProviderModelOption, type ProviderModelsDefinition } from '@/shared/index.js';

import { providerCapabilitiesService } from '../../services/provider-capabilities.service.js';

const execFileAsync = promisify(execFile);
const CACHE_MS = 5 * 60_000;

function modelOption(value: string, label: string): ProviderModelOption {
  const levels = providerCapabilitiesService.getProviderCapabilities('agy').effortLevels;
  const preset = levels.find((level) => value.endsWith(`-${level}`));
  return {
    value, label,
    effort: { ...(preset ? { default: preset } : {}), values: levels.map((level) => ({ value: level })) },
  };
}

/** Verified fallback used by the model adapter and provider capability tests. */
export const AGY_PREDEFINED_MODELS: ProviderModelsDefinition = {
  OPTIONS: [modelOption('gemini-4-neon-high', 'Gemini 4 Neon (High)')],
  DEFAULT: 'gemini-4-neon-high',
};

async function readAgyModels(): Promise<string> {
  const { stdout } = await execFileAsync(resolveAgyExecutable(), ['models'], {
    encoding: 'utf8', shell: false, windowsHide: true, timeout: 6_000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
  });
  return stdout;
}

function parseModelListing(output: string): ProviderModelsDefinition | null {
  const options = new Map<string, ProviderModelOption>();
  for (const line of stripVTControlCharacters(output).split(/\r?\n/)) {
    const fields = line.split('\t');
    if (fields.length !== 2) continue;
    const [id, label] = fields.map((field) => field.trim());
    if (!id || /\s/.test(id) || !label || options.has(id)) continue;
    options.set(id, modelOption(id, label));
  }
  const rows = [...options.values()];
  return rows.length ? { OPTIONS: rows, DEFAULT: rows[0].value } : null;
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
