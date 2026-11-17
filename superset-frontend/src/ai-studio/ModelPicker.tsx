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
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Provider } from './api';
import { getStudioPalette, makeScrollAreaCss } from './themeTokens';

type Category = 'all' | 'reasoning' | 'vision' | 'code';

const categories: Array<{ id: Category; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'vision', label: 'Vision' },
  { id: 'code', label: 'Code / SQL' },
];

const categoryCapability: Record<Exclude<Category, 'all'>, string> = {
  reasoning: 'thinking',
  vision: 'vision',
  code: 'code',
};

type ModelRow = {
  providerId: string;
  providerLabel: string;
  model: string;
  capabilities: string[];
  effortCapable: boolean;
  configured: boolean;
};

function flattenModels(providers: Provider[]): ModelRow[] {
  return providers.flatMap(provider => {
    const models = provider.models.length
      ? provider.models
      : provider.default_model
        ? [provider.default_model]
        : [];
    return models.map(model => ({
      providerId: provider.id,
      providerLabel: provider.label,
      model,
      capabilities: provider.capabilities ?? [],
      effortCapable: (provider.effort_levels?.length ?? 0) > 0,
      configured: provider.configured,
    }));
  });
}

function isOllamaCloudModel(model: string): boolean {
  return /:cloud$/i.test(model) || /-cloud$/i.test(model);
}

function providerBadgeIcon(providerLabel: string): ReactNode {
  const key = providerLabel.toLowerCase();
  if (key.includes('ollama') || key.includes('local')) {
    return <Icons.DesktopOutlined aria-hidden="true" />;
  }
  return <Icons.ApiOutlined aria-hidden="true" />;
}

function capabilityBadge(
  capability: string,
): { icon: ReactNode; title: string } | undefined {
  if (capability === 'vision')
    return {
      icon: <Icons.EyeOutlined aria-hidden="true" />,
      title: 'Supports image attachments',
    };
  if (capability === 'code')
    return {
      icon: <Icons.ConsoleSqlOutlined aria-hidden="true" />,
      title: 'SQL & code optimization',
    };
  if (capability === 'search')
    return {
      icon: <Icons.SearchOutlined aria-hidden="true" />,
      title: 'Search capable',
    };
  if (capability === 'tools')
    return {
      icon: <Icons.FunctionOutlined aria-hidden="true" />,
      title: 'Superset tool calling',
    };
  return undefined;
}

