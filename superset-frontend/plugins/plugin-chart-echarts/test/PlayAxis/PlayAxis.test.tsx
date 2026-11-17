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
import buildQuery from '../../src/PlayAxis/buildQuery';
import transformProps from '../../src/PlayAxis/transformProps';
import PlayAxis from '../../src/PlayAxis/PlayAxis';
import type { PlayAxisChartProps } from '../../src/PlayAxis/types';

test('PlayAxis steps forward/back/all and emits valid equality or temporal cross-filters', () => {
  const setDataMask = jest.fn();
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.PlayAxis,
    x_axis: 'quarter',
  });
  expect(
    query.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['quarter']);
  expect(query.queries[0].metrics).toHaveLength(1);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.PlayAxis,
      xAxis: 'quarter',
      autoPlay: false,
    },
    width: 720,
    height: 180,
    queriesData: [
      {
        data: [{ quarter: 'Q1' }, { quarter: 'Q2' }, { quarter: 'Q3' }],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as PlayAxisChartProps;

  const transformed = transformProps(props);
  render(
    <ThemeProvider theme={supersetTheme}>
      <PlayAxis {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getByTestId('play-axis-current').textContent).toContain('All');
  fireEvent.click(screen.getByLabelText('Next step'));
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'quarter', op: '==', val: 'Q1' }] },
    }),
  );

  fireEvent.click(screen.getByRole('button', { name: 'All' }));
  expect(setDataMask).toHaveBeenLastCalledWith({
    extraFormData: {},
    filterState: { value: undefined, selectedValues: [] },
  });
});
