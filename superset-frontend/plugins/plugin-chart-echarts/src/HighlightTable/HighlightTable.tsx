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
import { MouseEvent, useCallback, useMemo } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import {
  BinaryQueryObjectFilterClause,
  buildRowCellTipContent,
  CellTipContent,
  QueryFormColumn,
  QueryObjectFilterClause,
  RowTipCell,
  useCellTip,
} from '@superset-ui/core';
import { HighlightTableTransformedProps } from './types';

const Wrapper = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const LegendBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 8px;
  font-size: 11px;
  color: ${({ theme }) => theme.colorTextSecondary};
  flex-shrink: 0;
`;

const GradientRamp = styled.div<{ $gradient: string }>`
  width: 140px;
  height: 10px;
  border-radius: 3px;
  background: ${({ $gradient }) => $gradient};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
`;

const ScrollContainer = styled.div`
  flex: 1 1 auto;
  overflow: auto;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  border-radius: ${({ theme }) => theme.borderRadius}px;
  scrollbar-width: thin;
  scrollbar-color: ${({ theme }) =>
    `${theme.colorBorder} ${theme.colorBgContainer}`};
`;

const StyledTable = styled.table<{ $compact: boolean }>`
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: ${({ $compact }) => ($compact ? 11.5 : 12.5)}px;

  th,
  td {
    padding: ${({ $compact }) => ($compact ? '4px 8px' : '7px 10px')};
    border-right: 1px solid ${({ theme }) => theme.colorBorderSecondary};
    border-bottom: 1px solid ${({ theme }) => theme.colorBorderSecondary};
    white-space: nowrap;
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: ${({ theme }) => theme.colorFillAlter};
    color: ${({ theme }) => theme.colorText};
    font-weight: 600;
    text-align: right;
  }

  thead th.hsc-ht-dim-header {
    text-align: left;
    z-index: 3;
    left: 0;
  }

  td.hsc-ht-dim {
    position: sticky;
    left: 0;
    z-index: 1;
    background: ${({ theme }) => theme.colorBgContainer};
    font-weight: 500;
    text-align: left;
  }

  td.hsc-ht-val {
    text-align: right;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition: filter 0.12s ease;
  }

  td.hsc-ht-val:hover {
    filter: brightness(0.96);
  }

  td.hsc-ht-total,
  tr.hsc-ht-total-row td {
    background: ${({ theme }) => theme.colorFillQuaternary};
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  tr.hsc-ht-total-row td.hsc-ht-dim {
    text-align: left;
    background: ${({ theme }) => theme.colorFillAlter};
  }
`;

export default function HighlightTable(props: HighlightTableTransformedProps) {
  const {
    width,
    height,
    matrix,
    emitCrossFilters,
    setDataMask,
    onContextMenu,
    groupbyColumns,
    xAxisColumn,
    selectedFilterKeys,
    filterMap,
  } = props;
  const theme = useTheme();

  const toggleFilter = useCallback(
    (key: string) => {
      if (!emitCrossFilters) {
        return;
      }
      const cols: QueryFormColumn[] = [
        ...groupbyColumns,
        ...(xAxisColumn ? [xAxisColumn] : []),
      ];
      if (!cols.length || !filterMap[key]) {
        return;
      }
      const already = selectedFilterKeys.includes(key);
      const nextKeys = already
        ? selectedFilterKeys.filter(k => k !== key)
        : [key];
      const filters: QueryObjectFilterClause[] = [];

      if (nextKeys.length > 0) {
        cols.forEach((col, colIdx) => {
          const vals = nextKeys
            .map(k => filterMap[k]?.[colIdx])
            .filter(v => v !== undefined);
          if (!vals.length) return;
          if (vals.every(v => v === null)) {
            filters.push({ col, op: 'IS NULL' });
          } else {
            filters.push({
              col,
              op: 'IN',
              val: vals as (string | number | boolean)[],
            });
          }
        });
      }

      setDataMask({
        extraFormData: { filters },
        filterState: {
          value: nextKeys.length ? nextKeys : null,
          selectedValues: nextKeys.length ? nextKeys : null,
        },
      });
    },
    [
      emitCrossFilters,
      filterMap,
      groupbyColumns,
      selectedFilterKeys,
      setDataMask,
      xAxisColumn,
    ],
  );

  // Wired to shared Tableau-style hover + click-pin cell card
  const getTipContent = useCallback(
    (cellEl: Element): CellTipContent | null => {
      const ri = Number(cellEl.getAttribute('data-tip-ri'));
      const ci = Number(cellEl.getAttribute('data-tip-ci'));
      const row = matrix.rows[ri];
      if (!row) return null;

      if (ci < matrix.dimLabels.length) {
        const rowCells: RowTipCell[] = [
          ...matrix.dimLabels.map((lbl, idx) => ({
            label: lbl,
            value: row.dimValues[idx] ?? '',
            isMetric: false,
          })),
          ...row.cells.map(c => ({
            label: c.colLabel,
            value: c.formattedValue,
            isMetric: true,
          })),
        ];
        return buildRowCellTipContent(rowCells, ci);
      }

      const cellIdx = ci - matrix.dimLabels.length;
      const cell = row.cells[cellIdx];
      if (!cell) return null;

      const dimensions = matrix.dimLabels.map((lbl, idx) => ({
        label: lbl,
        value: row.dimValues[idx] ?? '',
      }));
      if (xAxisColumn) {
        dimensions.push({ label: t('Column'), value: cell.colLabel });
      }
      const shares = [];
      if (cell.rowSharePct) {
        shares.push({ label: t('% of Row'), value: cell.rowSharePct });
      }
      if (cell.colSharePct) {
        shares.push({ label: t('% of Column'), value: cell.colSharePct });
      }
      if (cell.tableSharePct) {
        shares.push({ label: t('% of Total'), value: cell.tableSharePct });
      }

      return {
        dimensions,
        metric: {
          label: cell.metricLabel || matrix.metricTitle,
          value: cell.formattedValue,
        },
        shares,
      };
    },
    [matrix, xAxisColumn],
  );

  const cellTip = useCellTip({
    cellSelector: 'td[data-tip-ri]',
    getContent: getTipContent,
  });

  const handleContextMenu = useCallback(
    (
      e: MouseEvent<HTMLTableCellElement>,
      drillFilters: BinaryQueryObjectFilterClause[],
    ) => {
      if (!onContextMenu) return;
      e.preventDefault();
      e.stopPropagation();
      onContextMenu(e.clientX, e.clientY, {
        drillToDetail: drillFilters,
      });
    },
    [onContextMenu],
  );

  const hasSelection = selectedFilterKeys.length > 0;
  const colOffset = matrix.dimLabels.length;

  const emptyState = useMemo(
    () => (
      <div
        style={{
          padding: 24,
          color: theme.colorTextSecondary,
          textAlign: 'center',
        }}
      >
        {t('No data to display')}
      </div>
    ),
    [theme.colorTextSecondary],
  );

  return (
    <Wrapper $width={width} $height={height}>
      {matrix.showColorLegend && (
        <LegendBar>
          <span>{matrix.legendMinLabel}</span>
          <GradientRamp $gradient={matrix.legendGradientCss} />
          {matrix.legendMidLabel !== undefined && (
            <span>
              {t('Mid')}: {matrix.legendMidLabel}
            </span>
          )}
          <span>{matrix.legendMaxLabel}</span>
        </LegendBar>
      )}
      <ScrollContainer
        onMouseMove={cellTip.onMouseMove}
        onMouseLeave={cellTip.onMouseLeave}
        onClickCapture={cellTip.onClickCapture}
      >
        {matrix.rows.length === 0 ? (
          emptyState
        ) : (
          <StyledTable
            $compact={matrix.compact}
            className="hsc-highlight-table"
          >
            <thead>
              <tr>
                {matrix.dimLabels.map((lbl, idx) => (
                  <th key={`dim-${idx}`} className="hsc-ht-dim-header">
                    {lbl}
                  </th>
                ))}
                {matrix.colHeaders.map(ch => (
                  <th key={ch.colKey}>{ch.label}</th>
                ))}
                {matrix.showRowTotals && <th>{t('Row Total')}</th>}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row, rIdx) => {
                const rowSelected = selectedFilterKeys.includes(row.rowKey);
                return (
                  <tr key={row.rowKey}>
                    {row.dimValues.map((dv, dIdx) => (
                      <td
                        key={`d-${dIdx}`}
                        className="hsc-ht-dim"
                        data-tip-ri={rIdx}
                        data-tip-ci={dIdx}
                        style={{
                          cursor: emitCrossFilters ? 'pointer' : undefined,
                          outline: rowSelected
                            ? `2px solid ${theme.colorPrimary}`
                            : undefined,
                          outlineOffset: -2,
                        }}
                        onClick={() => toggleFilter(row.rowKey)}
                        onContextMenu={e =>
                          handleContextMenu(e, row.drillFilters)
                        }
                      >
                        {dv}
                      </td>
                    ))}
                    {row.cells.map((cell, cIdx) => {
                      const isCellSelected = selectedFilterKeys.includes(
                        cell.filterKey,
                      );
                      const dimmed =
                        hasSelection && !isCellSelected && !rowSelected;
                      return (
                        <td
                          key={cell.colKey}
                          className="hsc-ht-val"
                          data-tip-ri={rIdx}
                          data-tip-ci={colOffset + cIdx}
                          style={{
                            backgroundColor: cell.bgColor ?? undefined,
                            color: cell.textColor ?? theme.colorText,
                            opacity: dimmed ? 0.35 : 1,
                            outline: isCellSelected
                              ? `2px solid ${theme.colorPrimary}`
                              : undefined,
                            outlineOffset: -2,
                          }}
                          onClick={() => toggleFilter(cell.filterKey)}
                          onContextMenu={e =>
                            handleContextMenu(e, cell.drillFilters)
                          }
                        >
                          {cell.formattedValue}
                        </td>
                      );
                    })}
                    {matrix.showRowTotals && (
                      <td className="hsc-ht-total">{row.formattedRowTotal}</td>
                    )}
                  </tr>
                );
              })}
              {matrix.showColTotals && (
                <tr className="hsc-ht-total-row">
                  <td
                    className="hsc-ht-dim"
                    colSpan={Math.max(1, matrix.dimLabels.length)}
                  >
                    {t('Column Total')}
                  </td>
                  {matrix.colHeaders.map(ch => (
                    <td key={`tot-${ch.colKey}`}>{ch.formattedColTotal}</td>
                  ))}
                  {matrix.showRowTotals && (
                    <td>
                      {matrix.showGrandTotal ? matrix.formattedGrandTotal : ''}
                    </td>
                  )}
                </tr>
              )}
              {!matrix.showColTotals && matrix.showGrandTotal && (
                <tr className="hsc-ht-total-row">
                  <td
                    className="hsc-ht-dim"
                    colSpan={Math.max(
                      1,
                      matrix.dimLabels.length +
                        matrix.colHeaders.length -
                        (matrix.showRowTotals ? 0 : 1),
                    )}
                  >
                    {t('Grand Total')}
                  </td>
                  <td>{matrix.formattedGrandTotal}</td>
                </tr>
              )}
            </tbody>
          </StyledTable>
        )}
      </ScrollContainer>
    </Wrapper>
  );
}
