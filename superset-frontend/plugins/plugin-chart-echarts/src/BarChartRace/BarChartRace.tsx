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
import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import {
  addAlpha,
  BinaryQueryObjectFilterClause,
  VizType,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import Echart, { isReportScreenshotMode } from '../components/Echart';
import { EventHandlers } from '../types';
import { BarChartRaceTransformedProps } from './types';

type EChartsOption = ComposeOption<BarSeriesOption>;

const Outer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  padding: 6px 8px;
  box-sizing: border-box;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const ControlsBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 8px;
  flex-shrink: 0;
  border-bottom: 1px solid ${({ theme }) => theme.colorBorderSecondary};
`;

const CtrlBtn = styled.button<{ $primary?: boolean }>`
  height: 26px;
  min-width: 28px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid
    ${({ theme, $primary }) =>
      $primary ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $primary }) =>
    $primary ? theme.colorPrimary : theme.colorBgElevated};
  color: ${({ theme, $primary }) => ($primary ? '#fff' : theme.colorText)};
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    opacity: 0.9;
  }
  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const SpeedBtn = styled.button<{ $active: boolean }>`
  height: 24px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colorPrimary : theme.colorTextSecondary};
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
`;

const Scrubber = styled.input`
  flex: 1;
  min-width: 60px;
  accent-color: ${({ theme }) => theme.colorPrimary};
  cursor: pointer;
`;

const FrameLabel = styled.span`
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: ${({ theme }) => theme.colorText};
`;

const EmptyBox = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const SPEEDS = [0.5, 1, 2, 4];

