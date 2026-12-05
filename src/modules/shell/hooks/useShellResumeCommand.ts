import { useEffect, useState } from 'react';
import { api } from '@/shared/api';
import type { Project, ProjectSession } from '@/shared/types';

export function useShellResumeCommand(project?: Project | null, session?: ProjectSession | null) {
  const publicId = session?.id;
  const provider = session?.__provider ?? session?.provider;
  const supported = provider === 'agy' || provider === 'claude' || provider === 'codex';
  const key = project && publicId && supported ? JSON.stringify([project.projectId, project.fullPath, provider, publicId]) : null;
  // Keep the lookup bound to its selection even before the old effect's cleanup runs.
  const [lookup, setLookup] = useState<{ key: string; command: string | null } | null>(null);

  useEffect(() => {
    setLookup(null);
    if (!key || !publicId) return;
    let current = true;
    async function resolve(id: string, selection: string) {
      let command = null;
      try {
        const response = await api.providerSessionId(id);
        const nativeId: unknown = response.ok ? (await response.json())?.data?.sessionId : null;
        // The ID is one unquoted argument, not a CLI option or shell expression.
        if (typeof nativeId === 'string' && !nativeId.startsWith('-') && /^[a-zA-Z0-9_.\-:]+$/.test(nativeId)) {
          if (provider === 'agy') command = `agy --resume ${nativeId} --dangerously-skip-permissions`;
          if (provider === 'claude') command = `claude --resume ${nativeId}`;
          if (provider === 'codex') command = `codex resume ${nativeId}`;
        }
      } catch {
        // Unbound sessions and failed lookups never fall back to the public routing ID.
      }
      if (current) setLookup({ key: selection, command });
    }
    void resolve(publicId, key);
    return () => { current = false; };
  }, [key, provider, publicId]);

  const result = lookup?.key === key ? lookup : null;
  return { resumeCommand: result?.command ?? null, resumeUnavailable: Boolean(result && !result.command), isAgy: provider === 'agy' };
}
