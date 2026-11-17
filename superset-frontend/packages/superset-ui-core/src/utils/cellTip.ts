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
import { useCallback, useEffect, useRef } from 'react';
import { t } from '@apache-superset/core/translation';

/**
 * HSC customization: the card that the table charts (Table, Table V2, Pivot
 * Table, Time-series Table, Enterprise Interactive Table) show for a cell, like
 * the one the bar and pie charts show for a mark.
 *
 * - Moving over a cell shows the card next to the pointer.
 * - Clicking a cell pins the card at that cell, the way a clicked mark keeps its
 *   tooltip in Tableau: it stays while the pointer moves away and while the
 *   dashboard applies the cross-filter of that click, and its text can be
 *   selected. It closes on a second click on the same cell, a click anywhere
 *   else, Escape, the close button, a scroll of the table, or when the chart is
 *   removed.
 *
 * The card is ONE element appended to `document.body` and updated through the
 * DOM, deliberately not React state: a table can have tens of thousands of
 * cells, and a state update per mouse move would re-render all of them. Its
 * lines live in a shadow root, so the page's styles (a dashboard's CSS
 * template, global button rules) do not reach them, and a text search of the
 * page finds a value once, in its cell.
 */
export const CELL_TIP_CLASS = 'hsc-cell-tooltip';
/** The first version lived in the Pivot Table only; its class stays on the card. */
const CELL_TIP_LEGACY_CLASS = 'hsc-pivot-tooltip';
const CELL_TIP_BODY_CLASS = 'hsc-cell-tooltip-body';
const CELL_TIP_CLOSE_CLASS = 'hsc-cell-tooltip-close';
const CELL_TIP_PINNED_ATTR = 'data-pinned';
const CELL_TIP_OFFSET = 14;
const CELL_TIP_EDGE = 4;
const CELL_TIP_BORDER = '1px solid rgba(128, 128, 128, 0.35)';
const CELL_TIP_PINNED_BORDER = '1px solid rgba(128, 128, 128, 0.9)';
/** More lines than this are cut, so a wide table does not fill the screen. */
export const CELL_TIP_MAX_LINES = 12;

export interface CellTipLine {
  label: string;
  value: string;
  /** Draw the value in bold although the line is not the metric line. */
  bold?: boolean;
}

export interface CellTipContent {
  /** The cell's dimensions, one line each. */
  dimensions: CellTipLine[];
  /** The bold value line; null when the cell has no value of its own. */
  metric: CellTipLine | null;
  /** Plain lines below the value line (shares of totals, the row's metrics). */
  shares: CellTipLine[];
}

/** One cell of the row the pointer is on, as the card describes it. */
export interface RowTipCell {
  label: string;
  value: string;
  isMetric: boolean;
}

/**
 * Keeps at most `max` lines and says how many were left out. A bold line (the
 * cell under the pointer) is never the one that is dropped.
 */
export function limitCellTipLines(
  lines: CellTipLine[],
  max: number = CELL_TIP_MAX_LINES,
): CellTipLine[] {
  if (lines.length <= max) {
    return lines;
  }
  const kept = lines.slice(0, max);
  const boldLater = lines.slice(max).find(line => line.bold);
  if (boldLater) {
    kept[max - 1] = boldLater;
  }
  return [
    ...kept,
    { label: '', value: t('+ %s more', String(lines.length - max)) },
  ];
}

/**
 * What the card says for a cell of a flat table, where every row has the same
 * columns. On a metric cell: the row's dimensions, then the metric in bold. On
 * a dimension cell: the row's dimensions with that one in bold, then the row's
 * metrics. A table without metrics (raw records) lists its columns the same
 * way. Cells that are empty on both sides are left out.
 */
export function buildRowCellTipContent(
  cells: RowTipCell[],
  hoveredIndex: number,
  max: number = CELL_TIP_MAX_LINES,
): CellTipContent | null {
  const hovered = cells[hoveredIndex];
  if (!hovered) {
    return null;
  }
  const filled = (cell: RowTipCell) => cell.label !== '' || cell.value !== '';
  const dimensions: CellTipLine[] = cells
    .filter(cell => !cell.isMetric && filled(cell))
    .map(cell => ({
      label: cell.label,
      value: cell.value,
      ...(cell === hovered ? { bold: true } : {}),
    }));
  if (hovered.isMetric) {
    return {
      dimensions: limitCellTipLines(dimensions, max),
      metric:
        hovered.value === ''
          ? null
          : { label: hovered.label, value: hovered.value },
      shares: [],
    };
  }
  const metrics: CellTipLine[] = cells
    .filter(cell => cell.isMetric && cell.value !== '')
    .map(cell => ({ label: cell.label, value: cell.value }));
  if (dimensions.length === 0 && metrics.length === 0) {
    return null;
  }
  return {
    dimensions: limitCellTipLines(dimensions, max),
    metric: null,
    shares: limitCellTipLines(metrics, max),
  };
}

