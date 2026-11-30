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
import { fireEvent, render } from '@testing-library/react';
import {
  CELL_TIP_CLASS,
  ChartProps,
  hideCellTip,
  VizType,
} from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';
import buildQuery from '../../src/HighlightTable/buildQuery';
import transformProps from '../../src/HighlightTable/transformProps';
import HighlightTable from '../../src/HighlightTable/HighlightTable';
import type { HighlightTableChartProps } from '../../src/HighlightTable/types';

afterEach(() => {
  hideCellTip();
});

test('HighlightTable buildQuery prepares matrix query with row and optional column dimension', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.HighlightTable,
    groupby: ['dept'],
    x_axis: 'quarter',
    metrics: ['hours'],
  });
  expect(
    q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['dept', 'quarter']);
  expect(q.queries[0].metrics).toEqual(['hours']);
});

test('HighlightTable transformProps computes diverging shading, totals, and WCAG contrast text', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.HighlightTable,
      groupby: ['dept'],
      xAxis: 'quarter',
      metrics: ['hours'],
      colorScaleType: 'diverging',
      colorMidpoint: 'zero',
      showRowTotals: true,
      showColTotals: true,
      showGrandTotal: true,
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { dept: 'Eng', quarter: 'Q1', hours: -50 },
          { dept: 'Eng', quarter: 'Q2', hours: 150 },
          { dept: 'QA', quarter: 'Q1', hours: 20 },
          { dept: 'QA', quarter: 'Q2', hours: 80 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as HighlightTableChartProps;

  const out = transformProps(props);
  expect(out.matrix.rows).toHaveLength(2);
  expect(out.matrix.colHeaders.map(c => c.label)).toEqual(['Q1', 'Q2']);
  expect(out.matrix.rows[0].formattedRowTotal).toBe('100');
  expect(out.matrix.formattedGrandTotal).toBe('200');
  expect(out.matrix.rows[0].cells[1].bgColor).toBeTruthy();
  expect(out.matrix.rows[0].cells[1].textColor).toMatch(/^#/);
});

test('HighlightTable renders interactive matrix, pins cellTip on click, and emits cross-filter', () => {
  const setDataMask = jest.fn();
  const chartProps = {
    ...new ChartProps({
      formData: {
        datasource: '1__table',
        viz_type: VizType.HighlightTable,
        groupby: ['dept'],
        xAxis: 'quarter',
        metrics: ['hours'],
        showRowTotals: true,
      },
      width: 800,
      height: 500,
      queriesData: [
        {
          data: [
            { dept: 'Eng', quarter: 'Q1', hours: 120 },
            { dept: 'Eng', quarter: 'Q2', hours: 80 },
          ],
        },
      ],
      theme: supersetTheme,
    }),
    emitCrossFilters: true,
    hooks: { setDataMask },
  } as unknown as HighlightTableChartProps;

  const transformed = transformProps(chartProps);
  const { container } = render(
    <ThemeProvider theme={supersetTheme}>
      <HighlightTable
        {...transformed}
        setDataMask={setDataMask}
        emitCrossFilters
      />
    </ThemeProvider>,
  );

  const valueCells = container.querySelectorAll('td.hsc-ht-val');
  expect(valueCells.length).toBe(2);

  fireEvent.click(valueCells[0]);
  expect(setDataMask).toHaveBeenCalledTimes(1);

  const tip = document.querySelector(`.${CELL_TIP_CLASS}`);
  expect(tip).not.toBeNull();
  expect(tip?.getAttribute('data-pinned')).toBe('true');

  // Clicking the pinned cell a second time unpins the card
  fireEvent.click(valueCells[0]);
  expect(tip?.getAttribute('data-pinned')).toBeNull();
});
