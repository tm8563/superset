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
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import { CategoricalColorNamespace, SupersetClient } from '@superset-ui/core';
import Echart from '../components/Echart';
import { Refs } from '../types';
import { readFiniteNumber } from '../utils/categoricalChart';
import { QaApiResponse, QaVisualTransformedProps, QaVizType } from './types';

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
  overflow: hidden;
`;

const SearchForm = styled.form`
  display: flex;
  gap: 8px;
  align-items: center;
  flex-shrink: 0;
`;

const QuestionInput = styled.input`
  flex: 1 1 auto;
  min-width: 0;
  padding: 7px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgElevated};
  color: ${({ theme }) => theme.colorText};
  font-size: 13px;

  &:focus {
    outline: 2px solid ${({ theme }) => theme.colorPrimary};
    outline-offset: -1px;
  }
`;

const PrimaryBtn = styled.button`
  flex-shrink: 0;
  padding: 7px 14px;
  border: 0;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorPrimary};
  color: ${({ theme }) => theme.colorWhite};
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
`;

const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  flex-shrink: 0;
`;

const StarterChip = styled.button`
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  background: ${({ theme }) => theme.colorFillAlter};
  color: ${({ theme }) => theme.colorText};
  font-size: 11.5px;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colorPrimary};
    color: ${({ theme }) => theme.colorPrimary};
  }
`;

const ModeBtn = styled.button<{ $active: boolean }>`
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  color: ${({ theme, $active }) =>
    $active ? theme.colorPrimary : theme.colorTextSecondary};
  font-size: 11.5px;
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  cursor: pointer;
`;

const StageBox = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgContainer};
  overflow: auto;
  display: flex;
  flex-direction: column;
  scrollbar-width: thin;
`;

const KpiBox = styled.div`
  margin: auto;
  text-align: center;
  padding: 16px;
`;

const KpiNum = styled.div`
  font-size: 36px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colorText};
`;

const SimpleTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;

  th,
  td {
    padding: 6px 10px;
    border-bottom: 1px solid ${({ theme }) => theme.colorBorderSecondary};
    text-align: left;
  }

  th {
    position: sticky;
    top: 0;
    background: ${({ theme }) => theme.colorFillAlter};
    font-weight: 600;
  }
`;