/** The text of a cell value that may hold markup, as the card shows it. */
export function cellTipText(value: unknown, isHtml = false): string {
  if (value === null || value === undefined) {
    return '';
  }
  const text = String(value);
  if (!isHtml || !/[<&]/.test(text)) {
    return text.trim();
  }
  const parsed = new DOMParser().parseFromString(text, 'text/html');
  return (parsed.body.textContent || '').trim();
}

interface PinState {
  /** The hook instance that pinned the card. */
  owner: object;
  /** The table the pinned cell belongs to. */
  anchor: Element | null;
  /** Identifies the pinned cell, so a second click on it closes the card. */
  key: string;
}

let pinState: PinState | null = null;
/** Clicks a table handled itself; the document listener leaves those alone. */
const handledClicks = new WeakSet<Event>();
let listeningForUnpin = false;

/** The nearest ancestor background that is not transparent, if any. */
function solidBackground(el: Element | null): string | null {
  let node = el;
  while (node) {
    const bg = window.getComputedStyle(node).backgroundColor;
    if (bg && bg !== 'transparent' && !/,\s*0\)$/.test(bg)) {
      return bg;
    }
    node = node.parentElement;
  }
  return null;
}

function findCellTip(): HTMLDivElement | null {
  return document.querySelector<HTMLDivElement>(`.${CELL_TIP_CLASS}`);
}

/** A part of the card, inside its shadow root. */
function cellTipPart(el: HTMLDivElement, className: string) {
  return (el.shadowRoot ?? el).querySelector<HTMLElement>(`.${className}`);
}

/** A pinned card takes the pointer, so its text can be selected and it can be closed. */
function stylePinned(el: HTMLDivElement, pinned: boolean) {
  const close = cellTipPart(el, CELL_TIP_CLOSE_CLASS);
  if (pinned) {
    el.setAttribute(CELL_TIP_PINNED_ATTR, 'true');
  } else {
    el.removeAttribute(CELL_TIP_PINNED_ATTR);
  }
  Object.assign(el.style, {
    pointerEvents: pinned ? 'auto' : 'none',
    userSelect: pinned ? 'text' : '',
    border: pinned ? CELL_TIP_PINNED_BORDER : CELL_TIP_BORDER,
    paddingRight: pinned ? '24px' : '12px',
  });
  if (close) {
    close.style.display = pinned ? 'block' : 'none';
  }
}

/** Whether a clicked cell's card is being kept open. */
export function isCellTipPinned(): boolean {
  return pinState !== null;
}

/** Hides the card, pinned or not. */
export function hideCellTip() {
  pinState = null;
  const el = findCellTip();
  if (el) {
    stylePinned(el, false);
    el.style.display = 'none';
    // A hidden card holds no text, so nothing on the page can find a cell's
    // value in it (a text search, a screen reader, a test).
    const body = cellTipPart(el, CELL_TIP_BODY_CLASS);
    if (body) {
      body.textContent = '';
    }
  }
}

function onDocumentClick(event: MouseEvent) {
  if (!pinState) {
    return;
  }
  // The tables mark their own clicks in a React handler, which runs after
  // this capture listener, so the decision waits for the end of the dispatch.
  window.setTimeout(() => {
    if (!pinState || handledClicks.has(event)) {
      return;
    }
    const card = findCellTip();
    if (card && event.target instanceof Node && card.contains(event.target)) {
      return;
    }
    hideCellTip();
  }, 0);
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (pinState && event.key === 'Escape') {
    hideCellTip();
  }
}

/**
 * The ways out of a pinned card that no table handles: a click elsewhere and
 * Escape. The two listeners are added with the first pin and do nothing while
 * no card is pinned.
 */
function listenForUnpin() {
  if (!listeningForUnpin) {
    listeningForUnpin = true;
    document.addEventListener('click', onDocumentClick, true);
    document.addEventListener('keydown', onDocumentKeyDown, true);
  }
}