export default function BarChartRace(props: BarChartRaceTransformedProps) {
  const theme = useTheme();
  const {
    width,
    height,
    refs,
    metricLabel,
    groupbyColumns,
    entities,
    frames,
    topN,
    stepDurationMs,
    autoPlay,
    loopPlayback,
    showValues,
    showPeriodWatermark,
    selectedKeys,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const isScreenshot = isReportScreenshotMode();
  const maxFrameIdx = Math.max(0, frames.length - 1);

  const [frameIdx, setFrameIdx] = useState<number>(() =>
    isScreenshot ? maxFrameIdx : 0,
  );
  const [playing, setPlaying] = useState<boolean>(
    () => Boolean(autoPlay) && frames.length > 1 && !isScreenshot,
  );
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    setFrameIdx(prev => Math.min(prev, Math.max(0, frames.length - 1)));
  }, [frames.length]);

  const effectiveMs = Math.max(180, Math.round(stepDurationMs / speed));

  useEffect(() => {
    if (!playing || frames.length <= 1) return undefined;
    const timer = window.setInterval(() => {
      setFrameIdx(prev => {
        if (prev + 1 < frames.length) {
          return prev + 1;
        }
        if (loopPlayback) {
          return 0;
        }
        setPlaying(false);
        return prev;
      });
    }, effectiveMs);
    return () => window.clearInterval(timer);
  }, [playing, frames.length, loopPlayback, effectiveMs]);

  const entityByKey = useMemo(
    () => new Map(entities.map(e => [e.key, e])),
    [entities],
  );
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const eventHandlers = useMemo<EventHandlers>(
    () => ({
      click: (params: CallbackDataParams) => {
        if (!emitCrossFilters || !groupbyColumns.length) return;
        const entityKey = (params?.data as { entityKey?: string } | undefined)
          ?.entityKey;
        const meta = entityKey ? entityByKey.get(entityKey) : undefined;
        if (!meta) return;
        if (selectedSet.has(meta.key)) {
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
            val: meta.filters[col],
          }),
        );
        setDataMask({
          extraFormData: { filters: clauses },
          filterState: {
            value: [meta.label],
            selectedValues: [meta.key],
          },
        });
      },
    }),
    [emitCrossFilters, entityByKey, groupbyColumns, selectedSet, setDataMask],
  );

  const handleTogglePlay = useCallback(() => {
    if (frames.length <= 1) return;
    if (!playing && frameIdx >= frames.length - 1) {
      setFrameIdx(0);
    }
    setPlaying(p => !p);
  }, [frameIdx, frames.length, playing]);

  const currentFrame = frames[frameIdx];

  const echartOptions = useMemo<EChartsOption>(() => {
    if (!currentFrame || !entities.length) {
      return {};
    }
    const hasSelection = selectedSet.size > 0;
    const visibleMaxIdx = Math.max(0, Math.min(topN, entities.length) - 1);

    return {
      legend: { show: false },
      grid: {
        containLabel: true,
        left: 14,
        right: showValues ? 86 : 24,
        top: 12,
        bottom: 34,
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        appendToBody: true,
        formatter: (params: any) => {
          const item = Array.isArray(params) ? params[0] : params;
          if (!item) return '';
          return `<div><strong>${item.name}</strong><br/>${currentFrame.xLabel}: <b>${formatter(Number(item.value) || 0)}</b></div>`;
        },
      },
      xAxis: {
        type: 'value',
        max: 'dataMax',
        splitLine: { lineStyle: { type: 'dashed' } },
        axisLabel: { formatter: (v: number) => formatter(v) },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        max: visibleMaxIdx,
        data: entities.map(e => e.label),
        animationDuration: 300,
        animationDurationUpdate: 300,
        axisLabel: {
          width: 145,
          overflow: 'truncate',
        },
      },
      series: [
        {
          realtimeSort: true,
          type: 'bar',
          name: metricLabel || t('Value'),
          barMaxWidth: 32,
          data: entities.map((e, idx) => ({
            entityKey: e.key,
            name: e.label,
            value: currentFrame.values[idx] ?? 0,
            itemStyle: {
              color: e.color,
              borderRadius: [0, 5, 5, 0],
              opacity: hasSelection && !selectedSet.has(e.key) ? 0.32 : 0.92,
            },
          })),
          label: {
            show: showValues,
            position: 'right',
            valueAnimation: true,
            color: theme.colorText,
            fontSize: 11.5,
            fontWeight: 600,
            formatter: (p: any) => formatter(Number(p.value) || 0),
          },
          animationDuration: 0,
          animationDurationUpdate: playing ? effectiveMs : 220,
          animationEasing: 'linear',
          animationEasingUpdate: 'linear',
        },
      ],
      graphic: showPeriodWatermark
        ? [
            {
              type: 'text',
              right: 22,
              bottom: 54,
              z: 1,
              silent: true,
              style: {
                text: currentFrame.xLabel,
                font: '800 32px system-ui, sans-serif',
                fill: addAlpha(theme.colorText, 0.14),
              },
            },
          ]
        : [],
    };
  }, [
    currentFrame,
    effectiveMs,
    entities,
    formatter,
    metricLabel,
    playing,
    selectedSet,
    showPeriodWatermark,
    showValues,
    theme.colorText,
    topN,
  ]);

  if (!frames.length || !entities.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>
          {t(
            'Select an ordered X-axis frame column, Category dimension, and Metric',
          )}
        </EmptyBox>
      </Outer>
    );
  }

  const chartH = Math.max(120, height - 52);

  return (
    <Outer $width={width} $height={height}>
      <ControlsBar>
        <CtrlBtn
          type="button"
          $primary
          onClick={handleTogglePlay}
          disabled={frames.length <= 1}
          aria-label={playing ? t('Pause race') : t('Play race')}
        >
          {playing ? t('Pause') : t('Play')}
        </CtrlBtn>
        <CtrlBtn
          type="button"
          onClick={() => {
            setPlaying(false);
            setFrameIdx(0);
          }}
          disabled={frames.length <= 1}
          title={t('Restart from frame 1')}
        >
          ↺
        </CtrlBtn>
        <Scrubber
          type="range"
          min={0}
          max={maxFrameIdx}
          value={frameIdx}
          disabled={frames.length <= 1}
          aria-label={t('Race frame scrubber')}
          onChange={e => {
            setPlaying(false);
            setFrameIdx(Number(e.target.value));
          }}
        />
        <FrameLabel data-test="bar-race-frame-label">
          {currentFrame?.xLabel ?? ''} ({frameIdx + 1}/{frames.length})
        </FrameLabel>
        {SPEEDS.map(sp => (
          <SpeedBtn
            key={sp}
            type="button"
            $active={speed === sp}
            onClick={() => setSpeed(sp)}
          >
            {sp}×
          </SpeedBtn>
        ))}
      </ControlsBar>

      <Echart
        width={Math.max(120, width - 16)}
        height={chartH}
        echartOptions={echartOptions}
        eventHandlers={eventHandlers}
        refs={refs}
        vizType={'bar_chart_race' as VizType}
      />
    </Outer>
  );
}