export default function QaVisual(props: QaVisualTransformedProps) {
  const {
    width,
    height,
    datasourceId,
    datasourceType,
    defaultQuestion,
    useAiPlanner,
    colorScheme,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const theme = useTheme();
  const refs = useRef<Refs>({});
  const stageRef = useRef<HTMLDivElement>(null);

  const [question, setQuestion] = useState(defaultQuestion);
  const [starters, setStarters] = useState<string[]>([]);
  const [result, setResult] = useState<QaApiResponse | null>(null);
  const [vizType, setVizType] = useState<QaVizType>('bar');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const runQuestion = useCallback(
    async (qText: string) => {
      if (!datasourceId) return;
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await SupersetClient.post({
          endpoint: '/api/v1/ai-studio/qa/query',
          jsonPayload: {
            datasource_id: datasourceId,
            datasource_type: datasourceType,
            question: qText,
            use_ai: useAiPlanner,
          },
        });
        const payload = res.json as QaApiResponse;
        if (payload.starters?.length) {
          setStarters(payload.starters);
        }
        if (qText.trim()) {
          setResult(payload);
          setVizType(payload.viz_hint ?? 'bar');
        }
      } catch (err: any) {
        const msg =
          err?.body?.message ||
          err?.message ||
          t('Unable to evaluate question.');
        setErrorMsg(String(msg));
      } finally {
        setLoading(false);
      }
    },
    [datasourceId, datasourceType, useAiPlanner],
  );

  useEffect(() => {
    setQuestion(defaultQuestion);
    if (datasourceId) {
      runQuestion(defaultQuestion || '');
    }
  }, [datasourceId, datasourceType, defaultQuestion, runQuestion]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runQuestion(question);
  };

  const chartMeta = useMemo(() => {
    if (!result || !result.data.length) return null;
    const metricKey = result.interpreted?.metric || 'value';
    const gbCols = result.interpreted?.groupby ?? [];
    const dimKey = gbCols[0];
    const colorScale = CategoricalColorNamespace.getScale(colorScheme);

    const categories = result.data.map(row =>
      gbCols.length > 0
        ? gbCols.map(c => String(row[c] ?? '(Blank)')).join(' / ')
        : metricKey,
    );
    const rowFilterPayloads = result.data.map(row =>
      gbCols.map(c => ({ col: c, op: '==' as const, val: row[c] })),
    );
    const values = result.data.map(
      row => readFiniteNumber(row[metricKey]) ?? 0,
    );

    const chartH = Math.max(180, height - 130);
    const chartW = Math.max(220, width - 24);

    if (vizType === 'pie') {
      return {
        dimKey,
        gbCols,
        rowFilterPayloads,
        metricKey,
        categories,
        values,
        chartW,
        chartH,
        option: {
          tooltip: { trigger: 'item' },
          series: [
            {
              type: 'pie',
              radius: ['36%', '72%'],
              data: categories.map((name, idx) => ({
                name,
                value: values[idx],
                itemStyle: { color: colorScale(name) },
              })),
            },
          ],
        },
      };
    }

    return {
      dimKey,
      gbCols,
      rowFilterPayloads,
      metricKey,
      categories,
      values,
      chartW,
      chartH,
      option: {
        grid: { top: 24, right: 20, bottom: 36, left: 20, containLabel: true },
        tooltip: { trigger: 'axis' },
        xAxis: {
          type: 'category',
          data: categories,
          axisLabel: { rotate: categories.length > 6 ? 25 : 0 },
        },
        yAxis: {
          type: 'value',
          axisLabel: { formatter: (v: number) => formatter(Number(v)) },
        },
        series: [
          {
            name: metricKey,
            type: vizType === 'line' ? 'line' : 'bar',
            smooth: vizType === 'line',
            data: values.map((val, idx) => ({
              value: val,
              itemStyle: { color: colorScale(categories[idx]) },
            })),
          },
        ],
      },
    };
  }, [result, vizType, colorScheme, formatter, width, height]);

  const handleChartClick = useCallback(
    (params: { name?: string; dataIndex?: number }) => {
      const idx =
        typeof params.dataIndex === 'number'
          ? params.dataIndex
          : (chartMeta?.categories.indexOf(params.name ?? '') ?? -1);
      const clauses = idx >= 0 ? (chartMeta?.rowFilterPayloads[idx] ?? []) : [];
      const val = params.name;
      if (!emitCrossFilters || !clauses.length || !val) return;
      setDataMask({
        extraFormData: { filters: clauses },
        filterState: { value: [val], selectedValues: [val] },
      });
    },
    [chartMeta, emitCrossFilters, setDataMask],
  );

  return (
    <Shell $width={width} $height={height} data-test="qa-visual">
      <search>
        <SearchForm onSubmit={handleSubmit}>
          <QuestionInput
            aria-label={t('Ask a question about your data')}
            placeholder={t(
              'Ask a question in English, Thai, or Japanese (e.g. "Top 10 by hours")...',
            )}
            value={question}
            onChange={e => setQuestion(e.target.value)}
          />
          <PrimaryBtn type="submit" disabled={loading || !question.trim()}>
            {loading ? t('Thinking...') : t('Ask')}
          </PrimaryBtn>
        </SearchForm>
      </search>

      {starters.length > 0 && (
        <ChipRow>
          {starters.map(s => (
            <StarterChip
              key={s}
              type="button"
              onClick={() => {
                setQuestion(s);
                runQuestion(s);
              }}
            >
              {s}
            </StarterChip>
          ))}
        </ChipRow>
      )}

      {result && (
        <ChipRow style={{ justifyContent: 'space-between' }}>
          <output style={{ fontSize: 11.5, color: theme.colorTextSecondary }}>
            {t('Metric')}: <strong>{result.interpreted?.metric}</strong>
            {result.interpreted?.groupby?.length
              ? ` · ${t('By')}: ${result.interpreted.groupby.join(', ')}`
              : ''}
            {result.planner ? ` · ${result.planner}` : ''}
          </output>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['bar', 'line', 'pie', 'kpi', 'table'] as QaVizType[]).map(m => (
              <ModeBtn
                key={m}
                type="button"
                $active={vizType === m}
                onClick={() => setVizType(m)}
              >
                {m.toUpperCase()}
              </ModeBtn>
            ))}
          </div>
        </ChipRow>
      )}

      {errorMsg && (
        <output style={{ fontSize: 12, color: theme.colorErrorText }}>
          {errorMsg}
        </output>
      )}

      <StageBox ref={stageRef}>
        {!result ? (
          <div
            style={{
              margin: 'auto',
              padding: 16,
              textAlign: 'center',
              fontSize: 12.5,
              color: theme.colorTextSecondary,
            }}
          >
            {datasourceId
              ? t(
                  'Ask any natural-language question above or click a suggestion to generate an instant RBAC/RLS-checked chart.',
                )
              : t('Select a dataset to start asking questions.')}
          </div>
        ) : !result.data.length ? (
          <div
            style={{
              margin: 'auto',
              padding: 16,
              fontSize: 12.5,
              color: theme.colorTextSecondary,
            }}
          >
            {t('No matching rows returned for this question.')}
          </div>
        ) : vizType === 'kpi' && chartMeta ? (
          <KpiBox>
            <KpiNum>
              {formatter(chartMeta.values.reduce((acc, v) => acc + v, 0))}
            </KpiNum>
            <div style={{ fontSize: 12.5, color: theme.colorTextSecondary }}>
              {chartMeta.metricKey}
            </div>
          </KpiBox>
        ) : vizType === 'table' ? (
          <SimpleTable>
            <thead>
              <tr>
                {Object.keys(result.data[0]).map(col => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.data.map((row, rIdx) => (
                <tr key={rIdx}>
                  {Object.keys(result.data[0]).map(col => {
                    const num = readFiniteNumber(row[col]);
                    return (
                      <td key={col}>
                        {num !== null ? formatter(num) : String(row[col] ?? '')}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </SimpleTable>
        ) : chartMeta ? (
          <Echart
            width={chartMeta.chartW}
            height={chartMeta.chartH}
            echartOptions={chartMeta.option as any}
            refs={refs.current}
            eventHandlers={{ click: handleChartClick }}
          />
        ) : null}
      </StageBox>
    </Shell>
  );
}
