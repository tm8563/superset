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
  BinaryQueryObjectFilterClause,
  ChartDataResponseResult,
  ChartProps,
  ContextMenuFilters,
  Currency,
  DataMask,
  FilterState,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  RgbaColor,
} from '@superset-ui/core';
import { BaseTransformedProps } from '../types';

export type HighlightNormalizeScope = 'table' | 'row' | 'column';
export type HighlightColorScaleType = 'sequential' | 'diverging';
export type HighlightMidpointMode = 'auto_median' | 'zero' | 'custom';
export type HighlightSortOrder =
  | 'total_desc'
  | 'total_asc'
  | 'alpha_asc'
  | 'alpha_desc';

export type EchartsHighlightTableFormData = QueryFormData & {
  groupby?: QueryFormColumn[];
  xAxis?: QueryFormColumn;
  metrics?: QueryFormMetric[];
  normalizeAcross?: HighlightNormalizeScope;
  colorScaleType?: HighlightColorScaleType;
  linearColorScheme?: string;
  lowColor?: RgbaColor;
  midColor?: RgbaColor;
  highColor?: RgbaColor;
  colorMidpoint?: HighlightMidpointMode;
  customMidpoint?: number | string;
  showRowTotals?: boolean;
  showColTotals?: boolean;
  showGrandTotal?: boolean;
  showColorLegend?: boolean;
  cellPadding?: 'compact' | 'comfortable';
  sortRows?: HighlightSortOrder;
  sortCols?: HighlightSortOrder;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_HIGHLIGHT_TABLE_FORM_DATA: Partial<EchartsHighlightTableFormData> =
  {
    groupby: [],
    metrics: [],
    normalizeAcross: 'table',
    colorScaleType: 'sequential',
    linearColorScheme: 'blue_white_yellow',
    lowColor: { r: 220, g: 38, b: 38, a: 1 },
    midColor: { r: 248, g: 250, b: 252, a: 1 },
    highColor: { r: 37, g: 99, b: 235, a: 1 },
    colorMidpoint: 'auto_median',
    customMidpoint: '',
    showRowTotals: false,
    showColTotals: false,
    showGrandTotal: false,
    showColorLegend: true,
    cellPadding: 'comfortable',
    sortRows: 'total_desc',
    sortCols: 'alpha_asc',
    yAxisFormat: 'SMART_NUMBER',
  };

export interface HighlightMatrixCell {
  rawValue: number | null;
  formattedValue: string;
  bgColor: string | null;
  textColor: string | null;
  colKey: string;
  colLabel: string;
  metricLabel: string;
  rowSharePct: string;
  colSharePct: string;
  tableSharePct: string;
  filterKey: string;
  drillFilters: BinaryQueryObjectFilterClause[];
}

export interface HighlightMatrixRow {
  rowKey: string;
  dimValues: string[];
  cells: HighlightMatrixCell[];
  rowTotal: number | null;
  formattedRowTotal: string;
  drillFilters: BinaryQueryObjectFilterClause[];
}

export interface HighlightMatrixModel {
  dimLabels: string[];
  colHeaders: {
    colKey: string;
    label: string;
    colTotal: number | null;
    formattedColTotal: string;
  }[];
  rows: HighlightMatrixRow[];
  grandTotal: number | null;
  formattedGrandTotal: string;
  showRowTotals: boolean;
  showColTotals: boolean;
  showGrandTotal: boolean;
  showColorLegend: boolean;
  legendMinLabel: string;
  legendMidLabel?: string;
  legendMaxLabel: string;
  legendGradientCss: string;
  compact: boolean;
  metricTitle: string;
}

export interface HighlightTableChartProps extends ChartProps {
  formData: EchartsHighlightTableFormData;
  queriesData: ChartDataResponseResult[];
}

export type HighlightTableTransformedProps =
  BaseTransformedProps<EchartsHighlightTableFormData> & {
    matrix: HighlightMatrixModel;
    filterState?: FilterState;
    emitCrossFilters?: boolean;
    setDataMask: (dataMask: DataMask) => void;
    onContextMenu?: (
      clientX: number,
      clientY: number,
      filters?: ContextMenuFilters,
    ) => void;
    groupbyColumns: QueryFormColumn[];
    xAxisColumn?: QueryFormColumn;
    selectedFilterKeys: string[];
    filterMap: Record<string, (string | null | undefined)[]>;
  };
