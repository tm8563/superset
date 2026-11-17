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
import { useEffect, useMemo, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled } from '@apache-superset/core/theme';
import { BinaryQueryObjectFilterClause } from '@superset-ui/core';
import {
  aggregateLevelNodes,
  filterRowsByPath,
  selectBestAiSplitDimension,
  sumMetricForRows,
} from './treeLogic';
import { DecompositionTreeTransformedProps, TreeLevelSpec } from './types';

const RootContainer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  box-sizing: border-box;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
  overflow: hidden;
`;

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  flex-shrink: 0;
`;

const PillRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
`;

const LevelBadge = styled.span<{ $ai?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
  background: ${({ theme, $ai }) =>
    $ai ? theme.colorInfoBg : theme.colorFillAlter};
  border: 1px solid
    ${({ theme, $ai }) =>
      $ai ? theme.colorInfoBorder : theme.colorBorderSecondary};
  color: ${({ theme }) => theme.colorText};
`;

const TinyBtn = styled.button`
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgElevated};
  color: ${({ theme }) => theme.colorText};
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  padding: 3px 8px;
  font-size: 11.5px;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colorPrimary};
    color: ${({ theme }) => theme.colorPrimary};
  }
`;

const ColumnsTrack = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 18px;
  overflow: auto;
  padding: 4px 2px;
  scrollbar-width: thin;
  scrollbar-color: ${({ theme }) =>
    `${theme.colorBorder} ${theme.colorBgContainer}`};
`;

const TreeColumn = styled.div`
  flex: 0 0 230px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 10px;
  border-right: 1px dashed ${({ theme }) => theme.colorBorderSecondary};
`;

const ColHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const NodeCard = styled.button<{ $selected?: boolean; $isRoot?: boolean }>`
  display: flex;
  flex-direction: column;
  width: 100%;
  text-align: left;
  gap: 4px;
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme, $selected, $isRoot }) =>
    $selected || $isRoot ? theme.colorPrimaryBg : theme.colorBgElevated};
  border: 1px solid
    ${({ theme, $selected, $isRoot }) =>
      $selected || $isRoot ? theme.colorPrimary : theme.colorBorderSecondary};
  cursor: pointer;
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colorPrimary};
  }

  @media (forced-colors: active) {
    border: 2px solid ButtonText;
  }
`;

const NodeTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
`;

const NodeTitle = styled.span`
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const NodeVal = styled.span`
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

const BarTrack = styled.div`
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: ${({ theme }) => theme.colorFillSecondary};
  overflow: hidden;
`;

const BarFill = styled.div<{ $pct: number; $selected?: boolean }>`
  width: ${({ $pct }) => Math.max(2, Math.min(100, $pct))}%;
  height: 100%;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colorPrimary : theme.colorInfo};
`;

const MetaSub = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const SplitPopover = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid ${({ theme }) => theme.colorBorder};
  box-shadow: ${({ theme }) => theme.boxShadowSecondary};
`;

const SplitMenuBtn = styled.button<{ $ai?: boolean }>`
  text-align: left;
  padding: 5px 8px;
  border: 0;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  background: ${({ theme, $ai }) => ($ai ? theme.colorInfoBg : 'transparent')};
  color: ${({ theme }) => theme.colorText};
  font-size: 12px;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colorFillTertiary};
  }
