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
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChartProps, SupersetClient, VizType } from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';
import KeyInfluencers, {
  computeLocalFallbackInfluencers,
} from '../../src/KeyInfluencers/KeyInfluencers';
import transformProps from '../../src/KeyInfluencers/transformProps';
import type { KeyInfluencersChartProps } from '../../src/KeyInfluencers/types';

test('computeLocalFallbackInfluencers identifies drivers increasing vs decreasing KPI', () => {
  const rows = [
    { dept: 'Eng', hours: 900 },
    { dept: 'Eng', hours: 850 },
    { dept: 'Ops', hours: 100 },
    { dept: 'Ops', hours: 120 },
  ];
  const inc = computeLocalFallbackInfluencers(
    rows,
    'hours',
    ['dept'],
    'increase',
  );
  expect(inc.influencers[0].value).toBe('Eng');
  expect(inc.influencers[0].delta).toBeGreaterThan(0);

  const dec = computeLocalFallbackInfluencers(
    rows,
    'hours',
    ['dept'],
    'decrease',
  );
  expect(dec.influencers[0].value).toBe('Ops');
  expect(dec.influencers[0].delta).toBeLessThan(0);
});

test('KeyInfluencers fetches ML driver results, toggles tabs, and runs Top Segments view', async () => {
  const spy = jest.spyOn(SupersetClient, 'post').mockResolvedValue({
    json: {
      target_metric: 'hours',
      direction: 'increase',
      sample_count: 20,
      overall_mean: 200,
      overall_std: 80,
      r2_score: 0.74,
      influencers: [
        {
          id: 'dept===R&D',
          column: 'dept',
          value: 'R&D',
          mean: 380,
          rest_mean: 150,
          delta: 230,
          ratio: 2.53,
          standardized_beta: 92,
          impact_score: 1.4,
          p_value: 0.002,
          significant: true,
          count: 8,
          share_pct: 40,
        },
      ],
      segments: [
        {
          id: 1,
          rank: 1,
          rules: ['dept = R&D'],
          mean: 380,
          delta: 180,
          ratio: 1.9,
          count: 8,
          share_pct: 40,
        },
      ],
      factor_breakdowns: {
        dept: [
          {
            value: 'R&D',
            mean: 380,
            count: 8,
            share_pct: 40,
            delta_vs_rest: 230,
            delta_vs_overall: 180,
            p_value: 0.002,
          },
          {
            value: 'Ops',
            mean: 150,
            count: 12,
            share_pct: 60,
            delta_vs_rest: -230,
            delta_vs_overall: -50,
            p_value: 0.002,
          },
        ],
      },
    },
  } as any);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.KeyInfluencers,
      groupby: ['dept'],
      metric: 'hours',
      direction: 'increase',
    },
    width: 780,
    height: 440,
    queriesData: [
      {
        data: [
          { dept: 'R&D', hours: 380 },
          { dept: 'Ops', hours: 150 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as KeyInfluencersChartProps;

  render(
    <ThemeProvider theme={supersetTheme}>
      <KeyInfluencers {...transformProps(props)} />
    </ThemeProvider>,
  );

  await waitFor(() =>
    expect(screen.getByText(/When dept is “R&D”/i)).toBeTruthy(),
  );
  expect(screen.getByText(/R² 74%/)).toBeTruthy();

  fireEvent.click(screen.getByRole('tab', { name: /Top segments/i }));
  expect(screen.getByText(/dept = R&D/i)).toBeTruthy();
  spy.mockRestore();
});
