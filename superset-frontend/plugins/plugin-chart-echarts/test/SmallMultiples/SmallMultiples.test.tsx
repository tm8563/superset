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
import buildQuery from '../../src/SmallMultiples/buildQuery';
import transformProps from '../../src/SmallMultiples/transformProps';
import SmallMultiples from '../../src/SmallMultiples/SmallMultiples';
import type { SmallMultiplesChartProps } from '../../src/SmallMultiples/types';

jest.mock('../../src/components/Echart', () => ({
  __esModule: true,
  default: ({
    echartOptions,
  }: {
    echartOptions?: { yAxis?: { max?: number } };
  }) => (
    <div data-test="small-multiples-mini-echart">
      {String(echartOptions?.yAxis?.max ?? 'free')}
    </div>
  ),
}));

test('SmallMultiples renders one trellis tile per facet, toggles Shared/Free Y scale, and cross-filters', () => {
  const setDataMask = jest.fn();
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.SmallMultiples,
    groupby: ['dept'],
    x_axis: 'month',
    metric: 'hours',
  });
  expect(
    query.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['dept', 'month']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.SmallMultiples,
      groupby: ['dept'],
      xAxis: 'month',
      metric: 'hours',
      sharedYScale: true,
    },
    width: 820,
    height: 460,
    queriesData: [
      {
        data: [
          { dept: 'Eng', month: '2026-01', hours: 100 },
          { dept: 'Eng', month: '2026-02', hours: 200 },
          { dept: 'Ops', month: '2026-01', hours: 30 },
          { dept: 'Ops', month: '2026-02', hours: 40 },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as SmallMultiplesChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;

  render(
    <ThemeProvider theme={supersetTheme}>
      <SmallMultiples {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getAllByTestId('small-multiples-panel')).toHaveLength(2);
  expect(screen.getAllByText('200')).toHaveLength(2);

  fireEvent.click(screen.getByRole('button', { name: /Shared Y-Axis/i }));
  expect(screen.getAllByText('free')).toHaveLength(2);

  fireEvent.click(screen.getByText('Eng'));
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'dept', op: '==', val: 'Eng' }] },
    }),
  );
});
