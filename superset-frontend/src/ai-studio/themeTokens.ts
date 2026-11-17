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
  css,
  isThemeDark,
  type SupersetTheme,
} from '@apache-superset/core/theme';

export function getStudioPalette(theme: SupersetTheme) {
  const dark = isThemeDark(theme);
  return {
    dark,
    surface: theme.colorBgContainer,
    surfaceSubtle: theme.colorFillAlter,
    surfaceElevated: theme.colorBgElevated,
    surfaceHover: theme.colorFillTertiary,
    surfaceActive: theme.colorPrimaryBg,
    split: theme.colorSplit ?? theme.colorBorderSecondary,
    border: theme.colorSplit ?? theme.colorBorderSecondary,
    borderControl: theme.colorBorder,
    borderActive: theme.colorPrimaryBorder ?? theme.colorPrimary,
    text: theme.colorText,
    textSecondary: theme.colorTextSecondary,
    textTertiary: theme.colorTextTertiary,
    textLightSolid: theme.colorTextLightSolid,
    primary: theme.colorPrimary,
    primaryHover: theme.colorPrimaryHover,
    primaryText: theme.colorPrimaryText ?? theme.colorPrimary,
    success: theme.colorSuccessText ?? theme.colorSuccess,
    successFill: theme.colorSuccess,
    successBg: theme.colorSuccessBg,
    successBorder: theme.colorSuccessBorder,
    warning: theme.colorWarningText ?? theme.colorWarning,
    warningFill: theme.colorWarning,
    warningBg: theme.colorWarningBg,
    warningBorder: theme.colorWarningBorder,
    error: theme.colorErrorText ?? theme.colorError,
    errorFill: theme.colorError,
    errorBg: theme.colorErrorBg,
    errorBorder: theme.colorErrorBorder,
    codeBg: dark ? theme.colorBgLayout : theme.colorFillAlter,
    scrim: dark ? 'rgba(0, 0, 0, 0.56)' : 'rgba(15, 23, 42, 0.28)',
    shadow: theme.boxShadowSecondary,
  };
}

/**
 * Shared thin theme-native scrollbar compliant with modern-web-guidance:
 * uses standard `scrollbar-width` + `scrollbar-color` first, with WebKit
 * fallback strictly inside `@supports not (scrollbar-color: auto)`, and
 * enforces `overscroll-behavior: contain` so panel scrolling never chains
 * into the host Dashboard, Chart Explore, or SQL Lab document.
 */
export function makeScrollAreaCss(theme: SupersetTheme) {
  const thumb = theme.colorBorder;
  const thumbHover = theme.colorTextTertiary;
  return css`
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: ${thumb} transparent;

    @supports not (scrollbar-color: auto) {
      &::-webkit-scrollbar {
        width: 8px;
        height: 8px;
      }
      &::-webkit-scrollbar-track {
        background: transparent;
      }
      &::-webkit-scrollbar-thumb {
        border-radius: 999px;
        background: ${thumb};
      }
      &::-webkit-scrollbar-thumb:hover {
        background: ${thumbHover};
      }
    }
  `;
}

export function createStudioStyles(theme: SupersetTheme) {
  const p = getStudioPalette(theme);
  const scrollAreaCss = makeScrollAreaCss(theme);
  const fontSizeSM = theme.fontSizeSM ?? 12;

  const panelCss = css`
    border: 1px solid ${p.border};
    border-radius: ${theme.borderRadiusLG ?? 8}px;
    background: ${p.surface};
  `;

  const primaryButtonCss = css`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 30px;
    border: 1px solid ${p.primary};
    border-radius: ${theme.borderRadius ?? 6}px;
    background: ${p.primary};
    color: ${p.textLightSolid};
    cursor: pointer;
    font-size: ${fontSizeSM}px;
    font-weight: 500;
    padding: 0 12px;

    @media (prefers-reduced-motion: no-preference) {
      transition:
        background-color 120ms ease,
        border-color 120ms ease;
    }

    &:hover:not(:disabled) {
      border-color: ${p.primaryHover};
      background: ${p.primaryHover};
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }
    &:focus-visible {
      outline: 2px solid ${p.primary};
      outline-offset: 2px;
    }
  `;

  const secondaryButtonCss = css`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    border: 1px solid ${p.borderControl};
    border-radius: ${theme.borderRadius ?? 6}px;
    background: ${p.surface};
    color: ${p.text};
    cursor: pointer;
    font-size: ${fontSizeSM}px;
    font-weight: 500;
    padding: 0 10px;

    @media (prefers-reduced-motion: no-preference) {
      transition:
        background-color 120ms ease,
        border-color 120ms ease;
    }

    &:hover:not(:disabled) {
      border-color: ${p.primary};
      background: ${p.surfaceHover};
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }
    &:focus-visible {
      outline: 2px solid ${p.primary};
      outline-offset: 2px;
    }
  `;

  const dangerButtonCss = css`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 28px;
    border: 1px solid ${p.errorBorder};
    border-radius: ${theme.borderRadius ?? 6}px;
    background: ${p.errorBg};
    color: ${p.error};
    cursor: pointer;
    font-size: ${fontSizeSM}px;
    font-weight: 500;
    padding: 0 10px;

    &:hover:not(:disabled) {
      border-color: ${p.error};
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }
    &:focus-visible {
      outline: 2px solid ${p.error};
      outline-offset: 2px;
    }
  `;

  const iconButtonCss = css`
    display: inline-grid;
    width: 30px;
    height: 30px;
    place-items: center;
    border: 1px solid ${p.border};
    border-radius: ${theme.borderRadius ?? 6}px;
    background: ${p.surface};
    color: ${p.textSecondary};
    cursor: pointer;
    font-size: 13px;

    @media (prefers-reduced-motion: no-preference) {
      transition:
        background-color 120ms ease,
        border-color 120ms ease,
        color 120ms ease;
    }

    &:hover:not(:disabled) {
      border-color: ${p.borderControl};
      background: ${p.surfaceHover};
      color: ${p.text};
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }
    &:focus-visible {
      outline: 2px solid ${p.primary};
      outline-offset: 2px;
    }
  `;

  const fieldCss = css`
    width: 100%;
    border: 1px solid ${p.borderControl};
    border-radius: ${theme.borderRadius ?? 6}px;
    background: ${p.surface};
    color: ${p.text};
    font: inherit;
    font-size: ${fontSizeSM}px;
    outline: none;
    padding: 7px 10px;

    @media (max-width: 640px) {
      font-size: 16px;
    }

    &:focus-visible,
    &:focus {
      border-color: ${p.primary};
      box-shadow: 0 0 0 2px ${p.surfaceActive};
    }
  `;

  const labelCss = css`
    display: block;
    margin-bottom: 4px;
    color: ${p.textSecondary};
    font-size: ${fontSizeSM}px;
    font-weight: 500;
  `;

  const chipCss = css`
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    border: 1px solid ${p.border};
    border-radius: 999px;
    background: ${p.surfaceSubtle};
    color: ${p.textSecondary};
    font-size: ${fontSizeSM}px;
    line-height: 1.4;
    padding: 2px 9px;
    white-space: nowrap;
  `;

  return {
    palette: p,
    scrollAreaCss,
    panelCss,
    primaryButtonCss,
    secondaryButtonCss,
    dangerButtonCss,
    iconButtonCss,
    fieldCss,
    labelCss,
    chipCss,
  };
}
