import { AbstractProvider } from '@/modules/providers/shared/base/abstract.provider.js';

import { AgyProviderAuth } from './agy-auth.provider.js';
import { AgyMcpProvider } from './agy-mcp.provider.js';
import { AgyProviderModels } from './agy-models.provider.js';
import { agyRuntime } from './agy-runtime.provider.js';
import { AgySessionSynchronizer } from './agy-session-synchronizer.provider.js';
import { AgySessionsProvider } from './agy-sessions.provider.js';
import { AgySkillsProvider } from './agy-skills.provider.js';

/** Registry entry for Antigravity CLI chat, model discovery and transcript history. */
export class AgyProvider extends AbstractProvider {
  readonly auth = new AgyProviderAuth();
  readonly mcp = new AgyMcpProvider();
  readonly models = new AgyProviderModels();
  readonly runtime = agyRuntime;
  readonly sessionSynchronizer = new AgySessionSynchronizer();
  readonly sessions = new AgySessionsProvider();
  readonly skills = new AgySkillsProvider();

  constructor() { super('agy'); }
}
