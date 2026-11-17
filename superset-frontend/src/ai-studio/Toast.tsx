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
import { getStudioPalette } from './themeTokens';

export default function Toast({ message }: { message: string }) {
  const theme = useTheme();
  const p = getStudioPalette(theme);

  return (
    <output
      aria-live="polite"
      css={css`
        position: fixed;
        right: 24px;
        bottom: 24px;
        z-index: 1400;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        border: 1px solid ${p.border};
        border-radius: ${theme.borderRadius ?? 6}px;
        background: ${p.surfaceElevated};
        box-shadow: ${p.shadow};
        color: ${p.text};
        font-family: ${theme.fontFamily};
        font-size: 12px;
        font-weight: 500;
        padding: 9px 14px;
        animation: ai-studio-toast 2.4s ease forwards;
        @keyframes ai-studio-toast {
          0% {
            opacity: 0;
            transform: translateY(6px);
          }
          10%,
          85% {
            opacity: 1;
            transform: translateY(0);
          }
          100% {
            opacity: 0;
            transform: translateY(4px);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          animation: none;
        }
      `}
    >
      <Icons.CheckCircleOutlined
        aria-hidden="true"
        style={{ color: p.success, fontSize: 14 }}
      />
      <span>{message}</span>
    </output>
  );
}
