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
import '@testing-library/jest-dom';
import {
  buildRowCellTipContent,
  cellTipText,
  CellTipContent,
  isCellTipPinned,
  limitCellTipLines,
  useCellTip,
} from './cellTip';

const ROW = [
  { label: 'Region', value: 'North', isMetric: false },
  { label: 'City', value: 'Oslo', isMetric: false },
  { label: 'Hours', value: '12.50', isMetric: true },
  { label: 'Cost', value: '300', isMetric: true },
];

const getCard = () =>
  document.querySelector<HTMLElement>('.hsc-cell-tooltip') as HTMLElement;
// the lines and the close button sit in the card's shadow root
const getPart = (selector: string) =>
  getCard().shadowRoot?.querySelector<HTMLElement>(selector) as HTMLElement;
const getLines = () =>
  Array.from(
    getCard().shadowRoot?.querySelectorAll('.hsc-cell-tooltip-body > div') ??
      [],
  ).map(line => line.textContent);

afterEach(() => {
  document.querySelector('.hsc-cell-tooltip')?.remove();
});

test('buildRowCellTipContent on a metric cell lists the dimensions and that metric', () => {
  expect(buildRowCellTipContent(ROW, 2)).toEqual({
    dimensions: [
      { label: 'Region', value: 'North' },
      { label: 'City', value: 'Oslo' },
    ],
    metric: { label: 'Hours', value: '12.50' },
    shares: [],
  });
});

test('buildRowCellTipContent on a dimension cell marks it and lists the metrics of the row', () => {
  expect(buildRowCellTipContent(ROW, 1)).toEqual({
    dimensions: [
      { label: 'Region', value: 'North' },
      { label: 'City', value: 'Oslo', bold: true },
    ],
    metric: null,
    shares: [
      { label: 'Hours', value: '12.50' },
      { label: 'Cost', value: '300' },
    ],
  });
});

test('buildRowCellTipContent leaves out empty cells and gives nothing for an unknown or empty row', () => {
  expect(buildRowCellTipContent(ROW, 9)).toBeNull();
  expect(
    buildRowCellTipContent([{ label: '', value: '', isMetric: false }], 0),
  ).toBeNull();
  const content = buildRowCellTipContent(
    [
      { label: 'Region', value: 'North', isMetric: false },
      { label: '', value: '', isMetric: false },
      { label: 'Hours', value: '', isMetric: true },
    ],
    2,
  );
  // an empty metric cell still says where it is, without a value line
  expect(content).toEqual({
    dimensions: [{ label: 'Region', value: 'North' }],
    metric: null,
    shares: [],
  });
});

test('limitCellTipLines cuts a long list, says how many are left and keeps the bold line', () => {
  const lines = Array.from({ length: 20 }, (_, i) => ({
    label: `c${i}`,
    value: String(i),
    ...(i === 17 ? { bold: true } : {}),
  }));
  expect(limitCellTipLines(lines.slice(0, 5), 12)).toHaveLength(5);
  const cut = limitCellTipLines(lines, 12);
  expect(cut).toHaveLength(13);
  expect(cut[11]).toEqual({ label: 'c17', value: '17', bold: true });
  expect(cut[12]).toEqual({ label: '', value: '+ 8 more' });
});

test('cellTipText gives plain text, also for a value that holds markup', () => {
  expect(cellTipText(null)).toBe('');
  expect(cellTipText(12.5)).toBe('12.5');
  expect(cellTipText('<b>a</b>')).toBe('<b>a</b>');
  expect(cellTipText('<a href="#">Oslo &amp; Bergen</a> ', true)).toBe(
    'Oslo & Bergen',
  );
});

