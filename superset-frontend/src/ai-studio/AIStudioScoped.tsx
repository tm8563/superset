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
import { useState } from 'react';
import { OutPortal } from 'react-reverse-portal';
import { styled } from '@apache-superset/core/theme';
import AIStudioContent from './AIStudioContent';
import {
  type AIStudioSection,
  type AIStudioVariant,
  PALETTE_COMMANDS,
  useAIStudio,
} from './AIStudioContext';
import CommandPalette from './CommandPalette';

const DASHBOARD_PANEL_WIDTH = 360;
const EXPLORE_PANEL_WIDTH = 320;

const DockAside = styled('aside', {
  shouldForwardProp: prop => !String(prop).startsWith('$'),
})<{
  $variant: AIStudioVariant;
  $topOffset: number;
  $viewportOffset: number;
}>`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-left: 1px solid ${({ theme }) => theme.colorSplit};
  background-color: ${({ theme }) => theme.colorBgContainer};
  color: ${({ theme }) => theme.colorText};
  font-family: ${({ theme }) => theme.fontFamily};
  box-sizing: border-box;

  ${({ $variant, $topOffset, $viewportOffset, theme }) => {
    if ($variant === 'dashboard') {
      return `
        position: sticky;
        top: ${Math.max(0, $topOffset)}px;
        align-self: flex-start;
        width: ${DASHBOARD_PANEL_WIDTH}px;
        min-width: 320px;
        max-width: 390px;
        flex: 0 0 ${DASHBOARD_PANEL_WIDTH}px;
        height: calc(100vh - ${$viewportOffset}px);
        max-height: calc(100vh - ${$viewportOffset}px);
        @media (max-width: 1199px) {
          position: fixed;
          top: ${Math.max(0, $viewportOffset)}px;
          right: 0;
          bottom: 0;
          width: min(${DASHBOARD_PANEL_WIDTH}px, 100vw);
          height: calc(100vh - ${Math.max(0, $viewportOffset)}px);
          height: calc(100dvh - ${Math.max(0, $viewportOffset)}px);
          max-height: calc(100vh - ${Math.max(0, $viewportOffset)}px);
          max-height: calc(100dvh - ${Math.max(0, $viewportOffset)}px);
          z-index: 98;
          box-shadow: ${theme.boxShadowSecondary};
        }
      `;
    }
    if ($variant === 'explore') {
      return `
        width: ${EXPLORE_PANEL_WIDTH}px;
        min-width: ${EXPLORE_PANEL_WIDTH}px;
        max-width: ${EXPLORE_PANEL_WIDTH}px;
        flex: 0 0 ${EXPLORE_PANEL_WIDTH}px;
        height: 100%;
        max-height: 100%;
        @media (max-width: ${theme.screenXL ?? 1200}px) {
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          height: 100%;
          max-height: 100%;
          z-index: 20;
          box-shadow: ${theme.boxShadow ?? theme.boxShadowSecondary};
        }
      `;
    }
    return `
      width: 100%;
      flex: 1 1 auto;
      height: 100%;
      max-height: 100%;
    `;
  }}
`;

type Props = {
  variant: AIStudioVariant;
  topOffset?: number;
  bottomOffset?: number;
  defaultOpen?: boolean;
};

/**
 * Superset-native docked AI Studio panel mounted inside Dashboard, Chart
 * Explore, and SQL Lab. Renders ONLY when `mode === 'docked' && open` (or
 * `defaultOpen` in standalone unit tests), eliminating the legacy duplicate
 * 54px vertical rail and releasing 100% of host width when closed or floating.
 */
export default function AIStudioScoped({
  variant,
  topOffset = 0,
  bottomOffset = 0,
  defaultOpen = false,
}: Props) {
  const {
    hasProvider,
    isDockedOpen,
    openDocked,
    openFloating,
    setOpen,
    section,
    setSection,
    paletteOpen,
    setPaletteOpen,
    portalNode,
    notify,
    host,
  } = useAIStudio();

  const [localClosed, setLocalClosed] = useState(false);
  const [localSection, setLocalSection] = useState<AIStudioSection>('chat');
  const [localPaletteOpen, setLocalPaletteOpen] = useState(false);

  const effectiveOpen = defaultOpen ? !localClosed : isDockedOpen;
  if (!effectiveOpen) {
    return null;
  }

  const viewportOffset = Math.max(0, bottomOffset || topOffset);

  if (hasProvider && portalNode && !defaultOpen) {
    return (
      <DockAside
        data-test="ai-studio-dock"
        aria-label="AI Studio workspace"
        $variant={variant}
        $topOffset={topOffset}
        $viewportOffset={viewportOffset}
      >
        <OutPortal node={portalNode} />
      </DockAside>
    );
  }

  const activeSection = defaultOpen ? localSection : section;
  const handleSectionChange = defaultOpen ? setLocalSection : setSection;
  const activePaletteOpen = defaultOpen ? localPaletteOpen : paletteOpen;
  const handlePaletteOpen = defaultOpen ? setLocalPaletteOpen : setPaletteOpen;
  const handleClose = () => {
    if (defaultOpen) {
      setLocalClosed(true);
    } else {
      setOpen(false);
    }
  };

  return (
    <>
      <CommandPalette
        open={activePaletteOpen}
        commands={PALETTE_COMMANDS}
        onClose={() => handlePaletteOpen(false)}
        onSelect={next => {
          handleSectionChange(next);
        }}
      />
      <DockAside
        data-test="ai-studio-dock"
        aria-label="AI Studio workspace"
        $variant={variant}
        $topOffset={topOffset}
        $viewportOffset={viewportOffset}
      >
        <AIStudioContent
          section={activeSection}
          onSectionChange={handleSectionChange}
          onClose={handleClose}
          onModeChange={nextMode => {
            if (nextMode === 'floating') {
              openFloating();
            } else {
              openDocked();
            }
          }}
          onOpenPalette={() => handlePaletteOpen(true)}
          onNotify={notify}
          variant={variant}
          mode="docked"
          host={host}
        />
      </DockAside>
    </>
  );
}
