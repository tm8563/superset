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
import AIStudioContent from './AIStudioContent';
import type { AIStudioSection } from './index';
import { getStudioPalette } from './themeTokens';

type Props = {
  open: boolean;
  section: AIStudioSection;
  onSectionChange: (section: AIStudioSection) => void;
  onClose: () => void;
  onOpenPalette: () => void;
  onNotify: (message: string) => void;
  variant?: 'dashboard' | 'sqllab';
};

export default function AIStudioDrawer({
  open,
  variant = 'dashboard',
  ...contentProps
}: Props) {
  const theme = useTheme();
  const p = getStudioPalette(theme);

  if (!open) return null;
  return (
    <aside
      aria-label="AI Studio workspace"
      css={css`
        position: fixed;
        top: 56px;
        right: 76px;
        bottom: 18px;
        z-index: 1200;
        width: min(440px, calc(100vw - 104px));
        overflow: hidden;
        border: 1px solid ${p.border};
        border-radius: ${theme.borderRadiusLG ?? 10}px;
        background: ${p.surface};
        color: ${p.text};
        font-family: ${theme.fontFamily};
        box-shadow: ${p.shadow};
        animation: ai-studio-enter 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
        @keyframes ai-studio-enter {
          from {
            opacity: 0;
            transform: translateX(12px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          animation: none;
        }
        @media (max-width: 640px) {
          top: 48px;
          right: 8px;
          left: 8px;
          bottom: 8px;
          width: auto;
        }
      `}
    >
      <AIStudioContent variant={variant} {...contentProps} />
    </aside>
  );
}
