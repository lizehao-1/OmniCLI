import { McpProvider } from '@/modules/providers/shared/mcp/mcp.provider.js';

/** AGY registers no manageable scopes: listing is empty, mutations are rejected by the base class. */
export class AgyMcpProvider extends McpProvider {
  constructor() { super('agy', [], []); }

  protected async readScopedServers() { return {}; }
  protected async writeScopedServers(): Promise<void> {}
  protected buildServerConfig() { return {}; }
  protected normalizeServerConfig() { return null; }
}
