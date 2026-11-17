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
import {
  Currency,
  CurrencyFormatter,
  DataRecord,
  DataRecordValue,
  ensureIsArray,
  FilterState,
  getColumnLabel,
  getNumberFormatter,
  getXAxisColumn,
  LegendState,
  NumberFormatter,
  QueryFormColumn,
  RgbaColor,
} from '@superset-ui/core';
import type { LegendComponentOption } from 'echarts/components';
import { SupersetTheme } from '@apache-superset/core/theme';
import { OpacityEnum } from '../constants';
import { LegendOrientation, LegendType } from '../types';
import { normalizeRgbaColor } from './colors';
import { resolveLegendLayout } from './legendLayout';
import {
  extractGroupbyLabel,
  getChartPadding,
  getLegendProps,
  getLegendScrollDataIndex,
} from './series';

export interface CategoryKeysResult {
  groupbyColumns: QueryFormColumn[];
  groupbyLabels: string[];
  categories: string[];
  categoryKeys: string[];
  categoryByKey: Map<string, string>;
  labelMap: Record<string, string[]>;
  selectedValues: Record<number, string>;
  getOpacity: (categoryKey: string) => number;
}

/**
 * Shared key/label/cross-filter preparation for categorical charts.
 * Preserves duplicate display labels by tagging each row key with raw column tuples.
 */
export function buildCategoryKeys(
  data: DataRecord[],
  groupby: QueryFormColumn | QueryFormColumn[] | undefined,
  coltypeMapping: Record<string, number>,
  filterState?: FilterState,
): CategoryKeysResult {
  const groupbyColumns = ensureIsArray(groupby);
  const groupbyLabels = groupbyColumns.map(getColumnLabel);

  const categories = data.map(datum =>
    extractGroupbyLabel({ datum, groupby: groupbyLabels, coltypeMapping }),
  );
  const categoryKeys = data.map((datum, index) => {
    const label = categories.at(index) ?? '';
    return `${label}__${JSON.stringify(
      groupbyLabels.map(col =>
        Object.hasOwn(datum, col) ? datum[col] : undefined,
      ),
    )}`;
  });
  const categoryByKey = new Map<string, string>();
  const labelMap: Record<string, string[]> = {};

  categoryKeys.forEach((key, index) => {
    const label = categories.at(index);
    if (label !== undefined) {
      categoryByKey.set(key, label);
    }
    labelMap[key] = groupbyLabels.map(col =>
      Object.hasOwn(data[index], col) ? (data[index][col] as string) : '',
    );
  });

  const selectedList = ensureIsArray(
    filterState?.selectedValues as string[] | undefined,
  );
  const selectedValues = selectedList.reduce<Record<number, string>>(
    (acc, value) => {
      const index = categoryKeys.indexOf(value);
      return index >= 0 ? { ...acc, [index]: value } : acc;
    },
    {},
  );
  const getOpacity = (categoryKey: string): number =>
    selectedList.length > 0 && !selectedList.includes(categoryKey)
      ? OpacityEnum.SemiTransparent
      : OpacityEnum.NonTransparent;

  return {
    groupbyColumns,
    groupbyLabels,
    categories,
    categoryKeys,
    categoryByKey,
    labelMap,
    selectedValues,
    getOpacity,
  };
}

/**
 * Creates a number or currency formatter using Superset's CurrencyFormatter when configured.
 */
export function buildCurrencyAwareFormatter(
  numberFormat?: string,
  currencyFormat?: Currency,
): NumberFormatter | CurrencyFormatter {
  return currencyFormat?.symbol
    ? new CurrencyFormatter({
        d3Format: numberFormat,
        currency: currencyFormat,
      })
    : getNumberFormatter(numberFormat);
}

/**
 * Formats a signed numeric delta cleanly with an explicit leading `+` for positive values.
 */
export function formatSignedDelta(
  delta: number,
  formatter: NumberFormatter | CurrencyFormatter,
): string {
  if (!Number.isFinite(delta)) {
    return '';
  }
  if (delta > 0) {
    return `+${formatter(delta)}`;
  }
  return formatter(delta);
}

/**
 * Computes category-safe CSS `rgba(...)` string from either `{r,g,b,a}` or hex string.
 */