`;

export default function DecompositionTree(
  props: DecompositionTreeTransformedProps,
) {
  const {
    width,
    height,
    data,
    metricLabel,
    explainByColumns,
    topPerLevel,
    defaultLevels,
    autoAiMode,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const rootTotal = useMemo(
    () => sumMetricForRows(data, metricLabel),
    [data, metricLabel],
  );

  // Initialize default levels cleanly whenever columns/config change
  const [levels, setLevels] = useState<
    (TreeLevelSpec & { selectedValue: string | null })[]
  >([]);
  const [pickerOpenAtLevel, setPickerOpenAtLevel] = useState<number | null>(
    null,
  );

  useEffect(() => {
    const initial: (TreeLevelSpec & { selectedValue: string | null })[] = [];
    const targetDepth = Math.min(defaultLevels, explainByColumns.length);
    let currentRows = data;
    for (let i = 0; i < targetDepth; i += 1) {
      const col = explainByColumns[i];
      const { nodes } = aggregateLevelNodes(
        currentRows,
        col,
        metricLabel,
        rootTotal,
        topPerLevel,
        null,
        autoAiMode,
      );
      const topVal = nodes[0] && !nodes[0].isOther ? nodes[0].value : null;
      initial.push({ column: col, splitMode: 'manual', selectedValue: topVal });
      if (topVal) {
        currentRows = filterRowsByPath(currentRows, [
          { column: col, value: topVal },
        ]);
      }
    }
    setLevels(initial);
    setPickerOpenAtLevel(null);
  }, [
    explainByColumns.join('|'),
    defaultLevels,
    data,
    metricLabel,
    rootTotal,
    topPerLevel,
    autoAiMode,
  ]);

  const computedColumns = useMemo(() => {
    const cols: {
      levelIdx: number;
      column: string;
      splitMode: 'manual' | 'ai_high' | 'ai_low';
      nodes: ReturnType<typeof aggregateLevelNodes>['nodes'];
      selectedValue: string | null;
    }[] = [];

    let path: { column: string; value: string }[] = [];
    levels.forEach((lvl, idx) => {
      const subset = filterRowsByPath(data, path);
      const { nodes } = aggregateLevelNodes(
        subset,
        lvl.column,
        metricLabel,
        rootTotal,
        topPerLevel,
        lvl.selectedValue,
        lvl.splitMode === 'ai_low' ? 'low' : 'high',
      );
      cols.push({
        levelIdx: idx,
        column: lvl.column,
        splitMode: lvl.splitMode,
        nodes,
        selectedValue: lvl.selectedValue,
      });
      if (lvl.selectedValue) {
        path = [...path, { column: lvl.column, value: lvl.selectedValue }];
      }
    });
    return { cols, activePath: path };
  }, [data, levels, metricLabel, rootTotal, topPerLevel]);

  const usedCols = new Set(levels.map(l => l.column));
  const unusedCols = explainByColumns.filter(c => !usedCols.has(c));

  const syncCrossFilter = (path: { column: string; value: string }[]) => {
    if (!emitCrossFilters) return;
    if (!path.length) {
      setDataMask({
        extraFormData: {},
        filterState: { value: undefined, selectedValues: [] },
      });
      return;
    }
    const clauses: BinaryQueryObjectFilterClause[] = path.map(p => ({
      col: p.column,
      op: '==',
      val: p.value,
    }));
    setDataMask({
      extraFormData: { filters: clauses },
      filterState: {
        value: path.map(p => p.value),
        selectedValues: [path.map(p => `${p.column}=${p.value}`).join(' > ')],
      },
    });
  };

  const addSplitAtDepth = (
    afterDepth: number,
    choice:
      | { type: 'manual'; col: string }
      | { type: 'ai'; mode: 'high' | 'low' },
  ) => {
    const prefix = levels.slice(0, afterDepth + 1);
    const prefixPath = prefix
      .filter(l => l.selectedValue)
      .map(l => ({ column: l.column, value: l.selectedValue! }));
    const subset = filterRowsByPath(data, prefixPath);
    const alreadyUsed = new Set(prefix.map(l => l.column));
    const remaining = explainByColumns.filter(c => !alreadyUsed.has(c));

    let chosenCol = '';
    let splitMode: 'manual' | 'ai_high' | 'ai_low' = 'manual';
    if (choice.type === 'manual') {
      chosenCol = choice.col;
    } else {
      const aiPick = selectBestAiSplitDimension(
        subset,
        remaining,
        metricLabel,
        choice.mode,
      );
      if (!aiPick) return;
      chosenCol = aiPick.column;
      splitMode = choice.mode === 'high' ? 'ai_high' : 'ai_low';
    }

    const { nodes } = aggregateLevelNodes(
      subset,
      chosenCol,
      metricLabel,
      rootTotal,
      topPerLevel,
      null,
      splitMode === 'ai_low' ? 'low' : 'high',
    );
    const firstVal = nodes[0] && !nodes[0].isOther ? nodes[0].value : null;
    const nextLevels = [
      ...prefix,
      { column: chosenCol, splitMode, selectedValue: firstVal },
    ];
    setLevels(nextLevels);
    setPickerOpenAtLevel(null);
    const newPath = nextLevels
      .filter(l => l.selectedValue)
      .map(l => ({ column: l.column, value: l.selectedValue! }));
    syncCrossFilter(newPath);
  };

  const selectNode = (levelIdx: number, value: string, isOther?: boolean) => {
    if (isOther) return;
    const updated = levels.slice(0, levelIdx + 1).map((lvl, idx) =>
      idx === levelIdx
        ? {
            ...lvl,
            selectedValue: lvl.selectedValue === value ? null : value,
          }
        : lvl,
    );
    // Keep downstream columns re-evaluated against new parent selection
    const keptDownstream = levels
      .slice(levelIdx + 1)
      .map(l => ({ ...l, selectedValue: null }));
    const next = [...updated, ...keptDownstream];
    setLevels(next);
    const newPath: { column: string; value: string }[] = [];
    for (const step of next) {
      if (!step.selectedValue) break;
      newPath.push({ column: step.column, value: step.selectedValue });
    }
    syncCrossFilter(newPath);
  };

  const removeLevel = (levelIdx: number) => {
    const next = levels.slice(0, levelIdx);
    setLevels(next);
    setPickerOpenAtLevel(null);
    const newPath = next
      .filter(l => l.selectedValue)
      .map(l => ({ column: l.column, value: l.selectedValue! }));
    syncCrossFilter(newPath);
  };

  if (!data.length) {
    return (
      <RootContainer $width={width} $height={height}>
        <div style={{ margin: 'auto', fontSize: 13 }}>
          {t('Select a metric and one or more Explain By dimensions.')}
        </div>
      </RootContainer>
    );
  }

  return (
    <RootContainer
      $width={width}
      $height={height}
      data-test="decomposition-tree"
    >
      <Toolbar>
        <PillRow>
          <LevelBadge>
            {t('Root')}: {metricLabel}
          </LevelBadge>
          {levels.map((lvl, idx) => (
            <LevelBadge key={lvl.column} $ai={lvl.splitMode !== 'manual'}>
              <span>
                {lvl.splitMode !== 'manual' ? '✦ ' : ''}
                {lvl.column}
                {lvl.selectedValue ? ` = ${lvl.selectedValue}` : ''}
              </span>
              <button
                type="button"
                aria-label={t('Remove level %s', lvl.column)}
                style={{
                  border: 0,
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 0,
                  color: 'inherit',
                  fontWeight: 700,
                }}
                onClick={() => removeLevel(idx)}
              >
                ×
              </button>
            </LevelBadge>
          ))}
        </PillRow>
        <PillRow>
          {unusedCols.length > 0 && (
            <TinyBtn
              type="button"
              onClick={() =>
                addSplitAtDepth(levels.length - 1, {
                  type: 'ai',
                  mode: autoAiMode,
                })
              }
            >
              ✦{' '}
              {autoAiMode === 'high' ? t('AI Split: High') : t('AI Split: Low')}
            </TinyBtn>
          )}
          <TinyBtn
            type="button"
            onClick={() => {
              setLevels([]);
              setPickerOpenAtLevel(null);
              syncCrossFilter([]);
            }}
          >
            {t('Reset')}
          </TinyBtn>
        </PillRow>
      </Toolbar>

      <ColumnsTrack>
        {/* Root Metric Node Column */}
        <TreeColumn>
          <ColHeader>
            <span>{t('Total')}</span>
            {unusedCols.length > 0 && (
              <TinyBtn
                type="button"
                aria-label={t('Add split from root')}
                onClick={() =>
                  setPickerOpenAtLevel(pickerOpenAtLevel === -1 ? null : -1)
                }
              >
                +
              </TinyBtn>
            )}
          </ColHeader>
          <NodeCard type="button" $isRoot>
            <NodeTop>
              <NodeTitle>{metricLabel || t('Metric')}</NodeTitle>
              <NodeVal>{formatter(rootTotal)}</NodeVal>
            </NodeTop>
            <BarTrack>
              <BarFill $pct={100} $selected />
            </BarTrack>
            <MetaSub>
              <span>{t('%s rows', data.length)}</span>
              <span>100%</span>
            </MetaSub>
          </NodeCard>
          {pickerOpenAtLevel === -1 && unusedCols.length > 0 && (
            <SplitPopover>
              <SplitMenuBtn
                type="button"
                $ai
                onClick={() =>
                  addSplitAtDepth(-1, { type: 'ai', mode: 'high' })
                }
              >
                ✦ {t('AI: Highest Value Impact')}
              </SplitMenuBtn>
              <SplitMenuBtn
                type="button"
                $ai
                onClick={() => addSplitAtDepth(-1, { type: 'ai', mode: 'low' })}
              >
                ✦ {t('AI: Lowest Value Impact')}
              </SplitMenuBtn>
              {unusedCols.map(col => (
                <SplitMenuBtn
                  key={col}
                  type="button"
                  onClick={() => addSplitAtDepth(-1, { type: 'manual', col })}
                >
                  {col}
                </SplitMenuBtn>
              ))}
            </SplitPopover>
          )}
        </TreeColumn>

        {/* Expanded Dimension Columns */}
        {computedColumns.cols.map(colInfo => (
          <TreeColumn key={colInfo.column}>
            <ColHeader>
              <span>
                {colInfo.splitMode !== 'manual' ? '✦ ' : ''}
                {colInfo.column}
              </span>
              {unusedCols.length > 0 && colInfo.selectedValue && (
                <TinyBtn
                  type="button"
                  aria-label={t('Split %s further', colInfo.selectedValue)}
                  onClick={() =>
                    setPickerOpenAtLevel(
                      pickerOpenAtLevel === colInfo.levelIdx
                        ? null
                        : colInfo.levelIdx,
                    )
                  }
                >
                  +
                </TinyBtn>
              )}
            </ColHeader>
            {pickerOpenAtLevel === colInfo.levelIdx &&
              unusedCols.length > 0 && (
                <SplitPopover>
                  <SplitMenuBtn
                    type="button"
                    $ai
                    onClick={() =>
                      addSplitAtDepth(colInfo.levelIdx, {
                        type: 'ai',
                        mode: 'high',
                      })
                    }
                  >
                    ✦ {t('AI: Highest Value Impact')}
                  </SplitMenuBtn>
                  <SplitMenuBtn
                    type="button"
                    $ai
                    onClick={() =>
                      addSplitAtDepth(colInfo.levelIdx, {
                        type: 'ai',
                        mode: 'low',
                      })
                    }
                  >
                    ✦ {t('AI: Lowest Value Impact')}
                  </SplitMenuBtn>
                  {unusedCols.map(col => (
                    <SplitMenuBtn
                      key={col}
                      type="button"
                      onClick={() =>
                        addSplitAtDepth(colInfo.levelIdx, {
                          type: 'manual',
                          col,
                        })
                      }
                    >
                      {col}
                    </SplitMenuBtn>
                  ))}
                </SplitPopover>
              )}
            {colInfo.nodes.map(node => (
              <NodeCard
                key={node.valueKey}
                type="button"
                disabled={node.isOther}
                $selected={node.selected}
                onClick={() =>
                  selectNode(colInfo.levelIdx, node.value, node.isOther)
                }
              >
                <NodeTop>
                  <NodeTitle title={node.value}>{node.value}</NodeTitle>
                  <NodeVal>{formatter(node.sum)}</NodeVal>
                </NodeTop>
                <BarTrack>
                  <BarFill $pct={node.pctOfParent} $selected={node.selected} />
                </BarTrack>
                <MetaSub>
                  <span>
                    {node.pctOfParent.toFixed(1)}% {t('of parent')}
                  </span>
                  <span>
                    {node.pctOfRoot.toFixed(1)}% {t('total')}
                  </span>
                </MetaSub>
              </NodeCard>
            ))}
          </TreeColumn>
        ))}
      </ColumnsTrack>
    </RootContainer>
  );
}
