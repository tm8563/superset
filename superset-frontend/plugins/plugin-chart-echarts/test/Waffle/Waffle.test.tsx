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
import buildQuery from '../../src/Waffle/buildQuery';
import transformProps from '../../src/Waffle/transformProps';
import Waffle from '../../src/Waffle/Waffle';
import type { WaffleChartProps } from '../../src/Waffle/types';

test('Waffle renders 100 unit tiles across categories and cross-filters on legend click', () => {
  const setDataMask = jest.fn();
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Waffle,
    groupby: ['dept'],
    metric: 'hours',
  });
  expect(query.queries[0].columns).toEqual(['dept']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Waffle,
      groupby: ['dept'],
      metric: 'hours',
    },
    width: 640,
    height: 380,
    queriesData: [
      {
        data: [
          { dept: 'Eng', hours: 70 },
          { dept: 'QA', hours: 30 },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as WaffleChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;
  expect(transformed.cells).toHaveLength(100);

  render(
    <ThemeProvider theme={supersetTheme}>
      <Waffle {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getByTestId('waffle-svg')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Eng/i }));
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'dept', op: '==', val: 'Eng' }] },
    }),
  );
});

test('Waffle renders goal progress mode when groupby is empty', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Waffle,
      groupby: [],
      metric: 'hours',
      goalValue: 200,
    },
    width: 500,
    height: 360,
    queriesData: [{ data: [{ hours: 150 }] }],
    theme: supersetTheme,
  }) as unknown as WaffleChartProps;

  const transformed = transformProps(props);
  expect(transformed.isGoalMode).toBe(true);
  expect(transformed.goalPct).toBeCloseTo(75);
});
