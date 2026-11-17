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
import buildQuery from '../../src/Lollipop/buildQuery';
import transformProps from '../../src/Lollipop/transformProps';
import type { EchartsLollipopChartProps } from '../../src/Lollipop/types';

test('Lollipop buildQuery sorts according to sort_by', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Lollipop,
    groupby: ['dept'],
    metric: 'hours',
    sort_by: 'value_asc',
  });
  expect(q.queries[0].orderby).toEqual([['hours', true]]);
});

test('Lollipop transformProps emits silent stem bar, clickable head scatter, and reference analytics', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Lollipop,
      groupby: ['dept'],
      metric: 'hours',
      referenceLines: ['average'],
      showTrendLine: true,
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { dept: 'Eng', hours: 100 },
          { dept: 'QA', hours: 50 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsLollipopChartProps;

  const out = transformProps(props);
  const series = (out.echartOptions as { series: any[] }).series;
  expect(series[0].type).toBe('bar');
  expect(series[0].silent).toBe(true);
  expect(series[1].type).toBe('scatter');
  expect(series[1].markLine.data).toEqual([{ name: 'Average', xAxis: 75 }]);
  expect(series[2].name).toContain('trend');
});