function ModelPickerBody({
  providers,
  selectedProviderId,
  selectedModel,
  onSelect,
}: {
  providers: Provider[];
  selectedProviderId: string;
  selectedModel?: string;
  onSelect: (providerId: string, model: string) => void;
}) {
  const theme = useTheme();
  const p = getStudioPalette(theme);
  const scrollCss = makeScrollAreaCss(theme);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const rows = useMemo(() => flattenModels(providers), [providers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(row => {
      if (
        category !== 'all' &&
        !row.capabilities.includes(categoryCapability[category])
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.model.toLowerCase().includes(q) ||
        row.providerLabel.toLowerCase().includes(q)
      );
    });
  }, [rows, query, category]);

  return (
    <>
      <div
        css={css`
          display: flex;
          align-items: center;
          gap: 8px;
          border: 1px solid ${p.borderControl};
          border-radius: ${theme.borderRadius ?? 6}px;
          background: ${p.surface};
          padding: 0 10px;
          margin-bottom: 10px;
          &:focus-within {
            border-color: ${p.primary};
            box-shadow: 0 0 0 2px ${p.surfaceActive};
          }
        `}
      >
        <Icons.SearchOutlined
          aria-hidden="true"
          style={{ color: p.textSecondary, fontSize: 13 }}
        />
        <input
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Search models…"
          aria-label="Search models"
          css={css`
            flex: 1;
            height: 34px;
            border: 0;
            background: transparent;
            color: ${p.text};
            font: inherit;
            font-size: 12px;
            outline: none;
          `}
        />
      </div>
      <div
        css={css`
          display: flex;
          gap: 6px;
          overflow-x: auto;
          margin-bottom: 10px;
        `}
      >
        {categories.map(item => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              css={css`
                flex: 0 0 auto;
                border: 1px solid ${active ? p.borderActive : p.border};
                border-radius: ${theme.borderRadius ?? 6}px;
                background: ${active ? p.surfaceActive : p.surfaceSubtle};
                color: ${active ? p.primaryText : p.textSecondary};
                cursor: pointer;
                font-size: 12px;
                font-weight: ${active ? 600 : 500};
                padding: 4px 10px;
              `}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        css={css`
          ${scrollCss};
          display: flex;
          flex-direction: column;
          gap: 4px;
          max-height: 320px;
          overflow-y: auto;
        `}
      >
        {filtered.length === 0 && (
          <div
            css={css`
              padding: 16px 8px;
              color: ${p.textSecondary};
              font-size: 12px;
              text-align: center;
            `}
          >
            No models match.
          </div>
        )}
        {filtered.map(row => {
          const active =
            row.providerId === selectedProviderId &&
            row.model === selectedModel;
          return (
            <button
              key={`${row.providerId}/${row.model}`}
              type="button"
              onClick={() => onSelect(row.providerId, row.model)}
              css={css`
                display: flex;
                align-items: center;
                gap: 10px;
                width: 100%;
                border: 1px solid ${active ? p.borderActive : 'transparent'};
                border-radius: ${theme.borderRadius ?? 6}px;
                background: ${active ? p.surfaceActive : 'transparent'};
                color: ${p.text};
                cursor: pointer;
                padding: 8px 10px;
                text-align: left;
                transition:
                  background 120ms ease,
                  border-color 120ms ease;

                &:hover {
                  border-color: ${active ? p.borderActive : p.border};
                  background: ${active ? p.surfaceActive : p.surfaceHover};
                }
              `}
            >
              <span
                aria-hidden="true"
                css={css`
                  display: grid;
                  width: 28px;
                  height: 28px;
                  flex: 0 0 auto;
                  place-items: center;
                  border: 1px solid ${p.border};
                  border-radius: ${theme.borderRadius ?? 6}px;
                  background: ${p.surfaceSubtle};
                  color: ${p.primaryText};
                  font-size: 13px;
                `}
              >
                {providerBadgeIcon(row.providerLabel)}
              </span>
              <span
                css={css`
                  flex: 1;
                  min-width: 0;
                `}
              >
                <span
                  css={css`
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    overflow: hidden;
                  `}
                >
                  <span
                    css={css`
                      overflow: hidden;
                      color: ${p.text};
                      font-size: 12px;
                      font-weight: ${active ? 600 : 500};
                      text-overflow: ellipsis;
                      white-space: nowrap;
                    `}
                  >
                    {row.model}
                  </span>
                  {isOllamaCloudModel(row.model) && (
                    <span
                      title="Referenced locally, but runs on Ollama Cloud via the server Ollama login."
                      css={css`
                        flex: 0 0 auto;
                        border: 1px solid ${p.warningBorder};
                        border-radius: 999px;
                        background: ${p.warningBg};
                        color: ${p.warning};
                        font-size: 12px;
                        font-weight: 600;
                        padding: 1px 6px;
                        white-space: nowrap;
                      `}
                    >
                      Cloud
                    </span>
                  )}
                </span>
                <span
                  css={css`
                    display: block;
                    color: ${p.textSecondary};
                    font-size: 12px;
                  `}
                >
                  {row.providerLabel}
                </span>
              </span>
              <span
                css={css`
                  display: flex;
                  flex: 0 0 auto;
                  align-items: center;
                  gap: 6px;
                  color: ${p.textSecondary};
                  font-size: 12px;
                `}
              >
                {row.capabilities.map(capability => {
                  const badge = capabilityBadge(capability);
                  return badge ? (
                    <span key={capability} title={badge.title}>
                      {badge.icon}
                    </span>
                  ) : null;
                })}
                {row.effortCapable && (
                  <span title="Supports reasoning effort">
                    <Icons.ThunderboltOutlined aria-hidden="true" />
                  </span>
                )}
                <span
                  title={row.configured ? 'Configured' : 'Not configured'}
                  css={css`
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: ${row.configured ? p.success : p.textTertiary};
                  `}
                />
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

type ModelPickerProps = {
  providers: Provider[];
  selectedProviderId: string;
  selectedModel?: string;
  onSelect: (providerId: string, model: string) => void;
  variant: 'embedded' | 'overlay';
  onCloseOverlay?: () => void;
};

export default function ModelPicker({
  providers,
  selectedProviderId,
  selectedModel,
  onSelect,
  variant,
  onCloseOverlay,
}: ModelPickerProps) {
  const theme = useTheme();
  const p = getStudioPalette(theme);
  const overlayRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (variant !== 'overlay') return undefined;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseOverlay?.();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [variant, onCloseOverlay]);

  const body = (
    <ModelPickerBody
      providers={providers}
      selectedProviderId={selectedProviderId}
      selectedModel={selectedModel}
      onSelect={(providerId, model) => {
        onSelect(providerId, model);
        onCloseOverlay?.();
      }}
    />
  );

  if (variant === 'embedded') {
    return <div>{body}</div>;
  }

  return (
    <div
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) onCloseOverlay?.();
      }}
      css={css`
        position: absolute;
        z-index: 40;
        inset: 0;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        background: ${p.scrim};
        padding: 56px 14px 14px;
      `}
    >
      <dialog
        open
        ref={overlayRef}
        aria-modal="true"
        aria-label="Select a model"
        css={css`
          display: flex;
          flex-direction: column;
          position: static;
          margin: 0;
          width: 100%;
          max-width: 420px;
          max-height: 75%;
          overflow: hidden;
          border: 1px solid ${p.border};
          border-radius: ${theme.borderRadiusLG ?? 10}px;
          background: ${p.surfaceElevated};
          color: ${p.text};
          box-shadow: ${p.shadow};
          padding: 12px;
        `}
      >
        {body}
      </dialog>
    </div>
  );
}
