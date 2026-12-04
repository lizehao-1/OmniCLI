import os from 'node:os';
import path from 'node:path';

import { SkillsProvider } from '@/modules/providers/shared/skills/skills.provider.js';
import type { ProviderSkillSource } from '@/shared/types.js';

/** The AGY wrapper discovers skills without offering a writable global skill root. */
export class AgySkillsProvider extends SkillsProvider {
  constructor() { super('agy'); }

  protected async getSkillSources(): Promise<ProviderSkillSource[]> {
    const home = os.homedir();
    return [
      { scope: 'user', rootDir: path.join(home, '.agents', 'skills'), commandPrefix: '/' },
      { scope: 'user', rootDir: path.join(home, '.gemini', 'antigravity-cli', 'builtin', 'skills'), commandPrefix: '/' },
    ];
  }
}
