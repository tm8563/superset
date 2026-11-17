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
import { selectBestAiSplitDimension } from '../../src/DecompositionTree/treeLogic';
import transformProps from '../../src/DecompositionTree/transformProps';
import DecompositionTree from '../../src/DecompositionTree/DecompositionTree';
import type { DecompositionTreeChartProps } from '../../src/DecompositionTree/types';

test('selectBestAiSplitDimension identifies the strongest root-cause driver column', () => {
  const rows = [
    { dept: 'Eng', tier: 'Flat', hours: 900 },
    { dept: 'Ops', tier: 'Flat', hours: 100 },
  ];
  const best = selectBestAiSplitDimension(
    rows,
    ['tier', 'dept'],
    'hours',
    'high',
  );
  expect(best?.column).toBe('dept');
  expect(best?.topGroup).toBe('Eng');
});

test('DecompositionTree interactively expands AI split levels and emits cross-filters', () => {
  const setDataMask = jest.fn();
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DecompositionTree,
      groupby: ['dept', 'pj_type'],
      metric: 'hours',
      defaultLevels: 0,
    },
    width: 820,
    height: 440,
    queriesData: [
      {
        data: [
          { dept: 'Eng', pj_type: 'Product', hours: 800 },
          { dept: 'Eng', pj_type: 'Support', hours: 200 },
          { dept: 'Sales', pj_type: 'Consulting', hours: 100 },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as DecompositionTreeChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;
  render(
    <ThemeProvider theme={supersetTheme}>
      <DecompositionTree {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getByText('1.1k')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /AI Split: High/i }));
  expect(screen.getByText('Eng')).toBeTruthy();
  expect(screen.getByText('Sales')).toBeTruthy();
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'dept', op: '==', val: 'Eng' }] },
    }),
  );
});
