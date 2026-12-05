import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useWorkspaceShellHandoff } from '@/modules/project-workspace/hooks/useWorkspaceShellHandoff';
import type { AppTab, Project, ProjectSession } from '@/shared/types';

const project: Project = { projectId: 'one', displayName: 'One', fullPath: '/one' };
const session: ProjectSession = { id: 'public', __projectId: 'one', provider: 'agy' };
const initial = { tab: 'chat' as AppTab, project, session, route: 'public' };

function workspace() {
  const setTab = vi.fn();
  const view = renderHook((props: typeof initial) => useWorkspaceShellHandoff(
    props.tab, setTab, props.project, props.session, props.route,
  ), { initialProps: initial });
  return { ...view, setTab };
}

it('does not arm on tab navigation; a chat action can be consumed only once', () => {
  const { result, rerender, setTab } = workspace();
  rerender({ ...initial, tab: 'shell' });
  expect(result.current.claimResumeRequest()).toBe(false);
  rerender(initial);
  act(() => result.current.continueInShell?.());
  expect(setTab).toHaveBeenCalledWith('shell');
  rerender({ ...initial, tab: 'shell' });
  expect(result.current.claimResumeRequest()).toBe(true);
  expect(result.current.claimResumeRequest()).toBe(false);
});

it.each([
  { ...initial, tab: 'files' as AppTab },
  { ...initial, tab: 'shell' as AppTab, route: 'other' },
  { ...initial, tab: 'shell' as AppTab, project: { ...project, projectId: 'two' } },
  { ...initial, tab: 'shell' as AppTab, session: { ...session, provider: 'codex' as const } },
])('cancels an unconsumed click after the target changes, even on return', (changed) => {
  const { result, rerender } = workspace();
  act(() => result.current.continueInShell?.());
  rerender({ ...initial, tab: 'shell' });
  rerender(changed);
  rerender({ ...initial, tab: 'shell' });
  expect(result.current.claimResumeRequest()).toBe(false);
});
