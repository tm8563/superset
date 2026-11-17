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
import { styled, useTheme } from '@apache-superset/core/theme';
import AIStudioContent from './AIStudioContent';
import type { AIStudioSection } from './index';
import { getStudioPalette } from './themeTokens';

const PanelAside = styled('aside', {
  shouldForwardProp: prop => !String(prop).startsWith('$'),
})<{
  $maxWidth: number;
  $hasExplicitWidth: boolean;
  $isDashboard: boolean;
  $overlayTopOffset: number;
  $borderColor: string;
  $bgColor: string;
  $textColor: string;
  $shadowValue: string;
}>`
  display: flex;
  flex-direction: column;
  width: ${({ $hasExplicitWidth, $maxWidth }) =>
    $hasExplicitWidth ? `clamp(310px, 26vw, ${$maxWidth}px)` : '100%'};
  flex: ${({ $hasExplicitWidth, $maxWidth }) =>
    $hasExplicitWidth ? `0 0 clamp(310px, 26vw, ${$maxWidth}px)` : '1'};
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  border-left: 1px solid ${({ $borderColor }) => $borderColor};
  background: ${({ $bgColor }) => $bgColor};
  color: ${({ $textColor }) => $textColor};
  font-family: ${({ theme }) => theme.fontFamily};
  box-sizing: border-box;

  ${({ $isDashboard, $overlayTopOffset, $shadowValue }) =>
    $isDashboard
      ? `
        @media (max-width: 1199px) {
          position: fixed;
          top: ${Math.max(0, $overlayTopOffset)}px;
          right: 54px;
          bottom: 0;
          width: min(390px, calc(100vw - 54px));
          height: auto;
          z-index: 105;
          box-shadow: ${$shadowValue};
        }
        @media (max-width: 640px) {
          top: 0;
          right: 0;
          bottom: 0;
          left: 0;
          width: 100%;
          height: 100vh;
          height: 100dvh;
          border-left: 0;
          z-index: 1200;
        }
      `
      : ''}
`;

type Props = {
  section: AIStudioSection;
  onSectionChange: (section: AIStudioSection) => void;
  onClose: () => void;
  onOpenPalette: () => void;
  onNotify: (message: string) => void;
  /** Responsive desktop inline width when mounted beside a Dashboard. Omit
   * to fill 100% of a Splitter.Panel (SQL Lab). */
  width?: number;
  /** Viewport top offset (header/filter bar) for tablet/mobile docked overlay. */
  overlayTopOffset?: number;
  variant: 'dashboard' | 'explore' | 'sqllab';
};

export default function AIStudioInlinePanel({
  width,
  overlayTopOffset = 0,
  ...contentProps
}: Props) {
  const theme = useTheme();
  const p = getStudioPalette(theme);
  const isDashboard = contentProps.variant === 'dashboard';
  const maxWidth = width ?? 390;

  return (
    <PanelAside
      aria-label="AI Studio workspace"
      $hasExplicitWidth={width !== undefined}
      $maxWidth={maxWidth}
      $isDashboard={isDashboard}
      $overlayTopOffset={overlayTopOffset}
      $borderColor={p.border}
      $bgColor={p.surface}
      $textColor={p.text}
      $shadowValue={p.shadow}
    >
      <AIStudioContent {...contentProps} />
    </PanelAside>
  );
}
