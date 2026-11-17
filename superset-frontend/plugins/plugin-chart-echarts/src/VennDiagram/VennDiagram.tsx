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
import { addAlpha } from '@superset-ui/core';
import { VennRegion, solveCircleDistanceForOverlap } from '../utils/statsMath';
import { VennSetNode, VennTransformedProps } from './types';

const Outer = styled.div<{ $width: number; $height: number }>`
  position: relative;
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  padding: 10px 12px;
  gap: 12px;
  box-sizing: border-box;
  overflow: hidden;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const SvgWrap = styled.div`
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const SidePanel = styled.div`
  width: 210px;
  max-width: 44%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  padding-right: 2px;
  scrollbar-width: thin;
`;

const JaccardCard = styled.div`
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
`;

const JaccardLabel = styled.div`
  font-size: 11px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const JaccardVal = styled.div`
  font-size: 17px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

const RegionRow = styled.button<{ $active: boolean; $clickable: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  text-align: left;
  font-size: 12px;
  color: ${({ theme }) => theme.colorText};

  &:hover {
    border-color: ${({ theme }) => theme.colorPrimaryBorderHover};
  }
`;

const EmptyBox = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

interface PlacedCircle {
  set: VennSetNode;
  cx: number;
  cy: number;
  r: number;
  labelX: number;
  labelY: number;
}

export default function VennDiagram(props: VennTransformedProps) {
  const theme = useTheme();
  const {
    width,
    height,
    setColumn,
    sets,
    regions,
    jaccardPct,
    circleOpacity,
    showRegionValues,
    showSummaryTable,
    formatter,
    selectedSets,
    emitCrossFilters,
    setDataMask,
  } = props;

  const [hoveredSet, setHoveredSet] = useState<string | null>(null);
  const canCrossFilter = Boolean(emitCrossFilters && setColumn);

  const toggleSetFilter = useCallback(
    (setName: string) => {
      if (!canCrossFilter) return;
      const exists = selectedSets.includes(setName);
      if (exists) {
        setDataMask({
          extraFormData: {},
          filterState: { value: undefined, selectedValues: [] },
        });
        return;
      }
      setDataMask({
        extraFormData: {
          filters: [{ col: setColumn, op: '==', val: setName }],
        },
        filterState: {
          value: [setName],
          selectedValues: [setName],
        },
      });
    },
    [canCrossFilter, selectedSets, setColumn, setDataMask],
  );

  const sideW = showSummaryTable && width >= 380 ? 222 : 0;
  const svgW = Math.max(140, width - 24 - sideW);
  const svgH = Math.max(140, height - 20);

  const regionLookup = useMemo(() => {
    const m = new Map<string, VennRegion>();
    regions.forEach(reg => {
      const key = [...reg.sets].sort().join('||');
      m.set(key, reg);
    });
    return m;
  }, [regions]);

  const getPairOverlapVal = (a: string, b: string) => {
    let total = 0;
    regions.forEach(reg => {
      if (reg.sets.includes(a) && reg.sets.includes(b)) {
        total += reg.value;
      }
    });
    return total;
  };

  const getExactRegionVal = (names: string[]) => {
    const key = [...names].sort().join('||');
    return regionLookup.get(key)?.value ?? 0;
  };

  const placed = useMemo<PlacedCircle[]>(() => {
    if (!sets.length) return [];
    const maxTotal = Math.max(1e-9, ...sets.map(s => s.total));
    const baseR = Math.min(svgW, svgH) * (sets.length === 1 ? 0.36 : 0.25);
    const radiusOf = (tot: number) =>
      baseR * Math.max(0.48, Math.sqrt(Math.max(0, tot) / maxTotal));

    const rawCircles: Array<{
      set: VennSetNode;
      cx: number;
      cy: number;
      r: number;
    }> = [];
    if (sets.length === 1) {
      rawCircles.push({
        set: sets[0],
        cx: 0,
        cy: 0,
        r: radiusOf(sets[0].total),
      });
    } else if (sets.length === 2) {
      const r1 = radiusOf(sets[0].total);
      const r2 = radiusOf(sets[1].total);
      const ov = getPairOverlapVal(sets[0].name, sets[1].name);
      const minSet = Math.min(sets[0].total, sets[1].total);
      const targetFrac = minSet > 0 ? Math.min(1, Math.max(0, ov / minSet)) : 0;
      const targetArea = targetFrac * Math.PI * Math.min(r1, r2) ** 2;
      const dist =
        ov > 0
          ? solveCircleDistanceForOverlap(r1, r2, targetArea)
          : r1 + r2 + Math.max(18, baseR * 0.22);
      rawCircles.push({ set: sets[0], cx: -dist * 0.5, cy: 0, r: r1 });
      rawCircles.push({ set: sets[1], cx: dist * 0.5, cy: 0, r: r2 });
    } else {
      const r1 = radiusOf(sets[0].total);
      const r2 = radiusOf(sets[1].total);
      const r3 = radiusOf(sets[2].total);
      const hasOv12 = getPairOverlapVal(sets[0].name, sets[1].name) > 0;
      const hasOv13 = getPairOverlapVal(sets[0].name, sets[2].name) > 0;
      const hasOv23 = getPairOverlapVal(sets[1].name, sets[2].name) > 0;
      const anyOverlap = hasOv12 || hasOv13 || hasOv23;
      const avgR = (r1 + r2 + r3) / 3;
      const ring = anyOverlap
        ? avgR * 0.88
        : Math.max(r1 + r2, r2 + r3, r1 + r3) * 0.72;
      rawCircles.push({
        set: sets[0],
        cx: -ring * 0.86,
        cy: ring * 0.45,
        r: r1,
      });
      rawCircles.push({
        set: sets[1],
        cx: ring * 0.86,
        cy: ring * 0.45,
        r: r2,
      });
      rawCircles.push({ set: sets[2], cx: 0, cy: -ring * 0.88, r: r3 });
      // Enforce zero visual intersection whenever pairwise overlap is zero.
      for (let iter = 0; iter < 6; iter += 1) {
        for (let i = 0; i < 3; i += 1) {
          for (let j = i + 1; j < 3; j += 1) {
            const c1 = rawCircles[i];
            const c2 = rawCircles[j];
            const ov = getPairOverlapVal(c1.set.name, c2.set.name);
            const dx = c2.cx - c1.cx;
            const dy = c2.cy - c1.cy;
            const dist = Math.hypot(dx, dy) || 1;
            const minSep = c1.r + c2.r + 14;
            if (ov <= 0 && dist < minSep) {
              const push = (minSep - dist) * 0.55;
              const nx = (dx / dist) * push;
              const ny = (dy / dist) * push;
              c1.cx -= nx;
              c1.cy -= ny;
              c2.cx += nx;
              c2.cy += ny;
            }
          }
        }
      }
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    rawCircles.forEach(c => {
      minX = Math.min(minX, c.cx - c.r);
      maxX = Math.max(maxX, c.cx + c.r);
      minY = Math.min(minY, c.cy - c.r);
      maxY = Math.max(maxY, c.cy + c.r);
    });
    const rawW = Math.max(1, maxX - minX);
    const rawH = Math.max(1, maxY - minY);
    const pad = 28;
    const scale = Math.min(
      (svgW - pad * 2) / rawW,
      (svgH - pad * 2) / rawH,
      1.35,
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    return rawCircles.map(c => {
      const cx = svgW / 2 + (c.cx - midX) * scale;
      const cy = svgH / 2 + (c.cy - midY) * scale;
      const r = c.r * scale;
      const dx = c.cx - midX;
      const dy = c.cy - midY;
      const norm = Math.hypot(dx, dy) || 1;
      const push = sets.length === 1 ? 0 : r * 0.36;
      return {
        set: c.set,
        cx,
        cy,
        r,
        labelX: cx + (sets.length === 1 ? 0 : (dx / norm) * push),
        labelY: cy + (sets.length === 1 ? 0 : (dy / norm) * push),
      };
    });
  }, [sets, regions, svgW, svgH]);

  if (!sets.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>
          {t(
            'Select a Set Membership column (and optional Entity ID) for Venn / Euler overlaps',
          )}
        </EmptyBox>
      </Outer>
    );
  }

  const overlapLabels: Array<{ text: string; x: number; y: number }> = [];
  if (placed.length === 2) {
    const v12 = getExactRegionVal([placed[0].set.name, placed[1].set.name]);
    if (v12 > 0) {
      overlapLabels.push({
        text: formatter(v12),
        x: (placed[0].cx + placed[1].cx) / 2,
        y: (placed[0].cy + placed[1].cy) / 2,
      });
    }
  } else if (placed.length === 3) {
    const [a, b, c] = placed;
    const pairs: Array<[PlacedCircle, PlacedCircle]> = [
      [a, b],
      [a, c],
      [b, c],
    ];
    pairs.forEach(([p1, p2]) => {
      const val = getExactRegionVal([p1.set.name, p2.set.name]);
      if (val > 0) {
        overlapLabels.push({
          text: formatter(val),
          x: (p1.cx + p2.cx) / 2,
          y: (p1.cy + p2.cy) / 2,
        });
      }
    });
    const v3 = getExactRegionVal([a.set.name, b.set.name, c.set.name]);
    if (v3 > 0) {
      overlapLabels.push({
        text: formatter(v3),
        x: (a.cx + b.cx + c.cx) / 3,
        y: (a.cy + b.cy + c.cy) / 3,
      });
    }
  }

  return (
    <Outer $width={width} $height={height}>
      <SvgWrap>
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label={t('Venn Diagram')}
          data-test="venn-svg"
        >
          {placed.map(node => {
            const isDimmed =
              (selectedSets.length > 0 && !node.set.selected) ||
              (hoveredSet !== null && hoveredSet !== node.set.name);
            return (
              <g
                key={node.set.name}
                style={{ cursor: canCrossFilter ? 'pointer' : 'default' }}
                onMouseEnter={() => setHoveredSet(node.set.name)}
                onMouseLeave={() => setHoveredSet(null)}
                onClick={() => toggleSetFilter(node.set.name)}
              >
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r}
                  fill={addAlpha(node.set.color, circleOpacity)}
                  stroke={node.set.selected ? theme.colorText : node.set.color}
                  strokeWidth={node.set.selected ? 2.8 : 1.8}
                  opacity={isDimmed ? 0.35 : 1}
                />
                <text
                  x={node.labelX}
                  y={node.labelY - (showRegionValues ? 6 : 0)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={theme.colorText}
                  fontSize={12.5}
                  fontWeight={700}
                >
                  {node.set.name.length > 16
                    ? `${node.set.name.slice(0, 15)}…`
                    : node.set.name}
                </text>
                {showRegionValues && (
                  <text
                    x={node.labelX}
                    y={node.labelY + 12}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={theme.colorTextSecondary}
                    fontSize={11.5}
                    fontWeight={600}
                  >
                    {formatter(
                      getExactRegionVal([node.set.name]) || node.set.total,
                    )}
                  </text>
                )}
              </g>
            );
          })}

          {showRegionValues &&
            overlapLabels.map((lbl, idx) => (
              <g key={idx} style={{ pointerEvents: 'none' }}>
                <rect
                  x={lbl.x - 24}
                  y={lbl.y - 11}
                  width={48}
                  height={22}
                  rx={6}
                  fill={addAlpha(theme.colorBgContainer, 0.85)}
                  stroke={theme.colorBorderSecondary}
                  strokeWidth={0.8}
                />
                <text
                  x={lbl.x}
                  y={lbl.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={theme.colorText}
                  fontSize={11}
                  fontWeight={700}
                >
                  {lbl.text}
                </text>
              </g>
            ))}
        </svg>
      </SvgWrap>

      {sideW > 0 && (
        <SidePanel>
          {jaccardPct !== null && (
            <JaccardCard>
              <JaccardLabel>{t('Jaccard Overlap (Top 2 Sets)')}</JaccardLabel>
              <JaccardVal>{jaccardPct.toFixed(1)}%</JaccardVal>
            </JaccardCard>
          )}
          {sets.map(s => (
            <RegionRow
              key={s.name}
              type="button"
              $active={s.selected}
              $clickable={canCrossFilter}
              onMouseEnter={() => setHoveredSet(s.name)}
              onMouseLeave={() => setHoveredSet(null)}
              onClick={() => toggleSetFilter(s.name)}
            >
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: s.color,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontWeight: 600,
                  }}
                >
                  {s.name}
                </span>
              </span>
              <span
                style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
              >
                {formatter(s.total)}
              </span>
            </RegionRow>
          ))}
          {regions
            .filter(r => r.sets.length > 1)
            .map(reg => (
              <RegionRow
                key={reg.id}
                type="button"
                $active={false}
                $clickable={false}
              >
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    color: theme.colorTextSecondary,
                  }}
                >
                  {reg.label}
                </span>
                <span
                  style={{
                    fontVariantNumeric: 'tabular-nums',
                    fontWeight: 700,
                  }}
                >
                  {formatter(reg.value)}
                </span>
              </RegionRow>
            ))}
        </SidePanel>
      )}
    </Outer>
  );
}
