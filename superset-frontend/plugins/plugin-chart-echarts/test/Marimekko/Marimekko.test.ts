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
import buildQuery from '../../src/Marimekko/buildQuery';
import transformProps from '../../src/Marimekko/transformProps';
import type { EchartsMarimekkoChartProps } from '../../src/Marimekko/types';

test('Marimekko builds variable-width columns and stacked tile series with headers', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Marimekko,
    x_axis: 'region',
    groupby: ['segment'],
    metric: 'sales',
    width_metric: 'market_size',
  });
  expect(
    query.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['region', 'segment']);
  expect(query.queries[0].metrics).toEqual(['sales', 'market_size']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Marimekko,
      xAxis: 'region',
      groupby: ['segment'],
      metric: 'sales',
      normalizeY: true,
      showColumnHeaders: true,
    },
    width: 720,
    height: 440,
    queriesData: [
      {
        data: [
          { region: 'East', segment: 'Pro', sales: 60 },
          { region: 'East', segment: 'Starter', sales: 40 },
          { region: 'West', segment: 'Pro', sales: 25 },
          { region: 'West', segment: 'Starter', sales: 25 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsMarimekkoChartProps;

  const out = transformProps(props);
  expect((out.echartOptions.series as any[]).length).toBe(3); // Pro, Starter, Column Headers
});
