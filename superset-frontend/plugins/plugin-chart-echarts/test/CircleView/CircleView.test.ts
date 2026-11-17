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
import buildQuery from '../../src/CircleView/buildQuery';
import transformProps from '../../src/CircleView/transformProps';
import type { EchartsCircleViewChartProps } from '../../src/CircleView/types';

test('CircleView buildQuery includes lane and detail columns plus optional size metric', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.CircleView,
    groupby: ['dept'],
    detail_columns: ['project'],
    metric: 'hours',
    size_metric: 'cost',
  });
  expect(q.queries[0].columns).toEqual(['dept', 'project']);
  expect(q.queries[0].metrics).toEqual(['hours', 'cost']);
});

test('CircleView transformProps jitters points inside lanes and adds median marker series', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.CircleView,
      groupby: ['dept'],
      detailColumns: ['project'],
      metric: 'hours',
      jitterAmount: 0.2,
      showMedianLine: true,
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { dept: 'Eng', project: 'P1', hours: 10 },
          { dept: 'Eng', project: 'P2', hours: 30 },
          { dept: 'QA', project: 'P3', hours: 20 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsCircleViewChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    xAxis: {
      interval: number;
      axisLabel: { formatter: (v: number) => string };
    };
    series: any[];
  };
  expect(opts.xAxis.interval).toBe(0.5);
  expect(opts.xAxis.axisLabel.formatter(0)).toBe('Eng');
  expect(opts.xAxis.axisLabel.formatter(-0.5)).toBe('');
  const series = opts.series;
  const scatterNames = series
    .filter(s => s.type === 'scatter')
    .map(s => s.name);
  expect(scatterNames).toEqual(['Eng', 'QA']);
  const statSeries = series.find(s => s.name === '__lane_stats');
  expect(statSeries).toBeDefined();
  expect(statSeries.data).toEqual([
    [0, 20, 0],
    [1, 20, 0],
  ]);
  expect(out.groupby).toEqual(['dept', 'project']);
});
