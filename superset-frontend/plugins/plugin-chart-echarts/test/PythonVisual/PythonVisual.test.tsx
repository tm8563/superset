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
  PythonVisualChartProps,
  transformProps,
} from '../../src/PythonVisual/shared';

test('PythonVisual buildQuery & transformProps read rawFormData script_code and slice_id', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.PythonVisual,
    groupby: ['dept'],
    metrics: ['hours'],
  });
  expect(q.queries[0].columns).toEqual(['dept']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.PythonVisual,
      slice_id: 91,
      script_code: 'plt.plot([1, 2], [3, 4])',
    },
    width: 720,
    height: 440,
    queriesData: [{ data: [{ dept: 'Eng', hours: 100 }] }],
    theme: supersetTheme,
  }) as unknown as PythonVisualChartProps;

  const out = transformProps(props);
  expect(out.language).toBe('python');
  expect(out.sliceId).toBe(91);
  expect(out.scriptCode).toBe('plt.plot([1, 2], [3, 4])');
});

test('ScriptVisualView posts python payload and renders PNG plot output', async () => {
  const spy = jest.spyOn(SupersetClient, 'post').mockResolvedValue({
    json: {
      ok: true,
      image_data_url: 'data:image/png;base64,iVBORw0KGgo=',
      stdout: 'summary ok',
      duration_ms: 42,
    },
  } as any);

  render(
    <ThemeProvider theme={supersetTheme}>
      <ScriptVisualView
        width={680}
        height={400}
        language="python"
        sliceId={91}
        scriptCode="plt.plot([1,2])"
        showCodePanel
        data={[{ x: 1, y: 2 }]}
      />
    </ThemeProvider>,
  );

  await waitFor(() =>
    expect(screen.getByAltText('Python chart output')).toBeTruthy(),
  );
  expect(spy).toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: '/api/v1/ai-studio/scripts/execute',
      jsonPayload: expect.objectContaining({
        language: 'python',
        slice_id: 91,
      }),
    }),
  );
  spy.mockRestore();
});