function Table({
  getContent,
  onCellClick,
}: {
  getContent: (cell: Element) => CellTipContent | null;
  onCellClick?: () => void;
}) {
  const tip = useCellTip({ cellSelector: 'td[data-ci]', getContent });
  return (
    <div
      data-test="table"
      onMouseMove={tip.onMouseMove}
      onMouseLeave={tip.onMouseLeave}
      onClickCapture={tip.onClickCapture}
    >
      <table>
        <thead>
          <tr>
            <th>Region</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            {ROW.map((cell, index) => (
              <td
                key={cell.label}
                data-ci={index}
                onClick={event => {
                  // a cell's own handler may stop the event; the card still pins
                  event.stopPropagation();
                  onCellClick?.();
                }}
              >
                {cell.value}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const rowContent = (cell: Element) =>
  buildRowCellTipContent(ROW, Number(cell.getAttribute('data-ci')));

test('useCellTip shows the card on hover and hides it on leave, over a header and for a cell without content', () => {
  const { container, getByTestId } = render(
    <Table
      getContent={cell =>
        cell.getAttribute('data-ci') === '3' ? null : rowContent(cell)
      }
    />,
  );
  const cells = container.querySelectorAll('td');
  expect(document.querySelector('.hsc-cell-tooltip')).toBeNull();

  fireEvent.mouseMove(cells[2], { clientX: 20, clientY: 30 });
  expect(getCard()).toHaveStyle({
    display: 'block',
    pointerEvents: 'none',
    left: '34px',
    top: '44px',
  });
  expect(getLines()).toEqual([
    'Region: North',
    'City: Oslo',
    '',
    'Hours: 12.50',
  ]);
  // the first version's class stays, for selectors written against it
  expect(getCard()).toHaveClass('hsc-pivot-tooltip');

  fireEvent.mouseMove(container.querySelector('th') as HTMLElement);
  expect(getCard()).toHaveStyle({ display: 'none' });
  fireEvent.mouseMove(cells[2], { clientX: 20, clientY: 30 });
  fireEvent.mouseMove(cells[3], { clientX: 20, clientY: 30 });
  expect(getCard()).toHaveStyle({ display: 'none' });
  fireEvent.mouseMove(cells[0], { clientX: 20, clientY: 30 });
  expect(getCard()).toHaveStyle({ display: 'block' });
  fireEvent.mouseLeave(getByTestId('table'));
  expect(getCard()).toHaveStyle({ display: 'none' });
});

test('useCellTip pins the card on a click without taking the click from the cell', () => {
  const onCellClick = jest.fn();
  const { container, getByTestId } = render(
    <Table getContent={rowContent} onCellClick={onCellClick} />,
  );
  const cells = container.querySelectorAll('td');

  fireEvent.click(cells[2], { clientX: 100, clientY: 100 });
  expect(onCellClick).toHaveBeenCalledTimes(1);
  expect(isCellTipPinned()).toBe(true);
  expect(getCard()).toHaveAttribute('data-pinned', 'true');
  expect(getCard()).toHaveStyle({ display: 'block', pointerEvents: 'auto' });
  expect(getPart('.hsc-cell-tooltip-close')).toHaveStyle({ display: 'block' });
  // a text search of the page finds the value once, in its cell
  expect(document.body).not.toHaveTextContent('Hours: 12.50');

  // hovering elsewhere and leaving do not move or change a pinned card
  fireEvent.mouseMove(cells[0], { clientX: 5, clientY: 5 });
  fireEvent.mouseLeave(getByTestId('table'));
  expect(getCard()).toHaveStyle({ display: 'block', left: '114px' });
  expect(getLines()).toContain('Hours: 12.50');

  // another cell: the pin moves; the same cell again: it lets go
  fireEvent.click(cells[1], { clientX: 50, clientY: 50 });
  expect(getLines()).toEqual([
    'Region: North',
    'City: Oslo',
    '',
    'Hours: 12.50',
    'Cost: 300',
  ]);
  fireEvent.click(cells[1], { clientX: 50, clientY: 50 });
  expect(isCellTipPinned()).toBe(false);
  expect(getCard()).toHaveStyle({ display: 'none', pointerEvents: 'none' });
});

test('useCellTip closes a pinned card on Escape, on a click elsewhere and when its table scrolls', () => {
  jest.useFakeTimers();
  try {
    const { container, getByTestId } = render(
      <Table getContent={rowContent} />,
    );
    const cell = container.querySelectorAll('td')[2];
    const outside = document.createElement('div');
    document.body.appendChild(outside);

    fireEvent.click(cell, { clientX: 5, clientY: 5 });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(isCellTipPinned()).toBe(false);
    expect(getLines()).toEqual([]);

    fireEvent.click(cell, { clientX: 5, clientY: 5 });
    // inside the card: selecting its text keeps it, the button closes it
    fireEvent.click(getPart('.hsc-cell-tooltip-body'));
    jest.runAllTimers();
    expect(isCellTipPinned()).toBe(true);
    fireEvent.click(getPart('.hsc-cell-tooltip-close'));
    expect(isCellTipPinned()).toBe(false);

    fireEvent.click(cell, { clientX: 5, clientY: 5 });
    jest.runAllTimers();
    expect(isCellTipPinned()).toBe(true);
    fireEvent.click(outside);
    jest.runAllTimers();
    expect(isCellTipPinned()).toBe(false);
    expect(getCard()).toHaveStyle({ display: 'none' });

    fireEvent.click(cell, { clientX: 5, clientY: 5 });
    // another part of the page scrolling leaves the pin alone
    fireEvent.scroll(outside);
    expect(isCellTipPinned()).toBe(true);
    fireEvent.scroll(getByTestId('table'));
    expect(isCellTipPinned()).toBe(false);
    outside.remove();
  } finally {
    jest.useRealTimers();
  }
});

test('useCellTip removes its card when the table goes away', () => {
  const { container, unmount } = render(<Table getContent={rowContent} />);
  fireEvent.click(container.querySelectorAll('td')[2], {
    clientX: 5,
    clientY: 5,
  });
  expect(isCellTipPinned()).toBe(true);
  unmount();
  expect(isCellTipPinned()).toBe(false);
  expect(getCard()).toHaveStyle({ display: 'none' });
});

test('useCellTip takes the place of a native title while its card is open', () => {
  const { container } = render(<Table getContent={rowContent} />);
  const cell = container.querySelectorAll('td')[2];
  cell.setAttribute('title', '12.5');
  fireEvent.mouseMove(cell, { clientX: 5, clientY: 5 });
  expect(cell).not.toHaveAttribute('title');
  expect(cell).toHaveAttribute('data-tip-title', '12.5');
});
