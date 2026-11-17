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
import buildQuery from '../../src/Slope/buildQuery';
import transformProps from '../../src/Slope/transformProps';
import type { EchartsSlopeChartProps } from '../../src/Slope/types';

test('Slope buildQuery supports metrics mode and period dimension mode', () => {
  const mQuery = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Slope,
    comparison_mode: 'metrics',
    groupby: ['team'],
    start_metric: 'q1',
    end_metric: 'q2',
  });
  expect(mQuery.queries[0].metrics).toEqual(['q1', 'q2']);

  const dQuery = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Slope,
    comparison_mode: 'dimension',
    groupby: ['team'],
    metric: 'sales',
    period_column: 'yr',
  });
  expect(dQuery.queries[0].columns).toEqual(['team', 'yr']);
  expect(dQuery.queries[0].metrics).toEqual(['sales']);
});

test('Slope transformProps renders direction-colored series with delta labels', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Slope,
      comparisonMode: 'metrics',
      groupby: ['team'],
      startMetric: 'q1',
      endMetric: 'q2',
      showDelta: true,
      deltaMode: 'percent',
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { team: 'Alpha', q1: 100, q2: 150 },
          { team: 'Beta', q1: 200, q2: 100 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsSlopeChartProps;

  const out = transformProps(props);
  const series = (out.echartOptions as { series: any[] }).series;
  expect(series).toHaveLength(2);
  expect(series[0].lineStyle.color).not.toBe(series[1].lineStyle.color);
  expect(series[0].data[1].label.formatter()).toContain('+50.0%');
  expect(series[1].data[1].label.formatter()).toContain('-50.0%');
});

test('Slope transformProps pivots dimension periods into left and right endpoints', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Slope,
      comparisonMode: 'dimension',
      groupby: ['team'],
      metric: 'sales',
      periodColumn: 'yr',
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { team: 'Alpha', yr: '2024', sales: 10 },
          { team: 'Alpha', yr: '2025', sales: 25 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsSlopeChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    xAxis: { data: string[] };
    series: any[];
  };
  expect(opts.xAxis.data).toEqual(['2024', '2025']);
  expect(opts.series[0].data.map((d: any) => d.value)).toEqual([10, 25]);
});
