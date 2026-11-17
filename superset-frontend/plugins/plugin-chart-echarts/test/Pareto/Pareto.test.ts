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
import buildQuery from '../../src/Pareto/buildQuery';
import transformProps, {
  computeParetoRows,
} from '../../src/Pareto/transformProps';
import type { EchartsParetoChartProps } from '../../src/Pareto/types';

test('Pareto computeParetoRows sorts descending and accumulates percentage to 100%', () => {
  const rows = computeParetoRows(
    ['Low', 'Top', 'Mid'],
    ['Low__["Low"]', 'Top__["Top"]', 'Mid__["Mid"]'],
    [10, 60, 30],
    true,
  );
  expect(rows.map(r => r.category)).toEqual(['Top', 'Mid', 'Low']);
  expect(rows.map(r => Math.round(r.cumPct))).toEqual([60, 90, 100]);
});

test('Pareto computeParetoRows handles zero totals without NaN', () => {
  const rows = computeParetoRows(['A', 'B'], ['A__["A"]', 'B__["B"]'], [0, 0]);
  expect(rows.map(r => r.cumPct)).toEqual([0, 0]);
});

test('Pareto buildQuery orders descending by primary metric', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Pareto,
    groupby: ['dept'],
    metric: 'hours',
  });
  expect(q.queries[0].columns).toEqual(['dept']);
  expect(q.queries[0].metrics).toEqual(['hours']);
  expect(q.queries[0].orderby).toEqual([['hours', false]]);
});

test('Pareto transformProps produces bar + cumulative line with 80% threshold markLine and cross-filter dimming', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Pareto,
      groupby: ['dept'],
      metric: 'hours',
      showThresholdLine: true,
      thresholdValue: 80,
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { dept: 'Eng', hours: 50 },
          { dept: 'QA', hours: 30 },
          { dept: 'Ops', hours: 20 },
        ],
      },
    ],
    filterState: { selectedValues: ['Eng__["Eng"]'] },
    theme: supersetTheme,
  }) as unknown as EchartsParetoChartProps;

  const out = transformProps(props);
  const series = (out.echartOptions as { series: any[] }).series;
  expect(series).toHaveLength(2);
  expect(series[0].type).toBe('bar');
  expect(series[1].type).toBe('line');
  expect(series[1].yAxisIndex).toBe(1);
  expect(series[1].markLine.data).toEqual([{ yAxis: 80 }]);
  expect(series[0].data[0].itemStyle.opacity).toBe(1);
  expect(series[0].data[1].itemStyle.opacity).toBeLessThan(1);
});
