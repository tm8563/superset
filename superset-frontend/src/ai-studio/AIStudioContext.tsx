/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import {
  createHtmlPortalNode,
  InPortal,
  type HtmlPortalNode,
} from 'react-reverse-portal';
import {
  addDangerToast,
  addSuccessToast,
} from 'src/components/MessageToasts/actions';
import { store } from 'src/views/store';
import AIStudioContent from './AIStudioContent';
import CommandPalette, { type PaletteCommand } from './CommandPalette';

export type AIStudioMode = 'docked' | 'floating';
export type AIStudioVariant = 'dashboard' | 'explore' | 'sqllab';
export type AIStudioSection =
  | 'chat'
  | 'tasks'
  | 'changes'
  | 'tools'
  | 'providers'
  | 'context'
  | 'settings';

export type AIStudioExploreHostContext = {
  chartId?: number;
  datasourceId?: number;
  datasourceType?: string;
  vizType?: string;
  formData?: Record<string, unknown>;
  chartName?: string;
};

export type AIStudioHostConfig = {
  variant: AIStudioVariant;
  dashboardId?: number | null;
  exploreContext?: AIStudioExploreHostContext;
  topOffset?: number;
  bottomOffset?: number;
  statusBarOffset?: number;
  onBeforeDockOpen?: () => void;
};

export const AI_STUDIO_UI_STORAGE_KEY = 'hsc:ai-studio:ui';

export const PALETTE_COMMANDS: PaletteCommand[] = [
  {
    id: 'chat',
    icon: '✦',
    label: 'Open AI Chat',
    detail: 'Ask, edit, analyze, or build',
  },
  {
    id: 'tasks',
    icon: '☑',
    label: 'View agent tasks',
    detail: 'Running work and history',
  },
  {
    id: 'changes',
    icon: '⇄',
    label: 'Review pending changes',
    detail: 'Approve or reject staged diffs',
  },
  {
    id: 'tools',
    icon: '⌘',
    label: 'Browse MCP tools',
    detail: 'Live, permission-aware tool registry',
  },
  {
    id: 'providers',
    icon: '◉',
    label: 'Switch AI provider',
    detail: 'Server-configured models',
  },
  {
    id: 'context',
    icon: '⌁',
    label: 'Inspect workspace context',
    detail: 'Structured metadata attached to this session',
  },
  {
    id: 'settings',
    icon: '⚙',
    label: 'Open AI Studio settings',
    detail: 'Execution and privacy posture',
  },
];

type PersistedUIState = {
  mode: AIStudioMode;
  open: boolean;
};

type InternalState = {
  mode: AIStudioMode;
  open: boolean;
  hasActivated: boolean;
  section: AIStudioSection;
  host: AIStudioHostConfig | null;
  busy: boolean;
  pendingChangesCount: number;
  paletteOpen: boolean;
};

function readPersistedUIState(): PersistedUIState {
  try {
    const raw = window.localStorage.getItem(AI_STUDIO_UI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedUIState>;
      const mode: AIStudioMode =
        parsed.mode === 'floating' ? 'floating' : 'docked';
      const open = Boolean(parsed.open);
      return { mode, open };
    }
  } catch {
    // Ignore storage read errors in SSR or restricted contexts
  }
  return { mode: 'docked', open: false };
}

function writePersistedUIState(next: PersistedUIState): void {
  try {
    window.localStorage.setItem(
      AI_STUDIO_UI_STORAGE_KEY,
      JSON.stringify({ mode: next.mode, open: next.open }),
    );
  } catch {
    // Ignore storage write errors in private browsing or quota exhaustion
  }
}

const initialPersisted = readPersistedUIState();

let storeState: InternalState = {
  mode: initialPersisted.mode,
  open: initialPersisted.open,
  hasActivated: initialPersisted.open,
  section: 'chat',
  host: null,
  busy: false,
  pendingChangesCount: 0,
  paletteOpen: false,
};

