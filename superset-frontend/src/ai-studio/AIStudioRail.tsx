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
import { css, useTheme } from '@apache-superset/core/theme';
import { Icons } from '@superset-ui/core/components';
import type { ReactNode } from 'react';
import type { AIStudioSection } from './index';
import { getStudioPalette } from './themeTokens';

export const railItems: Array<{
  id: AIStudioSection;
  label: string;
  renderIcon: () => ReactNode;
}> = [
  {
    id: 'chat',
    label: 'Chat',
    renderIcon: () => (
      <Icons.CommentOutlined aria-hidden="true" style={{ fontSize: 16 }} />
    ),
  },
  {
    id: 'changes',
    label: 'Changes',
    renderIcon: () => (
      <Icons.EditOutlined aria-hidden="true" style={{ fontSize: 16 }} />
    ),
  },
  {
    id: 'settings',
    label: 'Settings',
    renderIcon: () => (
      <Icons.SettingOutlined aria-hidden="true" style={{ fontSize: 16 }} />
    ),
  },
];

type Props = {
  open: boolean;
  section: AIStudioSection;
  onNavigate: (section: AIStudioSection) => void;
};

/**
 * Compact side rail buttons anchored beside the Dashboard or SQL Lab canvas.
 */
export default function AIStudioRail({ open, section, onNavigate }: Props) {
  const theme = useTheme();
  const p = getStudioPalette(theme);

  return (
    <>
      {railItems.map(item => {
        const active = open && item.id === section;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={item.id === 'chat' ? 'Open AI Studio' : item.label}
            aria-current={active ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
            css={css`
              position: relative;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              width: 50px;
              height: 48px;
              gap: 3px;
              border: 1px solid ${active ? p.borderActive : 'transparent'};
              border-radius: ${theme.borderRadius ?? 6}px;
              background: ${active ? p.surfaceActive : 'transparent'};
              color: ${active ? p.primaryText : p.textSecondary};
              cursor: pointer;
              font-size: 10px;
              font-weight: ${active ? 600 : 500};
              padding: 0;
              transition:
                background 120ms ease,
                border-color 120ms ease,
                color 120ms ease;

              &:hover {
                background: ${active ? p.surfaceActive : p.surfaceHover};
                color: ${active ? p.primaryText : p.text};
              }
              &:focus-visible {
                outline: 2px solid ${p.primary};
                outline-offset: 2px;
              }
              @media (forced-colors: active) {
                border-color: ${active ? 'Highlight' : 'ButtonBorder'};
              }
            `}
          >
            <span
              aria-hidden="true"
              css={css`
                display: flex;
                align-items: center;
              `}
            >
              {item.renderIcon()}
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </>
  );
}
