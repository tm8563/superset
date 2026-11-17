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
import {
  addAlpha,
  BinaryQueryObjectFilterClause,
  VizType,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption, LineSeriesOption } from 'echarts/charts';
import Echart from '../components/Echart';
import {
  SmallMultiplesFacetPanel,
  SmallMultiplesTransformedProps,
} from './types';

type MiniEChartsOption = ComposeOption<BarSeriesOption | LineSeriesOption>;

const Outer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  padding: 6px 8px;
  box-sizing: border-box;
  overflow: hidden;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const TopToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 4px 8px;
  flex-shrink: 0;
`;

const MetaNote = styled.span`
  font-size: 11.5px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const ToggleBtn = styled.button<{ $active: boolean }>`
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  color: ${({ theme, $active }) =>
    $active ? theme.colorPrimary : theme.colorText};
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
`;

const ScrollArea = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
  scrollbar-width: thin;
`;

const Grid = styled.div<{ $cols: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols}, minmax(0, 1fr));
  gap: 10px;
`;

const PanelCard = styled.div<{
  $selected: boolean;
  $dimmed: boolean;
  $clickable: boolean;
}>`
  display: flex;
  flex-direction: column;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid
    ${({ theme, $selected }) =>
      $selected ? theme.colorPrimary : theme.colorBorderSecondary};
  opacity: ${({ $dimmed }) => ($dimmed ? 0.42 : 1)};
  overflow: hidden;
  transition:
    border-color 140ms ease,
    opacity 140ms ease;

  &:hover {
    border-color: ${({ theme, $clickable }) =>
      $clickable ? theme.colorPrimaryBorderHover : theme.colorBorderSecondary};
  }
`;

const PanelHeader = styled.div<{ $clickable: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px 10px 4px;
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
`;

const FacetTitle = styled.span`
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colorText};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

const FacetStat = styled.span`
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colorTextSecondary};
  white-space: nowrap;
`;

const EmptyBox = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

