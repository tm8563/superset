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
import { DataRecord } from '@superset-ui/core';
import { readFiniteNumber } from '../utils/categoricalChart';
import { TreeNodeItem } from './types';

export function filterRowsByPath(
  rows: DataRecord[],
  path: { column: string; value: string }[],
): DataRecord[] {
  if (!path.length) return rows;
  return rows.filter(row =>
    path.every(step => String(row[step.column] ?? '(Blank)') === step.value),
  );
}

export function sumMetricForRows(
  rows: DataRecord[],
  metricLabel: string,
): number {
  let total = 0;
  rows.forEach(row => {
    const val = readFiniteNumber(row[metricLabel]);
    if (val !== null) total += val;
  });
  return total;
}

export function aggregateLevelNodes(
  rows: DataRecord[],
  column: string,
  metricLabel: string,
  rootTotal: number,
  topPerLevel: number,
  selectedValue: string | null,
  sortMode: 'high' | 'low' = 'high',
): { nodes: TreeNodeItem[]; parentTotal: number } {
  const sums = new Map<string, { sum: number; count: number }>();
  let parentTotal = 0;

  rows.forEach(row => {
    const val = readFiniteNumber(row[metricLabel]);
    if (val === null) return;
    const key = String(row[column] ?? '(Blank)');
    parentTotal += val;
    const prev = sums.get(key);
    if (prev) {
      prev.sum += val;
      prev.count += 1;
    } else {
      sums.set(key, { sum: val, count: 1 });
    }
  });

  const sorted = [...sums.entries()].sort((a, b) =>
    sortMode === 'low' ? a[1].sum - b[1].sum : b[1].sum - a[1].sum,
  );

  const cap = Math.max(2, topPerLevel);
  const head = sorted.slice(0, cap);
  const tail = sorted.slice(cap);

  const denomParent = Math.abs(parentTotal) > 1e-9 ? Math.abs(parentTotal) : 1;
  const denomRoot = Math.abs(rootTotal) > 1e-9 ? Math.abs(rootTotal) : 1;

  const nodes: TreeNodeItem[] = head.map(([value, agg]) => ({
    value,
    valueKey: value,
    sum: agg.sum,
    count: agg.count,
    pctOfParent: Math.max(
      0,
      Math.min(100, (Math.abs(agg.sum) / denomParent) * 100),
    ),
    pctOfRoot: Math.max(
      0,
      Math.min(100, (Math.abs(agg.sum) / denomRoot) * 100),
    ),
    selected: selectedValue !== null && value === selectedValue,
  }));

  if (tail.length > 0) {
    const otherSum = tail.reduce((acc, [, agg]) => acc + agg.sum, 0);
    const otherCount = tail.reduce((acc, [, agg]) => acc + agg.count, 0);
    nodes.push({
      value: `(Other ${tail.length})`,
      valueKey: '__other__',
      sum: otherSum,
      count: otherCount,
      pctOfParent: Math.max(
        0,
        Math.min(100, (Math.abs(otherSum) / denomParent) * 100),
      ),
      pctOfRoot: Math.max(
        0,
        Math.min(100, (Math.abs(otherSum) / denomRoot) * 100),
      ),
      selected: false,
      isOther: true,
    });
  }

  return { nodes, parentTotal };
}

/**
 * AI Split engine: scores every candidate unused dimension on the active subset
 * to find which dimension creates the strongest High-Value or Low-Value concentration.
 */
export function selectBestAiSplitDimension(
  subsetRows: DataRecord[],
  unusedColumns: string[],
  metricLabel: string,
  mode: 'high' | 'low',
): { column: string; score: number; topGroup: string } | null {
  if (!unusedColumns.length || !subsetRows.length) return null;

  let bestCol = unusedColumns[0];
  let bestScore = -Infinity;
  let bestTop = '';

  unusedColumns.forEach(col => {
    const groups = new Map<string, number>();
    let total = 0;
    subsetRows.forEach(row => {
      const v = readFiniteNumber(row[metricLabel]);
      if (v === null) return;
      const key = String(row[col] ?? '(Blank)');
      total += v;
      groups.set(key, (groups.get(key) ?? 0) + v);
    });
    if (groups.size === 0) return;

    const entries = [...groups.entries()].sort((a, b) =>
      mode === 'high' ? b[1] - a[1] : a[1] - b[1],
    );
    const mean = total / groups.size;
    const peakVal = entries[0][1];
    const variance =
      [...groups.values()].reduce((acc, val) => acc + (val - mean) ** 2, 0) /
      groups.size;
    const std = Math.sqrt(variance);
    // Score favors clear driver contrast without choosing all-unique noise columns
    const cardinalityPenalty = groups.size > 40 ? 40 / groups.size : 1;
    const contrast = mode === 'high' ? peakVal - mean : mean - peakVal;
    const score = (Math.abs(contrast) + std * 0.5) * cardinalityPenalty;

    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
      bestTop = entries[0][0];
    }
  });

  return { column: bestCol, score: bestScore, topGroup: bestTop };
}