export function rgbaToCss(
  color: unknown,
  fallback: RgbaColor = { r: 37, g: 99, b: 235, a: 1 },
): string {
  const { r, g, b, a } = normalizeRgbaColor(color, fallback);
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/**
 * Parses RGB(A) or hex colors and returns WCAG AA/AAA optimal foreground text color.
 */
export function getWcagContrastTextColor(
  background: string | RgbaColor,
  lightText = '#ffffff',
  darkText = '#141414',
): string {
  let r = 255;
  let g = 255;
  let b = 255;

  if (typeof background === 'string') {
    const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(
      background.trim(),
    );
    if (rgbMatch) {
      r = Number(rgbMatch[1]);
      g = Number(rgbMatch[2]);
      b = Number(rgbMatch[3]);
    } else {
      const normalized = normalizeRgbaColor(background, {
        r: 255,
        g: 255,
        b: 255,
        a: 1,
      });
      r = normalized.r;
      g = normalized.g;
      b = normalized.b;
    }
  } else {
    const normalized = normalizeRgbaColor(background, {
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
    r = normalized.r;
    g = normalized.g;
    b = normalized.b;
  }

  const luminance =
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b);
  return luminance > 0.179 ? darkText : lightText;
}

export interface BuildLegendArgs {
  showLegend: boolean;
  legendOrientation: LegendOrientation;
  legendType: LegendType;
  legendMargin?: string | number | null;
  showSelectorLegend?: boolean;
  legendSort?: 'asc' | 'desc' | null;
  legendState?: LegendState;
  legendIndex?: number;
  legendData: string[];
  chartWidth: number;
  chartHeight: number;
  theme: SupersetTheme;
}

export interface LegendAndGridResult {
  legendData: string[];
  legendPadding: {
    bottom: number;
    left: number;
    right: number;
    top: number;
  };
  legendOption: LegendComponentOption;
}

/**
 * Resolves legend option + reserved margin padding in one shared helper.
 */
export function buildLegendAndGrid(args: BuildLegendArgs): LegendAndGridResult {
  const {
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend = true,
    legendSort,
    legendState,
    legendIndex,
    legendData,
    chartWidth,
    chartHeight,
    theme,
  } = args;

  const sortedLegendData = [...legendData].sort((a, b) => {
    if (!legendSort) {
      return 0;
    }
    return legendSort === 'asc' ? a.localeCompare(b) : b.localeCompare(a);
  });

  const { effectiveLegendMargin, effectiveLegendType } = resolveLegendLayout({
    chartHeight,
    chartWidth,
    legendItems: sortedLegendData,
    legendMargin,
    orientation: legendOrientation,
    show: showLegend,
    showSelectors: showSelectorLegend,
    theme,
    type: legendType,
  });

  const legendPadding = getChartPadding(
    showLegend,
    legendOrientation,
    effectiveLegendMargin,
  );

  const legendOption = {
    ...getLegendProps(
      effectiveLegendType,
      legendOrientation,
      showLegend,
      theme,
      showSelectorLegend,
      false,
      legendState,
    ),
    scrollDataIndex: getLegendScrollDataIndex(
      legendIndex,
      sortedLegendData.length,
    ),
    data: sortedLegendData,
  };

  return {
    legendData: sortedLegendData,
    legendPadding,
    legendOption,
  };
}

/**
 * Safely reads a finite number from a query datum cell.
 */
export function readFiniteNumber(
  value: DataRecordValue | unknown,
): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Deterministic 32-bit FNV-1a hash in [0, 1) for reproducible strip jitter without flicker.
 */
export function deterministicUnitHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * Resolves the X-axis column across camelCased `formData` (`xAxis`) and snake_cased `rawFormData` (`x_axis`).
 */
export function resolveXAxisColumn(
  formData: { xAxis?: QueryFormColumn; x_axis?: QueryFormColumn },
  rawFormData?: unknown,
): QueryFormColumn | undefined {
  return (
    formData.xAxis ??
    (rawFormData
      ? getXAxisColumn(rawFormData as Parameters<typeof getXAxisColumn>[0])
      : undefined) ??
    getXAxisColumn(formData as Parameters<typeof getXAxisColumn>[0])
  );
}