export default function SmallMultiples(props: SmallMultiplesTransformedProps) {
  const theme = useTheme();
  const {
    width,
    height,
    groupbyColumns,
    xLabels,
    facets,
    globalMinY,
    globalMaxY,
    subChartType,
    columnsCount,
    panelHeightPx,
    sharedYScale,
    showPanelSummary,
    hasMultiSeries,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const [useSharedY, setUseSharedY] = useState<boolean>(sharedYScale);
  useEffect(() => {
    setUseSharedY(sharedYScale);
  }, [sharedYScale]);

  const canCrossFilter = Boolean(emitCrossFilters && groupbyColumns.length > 0);
  const anySelected = facets.some(f => f.selected);

  const handleFacetClick = useCallback(
    (facet: SmallMultiplesFacetPanel) => {
      if (!canCrossFilter) return;
      if (facet.selected) {
        setDataMask({
          extraFormData: {},
          filterState: { value: undefined, selectedValues: [] },
        });
        return;
      }
      const clauses: BinaryQueryObjectFilterClause[] = groupbyColumns.map(
        col => ({
          col,
          op: '==',
          val: facet.filters[col],
        }),
      );
      setDataMask({
        extraFormData: { filters: clauses },
        filterState: {
          value: [facet.label],
          selectedValues: [facet.key],
        },
      });
    },
    [canCrossFilter, groupbyColumns, setDataMask],
  );

  if (!facets.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>
          {t(
            'Select a Facet Dimension, X-Axis, and Metric to display Small Multiples',
          )}
        </EmptyBox>
      </Outer>
    );
  }

  const effectiveCols =
    width < 460 ? 1 : width < 760 ? Math.min(columnsCount, 2) : columnsCount;
  const innerW = Math.max(180, width - 24);
  const panelW = Math.max(
    140,
    Math.floor((innerW - 10 * (effectiveCols - 1)) / effectiveCols) - 2,
  );
  const chartH = Math.max(96, panelHeightPx - 34);
  const niceMaxY =
    globalMaxY > 0
      ? (() => {
          const step =
            10 ** Math.floor(Math.log10(Math.max(1, globalMaxY))) * 0.5;
          return Math.ceil(globalMaxY / step) * step;
        })()
      : globalMaxY;

  return (
    <Outer $width={width} $height={height}>
      <TopToolbar>
        <MetaNote>
          {t('%s panels', facets.length)} ·{' '}
          {useSharedY ? t('Synchronized Y-Scale') : t('Independent Y-Scale')}
        </MetaNote>
        <ToggleBtn
          type="button"
          $active={useSharedY}
          onClick={() => setUseSharedY(v => !v)}
        >
          {useSharedY ? t('Shared Y-Axis') : t('Free Y-Axis')}
        </ToggleBtn>
      </TopToolbar>

      <ScrollArea>
        <Grid $cols={effectiveCols} data-test="small-multiples-grid">
          {facets.map(facet => {
            const options: MiniEChartsOption = {
              animation: false,
              grid: {
                containLabel: true,
                top: hasMultiSeries ? 24 : 10,
                bottom: 6,
                left: 8,
                right: 20,
              },
              legend: hasMultiSeries
                ? {
                    show: true,
                    top: 0,
                    type: 'scroll',
                    itemWidth: 10,
                    itemHeight: 8,
                    textStyle: {
                      fontSize: 10,
                      color: theme.colorTextSecondary,
                    },
                  }
                : { show: false },
              tooltip: {
                trigger: 'axis',
                appendToBody: true,
                formatter: (params: any) => {
                  const arr = Array.isArray(params) ? params : [params];
                  const first = arr[0];
                  if (!first) return '';
                  const lines = arr.map(
                    p =>
                      `<div>${p.marker || ''} ${p.seriesName}: <b>${p.value !== null && p.value !== undefined ? formatter(Number(p.value)) : '–'}</b></div>`,
                  );
                  return `<div style="font-size:12px"><b>${facet.label}</b> · ${first.axisValue}<br/>${lines.join('')}</div>`;
                },
              },
              xAxis: {
                type: 'category',
                data: xLabels,
                boundaryGap: subChartType === 'bar',
                axisTick: { show: false },
                axisLine: { lineStyle: { color: theme.colorBorder } },
                axisLabel: {
                  fontSize: 10,
                  color: theme.colorTextSecondary,
                  hideOverlap: true,
                },
              },
              yAxis: {
                type: 'value',
                min: useSharedY ? globalMinY : undefined,
                max: useSharedY ? niceMaxY : undefined,
                splitNumber: 3,
                splitLine: {
                  lineStyle: {
                    type: 'dashed',
                    color: addAlpha(theme.colorBorder, 0.55),
                  },
                },
                axisLabel: {
                  fontSize: 10,
                  color: theme.colorTextSecondary,
                  formatter: (v: number) => formatter(v),
                },
              },
              series: facet.series.map(s => {
                if (subChartType === 'bar') {
                  return {
                    type: 'bar' as const,
                    name: s.name,
                    data: s.values,
                    itemStyle: {
                      color: s.color,
                      borderRadius: [3, 3, 0, 0],
                    },
                  };
                }
                return {
                  type: 'line' as const,
                  name: s.name,
                  smooth:
                    subChartType === 'smooth_line' || subChartType === 'area',
                  showSymbol: xLabels.length <= 12,
                  symbolSize: 4,
                  data: s.values,
                  lineStyle: { width: 2, color: s.color },
                  itemStyle: { color: s.color },
                  areaStyle:
                    subChartType === 'area'
                      ? { color: addAlpha(s.color, 0.24) }
                      : undefined,
                };
              }),
            };

            return (
              <PanelCard
                key={facet.key}
                data-test="small-multiples-panel"
                $selected={facet.selected}
                $dimmed={anySelected && !facet.selected}
                $clickable={canCrossFilter}
              >
                <PanelHeader
                  $clickable={canCrossFilter}
                  onClick={() => handleFacetClick(facet)}
                >
                  <FacetTitle title={facet.label}>{facet.label}</FacetTitle>
                  {showPanelSummary && (
                    <FacetStat>{formatter(facet.total)}</FacetStat>
                  )}
                </PanelHeader>
                <Echart
                  width={panelW}
                  height={chartH}
                  echartOptions={options}
                  refs={{}}
                  vizType={'small_multiples' as VizType}
                />
              </PanelCard>
            );
          })}
        </Grid>
      </ScrollArea>
    </Outer>
  );
}