const listeners = new Set<() => void>();

function emitChange(): void {
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): InternalState {
  return storeState;
}

function updateStore(
  updater: (prev: InternalState) => InternalState,
  persist = false,
): void {
  const next = updater(storeState);
  if (next === storeState) return;
  storeState = next;
  if (persist) {
    writePersistedUIState({ mode: next.mode, open: next.open });
  }
  emitChange();
}

export function resetAIStudioStateForTests(
  overrides?: Partial<PersistedUIState>,
): void {
  const persisted = overrides
    ? {
        mode: overrides.mode ?? 'docked',
        open: Boolean(overrides.open),
      }
    : readPersistedUIState();
  storeState = {
    mode: persisted.mode,
    open: persisted.open,
    hasActivated: persisted.open,
    section: 'chat',
    host: null,
    busy: false,
    pendingChangesCount: 0,
    paletteOpen: false,
  };
  emitChange();
}

export function setAIStudioMode(mode: AIStudioMode): void {
  updateStore(
    prev => ({
      ...prev,
      mode,
      hasActivated: prev.hasActivated || prev.open,
    }),
    true,
  );
}

export function setAIStudioOpen(open: boolean): void {
  updateStore(prev => {
    if (open && prev.mode === 'docked') {
      prev.host?.onBeforeDockOpen?.();
    }
    return {
      ...prev,
      open,
      hasActivated: prev.hasActivated || open,
    };
  }, true);
}

export function toggleAIStudioOpen(): void {
  setAIStudioOpen(!storeState.open);
}

export function openAIStudioDocked(): void {
  storeState.host?.onBeforeDockOpen?.();
  updateStore(
    prev => ({
      ...prev,
      mode: 'docked',
      open: true,
      hasActivated: true,
    }),
    true,
  );
}

export function toggleAIStudioDocked(): void {
  if (storeState.mode === 'docked' && storeState.open) {
    setAIStudioOpen(false);
  } else {
    openAIStudioDocked();
  }
}

export function openAIStudioFloating(): void {
  updateStore(
    prev => ({
      ...prev,
      mode: 'floating',
      open: true,
      hasActivated: true,
    }),
    true,
  );
}

export function setAIStudioSection(section: AIStudioSection): void {
  updateStore(prev => (prev.section === section ? prev : { ...prev, section }));
}

export function registerAIStudioHost(config: AIStudioHostConfig): void {
  // Re-sync from localStorage when a new host mounts so reload / navigation
  // always reflects the latest persisted { mode, open } state.
  const persisted = readPersistedUIState();
  updateStore(prev => ({
    ...prev,
    mode: persisted.mode,
    open: persisted.open,
    hasActivated: prev.hasActivated || persisted.open,
    host: config,
  }));
}

export function unregisterAIStudioHost(variant: AIStudioVariant): void {
  updateStore(prev => {
    if (prev.host?.variant !== variant) return prev;
    return {
      ...prev,
      host: null,
    };
  });
}

function setAIStudioBusy(busy: boolean): void {
  updateStore(prev => (prev.busy === busy ? prev : { ...prev, busy }));
}

function setAIStudioPendingChangesCount(count: number): void {
  updateStore(prev =>
    prev.pendingChangesCount === count
      ? prev
      : { ...prev, pendingChangesCount: count },
  );
}

function setAIStudioPaletteOpen(paletteOpen: boolean): void {
  updateStore(prev =>
    prev.paletteOpen === paletteOpen ? prev : { ...prev, paletteOpen },
  );
}

export function notifyAIStudio(
  message: string,
  kind: 'success' | 'danger' = 'success',
): void {
  try {
    store.dispatch(
      kind === 'danger' ? addDangerToast(message) : addSuccessToast(message),
    );
  } catch {
    // Ignore when Redux store is mocked in isolated unit tests
  }
}