function ensureCellTip(): HTMLDivElement {
  const existing = findCellTip();
  if (existing) {
    return existing;
  }
  const el = document.createElement('div');
  el.className = `${CELL_TIP_CLASS} ${CELL_TIP_LEGACY_CLASS}`;
  el.setAttribute('role', 'tooltip');
  Object.assign(el.style, {
    position: 'fixed',
    zIndex: '10000',
    display: 'none',
    pointerEvents: 'none',
    maxWidth: '360px',
    padding: '8px 12px',
    borderRadius: '6px',
    border: CELL_TIP_BORDER,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
    fontSize: '12px',
    lineHeight: '1.6',
    overflowWrap: 'anywhere',
  });
  const close = document.createElement('button');
  close.type = 'button';
  close.className = CELL_TIP_CLOSE_CLASS;
  close.textContent = '\u00D7';
  close.setAttribute('aria-label', t('Close'));
  Object.assign(close.style, {
    display: 'none',
    position: 'absolute',
    top: '2px',
    right: '4px',
    padding: '0 4px',
    border: 'none',
    background: 'transparent',
    color: 'inherit',
    fontFamily: 'inherit',
    fontSize: '14px',
    lineHeight: '1.2',
    cursor: 'pointer',
    opacity: '0.7',
  });
  close.addEventListener('click', event => {
    event.stopPropagation();
    hideCellTip();
  });
  const body = document.createElement('div');
  body.className = CELL_TIP_BODY_CLASS;
  const root = el.attachShadow ? el.attachShadow({ mode: 'open' }) : el;
  root.appendChild(close);
  root.appendChild(body);
  document.body.appendChild(el);
  return el;
}

/** Text and background follow the table, so the card reads in any theme. */
function fillCellTip(
  el: HTMLDivElement,
  content: CellTipContent,
  table: Element,
) {
  el.style.color = window.getComputedStyle(table).color || '';
  el.style.background = solidBackground(table) ?? '#fff';
  const body = cellTipPart(el, CELL_TIP_BODY_CLASS) ?? el;
  body.textContent = '';
  const addLine = (line: CellTipLine, bold: boolean) => {
    const row = document.createElement('div');
    if (line.label) {
      const label = document.createElement('span');
      label.textContent = `${line.label}: `;
      label.style.opacity = '0.7';
      row.appendChild(label);
    }
    const value = document.createElement('span');
    value.textContent = line.value;
    if (bold) {
      value.style.fontWeight = 'bold';
    }
    row.appendChild(value);
    body.appendChild(row);
  };
  content.dimensions.forEach(line => addLine(line, Boolean(line.bold)));
  if (
    content.dimensions.length > 0 &&
    (content.metric || content.shares.length > 0)
  ) {
    const rule = document.createElement('div');
    rule.style.borderTop = CELL_TIP_BORDER;
    rule.style.margin = '4px 0';
    body.appendChild(rule);
  }
  if (content.metric) {
    addLine(content.metric, true);
  }
  content.shares.forEach(line => addLine(line, Boolean(line.bold)));
}

