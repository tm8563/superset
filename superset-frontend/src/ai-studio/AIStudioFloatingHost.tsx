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
import { useRef } from 'react';
import { OutPortal } from 'react-reverse-portal';
import { t } from '@apache-superset/core/translation';
import { logging } from '@apache-superset/core/utils';
import { css, useTheme } from '@apache-superset/core/theme';
import { FeatureFlag, isFeatureEnabled } from '@superset-ui/core';
import { Icons } from '@superset-ui/core/components';
import { ErrorBoundary } from 'src/components/ErrorBoundary';
import { addDangerToast } from 'src/components/MessageToasts/actions';
import { URL_PARAMS } from 'src/constants';
import { isEmbedded } from 'src/dashboard/util/isEmbedded';
import { isAuthenticatedUser } from 'src/utils/getBootstrapData';
import { getUrlParam } from 'src/utils/urlUtils';
import { store } from 'src/views/store';
import AIStudioContent from './AIStudioContent';
import { useAIStudio } from './AIStudioContext';
import { getStudioPalette } from './themeTokens';

function isStandaloneSuppressed(): boolean {
  try {
    if (isEmbedded()) return true;
    const standalone = getUrlParam(URL_PARAMS.standalone);
    const num = Number(standalone);
    // standalone=1 (Explore HideNav) and standalone=3 (Dashboard/Explore report capture) suppress AI Studio
    if (num === 1 || num === 3) {
      return true;
    }
  } catch {
    // Ignore URL parsing issues
  }
  return false;
}

function useStudioCrashNotifier(scope: string) {
  const notifiedRef = useRef(false);
  return (error: Error) => {
    logging.error(`[ai-studio:${scope}] crashed`, error);
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      try {
        store.dispatch(
          addDangerToast(t('AI Studio encountered an unexpected error.')),
        );
      } catch {
        // Ignore when store is unavailable
      }
    }
  };
}

export default function AIStudioFloatingHost() {
  const theme = useTheme();
  const p = getStudioPalette(theme);
  const {
    host,
    open,
    isFloatingOpen,
    openFloating,
    openDocked,
    setOpen,
    section,
    setSection,
    setPaletteOpen,
    portalNode,
    notify,
    busy,
    pendingChangesCount,
  } = useAIStudio();

  const onPopupError = useStudioCrashNotifier('popup');
  const onLauncherError = useStudioCrashNotifier('launcher');

  if (
    !isAuthenticatedUser() ||
    !isFeatureEnabled(FeatureFlag.AiStudio) ||
    !host ||
    isStandaloneSuppressed()
  ) {
    return null;
  }

  const isSqlLab = host.variant === 'sqllab';
  const bottomMargin = isSqlLab ? Math.max(40, host.statusBarOffset ?? 40) : 24;
  const mobileBottomMargin = isSqlLab ? 40 : 16;

  return (
    <>
      {isFloatingOpen && (
        <ErrorBoundary showMessage={false} onError={onPopupError}>
          <div
            role="dialog"
            aria-modal="false"
            aria-label={t('AI Studio')}
            data-test="ai-studio-floating-popup"
            css={css`
              position: fixed;
              right: 24px;
              bottom: ${bottomMargin}px;
              z-index: ${(theme.zIndexPopupBase ?? 1000) + 2};
              display: flex;
              flex-direction: column;
              width: min(390px, calc(100vw - 32px));
              height: min(520px, calc(100vh - 188px));
              height: min(520px, calc(100dvh - 188px));
              min-height: 300px;
              max-width: calc(100vw - 16px);
              max-height: calc(100vh - 96px);
              max-height: calc(100dvh - 96px);
              overflow: hidden;
              border: 1px solid ${theme.colorSplit ?? p.border};
              border-radius: ${theme.borderRadiusLG ?? 8}px;
              background: ${theme.colorBgContainer};
              color: ${theme.colorText};
              box-shadow: ${theme.boxShadowSecondary};
              box-sizing: border-box;

              @media (max-width: 640px) {
                right: 12px;
                bottom: ${mobileBottomMargin}px;
                width: calc(100vw - 24px);
                height: min(460px, calc(100vh - 140px));
                height: min(460px, calc(100dvh - 140px));
                min-height: 260px;
              }
            `}
          >
            {portalNode ? (
              <OutPortal node={portalNode} />
            ) : (
              <AIStudioContent
                section={section}
                onSectionChange={setSection}
                onClose={() => setOpen(false)}
                onMinimize={() => setOpen(false)}
                onModeChange={nextMode => {
                  if (nextMode === 'docked') {
                    openDocked();
                  } else {
                    openFloating();
                  }
                }}
                onOpenPalette={() => setPaletteOpen(true)}
                onNotify={notify}
                variant={host.variant}
                mode="floating"
                host={host}
              />
            )}
          </div>
        </ErrorBoundary>
      )}
      {!open && (
        <ErrorBoundary showMessage={false} onError={onLauncherError}>
          <button
            type="button"
            data-test="ai-studio-floating-launcher"
            aria-label={t('Open AI Studio hotline')}
            aria-expanded={open}
            onClick={openFloating}
            css={css`
              position: fixed;
              right: 24px;
              bottom: ${bottomMargin}px;
              z-index: ${(theme.zIndexPopupBase ?? 1000) + 2};
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 8px;
              min-width: 48px;
              min-height: 48px;
              height: 48px;
              padding: 0 16px;
              border: 1px solid transparent;
              border-radius: 999px;
              background: ${theme.colorPrimary};
              color: ${theme.colorTextLightSolid};
              box-shadow: ${theme.boxShadowSecondary};
              cursor: pointer;
              font-family: ${theme.fontFamily};
              font-size: ${theme.fontSizeSM ?? 12}px;
              font-weight: ${theme.fontWeightStrong ?? 600};
              line-height: 1;

              @media (prefers-reduced-motion: no-preference) {
                transition:
                  background-color 120ms ease,
                  transform 120ms ease;
              }

              &:hover {
                background: ${theme.colorPrimaryHover};
              }
              &:focus-visible {
                outline: 2px solid ${theme.colorPrimary};
                outline-offset: 2px;
              }

              @media (max-width: 640px) {
                right: 16px;
                bottom: ${mobileBottomMargin}px;
                padding: 0 14px;
              }
            `}
          >
            {busy ? (
              <Icons.LoadingOutlined
                aria-hidden="true"
                style={{ fontSize: 16 }}
              />
            ) : (
              <Icons.CommentOutlined
                aria-hidden="true"
                style={{ fontSize: 16 }}
              />
            )}
            <span>{t('AI Studio')}</span>
            {pendingChangesCount > 0 && (
              <span
                data-test="floating-launcher-badge"
                css={css`
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  min-width: 18px;
                  height: 18px;
                  padding: 0 5px;
                  border-radius: 999px;
                  border: 1px solid ${p.warningBorder};
                  background: ${p.warningBg};
                  color: ${p.warning};
                  font-size: 12px;
                  font-weight: 700;
                  font-variant-numeric: tabular-nums;
                `}
              >
                {pendingChangesCount}
              </span>
            )}
          </button>
        </ErrorBoundary>
      )}
    </>
  );
}
