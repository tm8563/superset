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
import ActionApp from '../../src/ActionApp/ActionApp';
import actionBuildQuery from '../../src/ActionApp/buildQuery';
import transformProps, {
  isValidSafeAppEmbedUrl,
  parseCustomActionFields,
} from '../../src/ActionApp/transformProps';
import type { ActionAppChartProps } from '../../src/ActionApp/types';

test('ActionApp validates embed URLs strictly and parses custom fields JSON', () => {
  expect(isValidSafeAppEmbedUrl('/homepage/project-codes')).toBe(true);
  expect(isValidSafeAppEmbedUrl('https://portal.internal/app')).toBe(true);
  expect(isValidSafeAppEmbedUrl(['java', 'script:alert(1)'].join(''))).toBe(
    false,
  );
  expect(isValidSafeAppEmbedUrl('//evil.example.com')).toBe(false);
  expect(isValidSafeAppEmbedUrl('http://insecure.example.com')).toBe(false);

  const fields = parseCustomActionFields(
    '[{"name":"unit","label":"Unit","type":"select","options":["VTE","FUK"]}]',
  );
  expect(fields).toEqual([
    { name: 'unit', label: 'Unit', type: 'select', options: ['VTE', 'FUK'] },
  ]);

  const probe = actionBuildQuery({
    datasource: '1__table',
    viz_type: VizType.ActionApp,
  });
  expect(probe.queries[0].metrics).toEqual([
    {
      expressionType: 'SQL',
      sqlExpression: 'COUNT(*)',
      label: '__action_app_ready',
    },
  ]);
});

test('ActionApp prefills context from dashboard data and posts warehouse record cleanly', async () => {
  const getSpy = jest.spyOn(SupersetClient, 'get').mockResolvedValue({
    json: { target: 'dashboard_actions', records: [], can_write: true },
  } as any);
  const postSpy = jest.spyOn(SupersetClient, 'post').mockResolvedValue({
    json: { ok: true },
  } as any);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.ActionApp,
      groupby: ['dept'],
      metrics: ['hours'],
      actionMode: 'dashboard_actions',
      actionAppKey: 'mh-review',
    },
    width: 780,
    height: 460,
    queriesData: [{ data: [{ dept: 'D12', hours: 1702 }] }],
    theme: supersetTheme,
  }) as unknown as ActionAppChartProps;

  render(
    <ThemeProvider theme={supersetTheme}>
      <ActionApp {...transformProps(props)} />
    </ThemeProvider>,
  );

  await waitFor(() => expect(getSpy).toHaveBeenCalled());

  fireEvent.click(
    screen.getByRole('button', { name: /Prefill from Filter Context/i }),
  );
  expect(screen.getAllByDisplayValue('D12').length).toBeGreaterThanOrEqual(1);
  expect(screen.getByDisplayValue('1702')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Submit To Warehouse/i }));
  await waitFor(() =>
    expect(postSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: '/hsc/action-app/save',
        jsonPayload: expect.objectContaining({
          app_key: 'mh-review',
          record_key: 'D12',
          numeric_value: 1702,
        }),
      }),
    ),
  );

  getSpy.mockRestore();
  postSpy.mockRestore();
});
