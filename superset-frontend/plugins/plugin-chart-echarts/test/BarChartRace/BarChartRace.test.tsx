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
import { fireEvent, render, screen } from '@testing-library/react';
import { ChartProps, VizType } from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';
import buildQuery from '../../src/BarChartRace/buildQuery';
import transformProps from '../../src/BarChartRace/transformProps';
import BarChartRace from '../../src/BarChartRace/BarChartRace';
import type { BarChartRaceChartProps } from '../../src/BarChartRace/types';

jest.mock('../../src/components/Echart', () => ({
  __esModule: true,
  isReportScreenshotMode: () => false,
  default: ({
    echartOptions,
  }: {
    echartOptions?: { yAxis?: { data?: string[] } };
  }) => (
    <div data-test="bar-race-echart-mock">
      {(echartOptions?.yAxis?.data ?? []).join('|')}
    </div>
  ),
}));

test('BarChartRace builds chronological frames, cumulative totals, and scrubs interactively', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.BarChartRace,
    x_axis: 'month',
    groupby: ['dept'],
    metric: 'hours',
  });
  expect(
    query.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['month', 'dept']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.BarChartRace,
      xAxis: 'month',
      groupby: ['dept'],
      metric: 'hours',
      cumulativeMode: true,
      autoPlay: false,
    },
    width: 720,
    height: 420,
    queriesData: [
      {
        data: [
          { month: '2026-01', dept: 'Eng', hours: 50 },
          { month: '2026-01', dept: 'Sales', hours: 80 },
          { month: '2026-02', dept: 'Eng', hours: 100 },
          { month: '2026-02', dept: 'Sales', hours: 40 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as BarChartRaceChartProps;

  const transformed = transformProps(props);
  expect(transformed.frames).toHaveLength(2);
  // Sales had 80 on frame 0 so should come first, cumulative on frame 1 is Sales=120, Eng=150
  expect(transformed.entities.map(e => e.label)).toEqual(['Sales', 'Eng']);
  expect(transformed.frames[1].values).toEqual([120, 150]);

  render(
    <ThemeProvider theme={supersetTheme}>
      <BarChartRace {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getByTestId('bar-race-frame-label').textContent).toContain(
    '2026-01 (1/2)',
  );
  fireEvent.change(screen.getByLabelText(/Race frame scrubber/i), {
    target: { value: '1' },
  });
  expect(screen.getByTestId('bar-race-frame-label').textContent).toContain(
    '2026-02 (2/2)',
  );
});
