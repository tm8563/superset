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
import transformProps from '../../src/MultiRowCard/transformProps';
import MultiRowCard from '../../src/MultiRowCard/MultiRowCard';
import type { MultiRowCardChartProps } from '../../src/MultiRowCard/types';

test('MultiRowCard renders multiple KPI metrics simultaneously and cross-filters grouped cards', () => {
  const setDataMask = jest.fn();
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.MultiRowCard,
      groupby: ['dept'],
      metrics: ['hours', 'headcount'],
      showDeltaVsMean: true,
    },
    width: 720,
    height: 440,
    queriesData: [
      {
        data: [
          { dept: 'Engineering', hours: 1200, headcount: 10 },
          { dept: 'Design', hours: 400, headcount: 4 },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as MultiRowCardChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;
  render(
    <ThemeProvider theme={supersetTheme}>
      <MultiRowCard {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getByText('Engineering')).toBeTruthy();
  expect(screen.getByText('Design')).toBeTruthy();
  expect(screen.getAllByText(/50\.0%/i)).toHaveLength(2);
  expect(screen.getAllByText(/42\.9%/i)).toHaveLength(2);

  fireEvent.click(screen.getByRole('button', { name: /Engineering/i }));
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: {
        filters: [{ col: 'dept', op: '==', val: 'Engineering' }],
      },
    }),
  );
});

test('MultiRowCard renders ungrouped summary KPI grid when groupby is empty', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.MultiRowCard,
      groupby: [],
      metrics: ['hours', 'headcount'],
    },
    width: 600,
    height: 300,
    queriesData: [{ data: [{ hours: 1600, headcount: 14 }] }],
    theme: supersetTheme,
  }) as unknown as MultiRowCardChartProps;

  const transformed = transformProps(props);
  expect(transformed.cards).toHaveLength(2);
  render(
    <ThemeProvider theme={supersetTheme}>
      <MultiRowCard {...transformed} />
    </ThemeProvider>,
  );
  expect(screen.getByText('1.6k')).toBeTruthy();
  expect(screen.getByText('14')).toBeTruthy();
});
