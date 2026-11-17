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
import { useCallback, useMemo, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import { BinaryQueryObjectFilterClause } from '@superset-ui/core';
import {
  WaffleCategoryItem,
  WaffleCellData,
  WaffleTransformedProps,
} from './types';

const Outer = styled.div<{ $width: number; $height: number }>`
  position: relative;
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  padding: 10px 14px;
  box-sizing: border-box;
  overflow: hidden;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
  margin-bottom: 6px;
`;

const BigStat = styled.span`
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

const SubStat = styled.span`
  font-size: 12px;
  color: ${({ theme }) => theme.colorTextSecondary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const BodyRow = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
`;

const SvgWrap = styled.div`
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const LegendCol = styled.div`
  width: 176px;
  max-width: 42%;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 4px;
  scrollbar-width: thin;
`;

const LegendItem = styled.button<{
  $selected: boolean;
  $dimmed: boolean;
  $clickable: boolean;
}>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  border: 1px solid
    ${({ theme, $selected }) =>
      $selected ? theme.colorPrimary : 'transparent'};
  background: ${({ theme, $selected }) =>
    $selected ? theme.colorPrimaryBg : 'transparent'};
  border-radius: 6px;
  padding: 4px 6px;
  text-align: left;
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  opacity: ${({ $dimmed }) => ($dimmed ? 0.42 : 1)};
  transition:
    opacity 0.14s ease,
    background 0.14s ease;

  &:hover {
    background: ${({ theme }) => theme.colorFillTertiary};
  }
`;

const Swatch = styled.span<{ $color: string; $round: boolean }>`
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  border-radius: ${({ $round }) => ($round ? '50%' : '2px')};
  background: ${({ $color }) => $color};
`;

const LegendText = styled.span`
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: ${({ theme }) => theme.colorText};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const LegendPct = styled.span`
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const FloatingTip = styled.div`
  position: fixed;
  z-index: 9999;
  pointer-events: none;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.4;
  background: ${({ theme }) => theme.colorBgElevated};
  color: ${({ theme }) => theme.colorText};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
`;

const EmptyBox = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colorTextSecondary};
  font-size: 13px;
`;

export default function Waffle(props: WaffleTransformedProps) {
  const theme = useTheme();
  const {
    width,
    height,
    gridRows,
    gridCols,
    cellShape,
    isGoalMode,
    goalPct,
    goalTotalValue,
    goalTargetValue,
    metricLabel,
    groupbyColumns,
    categories,
    cells,
    showLegend,
    showHeaderSummary,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [tipPos, setTipPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCell, setHoveredCell] = useState<WaffleCellData | null>(null);

  const canCrossFilter = Boolean(
    emitCrossFilters && !isGoalMode && groupbyColumns.length > 0,
  );

  const handleToggleCategory = useCallback(
    (cat: WaffleCategoryItem | undefined) => {
      if (!canCrossFilter || !cat || cat.key === '__other') return;
      if (cat.selected) {
        setDataMask({
          extraFormData: {},
          filterState: { value: undefined, selectedValues: [] },
        });
        return;
      }
      const clauses: BinaryQueryObjectFilterClause[] = groupbyColumns.map(
        col => ({
          col,
          op: '==',
          val: cat.filters[col],
        }),
      );
      setDataMask({
        extraFormData: { filters: clauses },
        filterState: {
          value: [cat.label],
          selectedValues: [cat.key],
        },
      });
    },
    [canCrossFilter, groupbyColumns, setDataMask],
  );

  const catByKey = useMemo(
    () => new Map(categories.map(c => [c.key, c])),
    [categories],
  );

  if (!cells.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>{t('No data available for Waffle Chart')}</EmptyBox>
      </Outer>
    );
  }

  const headerH = showHeaderSummary ? 34 : 0;
  const legendReserveW = showLegend && width >= 300 ? 185 : 0;
  const availW = Math.max(80, width - 28 - legendReserveW);
  const availH = Math.max(80, height - 20 - headerH);
  const gap = 3;
  const cellSize = Math.max(
    4,
    Math.min(
      Math.floor((availW - gap * (gridCols - 1)) / gridCols),
      Math.floor((availH - gap * (gridRows - 1)) / gridRows),
    ),
  );
  const svgW = gridCols * cellSize + (gridCols - 1) * gap;
  const svgH = gridRows * cellSize + (gridRows - 1) * gap;
  const radius =
    cellShape === 'circle'
      ? cellSize / 2
      : cellShape === 'square'
        ? 1.5
        : Math.max(2, Math.round(cellSize * 0.22));

  const topCat = categories[0];

  return (
    <Outer
      $width={width}
      $height={height}
      onMouseLeave={() => {
        setHoveredKey(null);
        setHoveredCell(null);
      }}
    >
      {showHeaderSummary && (
        <HeaderRow>
          <BigStat>
            {isGoalMode
              ? `${goalPct.toFixed(1)}%`
              : topCat
                ? `${topCat.label}: ${topCat.pct.toFixed(1)}%`
                : ''}
          </BigStat>
          <SubStat>
            {isGoalMode
              ? `${formatter(goalTotalValue)} / ${formatter(goalTargetValue)}`
              : `${t('Total')}: ${formatter(goalTotalValue)}`}
          </SubStat>
        </HeaderRow>
      )}

      <BodyRow>
        <SvgWrap>
          <svg
            width={svgW}
            height={svgH}
            viewBox={`0 0 ${svgW} ${svgH}`}
            role="img"
            aria-label={t('Waffle Chart')}
            data-test="waffle-svg"
          >
            {cells.map(cell => {
              const x = cell.col * (cellSize + gap);
              const y = cell.row * (cellSize + gap);
              const isHoverGroup = hoveredKey === cell.categoryKey;
              const fill = cell.isUnfilled
                ? theme.colorFillSecondary || '#e5e7eb'
                : cell.color;
              const opacity = cell.isUnfilled
                ? 0.45
                : cell.dimmed
                  ? 0.28
                  : hoveredKey && !isHoverGroup
                    ? 0.45
                    : 1;
              return (
                <rect
                  key={cell.index}
                  x={x}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  rx={radius}
                  ry={radius}
                  fill={fill}
                  opacity={opacity}
                  stroke={
                    cell.selected || isHoverGroup ? theme.colorText : 'none'
                  }
                  strokeWidth={cell.selected || isHoverGroup ? 1.4 : 0}
                  style={{
                    cursor:
                      canCrossFilter &&
                      !cell.isUnfilled &&
                      cell.categoryKey !== '__other'
                        ? 'pointer'
                        : 'default',
                    transition: 'opacity 120ms ease',
                  }}
                  onMouseEnter={e => {
                    setHoveredKey(cell.categoryKey);
                    setHoveredCell(cell);
                    setTipPos({ x: e.clientX, y: e.clientY });
                  }}
                  onMouseMove={e => {
                    setTipPos({ x: e.clientX, y: e.clientY });
                  }}
                  onClick={() =>
                    handleToggleCategory(catByKey.get(cell.categoryKey))
                  }
                />
              );
            })}
          </svg>
        </SvgWrap>

        {showLegend && legendReserveW > 0 && (
          <LegendCol>
            {categories.map(cat => {
              const dimmed =
                (categories.some(c => c.selected) && !cat.selected) ||
                (hoveredKey !== null && hoveredKey !== cat.key);
              return (
                <LegendItem
                  key={cat.key}
                  type="button"
                  $selected={cat.selected}
                  $dimmed={dimmed}
                  $clickable={canCrossFilter && cat.key !== '__other'}
                  onMouseEnter={() => setHoveredKey(cat.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => handleToggleCategory(cat)}
                >
                  <Swatch $color={cat.color} $round={cellShape === 'circle'} />
                  <LegendText title={cat.label}>{cat.label}</LegendText>
                  <LegendPct>{cat.pct.toFixed(1)}%</LegendPct>
                </LegendItem>
              );
            })}
          </LegendCol>
        )}
      </BodyRow>

      {hoveredCell && tipPos && (
        <FloatingTip
          style={{
            left: Math.min(window.innerWidth - 210, tipPos.x + 12),
            top: Math.max(8, tipPos.y - 46),
          }}
        >
          <div style={{ fontWeight: 600 }}>{hoveredCell.label}</div>
          <div>
            {metricLabel || t('Value')}: {formatter(hoveredCell.value)} (
            {hoveredCell.pct.toFixed(1)}%)
          </div>
          <div style={{ fontSize: 11, color: theme.colorTextSecondary }}>
            {hoveredCell.cells} / {gridRows * gridCols} {t('squares')}
          </div>
        </FloatingTip>
      )}
    </Outer>
  );
}
