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
import { render, screen, waitFor } from '@testing-library/react';
import { ChartProps, SupersetClient, VizType } from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';
import ScriptVisualView from '../../src/utils/ScriptVisualView';
import {
  buildQuery,
  RVisualChartProps,
  transformProps,
} from '../../src/RVisual/shared';

test('RVisual buildQuery & transformProps extract language=r, slice_id, and R script_code', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.RVisual,
    groupby: ['dept'],
    metrics: ['hours'],
  });
  expect(q.queries[0].columns).toEqual(['dept']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.RVisual,
      slice_id: 92,
      script_code: 'barplot(c(1, 2, 3))',
    },
    width: 720,
    height: 440,
    queriesData: [{ data: [{ dept: 'Eng', hours: 100 }] }],
    theme: supersetTheme,
  }) as unknown as RVisualChartProps;

  const out = transformProps(props);
  expect(out.language).toBe('r');
  expect(out.sliceId).toBe(92);
  expect(out.scriptCode).toBe('barplot(c(1, 2, 3))');
});

test('ScriptVisualView posts r payload and displays stderr error cleanly', async () => {
  const spy = jest.spyOn(SupersetClient, 'post').mockResolvedValue({
    json: {
      ok: false,
      stderr: "R call 'system' is not permitted in Script Visuals.",
      duration_ms: 4,
    },
  } as any);

  render(
    <ThemeProvider theme={supersetTheme}>
      <ScriptVisualView
        width={680}
        height={400}
        language="r"
        scriptCode="system('whoami')"
        showCodePanel
        data={[{ x: 1 }]}
      />
    </ThemeProvider>,
  );

  await waitFor(() =>
    expect(screen.getByText(/not permitted in Script Visuals/i)).toBeTruthy(),
  );
  spy.mockRestore();
});
