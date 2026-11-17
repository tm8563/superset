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
import buildQuery from '../../src/DotPlot/buildQuery';
import transformProps, {
  computeUnitDotScale,
} from '../../src/DotPlot/transformProps';
import type { EchartsDotPlotChartProps } from '../../src/DotPlot/types';

test('DotPlot computeUnitDotScale quantizes large totals into neat dot counts', () => {
  expect(computeUnitDotScale([100, 750, 1400])).toBe(100);
  expect(computeUnitDotScale([100, 750], 50)).toBe(50);
});

test('DotPlot buildQuery & transformProps support comparison and unit_stack modes', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.DotPlot,
    groupby: ['dept'],
    series_columns: ['region'],
    metrics: ['hours'],
  });
  expect(q.queries[0].columns).toEqual(['dept', 'region']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DotPlot,
      groupby: ['dept'],
      metrics: ['actual_hours', 'budget_hours'],
      dotPlotMode: 'comparison',
      showStems: true,
      showMeanMarker: true,
    },
    width: 720,
    height: 440,
    queriesData: [
      {
        data: [
          { dept: 'Eng', actual_hours: 400, budget_hours: 350 },
          { dept: 'Ops', actual_hours: 220, budget_hours: 280 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDotPlotChartProps;

  const out = transformProps(props);
  // 2 stem series + 2 scatter series + 1 mean marker series = 5
  expect((out.echartOptions.series as any[]).length).toBe(5);
  const compXAxis = out.echartOptions.xAxis as any;
  expect(compXAxis.interval).toBe(0.5);
  expect(compXAxis.axisLabel.interval).toBe(0);
  expect(compXAxis.axisLabel.formatter(0)).toBe('Eng');
  expect(compXAxis.axisLabel.formatter(0.5)).toBe('');

  const unitProps = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DotPlot,
      groupby: ['dept'],
      metrics: ['actual_hours'],
      dotPlotMode: 'unit_stack',
      unitValue: 100,
    },
    width: 720,
    height: 440,
    queriesData: [
      {
        data: [
          { dept: 'Eng', actual_hours: 400 },
          { dept: 'Ops', actual_hours: 200 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDotPlotChartProps;

  const unitOut = transformProps(unitProps);
  const scatter = (unitOut.echartOptions.series as any[])[0];
  expect(scatter.data).toHaveLength(6);
});
