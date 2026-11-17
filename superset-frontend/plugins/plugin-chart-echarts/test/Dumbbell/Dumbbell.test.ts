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
import buildQuery from '../../src/Dumbbell/buildQuery';
import transformProps from '../../src/Dumbbell/transformProps';
import type { EchartsDumbbellChartProps } from '../../src/Dumbbell/types';

test('Dumbbell buildQuery delegates dual-metric query', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Dumbbell,
    comparison_mode: 'metrics',
    groupby: ['dept'],
    start_metric: 'plan',
    end_metric: 'actual',
  });
  expect(q.queries[0].metrics).toEqual(['plan', 'actual']);
});

test('Dumbbell transformProps creates custom connector series plus start and end scatters with delta label', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Dumbbell,
      comparisonMode: 'metrics',
      groupby: ['dept'],
      startMetric: 'plan',
      endMetric: 'actual',
      showDeltaLabel: true,
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { dept: 'Eng', plan: 100, actual: 130 },
          { dept: 'QA', plan: 80, actual: 70 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDumbbellChartProps;

  const out = transformProps(props);
  const series = (out.echartOptions as { series: any[] }).series;
  expect(series).toHaveLength(3);
  expect(series[0].type).toBe('custom');
  expect(series[1].type).toBe('scatter');
  expect(series[2].type).toBe('scatter');
  const rendered = series[0].renderItem(
    {},
    {
      value: (i: number) => [0, 80, 70][i],
      coord: ([x, y]: [number, number]) => [x, y],
    },
  );
  expect(rendered.children.some((c: any) => c.type === 'text')).toBe(true);
});
