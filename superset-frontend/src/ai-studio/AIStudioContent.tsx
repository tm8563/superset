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
import { css, useTheme, type SupersetTheme } from '@apache-superset/core/theme';
import { Icons, Tooltip } from '@superset-ui/core/components';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, shallowEqual } from 'react-redux';
import type { QueryEditor, Table as SqlLabTable } from 'src/SqlLab/types';
import { store, type RootState } from 'src/views/store';
import type {
  AIStudioHostConfig,
  AIStudioMode,
  AIStudioSection,
  AIStudioVariant,
} from './AIStudioContext';
import ModelPicker from './ModelPicker';
import {
  applyChange,
  type Attachment,
  cancelGtfTask,
  type Change,
  type ChatMessage,
  type DashboardContext,
  deleteAttachment,
  errorMessage,
  type ExploreContext,
  type ExploreContextInput,
  getChanges,
  getDashboardContext,
  getExploreContext,
  getSqlLabContext,
  getStudioBootstrap,
  getTaskAnswer,
  getTasks,
  type MCPTool,
  type MessageUsage,
  pollGtfTaskUntilTerminal,
  type PrivacyStatus,
  type Provider,
  rejectChange,
  restoreCheckpoint,
  type SqlLabContext,
  submitChat,
  type StudioBootstrap,
  type Task,
  type ToolCallAudit,
  uploadAttachment,
} from './api';
import ProviderAdmin from './ProviderAdmin';
import { createStudioStyles } from './themeTokens';

type Props = {
  section: AIStudioSection;
  onSectionChange: (section: AIStudioSection) => void;
  onClose: () => void;
  onMinimize?: () => void;
  onModeChange?: (mode: AIStudioMode) => void;
  onOpenPalette: () => void;
  onNotify: (message: string) => void;
  variant: AIStudioVariant;
  mode?: AIStudioMode;
  host?: AIStudioHostConfig | null;
  onBusyChange?: (busy: boolean) => void;
  onPendingChangesCountChange?: (count: number) => void;
};

type AttachedMeta = Pick<
  Attachment,
  'id' | 'kind' | 'original_filename' | 'size_bytes'
>;

type DisplayMessage = ChatMessage & {
  toolCalls?: ToolCallAudit[];
  latencyMs?: number;
  usage?: MessageUsage;
  modelLabel?: string;
  attachments?: AttachedMeta[];
};

type StudioStyles = ReturnType<typeof createStudioStyles>;

const tabs: Array<{ id: AIStudioSection; label: string }> = [
  { id: 'chat', label: 'Chat' },
  { id: 'changes', label: 'Changes' },
  { id: 'settings', label: 'Settings' },
];

