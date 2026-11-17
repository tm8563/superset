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
import { getWcagContrastTextColor } from '../utils/categoricalChart';
import { HexTileCell } from '../utils/statsMath';
import {
  HexPaletteName,
  HexTileMapTransformedProps,
  HexTileShape,
} from './types';

const PALETTES: Record<
  HexPaletteName,
  {
    lo: [number, number, number];
    mid: [number, number, number];
    hi: [number, number, number];
  }
> = {
  blue: { lo: [219, 234, 254], mid: [59, 130, 246], hi: [30, 58, 138] },
  teal: { lo: [204, 251, 241], mid: [20, 184, 166], hi: [17, 94, 89] },
  amber: { lo: [254, 243, 199], mid: [245, 158, 11], hi: [146, 64, 14] },
  violet: { lo: [237, 233, 254], mid: [139, 92, 246], hi: [76, 29, 149] },
};

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map(c =>
      Math.max(0, Math.min(255, Math.round(c)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function interpolatePalette(palette: HexPaletteName, tNorm: number): string {
  const stops = PALETTES[palette] ?? PALETTES.blue;
  const clamped = Math.max(0, Math.min(1, tNorm));
  const lerp = (
    a: [number, number, number],
    b: [number, number, number],
    u: number,
  ) =>
    rgbToHex([
      a[0] + (b[0] - a[0]) * u,
      a[1] + (b[1] - a[1]) * u,
      a[2] + (b[2] - a[2]) * u,
    ]);
  return clamped <= 0.5
    ? lerp(stops.lo, stops.mid, clamped * 2)
    : lerp(stops.mid, stops.hi, (clamped - 0.5) * 2);
}

function polygonPoints(
  cx: number,
  cy: number,
  r: number,
  shape: HexTileShape,
): string {
  if (shape === 'square') {
    const s = r * 0.86;
    return [
      [cx - s, cy - s],
      [cx + s, cy - s],
      [cx + s, cy + s],
      [cx - s, cy + s],
    ]
      .map(p => p.map(v => v.toFixed(1)).join(','))
      .join(' ');
  }
  const offsetDeg = shape === 'hex_pointy' ? -30 : 0;
  const pts: string[] = [];
  for (let k = 0; k < 6; k += 1) {
    const rad = ((60 * k + offsetDeg) * Math.PI) / 180;
    pts.push(
      `${(cx + r * Math.cos(rad)).toFixed(1)},${(cy + r * Math.sin(rad)).toFixed(1)}`,
    );
  }
  return pts.join(' ');
}

const Outer = styled.div<{ $width: number; $height: number }>`
  position: relative;
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  padding: 8px 12px;
  box-sizing: border-box;
  overflow: hidden;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const SvgWrap = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const LegendRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding-top: 6px;
  flex-shrink: 0;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const ScaleBar = styled.div<{ $gradient: string }>`
  width: 150px;
  height: 10px;
  border-radius: 999px;
  background: ${({ $gradient }) => $gradient};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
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
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

export default function HexTileMap(props: HexTileMapTransformedProps) {
  const theme = useTheme();
  const {
    width,
    height,
    regionColumn,
    metricLabel,
    cells,
    minValue,
    maxValue,
    tileShape,
    colorPalette,
    showTileValues,
    showLegendBar,
    selectedKeys,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const [hovered, setHovered] = useState<HexTileCell | null>(null);
  const [tipPos, setTipPos] = useState<{ x: number; y: number } | null>(null);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const canCrossFilter = Boolean(emitCrossFilters && regionColumn);

  const handleTileClick = useCallback(
    (cell: HexTileCell) => {
      if (!canCrossFilter || cell.value === null) return;
      if (selectedSet.has(cell.key)) {
        setDataMask({
          extraFormData: {},
          filterState: { value: undefined, selectedValues: [] },
        });
        return;
      }
      setDataMask({
        extraFormData: {
          filters: [{ col: regionColumn, op: '==', val: cell.label }],
        },
        filterState: {
          value: [cell.label],
          selectedValues: [cell.key],
        },
      });
    },
    [canCrossFilter, regionColumn, selectedSet, setDataMask],
  );

  const svgW = Math.max(120, width - 24);
  const svgH = Math.max(120, height - 16 - (showLegendBar ? 26 : 0));

  const geometry = useMemo(() => {
    if (!cells.length) return { radius: 20, items: [] };

    const unitCenters = cells.map(c => {
      if (tileShape === 'hex_flat') {
        return {
          cell: c,
          ux: c.col * 1.56,
          uy: (c.row + (c.col % 2 === 1 ? 0.5 : 0)) * Math.sqrt(3) * 1.04,
        };
      }
      if (tileShape === 'square') {
        return {
          cell: c,
          ux: c.col * 1.92,
          uy: c.row * 1.92,
        };
      }
      return {
        cell: c,
        ux: (c.col + (c.row % 2 === 1 ? 0.5 : 0)) * Math.sqrt(3) * 1.04,
        uy: c.row * 1.56,
      };
    });

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    unitCenters.forEach(p => {
      minX = Math.min(minX, p.ux - 1);
      maxX = Math.max(maxX, p.ux + 1);
      minY = Math.min(minY, p.uy - 1);
      maxY = Math.max(maxY, p.uy + 1);
    });

    const spanX = Math.max(2, maxX - minX);
    const spanY = Math.max(2, maxY - minY);
    const pad = 10;
    const radius = Math.max(
      10,
      Math.min((svgW - pad * 2) / spanX, (svgH - pad * 2) / spanY),
    );
    const cxCenter = (minX + maxX) / 2;
    const cyCenter = (minY + maxY) / 2;

    return {
      radius,
      items: unitCenters.map(p => ({
        cell: p.cell,
        x: svgW / 2 + (p.ux - cxCenter) * radius,
        y: svgH / 2 + (p.uy - cyCenter) * radius,
      })),
    };
  }, [cells, svgH, svgW, tileShape]);

  if (!cells.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>
          {t('Select a Region column and Color Metric to render Hex Tile Map')}
        </EmptyBox>
      </Outer>
    );
  }

  const stops = PALETTES[colorPalette] ?? PALETTES.blue;
  const gradientCss = `linear-gradient(90deg, ${rgbToHex(stops.lo)} 0%, ${rgbToHex(stops.mid)} 50%, ${rgbToHex(stops.hi)} 100%)`;
  const valSpan = maxValue - minValue;
  const radius = geometry.radius;
  const showSecondLine = Boolean(showTileValues && radius >= 24);

  return (
    <Outer
      $width={width}
      $height={height}
      onMouseLeave={() => setHovered(null)}
    >
      <SvgWrap>
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label={t('Hex Tile Map')}
          data-test="hex-tile-map-svg"
        >
          {geometry.items.map(({ cell, x, y }) => {
            const hasVal = cell.value !== null;
            const norm =
              hasVal && valSpan > 0
                ? ((cell.value as number) - minValue) / valSpan
                : hasVal
                  ? 0.65
                  : 0;
            const fill = hasVal
              ? interpolatePalette(colorPalette, norm)
              : theme.colorFillSecondary || '#e5e7eb';
            const fg = hasVal
              ? getWcagContrastTextColor(fill)
              : theme.colorTextSecondary;
            const isSel = selectedSet.has(cell.key);
            const isDim = selectedSet.size > 0 && !isSel;
            const isHov = hovered?.key === cell.key;

            return (
              <g
                key={`${cell.row}-${cell.col}-${cell.abbr}`}
                style={{
                  cursor: canCrossFilter && hasVal ? 'pointer' : 'default',
                }}
                opacity={isDim ? 0.36 : 1}
                onMouseEnter={e => {
                  setHovered(cell);
                  setTipPos({ x: e.clientX, y: e.clientY });
                }}
                onMouseMove={e => setTipPos({ x: e.clientX, y: e.clientY })}
                onClick={() => handleTileClick(cell)}
              >
                <polygon
                  points={polygonPoints(x, y, radius * 0.94, tileShape)}
                  fill={fill}
                  stroke={
                    isSel || isHov ? theme.colorText : theme.colorBgContainer
                  }
                  strokeWidth={isSel || isHov ? 2.2 : 1.2}
                />
                <text
                  x={x}
                  y={showSecondLine && hasVal ? y - 6 : y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={fg}
                  fontSize={Math.max(
                    9,
                    Math.min(13, Math.round(radius * 0.38)),
                  )}
                  fontWeight={700}
                >
                  {cell.abbr}
                </text>
                {showSecondLine && hasVal && (
                  <text
                    x={x}
                    y={y + 9}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={fg}
                    fontSize={Math.max(
                      8,
                      Math.min(10.5, Math.round(radius * 0.28)),
                    )}
                    fontWeight={500}
                  >
                    {formatter(cell.value as number)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </SvgWrap>

      {showLegendBar && (
        <LegendRow>
          <span>{formatter(minValue)}</span>
          <ScaleBar $gradient={gradientCss} />
          <span>{formatter(maxValue)}</span>
        </LegendRow>
      )}

      {hovered && tipPos && (
        <FloatingTip
          style={{
            left: Math.min(window.innerWidth - 220, tipPos.x + 12),
            top: Math.max(8, tipPos.y - 44),
          }}
        >
          <div style={{ fontWeight: 700 }}>
            {hovered.label} ({hovered.abbr})
          </div>
          <div>
            {metricLabel || t('Value')}:{' '}
            {hovered.value !== null ? formatter(hovered.value) : t('No data')}
          </div>
        </FloatingTip>
      )}
    </Outer>
  );
}
