import type { IProviderRuntime } from '@/shared/interfaces.js';
import { createCompleteMessage, createNormalizedMessage, readOptionalString } from '@/shared/utils.js';

/** AGY's chat runtime terminates immediately without spawning or resuming a CLI. */
export const agyRuntime: IProviderRuntime = {
  async run(_command, options, writer) {
    const sessionId = readOptionalString(options.sessionId) ?? null;
    writer.send(createNormalizedMessage({
      provider: 'agy', sessionId, kind: 'error',
      content: 'AGY sessions are read-only in Chat. Open the Shell tab and run `agy --danger` for an interactive session.',
    }));
    writer.send(createCompleteMessage({ provider: 'agy', sessionId, exitCode: 1 }));
  },
  abort: () => false,
};
