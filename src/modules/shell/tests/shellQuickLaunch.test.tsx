import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { StandaloneShell } from '@/modules/standalone-shell';
import type { Project } from '@/shared/types';
import { api } from '@/shared/api';

const { runtime, useRuntime } = vi.hoisted(() => {
  const runtime = {
    terminalContainerRef: { current: null },
    terminalRef: { current: { focus: vi.fn() } },
    wsRef: { current: { readyState: 1, send: vi.fn() } },
    isConnected: true,
    isPtyReady: true,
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
vi.mock('@/shared/api', () => ({ api: { providerSessionId: vi.fn() } }));
vi.mock('@/modules/shell/TerminalShortcutsPanel', () => ({ default: () => null }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: { command?: string }) =>
    key === 'shell.actions.quickLaunch' ? `Run ${options?.command}` : key }),
}));

const project: Project = { projectId: 'demo', displayName: 'Demo', fullPath: '/demo' };
const bound = (id: string) => ({ ok: true, json: async () => ({ data: { sessionId: id } }) }) as Response;

beforeEach(() => {
  vi.clearAllMocks();
  runtime.isConnected = true;
  runtime.isPtyReady = true;
  vi.mocked(api.providerSessionId).mockResolvedValue(bound('native-1.a:b_c'));
});

it('opens a project terminal and sends one input frame per explicit launch', () => {
  render(<StandaloneShell project={project} isActive={false} />);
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
  render(<StandaloneShell project={project} command="setup" session={{ id: 'chat', provider: 'agy' }} isActive={false} />);
  expect(useRuntime).toHaveBeenCalledWith(expect.objectContaining({ isPlainShell: true, initialCommand: 'setup' }));
  expect(screen.queryAllByRole('button', { name: /--danger/ })).toHaveLength(0);
  expect(api.providerSessionId).not.toHaveBeenCalled();
});

it('offers a manual AGY resume only for the native ID, after the PTY is ready', async () => {
  runtime.isPtyReady = false;
  const shell = <StandaloneShell project={project} session={{ id: 'public', provider: 'agy' }} isActive={false} />;
  const view = render(shell);
  const button = await screen.findByRole('button', { name: 'shell.actions.resumeAgy' }) as HTMLButtonElement;
  const command = 'agy --resume native-1.a:b_c --dangerously-skip-permissions';
  expect(api.providerSessionId).toHaveBeenCalledWith('public');
  expect(button.title).toBe(`Run ${command}`);
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(runtime.wsRef.current.send).not.toHaveBeenCalled();
  runtime.isPtyReady = true;
  view.rerender(<StandaloneShell {...shell.props} />);
  fireEvent.click(button);
  expect(runtime.wsRef.current.send).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ type: 'input', data: `${command}\r` }));
  expect(runtime.terminalRef.current.focus).toHaveBeenCalledTimes(1);
});

it.each([
  ['agy', 'agy --resume native-1.a:b_c --dangerously-skip-permissions'],
  ['claude', 'claude --resume native-1.a:b_c'],
  ['codex', 'codex resume native-1.a:b_c'],
] as const)('hands off %s only once and only after PTY readiness', async (provider, command) => {
  runtime.isPtyReady = false;
  const claim = vi.fn(() => false).mockReturnValueOnce(true);
  const props = { project, session: { id: 'public', __provider: provider }, claimResumeRequest: claim };
  const view = render(<StandaloneShell {...props} />);
  await act(async () => {});
  expect(claim).not.toHaveBeenCalled();
  runtime.isPtyReady = true;
  view.rerender(<StandaloneShell {...props} />);
  await waitFor(() => expect(runtime.wsRef.current.send).toHaveBeenCalledTimes(1));
  runtime.isPtyReady = false;
  view.rerender(<StandaloneShell {...props} />);
  runtime.isPtyReady = true;
  view.rerender(<StandaloneShell {...props} />);
  expect(runtime.wsRef.current.send).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ type: 'input', data: `${command}\r` }));
  if (provider !== 'agy') expect(screen.queryByRole('button', { name: 'shell.actions.resumeAgy' })).toBeNull();
});

it.each([bound('id;whoami'), bound('id\n'), bound('--help'), { ok: false, status: 409 } as Response])('does not use an unsafe or unbound ID or fall back to the public ID', async (response) => {
  vi.mocked(api.providerSessionId).mockResolvedValue(response);
  const claim = vi.fn(() => true);
  render(<StandaloneShell project={project} session={{ id: 'safe-public', provider: 'agy' }} claimResumeRequest={claim} />);
  await screen.findByText('shell.actions.resumeUnavailable');
  expect(screen.queryByRole('button', { name: 'shell.actions.resumeAgy' })).toBeNull();
  expect(claim).not.toHaveBeenCalled();
  expect(runtime.wsRef.current.send).not.toHaveBeenCalled();
});

it('ignores a late native lookup after the workspace switches selection', async () => {
  let resolveOld!: (response: Response) => void;
  vi.mocked(api.providerSessionId).mockReturnValueOnce(new Promise<Response>((resolve) => { resolveOld = resolve; }));
  const view = render(<StandaloneShell project={project} session={{ id: 'old', provider: 'agy' }} claimResumeRequest={() => true} />);
  view.rerender(<StandaloneShell project={{ ...project, projectId: 'new' }} session={{ id: 'new', provider: 'agy' }} />);
  const button = await screen.findByRole('button', { name: 'shell.actions.resumeAgy' });
  await act(async () => resolveOld(bound('stale-native-id')));
  expect(button.title).not.toContain('stale');
  expect(runtime.wsRef.current.send).not.toHaveBeenCalled();
});
