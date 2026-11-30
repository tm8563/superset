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
import { t } from '@apache-superset/core/translation';
import {
  CategoricalColorNamespace,
  DataRecord,
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
  getTimeFormatter,
  getValueFormatter,
  QueryFormMetric,
  tooltipHtml,
} from '@superset-ui/core';
import type { EChartsCoreOption } from 'echarts/core';
import {
  DEFAULT_FORM_DATA,
  EchartsPackedBubblesChartProps,
  EchartsPackedBubblesFormData,
  PackedBubblesChartTransformedProps,
} from './types';
import { packCircles, readableTextColor } from './layout';
import {
  extractGroupbyLabel,
  formatSeriesName,
  getColtypesMapping,
} from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import { OpacityEnum } from '../constants';
import { Refs } from '../types';

/** Space kept free around the cluster, in pixels. */
const MARGIN = 8;
/** A bubble smaller than this holds no label. */
const MIN_LABEL_RADIUS = 16;

interface BubbleDatum {
  name: string;
  /** x, y, radius (pixels) and the metric value. */
  value: [number, number, number, number];
  fill: string;
  opacity: number;
}

export default function transformProps(
  chartProps: EchartsPackedBubblesChartProps,
): PackedBubblesChartTransformedProps {
  const {
    formData,
    height,
    hooks,
    filterState = {},
    queriesData = [],
    width,
    theme,
    emitCrossFilters,
    datasource,
  } = chartProps;
  const primaryQuery = queriesData[0] ?? {};
  const data: DataRecord[] = primaryQuery.data || [];
  const detectedCurrency = primaryQuery.detected_currency;
  const coltypeMapping = getColtypesMapping(primaryQuery);
  const {
    colorScheme,
    colorByFirstDimension,
    dateFormat,
    groupby = [],
    labelType,
    metric: rawMetric,
    metrics,
    numberFormat,
    currencyFormat,
    showLabels,
    inContextMenu,
    sliceId,
  }: EchartsPackedBubblesFormData & {
    dateFormat?: string;
    metrics?: QueryFormMetric[];
  } = { ...DEFAULT_FORM_DATA, ...formData };
  const metric: QueryFormMetric = rawMetric ?? ensureIsArray(metrics)[0] ?? '';
  const {
    currencyFormats = {},
    columnFormats = {},
    currencyCodeColumn,
    verboseMap = {},
  } = datasource ?? {};
  const refs: Refs = {};
  const metricLabel = getMetricLabel(metric);
  // the name people see for the metric (the dataset's verbose name, if any)
  const metricName = verboseMap[metricLabel] ?? metricLabel;
  const groupbyLabels = ensureIsArray(groupby).map(getColumnLabel);
  const timeFormatter = getTimeFormatter(dateFormat);
  const { setDataMask = () => {}, onContextMenu } = hooks;

  const labelMap: Record<string, string[]> = {};
  const rows = data.map(datum => {
    const name = groupbyLabels.length
      ? extractGroupbyLabel({
          datum,
          groupby: groupbyLabels,
          coltypeMapping,
          timeFormatter,
        })
      : metricName || t('All');
    labelMap[name] = groupbyLabels.map(col => datum[col] as string);
    const raw = datum[metricLabel];
    const group =
      colorByFirstDimension && groupbyLabels.length > 1
        ? formatSeriesName(datum[groupbyLabels[0]], {
            timeFormatter,
            ...(coltypeMapping[groupbyLabels[0]] && {
              coltype: coltypeMapping[groupbyLabels[0]],
            }),
          })
        : name;
    return {
      name,
      // colour key: the first dimension when several are grouped
      group,
      value:
        raw === null || raw === undefined || raw === ''
          ? NaN
          : typeof raw === 'number'
            ? raw
            : Number(raw),
    };
  });

  const colorFn = CategoricalColorNamespace.getScale(colorScheme as string);
  const numberFormatter = getValueFormatter(
    metric,
    currencyFormats,
    columnFormats,
    numberFormat,
    currencyFormat,
    undefined,
    data,
    currencyCodeColumn,
    detectedCurrency,
  );

  const circles = packCircles(
    rows.map(row => row.value),
    Math.max(0, width - 2 * MARGIN),
    Math.max(0, height - 2 * MARGIN),
  );
  const selected: string[] = filterState.selectedValues || [];
  // One lookup per colour key: an unsaved chart has no slice id, and the scale
  // then hands a repeated key the next free colour instead of the same one.
  const groupColors = new Map<string, string>();
  const colorOf = (group: string) => {
    if (!groupColors.has(group)) {
      groupColors.set(group, colorFn(group, sliceId));
    }
    return groupColors.get(group) as string;
  };
  const bubbles: BubbleDatum[] = circles.map(circle => {
    const row = rows[circle.index];
    return {
      name: row.name,
      value: [circle.x + MARGIN, circle.y + MARGIN, circle.r, row.value],
      fill: colorOf(row.group),
      opacity:
        selected.length > 0 && !selected.includes(row.name)
          ? OpacityEnum.SemiTransparent
          : OpacityEnum.NonTransparent,
    };
  });
  const total = bubbles.reduce((sum, bubble) => sum + bubble.value[3], 0);

  const selectedValues = selected.reduce(
    (acc: Record<string, string>, selectedValue: string) => {
      const index = bubbles.findIndex(({ name }) => name === selectedValue);
      return index >= 0 ? { ...acc, [index]: selectedValue } : acc;
    },
    {},
  );

  const labelText = (bubble: BubbleDatum) => {
    const formatted = numberFormatter(bubble.value[3]);
    if (labelType === 'value') {
      return formatted;
    }
    return labelType === 'key' ? bubble.name : `${bubble.name}\n${formatted}`;
  };

  const echartOptions: EChartsCoreOption = {
    tooltip: {
      ...getDefaultTooltip(refs),
      show: !inContextMenu,
      trigger: 'item',
      formatter: (params: { name?: string; data?: BubbleDatum }) => {
        const value = params?.data?.value?.[3];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          return '';
        }
        const share = total > 0 ? `${((value / total) * 100).toFixed(1)}%` : '';
        return tooltipHtml(
          [[metricName, numberFormatter(value), share]],
          params.name || '',
        );
      },
    },
    ...(data.length > 0 &&
      bubbles.length === 0 && {
        graphic: [
          {
            type: 'text',
            left: 'center',
            top: 'middle',
            silent: true,
            style: {
              text: t('No positive values to display'),
              fill: theme.colorTextSecondary,
              fontSize: 13,
            },
          },
        ],
      }),
    series: [
      {
        type: 'custom',
        coordinateSystem: 'none',
        animation: false,
        data: bubbles,
        renderItem: (params: { dataIndex: number }) => {
          const bubble = bubbles[params.dataIndex];
          const [x, y, r] = bubble.value;
          const children: object[] = [
            {
              type: 'circle',
              shape: { cx: x, cy: y, r },
              style: { fill: bubble.fill, opacity: bubble.opacity },
              emphasis: {
                style: {
                  stroke: theme.colorText,
                  lineWidth: 2,
                },
              },
            },
          ];
          if (showLabels && r >= MIN_LABEL_RADIUS) {
            const fontSize = Math.max(10, Math.min(16, Math.floor(r / 3.2)));
            children.push({
              type: 'text',
              silent: true,
              style: {
                text: labelText(bubble),
                x,
                y,
                align: 'center',
                verticalAlign: 'middle',
                fill: readableTextColor(bubble.fill),
                opacity: bubble.opacity,
                fontSize,
                lineHeight: Math.round(fontSize * 1.25),
                width: r * 1.7,
                overflow: 'truncate',
                ellipsis: '…',
              },
            });
          }
          return { type: 'group', children };
        },
      },
    ],
  };

  return {
    formData,
    width,
    height,
    echartOptions,
    setDataMask,
    emitCrossFilters,
    labelMap,
    groupby,
    selectedValues,
    onContextMenu,
    refs,
    coltypeMapping,
  };
}
