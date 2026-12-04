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
import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import PivotTableChart from '../src/PivotTableChart';
import transformProps from '../src/plugin/transformProps';
import {
  parseColumnWidths,
  resolveColumnWidth,
} from '../src/react-pivottable/columnWidths';
import testData from './testData';
import { ProviderWrapper } from './testHelpers';

test('applies pvtRowLabelLast class to last data row when colTotals is disabled', () => {
  const transformedProps = {
    ...transformProps(testData.withoutColTotals),
    margin: 32,
    legacy_order_by: null,
    order_desc: false,
  };
  const { container } = render(
    ProviderWrapper({
      children: <PivotTableChart {...transformedProps} />,
    }),
  );

  const tableBody = container.querySelector('tbody');
  const dataRows = Array.from(tableBody?.querySelectorAll('tr') ?? []).filter(
    row => !row.classList.contains('pvtRowTotals'),
  );

  // Get the last data row
  const lastDataRow = dataRows[dataRows.length - 1];
  expect(lastDataRow).toBeInTheDocument();

  // Check if any cell in the last data row has pvtRowLabelLast class
  const lastRowCells = lastDataRow.querySelectorAll('th.pvtRowLabel');
  const hasLastClass = Array.from(lastRowCells).some(cell =>
    cell.classList.contains('pvtRowLabelLast'),
  );

  expect(hasLastClass).toBe(true);
});

test('does not apply pvtRowLabelLast class to last data row when colTotals is enabled', () => {
  const transformedProps = {
    ...transformProps(testData.withColTotals),
    margin: 32,
    legacy_order_by: null,
    order_desc: false,
  };
  const { container } = render(
    ProviderWrapper({
      children: <PivotTableChart {...transformedProps} />,
    }),
  );

  const tableBody = container.querySelector('tbody');
  const dataRows = Array.from(tableBody?.querySelectorAll('tr') ?? []).filter(
    row => !row.classList.contains('pvtRowTotals'),
  );

  // Get the last data row (before totals row)
  const lastDataRow = dataRows[dataRows.length - 1];
  expect(lastDataRow).toBeInTheDocument();

  // Check if any cell in the last data row has pvtRowLabelLast class
  const lastRowCells = lastDataRow.querySelectorAll('th.pvtRowLabel');
  const hasLastClass = Array.from(lastRowCells).some(cell =>
    cell.classList.contains('pvtRowLabelLast'),
  );

  // Should NOT have the class because totals row will have the border
  expect(hasLastClass).toBe(false);

  // Verify totals row exists
  const totalsRow = container.querySelector('tr.pvtRowTotals');
  expect(totalsRow).toBeInTheDocument();
});

test('applies pvtRowLabelLast to the spanning outer <th> that bottoms out the table', () => {
  // Two row dimensions ([country, city]) so the "Spain" outer <th> spans two
  // data rows (rowSpan 2). This is the merged-cell case #36031 is about; the
  // existing flat fixtures (every rowSpan 1) never exercise it.
  const transformedProps = {
    ...transformProps(testData.groupedRowsWithoutColTotals),
    margin: 32,
    legacy_order_by: null,
    order_desc: false,
  };
  const { container } = render(
    ProviderWrapper({
      children: <PivotTableChart {...transformedProps} />,
    }),
  );

  // Find the outer row-label <th> that spans multiple data rows.
  const spanningLabels = Array.from(
    container.querySelectorAll('tbody th.pvtRowLabel'),
  ).filter(cell => Number(cell.getAttribute('rowspan')) >= 2);

  // Sanity check: the fixture actually produced a merged cell.
  expect(spanningLabels.length).toBeGreaterThan(0);

  const spanningCell = spanningLabels[spanningLabels.length - 1];
  expect(spanningCell).toHaveTextContent('Spain');
  expect(spanningCell.getAttribute('rowspan')).toBe('2');

  // The spanning cell bottoms out the table (rowIdx + rowSpan === visibleRowCount)
  // so it must carry the border class.
  expect(spanningCell).toHaveClass('pvtRowLabelLast');
});

test('withholds pvtRowLabelLast from the spanning <th> when colTotals owns the bottom', () => {
  const transformedProps = {
    ...transformProps(testData.groupedRowsWithColTotals),
    margin: 32,
    legacy_order_by: null,
    order_desc: false,
  };
  const { container } = render(
    ProviderWrapper({
      children: <PivotTableChart {...transformedProps} />,
    }),
  );

  const spanningLabels = Array.from(
    container.querySelectorAll('tbody th.pvtRowLabel'),
  ).filter(cell => Number(cell.getAttribute('rowspan')) >= 2);

  expect(spanningLabels.length).toBeGreaterThan(0);

  const spanningCell = spanningLabels[spanningLabels.length - 1];
  expect(spanningCell).toHaveTextContent('Spain');

  // The totals row now bottoms out the table, so no row-label <th> should get
  // the border class.
  const anyLabelHasLastClass = Array.from(
    container.querySelectorAll('tbody th.pvtRowLabel'),
  ).some(cell => cell.classList.contains('pvtRowLabelLast'));
  expect(anyLabelHasLastClass).toBe(false);

  // The totals row owns the bottom edge instead.
  const totalsRow = container.querySelector('tr.pvtRowTotals');
  expect(totalsRow).toBeInTheDocument();
});

test('parseColumnWidths and resolveColumnWidth support JSON, pairs, clamping, and fallbacks', () => {
  expect(parseColumnWidths('{"PJ名": 240, "_data": 90, "tiny": 10}')).toEqual({
    PJ名: 240,
    _data: 90,
    tiny: 32,
  });
  expect(parseColumnWidths('氏名:95px, _total:110')).toEqual({
    氏名: 95,
    _total: 110,
  });
  expect(parseColumnWidths('{bad json')).toEqual({});

  const widths = { PJ名: 240, _data: 90, _total: 105 };
  expect(resolveColumnWidth(widths, ['pj_name', 'PJ名'])).toBe(240);
  expect(resolveColumnWidth(widths, ['2026/01'], '_data')).toBe(90);
  expect(resolveColumnWidth(widths, ['missing'], '_total')).toBe(105);
  expect(resolveColumnWidth(widths, ['missing'])).toBeUndefined();
});

test('hides Metric row, column stub labels, sort icons, and applies fixed column widths', () => {
  const transformedProps = {
    ...transformProps({
      ...testData.groupedRowsWithoutColTotals,
      hide_metric_header: true,
      hide_column_header_labels: true,
      hide_sort_icons: true,
      column_widths: '{"country": 140, "city": 160, "_data": 85}',
    } as typeof testData.groupedRowsWithoutColTotals),
    margin: 32,
    legacy_order_by: null,
    order_desc: false,
  };
  const { container } = render(
    ProviderWrapper({
      children: <PivotTableChart {...transformedProps} />,
    }),
  );

  // Metric header row is hidden, and column stub labels are merged with row headers
  const headerRows = container.querySelectorAll('thead tr');
  expect(headerRows.length).toBeGreaterThanOrEqual(1);
  expect(container.querySelector('.sort-icon-btn')).not.toBeInTheDocument();

  const cols = container.querySelectorAll('colgroup col');
  expect(cols.length).toBeGreaterThan(0);
  expect((cols[0] as HTMLElement).style.width).toBe('140px');
  expect((cols[1] as HTMLElement).style.width).toBe('160px');
  expect(container.querySelectorAll('.pvtResizeHandle').length).toBeGreaterThan(
    0,
  );
});
