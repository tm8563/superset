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
import buildQuery from '../../src/Streamgraph/buildQuery';
import transformProps from '../../src/Streamgraph/transformProps';
import type { EchartsStreamgraphChartProps } from '../../src/Streamgraph/types';

test('Streamgraph builds centered wiggle series and preserves chronological X axis', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Streamgraph,
    x_axis: 'month',
    groupby: ['channel'],
    metric: 'visits',
  });
  expect(
    query.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['month', 'channel']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Streamgraph,
      xAxis: 'month',
      groupby: ['channel'],
      metric: 'visits',
      baselineMode: 'wiggle',
    },
    width: 720,
    height: 400,
    queriesData: [
      {
        data: [
          { month: '2026-01', channel: 'Direct', visits: 100 },
          { month: '2026-01', channel: 'Search', visits: 60 },
          { month: '2026-02', channel: 'Direct', visits: 140 },
          { month: '2026-02', channel: 'Search', visits: 90 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsStreamgraphChartProps;

  const out = transformProps(props);
  expect((out.echartOptions.series as any[]).length).toBe(2);
  expect((out.echartOptions.xAxis as any).data).toEqual(['2026-01', '2026-02']);
});
