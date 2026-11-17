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
import { useCallback, useEffect, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import { DataRecord, SupersetClient } from '@superset-ui/core';
import { normalizeRgbaColor } from './colors';

export type ScriptLanguage = 'python' | 'r';

export interface ScriptExecuteResponse {
  ok: boolean;
  returncode?: number;
  image_data_url?: string | null;
  stdout?: string;
  stderr?: string;
  duration_ms?: number;
  can_edit?: boolean;
  message?: string;
}

export interface ScriptVisualTransformedProps {
  width: number;
  height: number;
  language: ScriptLanguage;
  sliceId?: number;
  scriptCode: string;
  showCodePanel: boolean;
  data: DataRecord[];
}

const Shell = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  box-sizing: border-box;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
  overflow: auto;
  scrollbar-width: thin;
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
  font-size: 12px;
`;

const Pill = styled.span`
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  background: ${({ theme }) => theme.colorFillAlter};
  font-size: 11px;
  font-weight: 600;
`;

const Btn = styled.button`
  padding: 3px 10px;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgElevated};
  color: ${({ theme }) => theme.colorText};
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colorPrimary};
    color: ${({ theme }) => theme.colorPrimary};
  }

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
`;

const CanvasStage = styled.div`
  flex: 1 1 auto;
  min-height: 160px;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgContainer};
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 4px;
`;

const ScriptImage = styled.img`
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  display: block;
`;

const CodeDetails = styled.details`
  flex-shrink: 0;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  padding: 6px 10px;
  font-size: 12px;
`;

const CodePre = styled.pre`
  margin: 6px 0 0;
  padding: 8px;
  max-height: 160px;
  overflow: auto;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  background: ${({ theme }) => theme.colorFillAlter};
  font-family: ${({ theme }) => theme.fontFamilyCode || 'monospace'};
  font-size: 11.5px;
  white-space: pre-wrap;
`;

function isThemeDark(bgColor: string): boolean {
  const rgba = normalizeRgbaColor(bgColor, { r: 255, g: 255, b: 255, a: 1 });
  const lum = (0.299 * rgba.r + 0.587 * rgba.g + 0.114 * rgba.b) / 255;
  return lum < 0.45;
}

export default function ScriptVisualView(props: ScriptVisualTransformedProps) {
  const { width, height, language, sliceId, scriptCode, showCodePanel, data } =
    props;
  const theme = useTheme();
  const dark = isThemeDark(theme.colorBgContainer);

  const [result, setResult] = useState<ScriptExecuteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const execute = useCallback(async () => {
    if (!scriptCode.trim()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await SupersetClient.post({
        endpoint: '/api/v1/ai-studio/scripts/execute',
        jsonPayload: {
          language,
          slice_id: sliceId,
          code: scriptCode,
          data,
          width: Math.max(360, width - 24),
          height: Math.max(220, height - 90),
          dark,
        },
      });
      const payload = res.json as ScriptExecuteResponse;
      setResult(payload);
      if (!payload.ok && (payload.stderr || payload.message)) {
        setErrorMsg(String(payload.stderr || payload.message));
      }
    } catch (err: any) {
      setErrorMsg(
        String(
          err?.body?.message || err?.message || t('Script execution failed.'),
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [language, sliceId, scriptCode, data, width, height, dark]);

  useEffect(() => {
    execute();
  }, [execute]);

  return (
    <Shell
      $width={width}
      $height={height}
      data-test={language === 'r' ? 'r-visual' : 'python-visual'}
    >
      <TopBar>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Pill>
            {language === 'r'
              ? 'R 4.5 · ggplot2'
              : 'Python · Matplotlib / Seaborn'}
          </Pill>
          <span style={{ color: theme.colorTextSecondary }}>
            df ({data.length} {t('rows')})
            {result?.duration_ms !== undefined
              ? ` · ${result.duration_ms}ms`
              : ''}
          </span>
        </div>
        <Btn type="button" onClick={execute} disabled={loading}>
          {loading ? t('Running...') : t('Run Script')}
        </Btn>
      </TopBar>

      {errorMsg && (
        <output
          style={{
            fontSize: 11.5,
            color: theme.colorErrorText,
            background: theme.colorErrorBg,
            padding: '6px 8px',
            borderRadius: theme.borderRadiusSM,
            whiteSpace: 'pre-wrap',
          }}
        >
          {errorMsg}
        </output>
      )}

      <CanvasStage>
        {result?.image_data_url ? (
          <ScriptImage
            src={result.image_data_url}
            alt={
              language === 'r'
                ? t('R Script chart output')
                : t('Python chart output')
            }
          />
        ) : (
          <div
            style={{
              fontSize: 12.5,
              color: theme.colorTextSecondary,
              textAlign: 'center',
              padding: 12,
            }}
          >
            {loading
              ? t('Executing sandboxed %s script...', language.toUpperCase())
              : result?.stdout
                ? t('Script completed (text output below).')
                : t(
                    'Bind dataset columns/metrics and click Run Script to render.',
                  )}
          </div>
        )}
      </CanvasStage>

      {(showCodePanel || Boolean(result?.stdout)) && (
        <CodeDetails open={Boolean(!result?.image_data_url && result?.stdout)}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
            {t('Script & Console Output')}
          </summary>
          {result?.stdout && (
            <CodePre aria-label={t('Script console output')}>
              {result.stdout}
            </CodePre>
          )}
          <CodePre aria-label={t('Script source code')}>{scriptCode}</CodePre>
        </CodeDetails>
      )}
    </Shell>
  );
}
