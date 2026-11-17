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
import buildQuery from '../../src/ErrorBar/buildQuery';
import transformProps from '../../src/ErrorBar/transformProps';
import type { EchartsErrorBarChartProps } from '../../src/ErrorBar/types';

test('ErrorBar transforms sample confidence intervals and explicit lower/upper bounds', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.ErrorBar,
    groupby: ['team'],
    metric: 'score',
    lower_metric: 'ci_low',
    upper_metric: 'ci_high',
  });
  expect(query.queries[0].metrics).toEqual(['score', 'ci_low', 'ci_high']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.ErrorBar,
      groupby: ['team'],
      metric: 'score',
      errorMode: 'ci95',
      chartStyle: 'bar',
    },
    width: 680,
    height: 400,
    queriesData: [
      {
        data: [
          { team: 'Red', score: 20 },
          { team: 'Red', score: 24 },
          { team: 'Red', score: 28 },
          { team: 'Blue', score: 40 },
          { team: 'Blue', score: 50 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsErrorBarChartProps;

  const out = transformProps(props);
  expect((out.echartOptions.series as any[]).length).toBe(2);
  expect((out.echartOptions.xAxis as any).data).toEqual(['Blue', 'Red']);

  const explicitProps = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.ErrorBar,
      groupby: ['team'],
      metric: 'score',
      lowerMetric: 'lo',
      upperMetric: 'hi',
      errorMode: 'explicit',
      chartStyle: 'line',
    },
    width: 680,
    height: 400,
    queriesData: [
      {
        data: [
          { team: 'A', score: 15, lo: 10, hi: 22 },
          { team: 'B', score: 25, lo: 19, hi: 31 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsErrorBarChartProps;
  const lineOut = transformProps(explicitProps);
  expect((lineOut.echartOptions.series as any[]).length).toBe(3);
});
