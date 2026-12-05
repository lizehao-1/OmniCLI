import { act, renderHook } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import type { FitAddon } from '@xterm/addon-fit';
import type { Terminal } from '@xterm/xterm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useShellConnection } from '@/modules/shell/hooks/useShellConnection';
import type { Project, ProjectSession } from '@/shared/types';

// Only the URL builder is stubbed: it reads a stored auth token and would bail
// before a socket is ever constructed. `parseShellMessage` stays real, because
// what is under test is how a parsed frame is dispatched.
vi.mock('@/modules/shell/utils/socket', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getShellWebSocketUrl: () => 'ws://localhost/shell',
}));

class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket | null = null;

  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];

  constructor() {
    FakeSocket.last = this;
  }

  send(payload: string) {
    this.sent.push(payload);
  }

  close() {
    this.readyState = 3;
  }
}

const ref = <T,>(value: T): MutableRefObject<T> => ({ current: value });

function renderConnection(isPlainShell = false) {
  const write = vi.fn();
  const clearTerminalScreen = vi.fn();
  const closeSocket = vi.fn();
  const terminalRef = ref({ write, cols: 80, rows: 24 } as unknown as Terminal | null);
  const wsRef = ref<WebSocket | null>(null);

  const view = renderHook(() =>
    useShellConnection({
      wsRef,
      terminalRef,
      fitAddonRef: ref({ fit: vi.fn() } as unknown as FitAddon | null),
      selectedProjectRef: ref<Project | null | undefined>({
        fullPath: '/tmp/gone',
        path: '/tmp/gone',
      } as Project),
      selectedSessionRef: ref<ProjectSession | null | undefined>(null),
      initialCommandRef: ref<string | null | undefined>(null),
      isPlainShellRef: ref(isPlainShell),
      bypassPermissionsRef: ref(false),
      isDarkModeRef: ref(true),
      onProcessCompleteRef: ref<((exitCode: number) => void) | null | undefined>(null),
      isInitialized: true,
      autoConnect: false,
      closeSocket,
      clearTerminalScreen,
    }),
  );

  act(() => {
    view.result.current.connectToShell();
  });
  act(() => {
    FakeSocket.last?.onopen?.();
  });

  return { view, write, clearTerminalScreen, closeSocket, socket: FakeSocket.last! };
}

describe('shell socket error frames', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.last = null;
    vi.stubGlobal('WebSocket', FakeSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('writes the server error into the terminal instead of dropping it', () => {
    const { write, socket } = renderConnection();

    act(() => {
      socket.onmessage?.({
        data: JSON.stringify({ type: 'error', message: 'Invalid project path' }),
      });
    });

    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toContain('Invalid project path');
  });

  it('keeps the socket open so the message it just wrote is not cleared', () => {
    const { clearTerminalScreen, closeSocket, socket } = renderConnection();

    act(() => {
      socket.onmessage?.({
        data: JSON.stringify({ type: 'error', message: 'Invalid session ID' }),
      });
    });

    expect(clearTerminalScreen).not.toHaveBeenCalled();
    expect(closeSocket).not.toHaveBeenCalled();
    expect(socket.readyState).toBe(1);
  });

  it('falls back to a generic label when the frame carries no message', () => {
    const { write, socket } = renderConnection();

    act(() => {
      socket.onmessage?.({ data: JSON.stringify({ type: 'error' }) });
    });

    expect(write.mock.calls[0][0]).toContain('Shell error');
  });

  it('still writes plain output frames unchanged', () => {
    const { write, socket } = renderConnection();

    act(() => {
      socket.onmessage?.({ data: JSON.stringify({ type: 'output', data: 'hello' }) });
    });

    expect(write).toHaveBeenCalledWith('hello');
  });

  it.each([
    '\x1b[36mInteractive shell ready in: /tmp/gone\x1b[0m\r\n',
    '\x1b[36m[Reconnected to existing session]\x1b[0m\r\n',
  ])('waits for the server spawn or reattach banner before enabling launches', (banner) => {
    const { view, socket } = renderConnection(true);
    act(() => vi.runAllTimers());
    expect(JSON.parse(socket.sent[0]).type).toBe('init');
    expect(view.result.current.isConnected).toBe(true);
    expect(view.result.current.isPtyReady).toBe(false);
    act(() => socket.onmessage?.({ data: JSON.stringify({ type: 'output', data: banner }) }));
    expect(view.result.current.isPtyReady).toBe(true);
    act(() => socket.onmessage?.({ data: JSON.stringify({ type: 'output', data: '\r\n\x1b[33mProcess exited with code 0\x1b[0m\r\n' }) }));
    expect(view.result.current.isPtyReady).toBe(false);
  });

  it.each([
    { type: 'error', message: 'Invalid project path' },
    { type: 'output', data: '\r\n\x1b[31mError: failed to spawn\x1b[0m\r\n' },
  ])('never treats later terminal text on a failed init as an acknowledgement', (failure) => {
    const { view, socket } = renderConnection(true);
    act(() => vi.runAllTimers());
    act(() => socket.onmessage?.({ data: JSON.stringify(failure) }));
    act(() => socket.onmessage?.({ data: JSON.stringify({ type: 'output', data: '\x1b[36m[Reconnected to existing session]\x1b[0m\r\n' }) }));
    expect(view.result.current.isPtyReady).toBe(false);
  });
});
