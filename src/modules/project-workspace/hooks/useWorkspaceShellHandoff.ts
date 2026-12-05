import { useCallback, useEffect, useRef } from 'react';
import type { AppTab, Project, ProjectSession } from '@/shared/types';

export function useWorkspaceShellHandoff(
  activeTab: AppTab, setActiveTab: (tab: AppTab) => void, project: Project | null,
  session: ProjectSession | null, routeSessionId: string | null,
) {
  // An ordinary Shell tab visit is not consent to run a command. Only the chat action arms this ref.
  const pending = useRef<string | null>(null);
  const provider = session?.__provider ?? session?.provider;
  const supported = provider === 'agy' || provider === 'claude' || provider === 'codex';
  const key = supported && project && session?.id && (!routeSessionId || routeSessionId === session.id) &&
    (!session.__projectId || session.__projectId === project.projectId)
    ? JSON.stringify([project.projectId, project.fullPath, provider, session.id]) : null;

  useEffect(() => {
    if (activeTab !== 'shell' || pending.current !== key) pending.current = null;
  }, [activeTab, key]);

  const continueInShell = useCallback(() => {
    pending.current = key;
    setActiveTab('shell');
  }, [key, setActiveTab]);

  const claimResumeRequest = useCallback(() => {
    if (!key || pending.current !== key || activeTab !== 'shell') return false;
    pending.current = null;
    return true;
  }, [activeTab, key]);

  return { continueInShell: activeTab === 'chat' && key ? continueInShell : undefined, claimResumeRequest, resumeSession: key ? session : null };
}