const SETTINGS_SECTIONS: AIStudioSection[] = [
  'tasks',
  'tools',
  'providers',
  'context',
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function formatUsageSummary(
  latencyMs?: number,
  usage?: MessageUsage,
  modelLabel?: string,
): string | null {
  const parts: string[] = [];
  if (typeof latencyMs === 'number' && latencyMs > 0) {
    parts.push(formatDurationMs(latencyMs));
  }
  const totalTok =
    usage?.total_tokens ??
    (typeof usage?.prompt_tokens === 'number' &&
    typeof usage?.completion_tokens === 'number'
      ? usage.prompt_tokens + usage.completion_tokens
      : usage?.completion_tokens);
  if (typeof totalTok === 'number' && totalTok > 0) {
    parts.push(`${totalTok} tokens`);
  }
  if (modelLabel) {
    parts.push(modelLabel);
  }
  return parts.length ? parts.join(' · ') : null;
}

function pickDefaultProvider(providers: Provider[]) {
  return providers.find(item => item.configured) ?? providers[0];
}

function dashboardIdFromPath() {
  const { pathname } = window.location;
  if (!/\/dashboard\//.test(pathname)) return undefined;
  const numericMatch = pathname.match(/\/dashboard\/(\d+)/);
  if (numericMatch) return Number(numericMatch[1]);
  const id = store.getState().dashboardInfo?.id;
  return typeof id === 'number' ? id : undefined;
}

type ActiveSqlContext = {
  databaseId: number;
  schema?: string;
  table?: string;
  sql: string;
};

function selectActiveSqlLabContext(
  state: RootState,
): ActiveSqlContext | undefined {
  const { sqlLab } = state;
  const activeId = sqlLab.tabHistory[sqlLab.tabHistory.length - 1];
  if (!activeId) return undefined;
  const base = sqlLab.queryEditors.find(
    (editor: QueryEditor) => editor.id === activeId,
  );
  const unsaved =
    sqlLab.unsavedQueryEditor.id === activeId
      ? sqlLab.unsavedQueryEditor
      : undefined;
  const merged = { ...base, ...unsaved };
  if (!merged.dbId) return undefined;
  const tableOwnerId = merged.tabViewId ?? activeId;
  const activeTable = sqlLab.tables.find(
    (item: SqlLabTable) => item.queryEditorId === tableOwnerId && item.expanded,
  );
  return {
    databaseId: merged.dbId,
    schema: merged.schema || activeTable?.schema,
    table: activeTable?.name,
    sql: merged.sql || '',
  };
}

type DiffRow = { key: string; before?: string; after?: string };

function formatDiffValue(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

function diffRows(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): DiffRow[] {
  const afterKeys = Object.keys(after);
  const keys = afterKeys.length ? afterKeys.sort() : Object.keys(before).sort();
  return keys.reduce<DiffRow[]>((acc, key) => {
    const hasBefore =
      key in before || (key === 'dashboard_title' && 'title' in before);
    const beforeVal =
      key in before
        ? before[key]
        : key === 'dashboard_title'
          ? before.title
          : undefined;
    const afterVal = key in after ? after[key] : undefined;
    if (
      hasBefore === key in after &&
      JSON.stringify(beforeVal) === JSON.stringify(afterVal)
    ) {
      return acc;
    }
    acc.push({
      key,
      before: hasBefore ? formatDiffValue(beforeVal) : undefined,
      after: key in after ? formatDiffValue(afterVal) : undefined,
    });
    return acc;
  }, []);
}

function SubHeading({ children, s }: { children: string; s: StudioStyles }) {
  return (
    <h3
      css={css`
        margin: 18px 0 8px;
        color: ${s.palette.text};
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      `}
    >
      {children}
    </h3>
  );
}

function EmptyState({
  title,
  detail,
  s,
}: {
  title: string;
  detail: string;
  s: StudioStyles;
}) {
  return (
    <div
      css={css`
        ${s.panelCss};
        padding: 24px 14px;
        color: ${s.palette.textSecondary};
        text-align: center;
      `}
    >
      <strong
        css={css`
          display: block;
          margin-bottom: 4px;
          color: ${s.palette.text};
          font-size: 13px;
        `}
      >
        {title}
      </strong>
      <span
        css={css`
          font-size: 12px;
          line-height: 1.5;
        `}
      >
        {detail}
      </span>
    </div>
  );
}

function SectionHero({
  title,
  detail,
  s,
}: {
  title: string;
  detail: string;
  s: StudioStyles;
}) {
  return (
    <div
      css={css`
        margin-bottom: 12px;
        padding: 12px 14px;
        border: 1px solid ${s.palette.border};
        border-radius: 8px;
        background: ${s.palette.surfaceSubtle};
      `}
    >
      <h2
        css={css`
          margin: 0 0 4px;
          color: ${s.palette.text};
          font-size: 15px;
          font-weight: 600;
        `}
      >
        {title}
      </h2>
      <p
        css={css`
          margin: 0;
          color: ${s.palette.textSecondary};
          font-size: 12px;
          line-height: 1.45;
        `}
      >
        {detail}
      </p>
    </div>
  );
}

function StatusBadge({
  children,
  tone = 'green',
  s,
}: {
  children: ReactNode;
  tone?: 'green' | 'amber' | 'red';
  s: StudioStyles;
}) {
  const p = s.palette;
  const tones = {
    green: [
      p.successBg,
      p.successBorder,
      p.success,
      <Icons.CheckCircleOutlined aria-hidden="true" />,
    ],
    amber: [
      p.warningBg,
      p.warningBorder,
      p.warning,
      <Icons.ClockCircleOutlined aria-hidden="true" />,
    ],
    red: [
      p.errorBg,
      p.errorBorder,
      p.error,
      <Icons.ExclamationCircleOutlined aria-hidden="true" />,
    ],
  } as const;
  const [background, border, color, icon] = tones[tone];
  return (
    <span
      css={css`
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: 1px solid ${border};
        border-radius: 999px;
        background: ${background};
        color: ${color};
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.02em;
        padding: 2px 8px;
        white-space: nowrap;
      `}
    >
      <span
        aria-hidden="true"
        css={css`
          display: inline-flex;
          font-size: 12px;
        `}
      >
        {icon}
      </span>
      {children}
    </span>
  );
}

const SAFE_LOCAL_PATHS = /^\/(superset|dashboard|explore|sqllab|chart)\b/;

function isSafeHref(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  return /^https?:\/\//i.test(url);
}

function CodeBlock({
  lang,
  code,
  s,
  theme,
}: {
  lang?: string;
  code: string;
  s: StudioStyles;
  theme: SupersetTheme;
}) {
  const [copied, setCopied] = useState(false);
  const p = s.palette;
  const copy = () => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div
      css={css`
        margin: 6px 0;
        overflow: hidden;
        border: 1px solid ${p.border};
        border-radius: ${theme.borderRadius ?? 6}px;
        background: ${p.codeBg};
      `}
    >
      <div
        css={css`
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 4px 10px;
          border-bottom: 1px solid ${p.border};
          background: ${p.surfaceSubtle};
          color: ${p.textSecondary};
          font-size: 12px;
        `}
      >
        <span
          css={css`
            font-family: ${theme.fontFamilyCode};
          `}
        >
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={copy}
          css={css`
            display: inline-flex;
            align-items: center;
            gap: 4px;
            border: 0;
            background: transparent;
            color: ${p.primaryText};
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
            padding: 2px 4px;
            &:hover {
              color: ${p.primaryHover};
            }
          `}
        >
          {copied ? (
            <Icons.CheckOutlined aria-hidden="true" />
          ) : (
            <Icons.CopyOutlined aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre
        css={css`
          ${s.scrollAreaCss};
          margin: 0;
          max-height: 280px;
          overflow: auto;
          padding: 9px 10px;
          color: ${p.text};
          font-family: ${theme.fontFamilyCode};
          font-size: 12px;
          line-height: 1.5;
          white-space: pre;
        `}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderTextWithLocalLinks(
  text: string,
  keyPrefix: string,
  linkCss: ReturnType<typeof css>,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pathPattern =
    /(?:^|[\s(])(\/(?:superset|dashboard|explore|sqllab|chart)\/[^\s),.;'">]*)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  // eslint-disable-next-line no-cond-assign
  while ((match = pathPattern.exec(text)) !== null) {
    const [, path] = match;
    const start = match.index + match[0].indexOf(path);
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    if (SAFE_LOCAL_PATHS.test(path)) {
      nodes.push(
        <a
          key={`${keyPrefix}-path-${idx}`}
          href={path}
          target="_blank"
          rel="noopener noreferrer"
          css={linkCss}
        >
          {path}
        </a>,
      );
    } else {
      nodes.push(path);
    }
    cursor = start + path.length;
    idx += 1;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes.length ? nodes : [text];
}

function renderInlineMarkdown(
  text: string,
  keyPrefix: string,
  s: StudioStyles,
  theme: SupersetTheme,
): ReactNode[] {
  const p = s.palette;
  const inlineCodeCss = css`
    border: 1px solid ${p.border};
    border-radius: 4px;
    background: ${p.surfaceSubtle};
    color: ${p.text};
    font-family: ${theme.fontFamilyCode};
    font-size: 12px;
    padding: 1px 5px;
  `;
  const linkCss = css`
    color: ${p.primaryText};
    text-decoration: underline;
    text-underline-offset: 2px;
    &:hover {
      color: ${p.primaryHover};
    }
  `;

  const nodes: ReactNode[] = [];
  let cursor = 0;
  let tokenIdx = 0;
  while (cursor < text.length) {
    const nextTick = text.indexOf('`', cursor);
    const nextBold = text.indexOf('**', cursor);
    const nextLink = text.indexOf('[', cursor);
    const candidates = [nextTick, nextBold, nextLink].filter(pos => pos >= 0);
    if (!candidates.length) {
      nodes.push(
        ...renderTextWithLocalLinks(
          text.slice(cursor),
          `${keyPrefix}-tail-${tokenIdx}`,
          linkCss,
        ),
      );
      break;
    }
    const pos = Math.min(...candidates);
    if (pos > cursor) {
      nodes.push(
        ...renderTextWithLocalLinks(
          text.slice(cursor, pos),
          `${keyPrefix}-pre-${tokenIdx}`,
          linkCss,
        ),
      );
    }
    if (pos === nextTick) {
      const end = text.indexOf('`', pos + 1);
      if (end > pos) {
        nodes.push(
          <code key={`${keyPrefix}-code-${tokenIdx}`} css={inlineCodeCss}>
            {text.slice(pos + 1, end)}
          </code>,
        );
        cursor = end + 1;
        tokenIdx += 1;
        continue;
      }
    } else if (pos === nextBold) {
      const end = text.indexOf('**', pos + 2);
      if (end > pos + 1) {
        nodes.push(
          <strong
            key={`${keyPrefix}-bold-${tokenIdx}`}
            css={css`
              color: ${p.text};
              font-weight: 600;
            `}
          >
            {text.slice(pos + 2, end)}
          </strong>,
        );
        cursor = end + 2;
        tokenIdx += 1;
        continue;
      }
    } else if (pos === nextLink) {
      const closeBracket = text.indexOf(']', pos + 1);
      if (closeBracket > pos && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2);
        if (closeParen > closeBracket + 1) {
          const label = text.slice(pos + 1, closeBracket);
          const url = text.slice(closeBracket + 2, closeParen).trim();
          if (isSafeHref(url)) {
            nodes.push(
              <a
                key={`${keyPrefix}-link-${tokenIdx}`}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                css={linkCss}
              >
                {label}
              </a>,
            );
            cursor = closeParen + 1;
            tokenIdx += 1;
            continue;
          }
        }
      }
    }
    nodes.push(text[pos]);
    cursor = pos + 1;
    tokenIdx += 1;
  }
  return nodes.length ? nodes : [text];
}

function FormattedMessage({
  content,
  s,
  theme,
}: {
  content: string;
  s: StudioStyles;
  theme: SupersetTheme;
}) {
  const segments: Array<{
    type: 'text' | 'code';
    value: string;
    lang?: string;
  }> = [];
  let cursor = 0;
  while (cursor < content.length) {
    const start = content.indexOf('```', cursor);
    if (start < 0) {
      segments.push({ type: 'text', value: content.slice(cursor) });
      break;
    }
    if (start > cursor) {
      segments.push({ type: 'text', value: content.slice(cursor, start) });
    }
    const firstNewline = content.indexOf('\n', start + 3);
    const end = content.indexOf('```', start + 3);
    if (end < 0) {
      segments.push({ type: 'text', value: content.slice(start) });
      break;
    }
    const hasLangLine = firstNewline >= 0 && firstNewline < end;
    const lang = hasLangLine
      ? content.slice(start + 3, firstNewline).trim()
      : undefined;
    const code = hasLangLine
      ? content.slice(firstNewline + 1, end).replace(/\n$/, '')
      : content.slice(start + 3, end).replace(/^\n|\n$/g, '');
    segments.push({ type: 'code', lang, value: code });
    cursor = end + 3;
  }

  return (
    <div
      css={css`
        display: flex;
        flex-direction: column;
        gap: 6px;
        word-break: break-word;
      `}
    >
      {segments.map((segment, segIdx) => {
        if (segment.type === 'code') {
          return (
            <CodeBlock
              key={`seg-code-${segIdx}`}
              lang={segment.lang}
              code={segment.value}
              s={s}
              theme={theme}
            />
          );
        }
        const blocks = segment.value
          .split(/\n{2,}/)
          .map(block => block.trimEnd())
          .filter(block => block.trim().length > 0);
        return blocks.map((block, blockIdx) => {
          const lines = block.split('\n');
          const isUnordered = lines.every(line => /^\s*[-*]\s+/.test(line));
          if (isUnordered) {
            return (
              <ul
                key={`seg-${segIdx}-ul-${blockIdx}`}
                css={css`
                  margin: 0;
                  padding-left: 18px;
                  line-height: 1.55;
                `}
              >
                {lines.map((line, lineIdx) => (
                  <li key={lineIdx}>
                    {renderInlineMarkdown(
                      line.replace(/^\s*[-*]\s+/, ''),
                      `${segIdx}-${blockIdx}-${lineIdx}`,
                      s,
                      theme,
                    )}
                  </li>
                ))}
              </ul>
            );
          }
          const isOrdered = lines.every(line => /^\s*\d+\.\s+/.test(line));
          if (isOrdered) {
            return (
              <ol
                key={`seg-${segIdx}-ol-${blockIdx}`}
                css={css`
                  margin: 0;
                  padding-left: 18px;
                  line-height: 1.55;
                `}
              >
                {lines.map((line, lineIdx) => (
                  <li key={lineIdx}>
                    {renderInlineMarkdown(
                      line.replace(/^\s*\d+\.\s+/, ''),
                      `${segIdx}-${blockIdx}-${lineIdx}`,
                      s,
                      theme,
                    )}
                  </li>
                ))}
              </ol>
            );
          }
          const headingMatch = block.match(/^(#{1,3})\s+(.+)$/);
          if (headingMatch && lines.length === 1) {
            return (
              <div
                key={`seg-${segIdx}-h-${blockIdx}`}
                css={css`
                  margin-top: 2px;
                  color: ${s.palette.text};
                  font-size: ${headingMatch[1].length === 1 ? '14px' : '13px'};
                  font-weight: 600;
                `}
              >
                {renderInlineMarkdown(
                  headingMatch[2],
                  `${segIdx}-${blockIdx}`,
                  s,
                  theme,
                )}
              </div>
            );
          }
          return (
            <p
              key={`seg-${segIdx}-p-${blockIdx}`}
              css={css`
                margin: 0;
                line-height: 1.55;
                white-space: pre-wrap;
              `}
            >
              {lines.map((line, lineIdx) => (
                <span key={lineIdx}>
                  {lineIdx > 0 && '\n'}
                  {renderInlineMarkdown(
                    line,
                    `${segIdx}-${blockIdx}-${lineIdx}`,
                    s,
                    theme,
                  )}
                </span>
              ))}
            </p>
          );
        });
      })}
    </div>
  );
}

function ToolCallTrail({
  calls,
  onOpenChanges,
  s,
}: {
  calls: ToolCallAudit[];
  onOpenChanges?: () => void;
  s: StudioStyles;
}) {
  const p = s.palette;
  const hasStaged = calls.some(
    call => call.tool === 'stage_change' && call.status === 'ok',
  );
  const totalMs = calls.reduce((sum, c) => sum + (c.latency_ms || 0), 0);

  return (
    <details
      open={hasStaged}
      css={css`
        margin-top: 8px;
        border: 1px solid ${p.border};
        border-radius: 6px;
        background: ${p.surfaceSubtle};
        padding: 5px 8px;
      `}
    >
      <summary
        css={css`
          cursor: pointer;
          color: ${p.textSecondary};
          font-size: 12px;
          font-weight: 500;
          user-select: none;
          list-style-position: inside;
        `}
      >
        Used {calls.length} tool{calls.length === 1 ? '' : 's'} · {totalMs}ms
      </summary>
      <div
        css={css`
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          margin-top: 6px;
        `}
      >
        {calls.map((call, index) => {
          const argSummary = call.argument_keys?.length
            ? `Called with: ${call.argument_keys.join(', ')}`
            : typeof call.arguments === 'number' && call.arguments > 0
              ? `Called with ${call.arguments} argument${call.arguments === 1 ? '' : 's'}`
              : 'Called with no arguments';
          const palette =
            call.status === 'ok'
              ? {
                  border: p.successBorder,
                  bg: p.successBg,
                  color: p.success,
                  icon: <Icons.FunctionOutlined aria-hidden="true" />,
                }
              : call.status === 'withheld'
                ? {
                    border: p.warningBorder,
                    bg: p.warningBg,
                    color: p.warning,
                    icon: <Icons.LockOutlined aria-hidden="true" />,
                  }
                : {
                    border: p.errorBorder,
                    bg: p.errorBg,
                    color: p.error,
                    icon: <Icons.WarningOutlined aria-hidden="true" />,
                  };
          return (
            <span
              key={`${call.tool}-${index}`}
              title={argSummary}
              css={css`
                display: inline-flex;
                align-items: center;
                gap: 4px;
                border: 1px solid ${palette.border};
                border-radius: 999px;
                background: ${palette.bg};
                color: ${palette.color};
                font-size: 12px;
                font-weight: 500;
                padding: 2px 8px;
                white-space: nowrap;
              `}
            >
              <span
                aria-hidden="true"
                css={css`
                  display: inline-flex;
                  font-size: 12px;
                `}
              >
                {palette.icon}
              </span>
              {call.tool}
              <span
                css={css`
                  opacity: 0.7;
                  font-variant-numeric: tabular-nums;
                `}
              >
                {call.latency_ms}ms
              </span>
            </span>
          );
        })}
        {hasStaged && onOpenChanges && (
          <button
            type="button"
            onClick={onOpenChanges}
            css={css`
              display: inline-flex;
              align-items: center;
              gap: 4px;
              border: 1px solid ${p.borderActive};
              border-radius: 999px;
              background: ${p.surfaceActive};
              color: ${p.primaryText};
              cursor: pointer;
              font-size: 12px;
              font-weight: 600;
              padding: 2px 9px;
              white-space: nowrap;
              &:hover {
                filter: brightness(0.95);
              }
            `}
          >
            Review in Changes
            <Icons.ArrowRightOutlined
              aria-hidden="true"
              style={{ fontSize: 10 }}
            />
          </button>
        )}
      </div>
    </details>
  );
}

function TaskMetrics({ tasks, s }: { tasks: Task[]; s: StudioStyles }) {
  const running = tasks.filter(
    task => task.status === 'queued' || task.status === 'running',
  ).length;
  const completed = tasks.filter(task => task.status === 'completed').length;
  const failed = tasks.filter(task => task.status === 'failed').length;
  return (
    <div
      css={css`
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin-bottom: 12px;
      `}
    >
      {(
        [
          ['Running', running],
          ['Completed', completed],
          ['Failed', failed],
        ] as const
      ).map(([label, value]) => (
        <div
          key={label}
          css={css`
            ${s.panelCss};
            padding: 10px;
          `}
        >
          <b
            css={css`
              display: block;
              color: ${s.palette.text};
              font-size: 18px;
              font-variant-numeric: tabular-nums;
            `}
          >
            {value}
          </b>
          <span
            css={css`
              display: block;
              margin-top: 2px;
              color: ${s.palette.textSecondary};
              font-size: 12px;
            `}
          >
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

function TaskProgress({ status, s }: { status: string; s: StudioStyles }) {
  const p = s.palette;
  const inProgress = status === 'queued' || status === 'running';
  const fill =
    status === 'failed'
      ? p.error
      : status === 'completed'
        ? p.success
        : p.primary;
  return (
    <div
      css={css`
        height: 4px;
        margin-top: 8px;
        overflow: hidden;
        border-radius: 999px;
        background: ${p.surfaceSubtle};
      `}
    >
      <i
        css={css`
          display: block;
          width: ${inProgress ? '40%' : '100%'};
          height: 100%;
          background: ${fill};
          animation: ${
            inProgress
              ? 'ai-studio-task-progress 1.3s ease-in-out infinite'
              : 'none'
          };
          @keyframes ai-studio-task-progress {
            0% {
              margin-left: 0%;
            }
            50% {
              margin-left: 58%;
            }
            100% {
              margin-left: 0%;
            }
          }
          @media (prefers-reduced-motion: reduce) {
            animation: none;
          }
        `}
      />
    </div>
  );
}

function TaskList({ tasks, s }: { tasks: Task[]; s: StudioStyles }) {
  const [showAll, setShowAll] = useState(false);
  const p = s.palette;
  if (!tasks.length)
    return (
      <EmptyState
        title="No agent tasks yet"
        detail="Requests and staged work appear here as they run."
        s={s}
      />
    );
  const visible = showAll ? tasks : tasks.slice(0, 10);
  return (
    <div>
      <TaskMetrics tasks={tasks} s={s} />
      {visible.map(task => {
        const tone =
          task.status === 'failed'
            ? 'red'
            : task.status === 'completed'
              ? 'green'
              : 'amber';
        return (
          <article
            key={task.id}
            css={css`
              ${s.panelCss};
              margin-bottom: 8px;
              padding: 11px;
            `}
          >
            <div
              css={css`
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 10px;
              `}
            >
              <div>
                <div
                  css={css`
                    color: ${p.text};
                    font-size: 12px;
                    font-weight: 600;
                  `}
                >
                  {task.title}
                </div>
                <div
                  css={css`
                    margin-top: 3px;
                    color: ${p.textSecondary};
                    font-size: 12px;
                  `}
                >
                  {task.provider || 'No provider'}
                  {task.model ? ` · ${task.model}` : ''}
                </div>
              </div>
              <StatusBadge tone={tone} s={s}>
                {task.status.toUpperCase()}
              </StatusBadge>
            </div>
            {task.error && (
              <p
                css={css`
                  margin: 8px 0 0;
                  color: ${p.error};
                  font-size: 12px;
                `}
              >
                {task.error}
              </p>
            )}
            {!!task.tool_calls?.length && (
              <ToolCallTrail calls={task.tool_calls} s={s} />
            )}
            <TaskProgress status={task.status} s={s} />
          </article>
        );
      })}
      {tasks.length > 10 && (
        <button
          type="button"
          onClick={() => setShowAll(prev => !prev)}
          css={css`
            ${s.secondaryButtonCss};
            width: 100%;
            margin-top: 4px;
          `}
        >
          {showAll ? 'Show latest 10 tasks' : `Show all ${tasks.length} tasks`}
        </button>
      )}
    </div>
  );
}

function ChangeList({
  changes,
  onApply,
  onReject,
  onRestore,
  s,
  theme,
}: {
  changes: Change[];
  onApply: (id: string) => void;
  onReject: (id: string) => void;
  onRestore: (checkpointId: string) => void;
  s: StudioStyles;
  theme: SupersetTheme;
}) {
  const p = s.palette;
  if (!changes.length)
    return (
      <EmptyState
        title="No staged changes"
        detail="AI proposals remain here for review before anything is applied."
        s={s}
      />
    );
  return (
    <div>
      {changes.map(change => {
        const rows = diffRows(change.before, change.after);
        const statusTone =
          change.status === 'rejected'
            ? 'red'
            : change.status === 'applied'
              ? 'green'
              : 'amber';
        return (
          <article
            key={change.id}
            css={css`
              ${s.panelCss};
              margin-bottom: 10px;
              overflow: hidden;
            `}
          >
            <div
              css={css`
                display: flex;
                justify-content: space-between;
                gap: 10px;
                padding: 10px 12px;
                background: ${p.surfaceSubtle};
                color: ${p.text};
                font-size: 12px;
              `}
            >
              <div>
                <strong
                  css={css`
                    font-weight: 600;
                  `}
                >
                  {change.title}
                </strong>
                {change.rationale && (
                  <div
                    css={css`
                      margin-top: 2px;
                      color: ${p.textSecondary};
                      font-size: 12px;
                    `}
                  >
                    {change.rationale}
                  </div>
                )}
              </div>
              <span
                css={css`
                  color: ${p.textSecondary};
                  font-size: 12px;
                  white-space: nowrap;
                `}
              >
                {change.resource_type} #{change.resource_id}
              </span>
            </div>
            <div
              css={css`
                ${s.scrollAreaCss};
                max-height: 220px;
                overflow: auto;
                background: ${p.codeBg};
                border-top: 1px solid ${p.border};
                border-bottom: 1px solid ${p.border};
                font-family: ${theme.fontFamilyCode};
                font-size: 12px;
                line-height: 1.65;
              `}
            >
              {rows.length === 0 && (
                <div
                  css={css`
                    padding: 10px;
                    color: ${p.textSecondary};
                  `}
                >
                  No field-level differences.
                </div>
              )}
              {rows.map(row => (
                <div key={row.key}>
                  {row.before !== undefined && (
                    <div
                      css={css`
                        padding: 2px 10px;
                        background: ${p.errorBg};
                        color: ${p.error};
                        white-space: pre-wrap;
                        word-break: break-word;
                      `}
                    >
                      - {row.key}: {row.before}
                    </div>
                  )}
                  {row.after !== undefined && (
                    <div
                      css={css`
                        padding: 2px 10px;
                        background: ${p.successBg};
                        color: ${p.success};
                        white-space: pre-wrap;
                        word-break: break-word;
                      `}
                    >
                      + {row.key}: {row.after}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div
              css={css`
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding: 9px 12px;
              `}
            >
              <div
                css={css`
                  display: flex;
                  align-items: center;
                  gap: 6px;
                `}
              >
                <StatusBadge tone={statusTone} s={s}>
                  {change.status.toUpperCase()}
                </StatusBadge>
                {change.restored && (
                  <StatusBadge tone="amber" s={s}>
                    RESTORED
                  </StatusBadge>
                )}
              </div>
              {change.status === 'pending' && (
                <div
                  css={css`
                    display: flex;
                    gap: 6px;
                  `}
                >
                  <button
                    type="button"
                    onClick={() => onReject(change.id)}
                    css={s.secondaryButtonCss}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => onApply(change.id)}
                    css={s.primaryButtonCss}
                  >
                    Approve & apply
                  </button>
                </div>
              )}
              {change.status === 'applied' &&
                change.checkpoint_id &&
                !change.restored && (
                  <button
                    type="button"
                    onClick={() => onRestore(change.checkpoint_id!)}
                    css={s.secondaryButtonCss}
                  >
                    <Icons.RollbackOutlined
                      aria-hidden="true"
                      style={{ fontSize: 12 }}
                    />
                    Undo / Restore
                  </button>
                )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function toolGroupIcon(group: string): ReactNode {
  const key = group.toLowerCase();
  if (key.includes('dashboard'))
    return <Icons.DashboardOutlined aria-hidden="true" />;
  if (key.includes('chart') || key.includes('slice'))
    return <Icons.BarChartOutlined aria-hidden="true" />;
  if (
    key.includes('dataset') ||
    key.includes('table') ||
    key.includes('database')
  ) {
    return <Icons.DatabaseOutlined aria-hidden="true" />;
  }
  if (key.includes('sql') || key.includes('query'))
    return <Icons.ConsoleSqlOutlined aria-hidden="true" />;
  if (
    key.includes('security') ||
    key.includes('role') ||
    key.includes('user') ||
    key.includes('permission')
  ) {
    return <Icons.KeyOutlined aria-hidden="true" />;
  }
  return <Icons.FunctionOutlined aria-hidden="true" />;
}

function ToolRegistry({ tools, s }: { tools: MCPTool[]; s: StudioStyles }) {
  const p = s.palette;
  if (!tools.length)
    return (
      <EmptyState
        title="No MCP tools registered"
        detail="The server has not exposed any tools to this workspace."
        s={s}
      />
    );
  const groups = [...new Set(tools.map(tool => tool.group || 'Superset'))];
  return (
    <div
      css={css`
        display: flex;
        flex-direction: column;
        gap: 8px;
      `}
    >
      {groups.map(group => {
        const groupTools = tools.filter(
          tool => (tool.group || 'Superset') === group,
        );
        const allowed = groupTools.filter(tool => tool.can_use).length;
        return (
          <article
            key={group}
            css={css`
              ${s.panelCss}; padding: 11px;
            `}
          >
            <div
              css={css`
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 8px;
              `}
            >
              <div
                css={css`
                  display: flex;
                  align-items: center;
                  gap: 8px;
                  color: ${p.primaryText};
                `}
              >
                <span
                  aria-hidden="true"
                  css={css`
                    display: inline-flex;
                    font-size: 13px;
                  `}
                >
                  {toolGroupIcon(group)}
                </span>
                <strong
                  css={css`
                    color: ${p.text};
                    font-size: 12px;
                    font-weight: 600;
                  `}
                >
                  {group}
                </strong>
              </div>
              <StatusBadge tone={allowed ? 'green' : 'amber'} s={s}>
                {allowed}/{groupTools.length} AVAILABLE
              </StatusBadge>
            </div>
            <div
              css={css`
                display: flex;
                flex-direction: column;
                gap: 6px;
              `}
            >
              {groupTools.map(tool => (
                <div
                  key={tool.name}
                  css={css`
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 8px;
                    padding-top: 6px;
                    border-top: 1px solid ${p.border};
                  `}
                >
                  <div
                    css={css`
                      min-width: 0;
                    `}
                  >
                    <code
                      css={css`
                        color: ${tool.can_use ? p.text : p.textSecondary};
                        font-family:
                          ui-monospace, SFMono-Regular, Consolas, monospace;
                        font-size: 12px;
                      `}
                    >
                      {tool.name}
                    </code>
                    {tool.description && (
                      <div
                        css={css`
                          margin-top: 2px;
                          color: ${p.textSecondary};
                          font-size: 12px;
                          line-height: 1.4;
                        `}
                      >
                        {tool.description}
                      </div>
                    )}
                  </div>
                  <StatusBadge tone={tool.can_use ? 'green' : 'amber'} s={s}>
                    {tool.can_use ? 'ALLOW' : 'NO ACCESS'}
                  </StatusBadge>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function ContextPanel({
  variant,
  context,
  sqlContext,
  exploreContext,
  s,
  theme,
}: {
  variant: AIStudioVariant;
  context?: DashboardContext;
  sqlContext?: SqlLabContext;
  exploreContext?: ExploreContext;
  s: StudioStyles;
  theme: SupersetTheme;
}) {
  const payload =
    variant === 'sqllab'
      ? sqlContext
      : variant === 'explore'
        ? exploreContext
        : context;
  if (!payload)
    return (
      <EmptyState
        title={
          variant === 'sqllab'
            ? 'No database selected yet'
            : variant === 'explore'
              ? 'No chart context'
              : 'No dashboard context'
        }
        detail={
          variant === 'sqllab'
            ? "Pick a database (and optionally a table) in SQL Lab's left panel to attach its metadata."
            : variant === 'explore'
              ? 'Open a chart or select a dataset in Chart Explore to attach its metadata, metrics, and filters.'
              : 'Open a dashboard to attach its metadata, charts, and filters.'
        }
        s={s}
      />
    );
  return (
    <pre
      css={css`
        ${s.panelCss};
        ${s.scrollAreaCss};
        margin: 0;
        max-height: 260px;
        overflow: auto;
        padding: 10px 12px;
        color: ${s.palette.textSecondary};
        font-family: ${theme.fontFamilyCode};
        font-size: 12px;
        line-height: 1.5;
        white-space: pre-wrap;
      `}
    >
      {JSON.stringify(payload, null, 2)}
    </pre>
  );
}

function SettingsPanel({
  safeMode,
  privacy,
  variant,
  s,
}: {
  safeMode?: boolean;
  privacy?: PrivacyStatus;
  variant: AIStudioVariant;
  s: StudioStyles;
}) {
  const p = s.palette;
  const approvalOn = safeMode !== false;
  const guardReady = Boolean(privacy?.guard_ready);
  const remoteAllowed = Boolean(privacy?.remote_allowed);
  const judgeConfigured = Boolean(privacy?.judge_configured);

  const rows: Array<{
    title: string;
    detail: string;
    badge: string;
    tone: 'green' | 'amber';
  }> = [
    {
      title: 'Write approval',
      detail: approvalOn
        ? 'Proposed dashboard and chart edits stage in Changes and never apply without your approval.'
        : 'Approval requirement is relaxed by server configuration.',
      badge: approvalOn ? 'REQUIRED' : 'RELAXED',
      tone: approvalOn ? 'green' : 'amber',
    },
    {
      title: 'Local privacy masking',
      detail: guardReady
        ? 'Known staff, project, and org names are replaced with session tokens before external LLM calls and restored locally for you.'
        : 'Privacy dictionary is not loaded yet; sensitive identifiers cannot be masked.',
      badge: guardReady ? 'ACTIVE' : 'OFFLINE',
      tone: guardReady ? 'green' : 'amber',
    },
    {
      title: 'Remote provider guard',
      detail: !remoteAllowed
        ? 'Only local LLM endpoints (such as localhost Ollama) are permitted by server policy.'
        : judgeConfigured
          ? 'Remote providers are enabled with local dictionary masking plus the local Ollama privacy judge.'
          : 'Remote providers are enabled using local dictionary masking.',
      badge: !remoteAllowed
        ? 'LOCAL ONLY'
        : judgeConfigured
          ? 'MASK + JUDGE'
          : guardReady
            ? 'MASK ONLY'
            : 'BLOCKED',
      tone: !remoteAllowed || guardReady ? 'green' : 'amber',
    },
    {
      title:
        variant === 'sqllab'
          ? 'SQL Lab context & RBAC'
          : variant === 'explore'
            ? 'Chart Explore context & RBAC'
            : 'Dashboard context & RBAC',
      detail:
        variant === 'sqllab'
          ? 'Queries and schema inspection run strictly under your Superset database permissions.'
          : variant === 'explore'
            ? 'Chart configuration, dataset schema, and metrics run strictly under your Superset RBAC.'
            : 'Charts, filters, and data queries run strictly under your Superset RBAC and row-level security.',
      badge: 'ENFORCED',
      tone: 'green',
    },
  ];

  return (
    <div
      css={css`
        ${s.panelCss}; overflow: hidden;
      `}
    >
      <div
        css={css`
          padding: 9px 12px;
          background: ${p.surfaceSubtle};
          color: ${p.text};
          font-size: 12px;
          font-weight: 600;
        `}
      >
        Privacy & safety policy
      </div>
      {rows.map(row => (
        <div
          key={row.title}
          css={css`
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 12px;
            border-top: 1px solid ${p.border};
          `}
        >
          <div>
            <div
              css={css`
                color: ${p.text};
                font-size: 12px;
                font-weight: 600;
              `}
            >
              {row.title}
            </div>
            <small
              css={css`
                display: block;
                margin-top: 2px;
                color: ${p.textSecondary};
                font-size: 12px;
                line-height: 1.4;
              `}
            >
              {row.detail}
            </small>
          </div>
          <StatusBadge tone={row.tone} s={s}>
            {row.badge}
          </StatusBadge>
        </div>
      ))}
    </div>
  );
}

function EffortSelector({
  levels,
  value,
  onChange,
  s,
}: {
  levels: string[];
  value?: string;
  onChange: (value: string | undefined) => void;
  s: StudioStyles;
}) {
  const p = s.palette;
  return (
    <div
      css={css`
        display: flex;
        gap: 4px;
      `}
    >
      {levels.map(level => {
        const active = value === level;
        return (
          <button
            key={level}
            type="button"
            onClick={() => onChange(active ? undefined : level)}
            css={css`
              border: 1px solid ${active ? p.borderActive : p.borderControl};
              border-radius: 999px;
              background: ${active ? p.surfaceActive : p.surfaceSubtle};
              color: ${active ? p.primaryText : p.textSecondary};
              cursor: pointer;
              font-size: 12px;
              font-weight: ${active ? 600 : 400};
              padding: 2px 8px;
            `}
          >
            {level}
          </button>
        );
      })}
    </div>
  );
}

export default function AIStudioContent({
  section,
  onSectionChange,
  onClose,
  onMinimize,
  onModeChange,
  onOpenPalette,
  onNotify,
  variant,
  mode = 'docked',
  host,
  onBusyChange,
  onPendingChangesCountChange,
}: Props) {
  const theme = useTheme();
  const s = useMemo(() => createStudioStyles(theme), [theme]);
  const p = s.palette;
  const rootRef = useRef<HTMLDivElement>(null);

  const [bootstrap, setBootstrap] = useState<StudioBootstrap>();
  const [context, setContext] = useState<DashboardContext>();
  const [sqlContext, setSqlContext] = useState<SqlLabContext>();
  const [exploreContext, setExploreContext] = useState<ExploreContext>();
  const [changes, setChanges] = useState<Change[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [inferencePhase, setInferencePhase] = useState(
    'Preparing context & running inference…',
  );
  const [elapsedMs, setElapsedMs] = useState(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [activeGtfTaskUuid, setActiveGtfTaskUuid] = useState<string>();
  const cancelledRef = useRef(false);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState<string>();
  const [effort, setEffort] = useState<string>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachmentsUploading, setAttachmentsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const dashboardId =
    variant === 'dashboard'
      ? (host?.dashboardId ?? dashboardIdFromPath() ?? undefined)
      : undefined;
  const activeSql = useSelector(
    (state: RootState) =>
      variant === 'sqllab' ? selectActiveSqlLabContext(state) : undefined,
    shallowEqual,
  );
  const exploreHostCtx = host?.exploreContext;
  const exploreRequestPayload = useMemo<ExploreContextInput | undefined>(() => {
    if (variant !== 'explore') return undefined;
    const chartId =
      typeof exploreHostCtx?.chartId === 'number' && exploreHostCtx.chartId > 0
        ? exploreHostCtx.chartId
        : undefined;
    const datasourceId =
      typeof exploreHostCtx?.datasourceId === 'number' &&
      exploreHostCtx.datasourceId > 0
        ? exploreHostCtx.datasourceId
        : undefined;
    if (!chartId && !datasourceId && !exploreHostCtx?.formData?.datasource) {
      return undefined;
    }
    return {
      chart_id: chartId,
      datasource_id: datasourceId,
      datasource_type: exploreHostCtx?.datasourceType,
      viz_type: exploreHostCtx?.vizType,
      form_data: exploreHostCtx?.formData,
      chart_name: exploreHostCtx?.chartName,
    };
  }, [
    variant,
    exploreHostCtx?.chartId,
    exploreHostCtx?.datasourceId,
    exploreHostCtx?.datasourceType,
    exploreHostCtx?.vizType,
    exploreHostCtx?.formData,
    exploreHostCtx?.chartName,
  ]);

  const storageScopeId =
    dashboardId ??
    exploreRequestPayload?.chart_id ??
    exploreRequestPayload?.datasource_id ??
    activeSql?.databaseId ??
    'default';
  const storageKey = `hsc:ai-studio:chat:${variant}:${storageScopeId}`;

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }
    } catch {
      // Ignore unavailable storage
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      if (messages.length === 0) {
        window.sessionStorage.removeItem(storageKey);
      } else {
        window.sessionStorage.setItem(
          storageKey,
          JSON.stringify(messages.slice(-40)),
        );
      }
    } catch {
      // Ignore quota / private mode
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (!busy) {
      setElapsedMs(0);
      return undefined;
    }
    const started = performance.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Math.round(performance.now() - started));
    }, 100);
    return () => window.clearInterval(timer);
  }, [busy]);

  const refreshChanges = async () => setChanges(await getChanges());
  const refreshProviders = async () => {
    const value = await getStudioBootstrap();
    setBootstrap(value);
    const current = value.providers.find(item => item.id === provider);
    if (!current || (model && !current.models.includes(model))) {
      const chosen = current ?? pickDefaultProvider(value.providers);
      setProvider(chosen?.id ?? '');
      setModel(chosen?.default_model ?? chosen?.models[0]);
    }
  };

  useEffect(() => {
    getStudioBootstrap()
      .then(value => {
        setBootstrap(value);
        const chosen = pickDefaultProvider(value.providers);
        setProvider(chosen?.id ?? '');
        setModel(chosen?.default_model ?? chosen?.models[0]);
      })
      .catch(async reason =>
        setError(await errorMessage(reason, 'AI Studio is unavailable.')),
      );
    refreshChanges().catch(() => undefined);
    getTasks()
      .then(setTasks)
      .catch(() => undefined);
    if (dashboardId)
      getDashboardContext(dashboardId)
        .then(setContext)
        .catch(() => undefined);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 180);
    return () => window.clearTimeout(focusTimer);
  }, [dashboardId]);

  useEffect(() => {
    if (!activeSql?.databaseId) return;
    getSqlLabContext({
      databaseId: activeSql.databaseId,
      schema: activeSql.schema,
      table: activeSql.table,
    })
      .then(setSqlContext)
      .catch(() => undefined);
  }, [activeSql?.databaseId, activeSql?.schema, activeSql?.table]);

  useEffect(() => {
    if (variant !== 'explore' || !exploreRequestPayload) {
      setExploreContext(undefined);
      return;
    }
    getExploreContext(exploreRequestPayload)
      .then(setExploreContext)
      .catch(() => undefined);
  }, [variant, exploreRequestPayload]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (pickerOpen) {
        event.stopPropagation();
        setPickerOpen(false);
        return;
      }
      const activeEl = document.activeElement;
      const focusInside = Boolean(
        activeEl && rootRef.current?.contains(activeEl),
      );
      if (mode === 'floating' || focusInside) {
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [mode, onClose, pickerOpen]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || (!messages.length && !busy)) return;
    container.scrollTop = container.scrollHeight;
  }, [messages.length, busy]);

  const activeProvider = bootstrap?.providers.find(
    item => item.id === provider,
  );
  const supportsImages = Boolean(
    activeProvider?.capabilities.includes('vision'),
  );
  const acceptedAttachmentExtensions = [
    '.txt',
    '.md',
    '.csv',
    '.pdf',
    '.docx',
    ...(supportsImages ? ['.png', '.jpg', '.jpeg', '.gif', '.webp'] : []),
  ].join(',');

  const sendText = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || busy) return;
    if (!provider) {
      setError('No server-configured model is available.');
      return;
    }
    const startedAt = performance.now();
    setBusy(true);
    setInferencePhase('Masking context & queuing request…');
    setError('');
    setPrompt('');
    const sentAttachments: AttachedMeta[] = attachments.map(a => ({
      id: a.id,
      kind: a.kind,
      original_filename: a.original_filename,
      size_bytes: a.size_bytes,
    }));
    const attachmentIds = attachments.map(item => item.id);
    setAttachments([]);
    cancelledRef.current = false;
    const next: DisplayMessage[] = [
      ...messages,
      {
        role: 'user',
        content: text,
        attachments: sentAttachments.length ? sentAttachments : undefined,
      },
    ];
    setMessages(next);
    try {
      const freshSql = variant === 'sqllab' ? activeSql : undefined;
      const submission = await submitChat({
        provider,
        model,
        dashboard_id: variant === 'dashboard' ? dashboardId : undefined,
        sql_context: freshSql && {
          database_id: freshSql.databaseId,
          schema: freshSql.schema,
          table: freshSql.table,
          sql: freshSql.sql,
        },
        explore_context:
          variant === 'explore' ? exploreRequestPayload : undefined,
        attachment_ids: attachmentIds.length ? attachmentIds : undefined,
        messages: next.map(({ role, content }) => ({ role, content })),
        effort: activeProvider?.effort_levels?.length ? effort : undefined,
      });
      setActiveGtfTaskUuid(submission.gtf_task_uuid);
      getTasks()
        .then(setTasks)
        .catch(() => undefined);
      const finished = await pollGtfTaskUntilTerminal(
        submission.gtf_task_uuid,
        {
          shouldStop: () => cancelledRef.current,
          onProgress: task => {
            if (task.status === 'pending') {
              setInferencePhase('Queued for model inference…');
            } else if (task.status === 'in_progress') {
              setInferencePhase('Running workspace tools & inference…');
            }
          },
        },
      );
      const latestTasks = await getTasks().catch(() => tasks);
      setTasks(latestTasks);
      const totalElapsed = Math.max(
        1,
        Math.round(performance.now() - startedAt),
      );
      if (cancelledRef.current) {
        setMessages([
          ...next,
          { role: 'assistant', content: 'Cancelled.', latencyMs: totalElapsed },
        ]);
      } else if (finished.status === 'success') {
        const restored = await getTaskAnswer(submission.task_id).catch(
          () => null,
        );
        const content = restored?.content || finished.payload?.content;
        const usage = restored?.usage ?? finished.payload?.usage;
        if (content) {
          const toolCalls = latestTasks.find(
            item => item.id === submission.task_id,
          )?.tool_calls;
          setMessages([
            ...next,
            {
              role: 'assistant',
              content,
              toolCalls: toolCalls?.length ? toolCalls : undefined,
              latencyMs: totalElapsed,
              usage,
              modelLabel: model || activeProvider?.label,
            },
          ]);
          refreshChanges().catch(() => undefined);
        } else {
          setError(
            "The assistant didn't return a response for that message. Try asking again or rephrasing it.",
          );
        }
      } else {
        setError(
          finished.payload?.error || 'The request could not be completed.',
        );
      }
    } catch (reason) {
      setError(
        await errorMessage(reason, 'The request could not be completed.'),
      );
    } finally {
      setBusy(false);
      setActiveGtfTaskUuid(undefined);
    }
  };

  const send = () => sendText(prompt);

  const onFilesSelected = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setAttachmentsUploading(true);
    setError('');
    try {
      for (const file of Array.from(fileList)) {
        // eslint-disable-next-line no-await-in-loop
        const uploaded = await uploadAttachment(file);
        setAttachments(current => [...current, uploaded]);
      }
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not upload that file.'));
    } finally {
      setAttachmentsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const onRemoveAttachment = async (id: string) => {
    setAttachments(current => current.filter(item => item.id !== id));
    await deleteAttachment(id).catch(() => undefined);
  };

  const onApply = async (id: string) => {
    try {
      await applyChange(id);
      await refreshChanges();
      window.dispatchEvent(new CustomEvent('ai-studio:applied'));
      onNotify('Change applied');
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not apply the change.'));
    }
  };
  const onReject = async (id: string) => {
    try {
      await rejectChange(id);
      await refreshChanges();
      onNotify('Change rejected');
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not reject the change.'));
    }
  };
  const onRestore = async (checkpointId: string) => {
    try {
      await restoreCheckpoint(checkpointId);
      await refreshChanges();
      window.dispatchEvent(new CustomEvent('ai-studio:applied'));
      onNotify('Checkpoint restored');
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not restore the checkpoint.'));
    }
  };
  const selectModel = (providerId: string, modelId: string) => {
    setProvider(providerId);
    setModel(modelId);
    setEffort(undefined);
    const label = bootstrap?.providers.find(
      item => item.id === providerId,
    )?.label;
    if (label) onNotify(`Switched to ${label} · ${modelId}`);
  };
  const sqlContextForDisplay = activeSql?.databaseId ? sqlContext : undefined;
  const exploreContextForDisplay =
    variant === 'explore' ? exploreContext : undefined;
  const chips = useMemo(() => {
    if (variant === 'sqllab') {
      return [
        sqlContextForDisplay?.database?.name,
        sqlContextForDisplay?.table
          ? `${sqlContextForDisplay.schema ? `${sqlContextForDisplay.schema}.` : ''}${sqlContextForDisplay.table}`
          : undefined,
      ].filter((value): value is string => Boolean(value));
    }
    if (variant === 'explore') {
      return [
        exploreContextForDisplay?.chart_name || exploreHostCtx?.chartName,
        exploreContextForDisplay?.datasource_name,
        exploreContextForDisplay?.viz_type || exploreHostCtx?.vizType,
        exploreContextForDisplay?.time_range,
      ].filter((value): value is string => Boolean(value));
    }
    return [
      context?.dashboard?.title,
      context?.charts?.length ? `${context.charts.length} charts` : undefined,
    ].filter((value): value is string => Boolean(value));
  }, [
    variant,
    context,
    sqlContextForDisplay,
    exploreContextForDisplay,
    exploreHostCtx?.chartName,
    exploreHostCtx?.vizType,
  ]);
  const workspaceLabel =
    variant === 'sqllab'
      ? 'this SQL workspace'
      : variant === 'explore'
        ? 'this chart'
        : 'this dashboard';
  const starterPrompts =
    variant === 'sqllab'
      ? [
          'Explain what this SQL query does',
          'Optimize this query and check for edge cases',
          'Inspect the selected table schema and columns',
        ]
      : variant === 'explore'
        ? [
            'Explain this chart breakdown and key patterns',
            'Suggest better metrics, groupings, or filters for this chart',
            'Inspect the underlying dataset columns and available metrics',
          ]
        : [
            'Summarize this dashboard and key numbers',
            'List the charts and datasets on this dashboard',
            'Suggest clearer chart titles or KPI improvements',
          ];
  const pendingChangesCount = changes.filter(
    item => item.status === 'pending',
  ).length;
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    onPendingChangesCountChange?.(pendingChangesCount);
  }, [pendingChangesCount, onPendingChangesCountChange]);
  const effectiveSection: AIStudioSection = SETTINGS_SECTIONS.includes(section)
    ? 'settings'
    : section;

  const copyReply = (idx: number, content: string) => {
    navigator.clipboard?.writeText(content).catch(() => undefined);
    setCopiedIdx(idx);
    window.setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div
      ref={rootRef}
      css={css`
        display: flex;
        height: 100%;
        width: 100%;
        min-height: 0;
        min-width: 0;
        flex-direction: column;
        overflow: hidden;
        background: ${p.surface};
        color: ${p.text};
        font-family: ${theme.fontFamily};
      `}
    >
      <header
        data-test="ai-studio-header"
        css={css`
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-shrink: 0;
          min-height: 44px;
          padding: ${theme.sizeUnit * 2.5}px ${theme.sizeUnit * 4}px;
          border-bottom: 1px solid ${theme.colorSplit ?? p.border};
          background: ${theme.colorBgContainer};
        `}
      >
        <div
          css={css`
            display: flex;
            align-items: center;
            flex: 1;
            gap: 8px;
            min-width: 0;
            overflow: hidden;
          `}
        >
          <span
            css={css`
              font-size: ${theme.fontSize}px;
              line-height: ${theme.lineHeight};
              font-weight: ${theme.fontWeightStrong ?? 600};
              color: ${theme.colorText};
              white-space: nowrap;
            `}
          >
            AI Studio
          </span>
        </div>
        <div
          css={css`
            display: flex;
            align-items: center;
            flex-shrink: 0;
            gap: 4px;
          `}
        >
          <Tooltip title="New AI Studio chat">
            <button
              type="button"
              aria-label="New AI Studio chat"
              onClick={() => {
                setMessages([]);
                onSectionChange('chat');
                onNotify('New AI Studio session started');
              }}
              css={s.iconButtonCss}
            >
              <Icons.PlusOutlined aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title="Command palette (Ctrl/Cmd+K)">
            <button
              type="button"
              aria-label="Open command palette"
              onClick={onOpenPalette}
              css={s.iconButtonCss}
            >
              <Icons.ThunderboltOutlined aria-hidden="true" />
            </button>
          </Tooltip>
          {onModeChange && (
            <Tooltip
              title={mode === 'floating' ? 'Dock to side' : 'Float as popup'}
            >
              <button
                type="button"
                data-test="ai-studio-mode-switch"
                aria-label={
                  mode === 'floating' ? 'Dock to side' : 'Pop out to floating'
                }
                onClick={() =>
                  onModeChange(mode === 'floating' ? 'docked' : 'floating')
                }
                css={s.iconButtonCss}
              >
                {mode === 'floating' ? (
                  <Icons.FullscreenExitOutlined aria-hidden="true" />
                ) : (
                  <Icons.ExpandOutlined aria-hidden="true" />
                )}
              </button>
            </Tooltip>
          )}
          {mode === 'floating' && (
            <Tooltip title="Minimize AI Studio">
              <button
                type="button"
                data-test="ai-studio-minimize"
                aria-label="Minimize AI Studio"
                onClick={() => (onMinimize ?? onClose)()}
                css={s.iconButtonCss}
              >
                <Icons.LineOutlined aria-hidden="true" />
              </button>
            </Tooltip>
          )}
          <Tooltip title="Close AI Studio">
            <button
              type="button"
              data-test="ai-studio-close"
              aria-label="Close AI Studio"
              onClick={onClose}
              css={s.iconButtonCss}
            >
              <Icons.CloseOutlined aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </header>
      <div
        role="tablist"
        data-test="ai-studio-tabs"
        aria-label="AI Studio sections"
        css={css`
          ${s.scrollAreaCss};
          display: flex;
          flex-wrap: nowrap;
          gap: 4px;
          overflow-x: auto;
          padding: 0 ${theme.sizeUnit * 3}px;
          border-bottom: 1px solid ${theme.colorSplit ?? p.border};
          background: ${theme.colorBgContainer};
          flex-shrink: 0;
        `}
      >
        {tabs.map(tab => {
          const active = effectiveSection === tab.id;
          return (
            <button
              key={tab.id}
              id={`ai-studio-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`ai-studio-panel-${tab.id}`}
              onClick={() => onSectionChange(tab.id)}
              css={css`
                position: relative;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                flex: 0 0 auto;
                border: 0;
                background: transparent;
                color: ${active ? p.primaryText : p.textSecondary};
                cursor: pointer;
                font-size: 12px;
                font-weight: ${active ? 600 : 500};
                padding: 10px 10px;
                white-space: nowrap;
                transition: color 120ms ease;

                &:hover {
                  color: ${active ? p.primaryText : p.text};
                }
                &:focus-visible {
                  outline: 2px solid ${p.primary};
                  outline-offset: -2px;
                }
                &[aria-selected='true']::after {
                  content: '';
                  position: absolute;
                  left: 6px;
                  right: 6px;
                  bottom: 0;
                  border-block-end: 2px solid ${p.primary};
                }
                @media (forced-colors: active) {
                  &[aria-selected='true']::after {
                    border-color: Highlight;
                  }
                }
              `}
            >
              <span>{tab.label}</span>
              {tab.id === 'changes' && pendingChangesCount > 0 && (
                <span
                  data-test="pending-changes-badge"
                  css={css`
                    border: 1px solid ${p.warningBorder};
                    border-radius: 999px;
                    background: ${p.warningBg};
                    color: ${p.warning};
                    font-size: 12px;
                    font-weight: 700;
                    line-height: 1;
                    padding: 2px 6px;
                    font-variant-numeric: tabular-nums;
                  `}
                >
                  {pendingChangesCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {error && (
        <div
          role="alert"
          css={css`
            display: flex;
            align-items: flex-start;
            gap: 8px;
            margin: 10px 12px 0;
            border: 1px solid ${p.errorBorder};
            border-radius: ${theme.borderRadius ?? 6}px;
            background: ${p.errorBg};
            color: ${p.error};
            font-size: 12px;
            padding: 8px 10px;
          `}
        >
          <Icons.ExclamationCircleOutlined
            aria-hidden="true"
            style={{ marginTop: 2 }}
          />
          <span>{error}</span>
        </div>
      )}
      {effectiveSection === 'chat' && (
        <section
          id="ai-studio-panel-chat"
          role="tabpanel"
          aria-labelledby="ai-studio-tab-chat"
          css={css`
            position: relative;
            display: flex;
            min-height: 0;
            flex: 1;
            flex-direction: column;
          `}
        >
          <div
            css={css`
              padding: 8px 12px;
              border-bottom: 1px solid ${p.border};
              background: ${p.surface};
            `}
          >
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              css={css`
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                border: 1px solid ${p.borderControl};
                border-radius: ${theme.borderRadius ?? 6}px;
                background: ${p.surface};
                color: ${p.text};
                cursor: pointer;
                font-size: 12px;
                font-weight: 500;
                padding: 5px 10px;
                max-width: 100%;
                transition:
                  background 120ms ease,
                  border-color 120ms ease;

                &:hover {
                  border-color: ${p.primary};
                  background: ${p.surfaceHover};
                }
                &:focus-visible {
                  outline: 2px solid ${p.primary};
                  outline-offset: 2px;
                }
              `}
            >
              <span
                css={css`
                  display: flex;
                  align-items: center;
                  gap: 6px;
                  min-width: 0;
                `}
              >
                <Icons.ApiOutlined
                  aria-hidden="true"
                  style={{ color: p.primaryText, fontSize: 12 }}
                />
                <span
                  css={css`
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                  `}
                >
                  {activeProvider
                    ? `${activeProvider.label}${model ? ` · ${model}` : ''}`
                    : 'Select a model'}
                </span>
              </span>
              <Icons.DownOutlined
                aria-hidden="true"
                style={{ color: p.textSecondary, fontSize: 10 }}
              />
            </button>
          </div>
          {pickerOpen && (
            <ModelPicker
              providers={bootstrap?.providers ?? []}
              selectedProviderId={provider}
              selectedModel={model}
              onSelect={selectModel}
              variant="overlay"
              onCloseOverlay={() => setPickerOpen(false)}
            />
          )}
          <div
            ref={messagesContainerRef}
            data-test="ai-studio-messages"
            aria-live="polite"
            css={css`
              ${s.scrollAreaCss};
              flex: 1;
              min-height: 0;
              overflow-y: auto;
              overflow-x: hidden;
              padding: 14px;
            `}
          >
            {!messages.length && (
              <div
                css={css`
                  border: 1px solid ${p.border};
                  border-radius: 8px;
                  background: ${p.surfaceSubtle};
                  padding: 14px;
                `}
              >
                <div
                  css={css`
                    color: ${p.text};
                    font-size: 13px;
                    line-height: 1.55;
                    margin-bottom: 12px;
                  `}
                >
                  Ask about {workspaceLabel}. Read-only Superset tools run under
                  your account permissions, and any proposed edits wait in{' '}
                  <strong>Changes</strong> for your approval.
                </div>
                <div
                  css={css`
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                  `}
                >
                  {starterPrompts.map(starter => (
                    <button
                      key={starter}
                      type="button"
                      disabled={busy || !provider}
                      onClick={() => sendText(starter)}
                      css={css`
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 8px;
                        border: 1px solid ${p.borderControl};
                        border-radius: ${theme.borderRadius ?? 6}px;
                        background: ${p.surface};
                        color: ${p.text};
                        cursor: pointer;
                        font-size: 12px;
                        line-height: 1.4;
                        padding: 8px 11px;
                        text-align: left;
                        transition:
                          border-color 120ms ease,
                          background 120ms ease;
                        &:hover:not(:disabled) {
                          border-color: ${p.primary};
                          background: ${p.surfaceActive};
                          color: ${p.primaryText};
                        }
                        &:disabled {
                          cursor: default;
                          opacity: 0.5;
                        }
                      `}
                    >
                      <span>{starter}</span>
                      <Icons.ArrowRightOutlined
                        aria-hidden="true"
                        style={{ color: p.textSecondary, fontSize: 11 }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                css={css`
                  display: flex;
                  flex-direction: column;
                  align-items: ${message.role === 'user' ? 'flex-end' : 'stretch'};
                  margin-bottom: 14px;
                `}
              >
                {message.role === 'user' ? (
                  <div
                    css={css`
                      max-width: 88%;
                      border: 1px solid ${p.border};
                      border-radius: 10px 10px 2px 10px;
                      background: ${p.surfaceActive};
                      color: ${p.text};
                      font-size: 13px;
                      line-height: 1.55;
                      padding: 9px 12px;
                      white-space: pre-wrap;
                    `}
                  >
                    {!!message.attachments?.length && (
                      <div
                        css={css`
                          display: flex;
                          flex-wrap: wrap;
                          gap: 5px;
                          margin-bottom: 6px;
                        `}
                      >
                        {message.attachments.map(att => (
                          <span key={att.id} css={s.chipCss}>
                            {att.kind === 'image' ? (
                              <Icons.FileImageOutlined aria-hidden="true" />
                            ) : (
                              <Icons.FileTextOutlined aria-hidden="true" />
                            )}
                            {att.original_filename}
                          </span>
                        ))}
                      </div>
                    )}
                    {message.content}
                  </div>
                ) : (
                  <article
                    css={css`
                      border: 1px solid ${p.border};
                      border-radius: 8px;
                      background: ${p.surface};
                      padding: 11px 12px;
                    `}
                  >
                    <div
                      css={css`
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        margin-bottom: 6px;
                        color: ${p.textSecondary};
                        font-size: 12px;
                      `}
                    >
                      <span
                        css={css`
                          font-weight: 600;
                          color: ${p.text};
                        `}
                      >
                        AI Studio
                      </span>
                      <button
                        type="button"
                        aria-label="Copy response"
                        onClick={() => copyReply(index, message.content)}
                        css={css`
                          display: inline-flex;
                          align-items: center;
                          gap: 4px;
                          border: 0;
                          background: transparent;
                          color: ${p.textSecondary};
                          cursor: pointer;
                          font-size: 12px;
                          padding: 2px 4px;
                          &:hover {
                            color: ${p.primaryText};
                          }
                        `}
                      >
                        {copiedIdx === index ? (
                          <Icons.CheckOutlined
                            aria-hidden="true"
                            style={{ color: p.success }}
                          />
                        ) : (
                          <Icons.CopyOutlined aria-hidden="true" />
                        )}
                        {copiedIdx === index ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div
                      css={css`
                        color: ${p.text};
                        font-size: 13px;
                        line-height: 1.55;
                      `}
                    >
                      <FormattedMessage
                        content={message.content}
                        s={s}
                        theme={theme}
                      />
                    </div>
                    {!!message.toolCalls?.length && (
                      <ToolCallTrail
                        calls={message.toolCalls}
                        onOpenChanges={() => onSectionChange('changes')}
                        s={s}
                      />
                    )}
                    {(() => {
                      const footer = formatUsageSummary(
                        message.latencyMs,
                        message.usage,
                        message.modelLabel,
                      );
                      return footer ? (
                        <div
                          css={css`
                            margin-top: 8px;
                            padding-top: 6px;
                            border-top: 1px solid ${p.border};
                            color: ${p.textTertiary};
                            font-size: 12px;
                            font-variant-numeric: tabular-nums;
                          `}
                        >
                          {footer}
                        </div>
                      ) : null;
                    })()}
                  </article>
                )}
              </div>
            ))}
            {busy && (
              <div
                aria-label="AI Studio is thinking"
                css={css`
                  border: 1px solid ${p.border};
                  border-radius: 8px;
                  background: ${p.surfaceSubtle};
                  padding: 10px 12px;
                `}
              >
                <div
                  css={css`
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                  `}
                >
                  <span
                    css={css`
                      display: inline-flex;
                      align-items: center;
                      gap: 7px;
                      color: ${p.text};
                      font-size: 12px;
                      font-weight: 500;
                    `}
                  >
                    <Icons.LoadingOutlined
                      aria-hidden="true"
                      style={{ color: p.primaryText }}
                    />
                    <span>{inferencePhase}</span>
                  </span>
                  <span
                    css={css`
                      color: ${p.textSecondary};
                      font-size: 12px;
                      font-variant-numeric: tabular-nums;
                    `}
                  >
                    {(elapsedMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <div
                  css={css`
                    margin-top: 4px;
                    color: ${p.textSecondary};
                    font-size: 12px;
                  `}
                >
                  {activeProvider?.label ?? 'Model'}
                  {model ? ` · ${model}` : ''}
                </div>
              </div>
            )}
          </div>
          <div
            data-test="ai-studio-composer"
            onDragOver={event => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={event => {
              event.preventDefault();
              setDragOver(false);
              if (event.dataTransfer?.files?.length) {
                onFilesSelected(event.dataTransfer.files);
              }
            }}
            css={css`
              flex-shrink: 0;
              min-width: 0;
              border-top: 1px solid ${theme.colorSplit ?? p.border};
              background: ${p.surface};
              padding: 10px 12px;
            `}
          >
            <div
              data-test="ai-studio-context-chips"
              css={css`
                display: flex;
                flex-wrap: wrap;
                gap: 5px;
                min-width: 0;
                max-width: 100%;
                overflow: hidden;
                margin-bottom: 8px;
              `}
            >
              {chips.length ? (
                chips.map(chip => (
                  <Tooltip key={chip} title={chip}>
                    <span
                      title={chip}
                      css={[
                        s.chipCss,
                        css`
                          min-width: 0;
                          max-width: 100%;
                        `,
                      ]}
                    >
                      <Icons.LinkOutlined
                        aria-hidden="true"
                        style={{ fontSize: 12, flexShrink: 0 }}
                      />
                      <span
                        css={css`
                          min-width: 0;
                          overflow: hidden;
                          text-overflow: ellipsis;
                          white-space: nowrap;
                        `}
                      >
                        {chip}
                      </span>
                    </span>
                  </Tooltip>
                ))
              ) : (
                <span css={s.chipCss}>
                  {variant === 'sqllab'
                    ? 'No database selected yet'
                    : variant === 'explore'
                      ? 'No chart context'
                      : 'No dashboard context'}
                </span>
              )}
            </div>
            {(attachments.length > 0 || attachmentsUploading) && (
              <div
                css={css`
                  display: flex;
                  flex-wrap: wrap;
                  gap: 6px;
                  margin-bottom: 8px;
                `}
              >
                {attachments.map(item => (
                  <span key={item.id} css={s.chipCss}>
                    {item.kind === 'image' ? (
                      <Icons.FileImageOutlined aria-hidden="true" />
                    ) : (
                      <Icons.FileTextOutlined aria-hidden="true" />
                    )}
                    <span>{item.original_filename}</span>
                    <span
                      css={css`
                        color: ${p.textTertiary};
                      `}
                    >
                      ({formatBytes(item.size_bytes)})
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.original_filename}`}
                      onClick={() => onRemoveAttachment(item.id)}
                      css={css`
                        display: inline-flex;
                        border: 0;
                        background: transparent;
                        color: ${p.textSecondary};
                        cursor: pointer;
                        padding: 0;
                        &:hover {
                          color: ${p.error};
                        }
                      `}
                    >
                      <Icons.CloseOutlined
                        aria-hidden="true"
                        style={{ fontSize: 10 }}
                      />
                    </button>
                  </span>
                ))}
                {attachmentsUploading && (
                  <span css={s.chipCss}>Uploading…</span>
                )}
              </div>
            )}
            {activeProvider &&
              (activeProvider.effort_levels?.length ?? 0) > 0 && (
                <div
                  css={css`
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    margin-bottom: 8px;
                  `}
                >
                  <span
                    css={css`
                      color: ${p.textSecondary};
                      font-size: 12px;
                    `}
                  >
                    Effort
                  </span>
                  <EffortSelector
                    levels={activeProvider.effort_levels ?? []}
                    value={effort}
                    onChange={setEffort}
                    s={s}
                  />
                </div>
              )}
            <div
              css={css`
                border: ${dragOver ? `1.5px dashed ${p.primary}` : `1px solid ${p.borderControl}`};
                border-radius: 8px;
                background: ${dragOver ? p.surfaceActive : p.surface};
                padding: 8px 10px;
                transition:
                  border-color 140ms ease,
                  background 140ms ease;

                &:focus-within {
                  border-color: ${p.primary};
                  box-shadow: 0 0 0 2px ${p.surfaceActive};
                }
              `}
            >
              <textarea
                ref={inputRef}
                aria-label="Message AI Studio"
                value={prompt}
                onChange={event => setPrompt(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
                placeholder={
                  variant === 'sqllab'
                    ? 'Ask about this query, explain a table, or drop CSV/SQL/image files…'
                    : variant === 'explore'
                      ? 'Ask about this chart, metrics, filters, or drop CSV/TXT/PDF/image files…'
                      : 'Ask, edit, analyze, or drop CSV/TXT/PDF/image files…'
                }
                css={css`
                  width: 100%;
                  min-height: 54px;
                  resize: none;
                  border: 0;
                  outline: none;
                  background: transparent;
                  color: ${p.text};
                  font: inherit;
                  font-size: 13px;
                  line-height: 1.5;

                  @media (max-width: 640px) {
                    font-size: 16px;
                  }
                `}
              />
              <div
                css={css`
                  display: flex;
                  align-items: center;
                  justify-content: space-between;
                  gap: 8px;
                  margin-top: 6px;
                `}
              >
                <div
                  css={css`
                    display: flex;
                    align-items: center;
                    flex: 1;
                    min-width: 0;
                    gap: 8px;
                  `}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={acceptedAttachmentExtensions}
                    onChange={event => onFilesSelected(event.target.files)}
                    css={css`
                      display: none;
                    `}
                  />
                  <button
                    type="button"
                    aria-label="Attach a file"
                    title={
                      supportsImages
                        ? 'Attach or drop an image or document'
                        : 'Attach or drop a document (switch to a vision-capable model to attach images)'
                    }
                    disabled={attachmentsUploading}
                    onClick={() => fileInputRef.current?.click()}
                    css={s.iconButtonCss}
                  >
                    <Icons.UploadOutlined aria-hidden="true" />
                  </button>
                  <span
                    css={css`
                      overflow: hidden;
                      text-overflow: ellipsis;
                      white-space: nowrap;
                      color: ${p.textTertiary};
                      font-size: 12px;
                    `}
                  >
                    Enter to send · Drop files
                  </span>
                </div>
                <div
                  css={css`
                    display: flex;
                    flex-shrink: 0;
                    gap: 6px;
                  `}
                >
                  {busy && activeGtfTaskUuid && (
                    <button
                      type="button"
                      onClick={() => {
                        cancelledRef.current = true;
                        cancelGtfTask(activeGtfTaskUuid).catch(() => undefined);
                      }}
                      css={s.secondaryButtonCss}
                    >
                      <Icons.StopOutlined
                        aria-hidden="true"
                        style={{ fontSize: 11 }}
                      />
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={send}
                    disabled={!prompt.trim() || busy}
                    css={s.primaryButtonCss}
                  >
                    <span>Send</span>
                    <Icons.ArrowRightOutlined
                      aria-hidden="true"
                      style={{ fontSize: 11 }}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
      {effectiveSection !== 'chat' && (
        <section
          id={`ai-studio-panel-${effectiveSection}`}
          role="tabpanel"
          aria-labelledby={`ai-studio-tab-${effectiveSection}`}
          css={css`
            ${s.scrollAreaCss};
            flex: 1;
            overflow: auto;
            padding: 14px;
          `}
        >
          {effectiveSection === 'changes' && (
            <>
              <SectionHero
                title="Change review"
                detail="Inspect proposed edits, approve & apply them, or restore applied checkpoints."
                s={s}
              />
              <ChangeList
                changes={changes}
                onApply={onApply}
                onReject={onReject}
                onRestore={onRestore}
                s={s}
                theme={theme}
              />
            </>
          )}
          {effectiveSection === 'settings' && (
            <>
              <SectionHero
                title="Settings"
                detail="Models, privacy guard posture, read-only tools, recent tasks, and workspace context."
                s={s}
              />
              <SettingsPanel
                safeMode={bootstrap?.safe_mode}
                privacy={bootstrap?.privacy}
                variant={variant}
                s={s}
              />
              <SubHeading s={s}>Models</SubHeading>
              {bootstrap?.is_admin && (
                <ProviderAdmin onChanged={refreshProviders} />
              )}
              <ModelPicker
                providers={bootstrap?.providers ?? []}
                selectedProviderId={provider}
                selectedModel={model}
                onSelect={selectModel}
                variant="embedded"
              />
              <SubHeading s={s}>Read-only tools</SubHeading>
              <ToolRegistry tools={bootstrap?.tools ?? []} s={s} />
              <SubHeading s={s}>Recent tasks</SubHeading>
              <TaskList tasks={tasks} s={s} />
              <SubHeading s={s}>What the assistant can see</SubHeading>
              <details
                css={css`
                  ${s.panelCss}; padding: 9px 11px;
                `}
              >
                <summary
                  css={css`
                    color: ${p.textSecondary};
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 500;
                    user-select: none;
                  `}
                >
                  Inspect attached workspace metadata (JSON)
                </summary>
                <div
                  css={css`
                    margin-top: 8px;
                  `}
                >
                  <ContextPanel
                    variant={variant}
                    context={context}
                    sqlContext={sqlContextForDisplay}
                    exploreContext={exploreContextForDisplay}
                    s={s}
                    theme={theme}
                  />
                </div>
              </details>
            </>
          )}
        </section>
      )}
    </div>
  );
}
