import type { IProviderAuth } from '@/shared/interfaces.js';
import type { CliVersionProbe, ProviderAuthStatus } from '@/shared/types.js';
import { probeCliVersion } from '@/shared/utils.js';

/** The AGY wrapper exposes local installation status without inspecting credentials. */
export class AgyProviderAuth implements IProviderAuth {
  checkInstalled(): CliVersionProbe {
    return probeCliVersion('agy');
  }

  async getStatus(): Promise<ProviderAuthStatus> {
    const { installed, version } = this.checkInstalled();
    return { provider: 'agy', installed, installedVersion: version, authenticated: false, email: null, method: null };
  }
}