/** Next to the pointer, flipped to the other side when it would leave the window. */
function moveCellTip(el: HTMLDivElement, clientX: number, clientY: number) {
  el.style.display = 'block';
  const { offsetWidth: width, offsetHeight: height } = el;
  let left = clientX + CELL_TIP_OFFSET;
  let top = clientY + CELL_TIP_OFFSET;
  if (left + width > window.innerWidth - CELL_TIP_EDGE) {
    left = Math.max(CELL_TIP_EDGE, clientX - CELL_TIP_OFFSET - width);
  }
  if (top + height > window.innerHeight - CELL_TIP_EDGE) {
    top = Math.max(CELL_TIP_EDGE, clientY - CELL_TIP_OFFSET - height);
  }
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

/**
 * A cell's native `title` would open on top of the card a moment later. The
 * card says the same and more, so the attribute steps aside for it.
 */
function silenceNativeTitle(cell: Element) {
  const title = cell.getAttribute('title');
  if (title !== null) {
    cell.setAttribute('data-tip-title', title);
    cell.removeAttribute('title');
  }
}

const isEmptyContent = (content: CellTipContent | null) =>
  !content ||
  (content.dimensions.length === 0 &&
    !content.metric &&
    content.shares.length === 0);

/** The pointer event fields the card needs; React and DOM events both fit. */
export interface CellTipPointerEvent {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
  clientX: number;
  clientY: number;
  nativeEvent?: Event;
}

export interface UseCellTipOptions {
  /** Matches the elements that have a card. */
  cellSelector: string;
  /** What the card says for a cell; null for a cell without one. */
  getContent: (cell: Element) => CellTipContent | null;
}

export interface CellTipHandlers {
  onMouseMove: (event: CellTipPointerEvent) => void;
  onMouseLeave: () => void;
  /** Attach in the capture phase: a cell's own handler may stop the event. */
  onClickCapture: (event: CellTipPointerEvent) => void;
}

/**
 * The handlers a table puts on the element that contains its cells. They are
 * stable for the life of the component; `getContent` is read when it is needed,
 * so it may close over the latest props.
 */
export function useCellTip(options: UseCellTipOptions): CellTipHandlers {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const ownerRef = useRef<object>({});
  /** The cell the unpinned card describes. */
  const targetRef = useRef<Element | null>(null);
  /** The table the unpinned card belongs to. */
  const anchorRef = useRef<Element | null>(null);

  const findCell = (event: CellTipPointerEvent): Element | null => {
    const { target, currentTarget } = event;
    if (!(target instanceof Element)) {
      return null;
    }
    const cell = target.closest(optionsRef.current.cellSelector);
    if (!cell) {
      return null;
    }
    return currentTarget instanceof Node && !currentTarget.contains(cell)
      ? null
      : cell;
  };

  const hideHover = useCallback(() => {
    const shown = targetRef.current !== null;
    targetRef.current = null;
    if (shown && !pinState) {
      hideCellTip();
    }
  }, []);

  const onMouseMove = useCallback(
    (event: CellTipPointerEvent) => {
      if (pinState) {
        return;
      }
      const cell = findCell(event);
      if (!cell) {
        hideHover();
        return;
      }
      const anchor =
        event.currentTarget instanceof Element ? event.currentTarget : cell;
      if (cell !== targetRef.current) {
        const content = optionsRef.current.getContent(cell);
        if (isEmptyContent(content)) {
          hideHover();
          return;
        }
        targetRef.current = cell;
        anchorRef.current = anchor;
        silenceNativeTitle(cell);
        fillCellTip(ensureCellTip(), content as CellTipContent, anchor);
      }
      moveCellTip(ensureCellTip(), event.clientX, event.clientY);
    },
    [hideHover],
  );

  const onMouseLeave = useCallback(() => {
    hideHover();
  }, [hideHover]);

  const onClickCapture = useCallback((event: CellTipPointerEvent) => {
    const cell = findCell(event);
    if (!cell) {
      return;
    }
    const content = optionsRef.current.getContent(cell);
    if (isEmptyContent(content)) {
      return;
    }
    if (event.nativeEvent) {
      handledClicks.add(event.nativeEvent);
    }
    const key = JSON.stringify(content);
    if (
      pinState &&
      pinState.owner === ownerRef.current &&
      pinState.key === key
    ) {
      // A second click on the pinned cell lets go of it, like deselecting a mark.
      targetRef.current = null;
      hideCellTip();
      return;
    }
    const anchor =
      event.currentTarget instanceof Element ? event.currentTarget : cell;
    const el = ensureCellTip();
    silenceNativeTitle(cell);
    targetRef.current = null;
    anchorRef.current = anchor;
    pinState = { owner: ownerRef.current, anchor, key };
    listenForUnpin();
    stylePinned(el, true);
    fillCellTip(el, content as CellTipContent, anchor);
    moveCellTip(el, event.clientX, event.clientY);
  }, []);

  useEffect(() => {
    const owner = ownerRef.current;
    // A scrolled cell moves under a still pointer without any mouse event, so
    // the card would describe a cell the pointer no longer rests on. A pinned
    // card only goes when its own table (or the page around it) scrolls.
    const onScroll = (event: Event) => {
      if (!pinState) {
        hideHover();
        return;
      }
      if (pinState.owner !== owner) {
        return;
      }
      const { anchor } = pinState;
      const { target } = event;
      if (
        !anchor ||
        !(target instanceof Element) ||
        target.contains(anchor) ||
        anchor.contains(target)
      ) {
        hideCellTip();
      }
    };
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      if (pinState?.owner === owner) {
        hideCellTip();
      } else {
        hideHover();
      }
    };
  }, [hideHover]);

  return { onMouseMove, onMouseLeave, onClickCapture };
}
