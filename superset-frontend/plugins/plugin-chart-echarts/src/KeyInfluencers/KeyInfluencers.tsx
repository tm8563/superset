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
import { useEffect, useMemo, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import { DataRecord, SupersetClient } from '@superset-ui/core';
import { readFiniteNumber } from '../utils/categoricalChart';
import {
  InfluencerBreakdownItem,
  InfluencerDirection,
  InfluencerItem,
  KeyInfluencersApiResponse,
  KeyInfluencersTransformedProps,
} from './types';

export function computeLocalFallbackInfluencers(
  rows: DataRecord[],
  targetMetric: string,
  factorColumns: string[],
  direction: InfluencerDirection,
): KeyInfluencersApiResponse {
  const numericRows = rows
    .map(r => ({ row: r, y: readFiniteNumber(r[targetMetric]) }))
    .filter((item): item is { row: DataRecord; y: number } => item.y !== null);

  const n = numericRows.length;
  const overallMean =
    n > 0 ? numericRows.reduce((acc, item) => acc + item.y, 0) / n : 0;
  const variance =
    n > 1
      ? numericRows.reduce(
          (acc, item) => acc + (item.y - overallMean) ** 2,
          0,
        ) /
        (n - 1)
      : 0;
  const overallStd = Math.sqrt(variance);

  const influencers: InfluencerItem[] = [];
  const factor_breakdowns: Record<string, InfluencerBreakdownItem[]> = {};

  factorColumns.forEach(col => {
    const groups = new Map<string, number[]>();
    numericRows.forEach(({ row, y }) => {
      const val = String(row[col] ?? '(Missing)');
      if (!groups.has(val)) groups.set(val, []);
      groups.get(val)!.push(y);
    });

    const breakdowns: InfluencerBreakdownItem[] = [];
    groups.forEach((vals, value) => {
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const restCount = n - vals.length;
      const restMean =
        restCount > 0
          ? (overallMean * n - vals.reduce((a, b) => a + b, 0)) / restCount
          : overallMean;
      const delta = mean - restMean;
      const ratio = Math.abs(restMean) > 1e-9 ? mean / restMean : 1;
      breakdowns.push({
        value,
        mean,
        count: vals.length,
        share_pct: n > 0 ? Number(((vals.length / n) * 100).toFixed(1)) : 0,
        delta_vs_rest: delta,
        delta_vs_overall: mean - overallMean,
        p_value: null,
      });

      const favors = direction === 'increase' ? delta > 0 : delta < 0;
      if (favors) {
        const scale = overallStd > 1e-9 ? overallStd : 1;
        influencers.push({
          id: `${col}===${value}`,
          column: col,
          value,
          mean,
          rest_mean: restMean,
          delta,
          ratio: Number(ratio.toFixed(2)),
          standardized_beta: delta,
          impact_score: Math.abs(delta) / scale,
          p_value: null,
          significant: vals.length >= 2,
          count: vals.length,
          share_pct: n > 0 ? Number(((vals.length / n) * 100).toFixed(1)) : 0,
        });
      }
    });

    breakdowns.sort((a, b) =>
      direction === 'increase' ? b.mean - a.mean : a.mean - b.mean,
    );
    factor_breakdowns[col] = breakdowns;
  });

  influencers.sort((a, b) => b.impact_score - a.impact_score);
  return {
    target_metric: targetMetric,
    direction,
    sample_count: n,
    overall_mean: overallMean,
    overall_std: overallStd,
    r2_score: 0,
    influencers: influencers.slice(0, 15),
    segments: [],
    factor_breakdowns,
  };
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
  overflow: hidden;
`;

const HeaderBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  padding-bottom: 4px;
  flex-shrink: 0;
`;

const TabList = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const TabBtn = styled.button`
  position: relative;
  border: 0;
  background: transparent;
  padding: 6px 2px;
  font-size: 13px;
  font-weight: 600;
  color: ${({ theme }) => theme.colorTextSecondary};
  cursor: pointer;

  &[aria-selected='true'] {
    color: ${({ theme }) => theme.colorPrimary};
  }

  &[aria-selected='true']::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: -5px;
    border-block-end: 2px solid ${({ theme }) => theme.colorPrimary};
  }
`;

const ControlsGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
`;

const DirSelect = styled.select`
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgElevated};
  color: ${({ theme }) => theme.colorText};
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  padding: 3px 8px;
  font-size: 12px;
`;

const SplitPane = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(230px, 44%) 1fr;
  gap: 12px;
  overflow: hidden;

  @media (max-width: 580px) {
    grid-template-columns: 1fr;
    overflow: auto;
  }
`;

const ListPane = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: auto;
  padding-right: 4px;
  scrollbar-width: thin;
`;

const DriverRow = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  color: ${({ theme }) => theme.colorText};
  cursor: pointer;

  @media (forced-colors: active) {
    border: 2px solid ButtonText;
  }
`;

const ImpactCircle = styled.span<{ $positive: boolean }>`
  flex: 0 0 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: ${({ theme, $positive }) =>
    $positive ? theme.colorPrimary : theme.colorError};
  color: ${({ theme }) => theme.colorWhite};
`;

const ChartPane = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  background: ${({ theme }) => theme.colorBgContainer};
  overflow: auto;
  scrollbar-width: thin;
`;

const BarRow = styled.div`
  display: grid;
  grid-template-columns: minmax(90px, 34%) 1fr auto;
  align-items: center;
  gap: 8px;
  cursor: pointer;
`;

const BarBg = styled.div`
  position: relative;
  height: 16px;
  border-radius: 4px;
  background: ${({ theme }) => theme.colorFillAlter};
  overflow: hidden;
`;

const BarFg = styled.div<{ $pct: number; $highlight: boolean }>`
  height: 100%;
  width: ${({ $pct }) => Math.max(2, Math.min(100, $pct))}%;
  background: ${({ theme, $highlight }) =>
    $highlight ? theme.colorPrimary : theme.colorTextTertiary};
`;

export default function KeyInfluencers(props: KeyInfluencersTransformedProps) {
  const {
    width,
    height,
    data,
    metricLabel,
    factorColumns,
    initialDirection,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;
  const theme = useTheme();

  const [tab, setTab] = useState<'influencers' | 'segments'>('influencers');
  const [direction, setDirection] =
    useState<InfluencerDirection>(initialDirection);
  const [selectedId, setSelectedId] = useState<string>('');
  const [analysis, setAnalysis] = useState<KeyInfluencersApiResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setDirection(initialDirection);
  }, [initialDirection]);

  useEffect(() => {
    if (!data.length || !metricLabel || !factorColumns.length) {
      setAnalysis(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    SupersetClient.post({
      endpoint: '/api/v1/ai-studio/key-influencers',
      jsonPayload: {
        data,
        target_metric: metricLabel,
        factor_columns: factorColumns,
        direction,
      },
    })
      .then(res => {
        if (cancelled) return;
        const json = res.json as KeyInfluencersApiResponse;
        setAnalysis(json);
        setSelectedId(json.influencers?.[0]?.id ?? '');
      })
      .catch(() => {
        if (cancelled) return;
        const local = computeLocalFallbackInfluencers(
          data,
          metricLabel,
          factorColumns,
          direction,
        );
        setAnalysis(local);
        setSelectedId(local.influencers?.[0]?.id ?? '');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [data, metricLabel, factorColumns.join('|'), direction]);

  const activeInfluencer = useMemo(() => {
    if (!analysis?.influencers.length) return null;
    return (
      analysis.influencers.find(i => i.id === selectedId) ??
      analysis.influencers[0]
    );
  }, [analysis, selectedId]);

  const activeBreakdown = useMemo(() => {
    if (!analysis || !activeInfluencer) return [];
    return analysis.factor_breakdowns[activeInfluencer.column] ?? [];
  }, [analysis, activeInfluencer]);

  const maxBreakdownAbs = useMemo(
    () => Math.max(...activeBreakdown.map(b => Math.abs(b.mean)), 1e-9),
    [activeBreakdown],
  );

  if (!data.length || !metricLabel || !factorColumns.length) {
    return (
      <Shell $width={width} $height={height}>
        <div
          style={{
            margin: 'auto',
            fontSize: 13,
            color: theme.colorTextSecondary,
          }}
        >
          {t(
            'Select a Target Metric and Explain By Factors to run Key Influencers ML.',
          )}
        </div>
      </Shell>
    );
  }

  return (
    <Shell $width={width} $height={height} data-test="key-influencers">
      <HeaderBar>
        <TabList role="tablist" aria-label={t('Key Influencers views')}>
          <TabBtn
            type="button"
            role="tab"
            aria-selected={tab === 'influencers'}
            onClick={() => setTab('influencers')}
          >
            {t('Key influencers')}
          </TabBtn>
          <TabBtn
            type="button"
            role="tab"
            aria-selected={tab === 'segments'}
            onClick={() => setTab('segments')}
          >
            {t('Top segments')} ({analysis?.segments.length ?? 0})
          </TabBtn>
        </TabList>
        <ControlsGroup>
          <span>
            {t('What influences')} <strong>{metricLabel}</strong> {t('to')}
          </span>
          <DirSelect
            aria-label={t('Target direction')}
            value={direction}
            onChange={e =>
              setDirection(
                e.target.value === 'decrease' ? 'decrease' : 'increase',
              )
            }
          >
            <option value="increase">{t('Increase')}</option>
            <option value="decrease">{t('Decrease')}</option>
          </DirSelect>
          {analysis && (
            <span
              style={{
                color: theme.colorTextSecondary,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              R² {(analysis.r2_score * 100).toFixed(0)}% · n=
              {analysis.sample_count}
            </span>
          )}
        </ControlsGroup>
      </HeaderBar>

      {loading && !analysis && (
        <div
          style={{
            margin: 'auto',
            fontSize: 13,
            color: theme.colorTextSecondary,
          }}
        >
          {t('Training multivariable Ridge & decision-tree segment model...')}
        </div>
      )}

      {analysis && tab === 'influencers' && (
        <SplitPane>
          <ListPane>
            {analysis.influencers.length === 0 ? (
              <div style={{ fontSize: 12.5, color: theme.colorTextSecondary }}>
                {t('No statistically strong drivers found for this direction.')}
              </div>
            ) : (
              analysis.influencers.map(inf => (
                <DriverRow
                  key={inf.id}
                  type="button"
                  $active={activeInfluencer?.id === inf.id}
                  onClick={() => setSelectedId(inf.id)}
                >
                  <ImpactCircle $positive={inf.delta >= 0}>
                    {inf.ratio > 0
                      ? `${inf.ratio.toFixed(2)}×`
                      : (inf.delta >= 0 ? `+` : '') + formatter(inf.delta)}
                  </ImpactCircle>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {t('When')} {inf.column} {t('is')} “{inf.value}”
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: theme.colorTextSecondary,
                      }}
                    >
                      {t('Avg')} {formatter(inf.mean)} (
                      {inf.delta >= 0 ? '+' : ''}
                      {formatter(inf.delta)} {t('vs others')}) · n={inf.count}
                      {inf.significant ? ' · p<0.05' : ''}
                    </div>
                  </div>
                </DriverRow>
              ))
            )}
          </ListPane>

          <ChartPane>
            {activeInfluencer ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong style={{ fontSize: 13 }}>
                    {activeInfluencer.column} — {t('Average')} {metricLabel}
                  </strong>
                  <span
                    style={{ fontSize: 11.5, color: theme.colorTextSecondary }}
                  >
                    {t('Overall avg')}: {formatter(analysis.overall_mean)}
                  </span>
                </div>
                {activeBreakdown.map(item => {
                  const isActive = item.value === activeInfluencer.value;
                  const pct = (Math.abs(item.mean) / maxBreakdownAbs) * 100;
                  return (
                    <BarRow
                      key={item.value}
                      onClick={() => {
                        if (!emitCrossFilters) return;
                        setDataMask({
                          extraFormData: {
                            filters: [
                              {
                                col: activeInfluencer.column,
                                op: '==',
                                val: item.value,
                              },
                            ],
                          },
                          filterState: {
                            value: [item.value],
                            selectedValues: [item.value],
                          },
                        });
                      }}
                    >
                      <span
                        title={item.value}
                        style={{
                          fontSize: 12,
                          fontWeight: isActive ? 700 : 400,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.value}
                      </span>
                      <BarBg>
                        <BarFg $pct={pct} $highlight={isActive} />
                      </BarBg>
                      <span
                        style={{
                          fontSize: 12,
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: isActive ? 700 : 500,
                        }}
                      >
                        {formatter(item.mean)} ({item.count})
                      </span>
                    </BarRow>
                  );
                })}
              </>
            ) : (
              <div
                style={{
                  margin: 'auto',
                  fontSize: 12.5,
                  color: theme.colorTextSecondary,
                }}
              >
                {t(
                  'Switch between Increase and Decrease or add more factor columns.',
                )}
              </div>
            )}
          </ChartPane>
        </SplitPane>
      )}

      {analysis && tab === 'segments' && (
        <ListPane>
          {analysis.segments.length === 0 ? (
            <div style={{ fontSize: 12.5, color: theme.colorTextSecondary }}>
              {t(
                'Not enough multi-factor rows (n >= 12) to extract distinct decision-tree segments.',
              )}
            </div>
          ) : (
            analysis.segments.map(seg => (
              <DriverRow key={seg.id} type="button" $active={false}>
                <ImpactCircle $positive={direction === 'increase'}>
                  #{seg.rank}
                </ImpactCircle>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {formatter(seg.mean)} {t('avg')} ({seg.ratio.toFixed(2)}×{' '}
                    {t('overall')}) · {seg.share_pct}% {t('of data')}
                  </div>
                  <div
                    style={{ fontSize: 12, color: theme.colorTextSecondary }}
                  >
                    {seg.rules.join(' AND ')} (n={seg.count})
                  </div>
                </div>
              </DriverRow>
            ))
          )}
        </ListPane>
      )}
    </Shell>
  );
}
