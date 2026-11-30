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
import transformProps from '../../src/SmartNarrative/transformProps';
import SmartNarrative from '../../src/SmartNarrative/SmartNarrative';
import type { SmartNarrativeChartProps } from '../../src/SmartNarrative/types';

test('SmartNarrative switches languages live and cross-filters clicked leader driver bullets', () => {
  const setDataMask = jest.fn();
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.SmartNarrative,
      groupby: ['dept'],
      metrics: ['hours'],
      narrativeLang: 'en',
    },
    width: 680,
    height: 360,
    queriesData: [
      {
        data: [
          { dept: 'Robotics', hours: 500 },
          { dept: 'Finance', hours: 100 },
          { dept: 'HR', hours: 50 },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as SmartNarrativeChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;

  render(
    <ThemeProvider theme={supersetTheme}>
      <SmartNarrative {...transformed} />
    </ThemeProvider>,
  );

  expect(screen.getByTestId('smart-narrative-headline').textContent).toContain(
    '650',
  );
  fireEvent.click(screen.getByRole('button', { name: 'ไทย' }));
  expect(screen.getByTestId('smart-narrative-headline').textContent).toContain(
    'ยอดรวม',
  );

  fireEvent.click(screen.getByRole('button', { name: 'EN' }));
  const topBullet = screen.getByText(/Leader/i).closest('div');
  expect(topBullet).toBeTruthy();
  fireEvent.click(topBullet!);
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'dept', op: '==', val: 'Robotics' }] },
    }),
  );
});
