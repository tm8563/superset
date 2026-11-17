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
import { ChartProps, VizType } from '@superset-ui/core';
import { supersetTheme } from '@apache-superset/core/theme';
import buildQuery from '../../src/DualAxisCombo/buildQuery';
import transformProps from '../../src/DualAxisCombo/transformProps';
import type { EchartsDualAxisComboChartProps } from '../../src/DualAxisCombo/types';

test('DualAxisCombo buildQuery combines Y1 and Y2 metrics onto categorical X axis', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.DualAxisCombo,
    x_axis: 'dept',
    metrics: ['hours'],
    y2_metrics: ['cost_per_hr'],
    sort_by: 'y1_desc',
  });
  expect(
    q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['dept']);
  expect(q.queries[0].metrics).toEqual(['hours', 'cost_per_hr']);
  expect(q.queries[0].orderby).toEqual([['hours', false]]);
});

test('DualAxisCombo transformProps builds independent Y1 bar and Y2 line scales without temporal grain', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DualAxisCombo,
      xAxis: 'dept',
      metrics: ['hours'],
      y2Metrics: ['margin'],
      y1SeriesType: 'bar',
      y2SeriesType: 'smooth_line',
      y1Bounds: [0, 500],
      y2Bounds: [0, 1],
      zoomable: true,
    },
    width: 900,
    height: 550,
    queriesData: [
      {
        data: [
          { dept: 'Eng', hours: 320, margin: 0.42 },
          { dept: 'Ops', hours: 180, margin: 0.28 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDualAxisComboChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    grid: { left: number; right: number };
    xAxis: { type: string; data: string[] };
    yAxis: { min?: number; max?: number; show?: boolean; nameGap?: number }[];
    series: any[];
    dataZoom?: any[];
  };
  expect(opts.grid.left).toBeGreaterThanOrEqual(40);
  expect(opts.grid.right).toBeGreaterThanOrEqual(40);
  expect(opts.yAxis[0].nameGap).toBe(38);
  expect(opts.xAxis.type).toBe('category');
  expect(opts.xAxis.data).toEqual(['Eng', 'Ops']);
  expect(opts.yAxis[0].max).toBe(500);
  expect(opts.yAxis[1].show).toBe(true);
  expect(opts.yAxis[1].max).toBe(1);
  expect(opts.series[0].type).toBe('bar');
  expect(opts.series[0].yAxisIndex).toBe(0);
  expect(opts.series[1].type).toBe('line');
  expect(opts.series[1].yAxisIndex).toBe(1);
  expect(opts.dataZoom?.length).toBe(2);
  expect(out.groupby).toEqual(['dept']);
});
