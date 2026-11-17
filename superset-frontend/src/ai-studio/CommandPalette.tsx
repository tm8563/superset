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
import type { AIStudioSection } from './index';
import { getStudioPalette, makeScrollAreaCss } from './themeTokens';

export type PaletteCommand = {
  id: AIStudioSection;
  icon: string;
  label: string;
  detail: string;
};

type Props = {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
  onSelect: (id: AIStudioSection) => void;
};

function commandIcon(id: AIStudioSection): ReactNode {
  switch (id) {
    case 'chat':
      return <Icons.CommentOutlined aria-hidden="true" />;
    case 'tasks':
      return <Icons.HistoryOutlined aria-hidden="true" />;
    case 'changes':
      return <Icons.EditOutlined aria-hidden="true" />;
    case 'tools':
      return <Icons.FunctionOutlined aria-hidden="true" />;
    case 'providers':
      return <Icons.ApiOutlined aria-hidden="true" />;
    case 'context':
      return <Icons.DashboardOutlined aria-hidden="true" />;
    case 'settings':
    default:
      return <Icons.SettingOutlined aria-hidden="true" />;
  }
}

export default function CommandPalette({
  open,
  commands,
  onClose,
  onSelect,
}: Props) {
  const theme = useTheme();
  const p = getStudioPalette(theme);
  const scrollCss = makeScrollAreaCss(theme);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      command =>
        command.label.toLowerCase().includes(q) ||
        command.detail.toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const choose = (command: PaletteCommand | undefined) => {
    if (!command) return;
    onSelect(command.id);
    onClose();
  };

  return (
    <div
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
      css={css`
        position: fixed;
        inset: 0;
        z-index: 1500;
        display: grid;
        place-items: start center;
        padding-top: min(14vh, 110px);
        background: ${p.scrim};
      `}
    >
      <dialog
        open
        aria-modal="true"
        aria-label="AI Studio command palette"
        css={css`
          position: static;
          margin: 0;
          padding: 0;
          width: min(520px, calc(100vw - 24px));
          overflow: hidden;
          border: 1px solid ${p.border};
          border-radius: ${theme.borderRadiusLG ?? 10}px;
          background: ${p.surfaceElevated};
          color: ${p.text};
          box-shadow: ${p.shadow};
          font-family: ${theme.fontFamily};
        `}
      >
        <div
          css={css`
            display: flex;
            align-items: center;
            gap: 8px;
            border-bottom: 1px solid ${p.border};
            padding: 0 14px;
          `}
        >
          <Icons.SearchOutlined
            aria-hidden="true"
            style={{ color: p.textSecondary, fontSize: 14 }}
          />
          <input
            ref={inputRef}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onClose();
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex(index =>
                  filtered.length ? (index + 1) % filtered.length : 0,
                );
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex(index =>
                  filtered.length
                    ? (index - 1 + filtered.length) % filtered.length
                    : 0,
                );
              } else if (event.key === 'Enter') {
                event.preventDefault();
                choose(filtered[activeIndex]);
              }
            }}
            placeholder="Type a command, page, or action…"
            aria-label="Search AI Studio commands"
            css={css`
              flex: 1;
              height: 44px;
              border: 0;
              background: transparent;
              color: ${p.text};
              font: inherit;
              font-size: 13px;
              outline: none;
            `}
          />
        </div>
        <div
          css={css`
            ${scrollCss};
            max-height: 320px;
            overflow: auto;
            padding: 6px;
          `}
        >
          {filtered.length === 0 && (
            <div
              css={css`
                padding: 14px 10px;
                color: ${p.textSecondary};
                font-size: 12px;
              `}
            >
              No matching commands.
            </div>
          )}
          {filtered.map((command, index) => {
            const active = index === activeIndex;
            return (
              <button
                key={command.id}
                type="button"
                aria-label={`${command.label}: ${command.detail}`}
                onClick={() => choose(command)}
                onMouseEnter={() => setActiveIndex(index)}
                css={css`
                  display: flex;
                  width: 100%;
                  align-items: center;
                  justify-content: space-between;
                  gap: 10px;
                  border: 1px solid ${active ? p.borderActive : 'transparent'};
                  border-radius: ${theme.borderRadius ?? 6}px;
                  background: ${active ? p.surfaceActive : 'transparent'};
                  color: ${p.text};
                  cursor: pointer;
                  font-size: 12px;
                  padding: 8px 10px;
                  text-align: left;
                `}
              >
                <span
                  css={css`
                    display: flex;
                    align-items: center;
                    gap: 10px;
                  `}
                >
                  <span
                    aria-hidden="true"
                    css={css`
                      color: ${active ? p.primaryText : p.textSecondary};
                      display: inline-flex;
                      align-items: center;
                    `}
                  >
                    {commandIcon(command.id)}
                  </span>
                  <span>
                    <strong
                      css={css`
                        display: block;
                        font-weight: 600;
                        font-size: 12px;
                      `}
                    >
                      {command.label}
                    </strong>
                    <small
                      css={css`
                        display: block;
                        color: ${p.textSecondary};
                        font-size: 12px;
                      `}
                    >
                      {command.detail}
                    </small>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </dialog>
    </div>
  );
}
