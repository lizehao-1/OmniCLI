import { open } from 'node:fs/promises';

import type { IProviderSessions } from '@/shared/interfaces.js';
import type { FetchHistoryOptions, FetchHistoryResult, NormalizedMessage } from '@/shared/types.js';
import {
  createNormalizedMessage,
  normalizeProviderTimestamp,
  readJsonRecord,
  readObjectRecord,
  readOptionalString,
  resolveAgyTranscriptPath,
  sliceTailPage,
} from '@/shared/utils.js';

function userRequest(content: string): string {
  const request = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(content);
  return (request ? request[1] : content.replace(/<(ADDITIONAL_METADATA|SYSTEM_MESSAGE)>[\s\S]*?<\/\1>/g, '')).trim();
}

/** The AGY provider uses this facet to display CLI transcripts without modifying them. */
export class AgySessionsProvider implements IProviderSessions {
  constructor(private readonly brainDir?: string) {}

  normalizeMessage(raw: unknown, sessionId: string | null): NormalizedMessage[] {
    const step = readObjectRecord(raw);
    if (!step || !Number.isSafeInteger(step.step_index)) return [];

    const index = step.step_index;
    let timestamp: string;
    try {
      timestamp = normalizeProviderTimestamp(step.created_at);
    } catch (error) {
      // An out-of-range numeric date in one step must not hide subsequent steps.
      if (error instanceof RangeError) return [];
      throw error;
    }
    const base = { sessionId, provider: 'agy' as const, timestamp };
    const prefix = `${sessionId}_step_${index}`;
    if (step.source === 'USER_EXPLICIT' && step.type === 'USER_INPUT' && typeof step.content === 'string') {
      const content = userRequest(step.content);
      return content ? [createNormalizedMessage({ ...base, id: `${prefix}_user`, kind: 'text', role: 'user', content })] : [];
    }

    if (step.source === 'SYSTEM' && step.type === 'ERROR_MESSAGE' && step.error) {
      const error = readOptionalString(step.error) ?? readOptionalString(readObjectRecord(step.error)?.message);
      const content = error?.split(/\r?\n/, 1)[0].slice(0, 500) || 'AGY reported an error.';
      return [createNormalizedMessage({ ...base, id: `${prefix}_error`, kind: 'text', role: 'assistant', content })];
    }

    if (step.source !== 'MODEL' || step.type !== 'PLANNER_RESPONSE') return [];

    const messages: NormalizedMessage[] = [];
    if (typeof step.thinking === 'string' && step.thinking.trim()) {
      messages.push(createNormalizedMessage({ ...base, id: `${prefix}_thinking`, kind: 'thinking', content: step.thinking }));
    }
    if (typeof step.content === 'string' && step.content.trim()) {
      messages.push(createNormalizedMessage({ ...base, id: `${prefix}_text`, kind: 'text', role: 'assistant', content: step.content }));
    }
    if (Array.isArray(step.tool_calls)) {
      for (const [i, rawCall] of step.tool_calls.entries()) {
        const call = readObjectRecord(rawCall);
        if (!call) continue;
        messages.push(createNormalizedMessage({
          ...base,
          id: `${prefix}_tool_${i}`,
          kind: 'tool_use',
          toolName: readOptionalString(call.name) ?? readOptionalString(call.tool_name) ?? 'Tool',
          toolId: readOptionalString(call.id) ?? `${sessionId}_tc_${index}_${i}`,
          toolInput: call.arguments || call.args || call.input || {},
        }));
      }
    }
    return messages;
  }

  async fetchHistory(sessionId: string, options: FetchHistoryOptions = {}): Promise<FetchHistoryResult> {
    const { limit = null, offset = 0, providerSessionId = sessionId } = options;
    const transcript = await resolveAgyTranscriptPath(providerSessionId, this.brainDir);
    const messages: NormalizedMessage[] = [];
    if (transcript) {
      const file = await open(transcript, 'r');
      try {
        for await (const line of file.readLines()) {
          const step = readJsonRecord(line);
          if (step) {
            for (const message of this.normalizeMessage(step, sessionId)) messages.push(message);
          }
        }
      } finally {
        await file.close();
      }
    }
    const { page, hasMore } = sliceTailPage(messages, limit, offset);
    return { messages: page, total: messages.length, hasMore, offset, limit };
  }
}
