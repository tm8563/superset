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
import buildQuery from '../../src/PopulationPyramid/buildQuery';
import transformProps from '../../src/PopulationPyramid/transformProps';
import type { EchartsPopulationPyramidChartProps } from '../../src/PopulationPyramid/types';

test('PopulationPyramid buildQuery handles dimension mode and metrics mode', () => {
  const q1 = buildQuery({
    datasource: '1__table',
    viz_type: VizType.PopulationPyramid,
    data_mode: 'dimension',
    groupby: ['age_group'],
    split_column: 'gender',
    metric: 'headcount',
  });
  expect(q1.queries[0].columns).toEqual(['age_group', 'gender']);
  expect(q1.queries[0].metrics).toEqual(['headcount']);

  const q2 = buildQuery({
    datasource: '1__table',
    viz_type: VizType.PopulationPyramid,
    data_mode: 'metrics',
    groupby: ['age_group'],
    left_metric: 'male_cnt',
    right_metric: 'female_cnt',
  });
  expect(q2.queries[0].metrics).toEqual(['male_cnt', 'female_cnt']);
});

test('PopulationPyramid transformProps splits left/right mirrors and formats positive axis ticks', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.PopulationPyramid,
      dataMode: 'dimension',
      groupby: ['age_group'],
      splitColumn: 'gender',
      metric: 'headcount',
      displayAsPercentage: true,
      symmetricBounds: true,
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { age_group: '20-29', gender: 'Female', headcount: 25 },
          { age_group: '20-29', gender: 'Male', headcount: 25 },
          { age_group: '30-39', gender: 'Female', headcount: 30 },
          { age_group: '30-39', gender: 'Male', headcount: 20 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsPopulationPyramidChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    xAxis: {
      min: number;
      max: number;
      axisLabel: { formatter: (v: number) => string };
    };
    series: any[];
  };
  expect(opts.series[0].name).toBe('Female');
  expect(opts.series[1].name).toBe('Male');
  expect(opts.series[0].data.map((d: any) => d.value)).toEqual([-25, -30]);
  expect(opts.series[1].data.map((d: any) => d.value)).toEqual([25, 20]);
  expect(opts.xAxis.min).toBe(-opts.xAxis.max);
  expect(opts.xAxis.axisLabel.formatter(-25)).toBe('25.0%');
});
