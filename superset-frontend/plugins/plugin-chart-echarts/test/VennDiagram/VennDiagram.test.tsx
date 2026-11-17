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
import buildQuery from '../../src/VennDiagram/buildQuery';
import transformProps from '../../src/VennDiagram/transformProps';
import VennDiagram from '../../src/VennDiagram/VennDiagram';
import type { VennChartProps } from '../../src/VennDiagram/types';

test('VennDiagram computes entity intersections, Jaccard %, and cross-filters sets', () => {
  const setDataMask = jest.fn();
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.VennDiagram,
    groupby: ['channel'],
    entity_column: ['user_id'],
  });
  expect(query.queries[0].columns).toEqual(['channel', 'user_id']);
  expect(query.queries[0].metrics).toHaveLength(1);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.VennDiagram,
      groupby: ['channel'],
      entityColumn: ['user_id'],
    },
    width: 680,
    height: 400,
    queriesData: [
      {
        data: [
          { channel: 'Web', user_id: 'U1' },
          { channel: 'Mobile', user_id: 'U1' },
          { channel: 'Web', user_id: 'U2' },
          { channel: 'Mobile', user_id: 'U3' },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as VennChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;
  expect(transformed.jaccardPct).toBeCloseTo(33.33, 1);

  render(
    <ThemeProvider theme={supersetTheme}>
      <VennDiagram {...transformed} />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('venn-svg')).toBeTruthy();
  expect(screen.getByText(/33\.3%/)).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: /Web/i })[0]);
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'channel', op: '==', val: 'Web' }] },
    }),
  );
});
