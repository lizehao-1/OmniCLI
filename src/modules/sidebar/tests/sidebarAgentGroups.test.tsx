import { fireEvent, render, screen } from '@testing-library/react';
import type { TFunction } from 'i18next';
import { expect, test, vi } from 'vitest';

import { SidebarAgentGroups } from '@/modules/sidebar/SidebarAgentGroups';
import type { Project } from '@/shared/types';

test('groups matching sessions across folders, handles disclosure and opens the correct project', () => {
  const first: Project = { projectId: 'a', displayName: 'Alpha', fullPath: '/alpha', sessions: [
    { id: 'first', provider: 'agy', title: 'First plan', lastActivity: '2025-01-01T00:00:00Z' },
    { id: 'codex', provider: 'codex', summary: 'Build plan' },
  ] };
  const second: Project = { projectId: 'b', displayName: 'Beta', fullPath: '/beta', sessions: [
    { id: 'second', __provider: 'agy', summary: 'Second plan', lastActivity: '2025-01-01T02:00:00Z' },
  ] };
  const props = { projects: [first, second], currentTime: new Date('2025-01-01T03:00:00Z'),
    onProjectSelect: vi.fn(), onSessionSelect: vi.fn(), isLoading: false, t: ((key: string) => key) as TFunction };
  const { rerender } = render(<SidebarAgentGroups {...props} filter="all" search="PLAN" />);
  const group = screen.getByRole('button', { name: 'AGY (Antigravity) 2', expanded: true });
  const row = screen.getByRole('link', { name: /Second plan Beta 1hr/ });
  expect(screen.getAllByRole('link')[0]).toBe(row);
  fireEvent.click(row);
  expect(props.onProjectSelect).toHaveBeenCalledWith(second);
  expect(props.onSessionSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'second', __provider: 'agy' }), 'b');
  fireEvent.click(group);
  expect(screen.queryByText('Second plan')).toBeNull();
  fireEvent.click(group);
  rerender(<SidebarAgentGroups {...props} filter="agy" search="ALPHA" />);
  expect(screen.queryByRole('link', { name: /Build plan|Second plan/ })).toBeNull();
  expect(screen.getByRole('link', { name: /First plan Alpha/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'AGY (Antigravity) 1' })).toBeTruthy();
});
