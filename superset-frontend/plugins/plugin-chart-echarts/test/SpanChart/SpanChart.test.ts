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
import buildQuery from '../../src/SpanChart/buildQuery';
import transformProps from '../../src/SpanChart/transformProps';
import type { EchartsSpanChartProps } from '../../src/SpanChart/types';

test('SpanChart computes empirical min/max spans and explicit start/end spans', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.SpanChart,
    groupby: ['city'],
    detail_columns: ['month'],
    metric: 'temp',
  });
  expect(query.queries[0].columns).toEqual(['city', 'month']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.SpanChart,
      groupby: ['city'],
      metric: 'temp',
      sortBy: 'spread_desc',
    },
    width: 680,
    height: 360,
    queriesData: [
      {
        data: [
          { city: 'Vientiane', temp: 18 },
          { city: 'Vientiane', temp: 37 },
          { city: 'Tokyo', temp: 4 },
          { city: 'Tokyo', temp: 33 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsSpanChartProps;

  const out = transformProps(props);
  expect((out.echartOptions.yAxis as any).data).toEqual(['Tokyo', 'Vientiane']);
  const firstItem = (out.echartOptions.series as any[])[0].data[0].spanItem;
  expect(firstItem.minVal).toBe(4);
  expect(firstItem.maxVal).toBe(33);
  expect(firstItem.spread).toBe(29);
});
