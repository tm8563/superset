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
import buildQuery from '../../src/ViolinPlot/buildQuery';
import transformProps from '../../src/ViolinPlot/transformProps';
import type { EchartsViolinPlotChartProps } from '../../src/ViolinPlot/types';

test('ViolinPlot builds custom KDE violin series with inner quartiles and labelMap', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.ViolinPlot,
    groupby: ['dept'],
    detail_columns: ['emp'],
    metric: 'hours',
  });
  expect(query.queries[0].columns).toEqual(['dept', 'emp']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.ViolinPlot,
      groupby: ['dept'],
      detailColumns: ['emp'],
      metric: 'hours',
      showOutliers: true,
    },
    width: 700,
    height: 400,
    queriesData: [
      {
        data: [
          { dept: 'Eng', emp: 'E1', hours: 10 },
          { dept: 'Eng', emp: 'E2', hours: 14 },
          { dept: 'Eng', emp: 'E3', hours: 16 },
          { dept: 'Eng', emp: 'E4', hours: 18 },
          { dept: 'Eng', emp: 'E5', hours: 85 },
          { dept: 'Ops', emp: 'O1', hours: 22 },
          { dept: 'Ops', emp: 'O2', hours: 26 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsViolinPlotChartProps;

  const out = transformProps(props);
  expect(out.echartOptions.series).toHaveLength(2);
  expect(Object.values(out.labelMap)).toEqual([['Eng'], ['Ops']]);
});