export type AIStudioContextValue = {
  hasProvider: boolean;
  mode: AIStudioMode;
  setMode: (mode: AIStudioMode) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  openDocked: () => void;
  toggleDocked: () => void;
  openFloating: () => void;
  section: AIStudioSection;
  setSection: (section: AIStudioSection) => void;
  host: AIStudioHostConfig | null;
  registerHost: (config: AIStudioHostConfig) => void;
  unregisterHost: (variant: AIStudioVariant) => void;
  isDockedOpen: boolean;
  isFloatingOpen: boolean;
  busy: boolean;
  pendingChangesCount: number;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  portalNode: HtmlPortalNode | null;
  notify: (message: string, kind?: 'success' | 'danger') => void;
};

const PortalContext = createContext<{
  hasProvider: boolean;
  portalNode: HtmlPortalNode | null;
}>({
  hasProvider: false,
  portalNode: null,
});

export function useAIStudio(): AIStudioContextValue {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const { hasProvider, portalNode } = useContext(PortalContext);

  return useMemo(
    () => ({
      hasProvider,
      mode: snap.mode,
      setMode: setAIStudioMode,
      open: snap.open,
      setOpen: setAIStudioOpen,
      toggleOpen: toggleAIStudioOpen,
      openDocked: openAIStudioDocked,
      toggleDocked: toggleAIStudioDocked,
      openFloating: openAIStudioFloating,
      section: snap.section,
      setSection: setAIStudioSection,
      host: snap.host,
      registerHost: registerAIStudioHost,
      unregisterHost: unregisterAIStudioHost,
      isDockedOpen: snap.mode === 'docked' && snap.open,
      isFloatingOpen: snap.mode === 'floating' && snap.open,
      busy: snap.busy,
      pendingChangesCount: snap.pendingChangesCount,
      paletteOpen: snap.paletteOpen,
      setPaletteOpen: setAIStudioPaletteOpen,
      portalNode,
      notify: notifyAIStudio,
    }),
    [hasProvider, portalNode, snap],
  );
}

export function AIStudioProvider({ children }: { children: ReactNode }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const portalNode = useMemo(
    () =>
      createHtmlPortalNode({
        attributes: {
          style:
            'display: flex; flex-direction: column; flex: 1 1 auto; width: 100%; height: 100%; min-height: 0; overflow: hidden;',
        },
      }),
    [],
  );

  useEffect(() => {
    if (!snap.host) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setAIStudioPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snap.host]);

  const handleModeChange = useCallback((nextMode: AIStudioMode) => {
    if (nextMode === 'docked') {
      openAIStudioDocked();
    } else {
      openAIStudioFloating();
    }
  }, []);

  const portalContextValue = useMemo(
    () => ({ hasProvider: true, portalNode }),
    [portalNode],
  );

  const shouldMountSession =
    Boolean(snap.host) && (snap.open || snap.hasActivated);

  return (
    <PortalContext.Provider value={portalContextValue}>
      {children}
      {shouldMountSession && (
        <>
          <CommandPalette
            open={snap.paletteOpen}
            commands={PALETTE_COMMANDS}
            onClose={() => setAIStudioPaletteOpen(false)}
            onSelect={next => {
              setAIStudioSection(next);
              setAIStudioOpen(true);
            }}
          />
          <InPortal node={portalNode}>
            <AIStudioContent
              section={snap.section}
              onSectionChange={setAIStudioSection}
              onClose={() => setAIStudioOpen(false)}
              onMinimize={() => setAIStudioOpen(false)}
              onModeChange={handleModeChange}
              onOpenPalette={() => setAIStudioPaletteOpen(true)}
              onNotify={notifyAIStudio}
              variant={snap.host?.variant ?? 'dashboard'}
              mode={snap.mode}
              host={snap.host}
              onBusyChange={setAIStudioBusy}
              onPendingChangesCountChange={setAIStudioPendingChangesCount}
            />
          </InPortal>
        </>
      )}
    </PortalContext.Provider>
  );
}
