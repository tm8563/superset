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
import { Provider } from 'react-redux';
import { ChartProps, SupersetClient, VizType } from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';
import QaVisual from '../../src/QaVisual/QaVisual';
import qaBuildQuery from '../../src/QaVisual/buildQuery';
import transformProps, {
  parseDatasourceRef,
} from '../../src/QaVisual/transformProps';
import type { QaVisualChartProps } from '../../src/QaVisual/types';

const mockStore = {
  getState: () => ({ common: { locale: 'en' }, charts: {} }),
  subscribe: () => () => {},
  dispatch: () => ({}) as any,
} as any;

jest.mock('../../src/components/Echart', () => ({
  __esModule: true,
  default: ({
    echartOptions,
  }: {
    echartOptions?: { xAxis?: { data?: string[] } };
  }) => (
    <div data-test="qa-echart-mock">
      {(echartOptions?.xAxis?.data ?? []).join('|')}
    </div>
  ),
}));

test('parseDatasourceRef parses numeric dataset ID and type cleanly', () => {
  expect(parseDatasourceRef('28__table')).toEqual({ id: 28, type: 'table' });
  expect(parseDatasourceRef('invalid')).toEqual({ id: null, type: 'table' });
  const qc = qaBuildQuery({
    datasource: '28__table',
    viz_type: VizType.QaVisual,
  });
  expect(qc.queries[0].metrics).toEqual([
    { expressionType: 'SQL', sqlExpression: 'COUNT(*)', label: '__qa_ready' },
  ]);
  expect(qc.queries[0].row_limit).toBe(1);
});

test('QaVisual loads starters, submits natural-language question, and switches to KPI & TABLE', async () => {
  const spy = jest
    .spyOn(SupersetClient, 'post')
    .mockImplementation(async req => {
      const body = req.jsonPayload as { question?: string };
      if (!body.question) {
        return {
          json: {
            dataset: 'manhours',
            question: '',
            starters: ['Top 10 dept by hours'],
            data: [],
          },
        } as any;
      }
      return {
        json: {
          dataset: 'manhours',
          question: body.question,
          viz_hint: 'bar',
          planner: 'deterministic',
          interpreted: { metric: 'hours', groupby: ['dept', 'tier'] },
          data: [
            { dept: 'Eng', tier: 'A', hours: 900 },
            { dept: 'Sales', tier: 'B', hours: 300 },
          ],
        },
      } as any;
    });

  const props = new ChartProps({
    formData: {
      datasource: '28__table',
      viz_type: VizType.QaVisual,
    },
    width: 720,
    height: 440,
    queriesData: [{ data: [] }],
    theme: supersetTheme,
  }) as unknown as QaVisualChartProps;

  render(
    <Provider store={mockStore}>
      <ThemeProvider theme={supersetTheme}>
        <QaVisual {...transformProps(props)} />
      </ThemeProvider>
    </Provider>,
  );

  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Top 10 dept by hours' }),
    ).toBeTruthy(),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Top 10 dept by hours' }));
  await waitFor(() => expect(screen.getByText(/deterministic/i)).toBeTruthy());
  expect(screen.getByText('Eng / A|Sales / B')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'KPI' }));
  expect(screen.getByText('1.2k')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'TABLE' }));
  expect(screen.getByText('Eng')).toBeTruthy();
  expect(screen.getByText('900')).toBeTruthy();

  spy.mockRestore();
});
