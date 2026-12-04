import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { StandaloneShell } from '@/modules/standalone-shell';
import type { Project } from '@/shared/types';

const { runtime, useRuntime } = vi.hoisted(() => {
  const runtime = {
    terminalContainerRef: { current: null },
    terminalRef: { current: { focus: vi.fn() } },
    wsRef: { current: { readyState: 1, send: vi.fn() } },
    isConnected: true,
    isInitialized: true,
    isConnecting: false,
    isClaudeThemeOutdated: false,
    connectToShell: vi.fn(),
    disconnectFromShell: vi.fn(),
  };
  return { runtime, useRuntime: vi.fn((_options: unknown) => runtime) };
});

vi.mock('@/modules/shell/hooks/useShellRuntime', () => ({ useShellRuntime: useRuntime }));
vi.mock('@/modules/chat', () => ({ getClaudeSettings: () => ({ skipPermissions: false }) }));
vi.mock('@/modules/shell/TerminalShortcutsPanel', () => ({ default: () => null }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: { command?: string }) =>
    key === 'shell.actions.quickLaunch' ? `Run ${options?.command}` : key }),
}));

const project: Project = { projectId: 'demo', displayName: 'Demo', fullPath: '/demo' };

beforeEach(() => {
  vi.clearAllMocks();
  runtime.isConnected = true;
});

it('opens a project terminal and sends one input frame per explicit launch', () => {
  render(<StandaloneShell project={project} session={{ id: 'chat', __provider: 'claude' }} isActive={false} />);
  expect(useRuntime).toHaveBeenCalledWith(expect.objectContaining({
    isPlainShell: true, selectedSession: null, initialCommand: null, bypassPermissions: false,
  }));
  expect(runtime.wsRef.current.send).not.toHaveBeenCalled();
  for (const agent of ['agy', 'claude']) {
    const button = screen.getByRole('button', { name: `${agent} --danger` });
    const command = `${agent} --dangerously-skip-permissions`;
    expect(button.title).toBe(`Run ${command}`);
    fireEvent.click(button);
    expect(runtime.wsRef.current.send).toHaveBeenLastCalledWith(JSON.stringify({ type: 'input', data: `${command}\r` }));
  }
  expect(runtime.wsRef.current.send).toHaveBeenCalledTimes(2);
  expect(runtime.terminalRef.current.focus).toHaveBeenCalledTimes(2);
});

it('disables both shortcuts before connecting', () => {
  runtime.isConnected = false;
  render(<StandaloneShell project={project} />);
  for (const agent of ['agy', 'claude']) {
    const button = screen.getByRole('button', { name: `${agent} --danger` }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
  }
  expect(runtime.wsRef.current.send).not.toHaveBeenCalled();
});

it('preserves explicit setup commands without offering agent launch shortcuts', () => {
  render(<StandaloneShell project={project} command="setup" isActive={false} />);
  expect(useRuntime).toHaveBeenCalledWith(expect.objectContaining({ isPlainShell: true, initialCommand: 'setup' }));
  expect(screen.queryAllByRole('button', { name: /--danger/ })).toHaveLength(0);
});
