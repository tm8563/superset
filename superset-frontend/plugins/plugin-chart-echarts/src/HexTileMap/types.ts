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
  ChartDataResponseResult,
  ChartProps,
  Currency,
  CurrencyFormatter,
  NumberFormatter,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';
import { Refs } from '../types';
import { HexLayoutPreset, HexTileCell } from '../utils/statsMath';

export type HexTileShape = 'hex_pointy' | 'hex_flat' | 'square';
export type HexPaletteName = 'blue' | 'teal' | 'amber' | 'violet';

export type HexTileMapFormData = QueryFormData & {
  groupby?: QueryFormColumn[];
  hexColColumn?: QueryFormColumn[];
  hexRowColumn?: QueryFormColumn[];
  metric?: QueryFormMetric;
  layoutPreset: HexLayoutPreset;
  tileShape: HexTileShape;
  colorPalette: HexPaletteName;
  showTileValues: boolean;
  showLegendBar: boolean;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_HEX_TILE_MAP_FORM_DATA: Partial<HexTileMapFormData> = {
  layoutPreset: 'auto_hex',
  tileShape: 'hex_pointy',
  colorPalette: 'blue',
  showTileValues: true,
  showLegendBar: true,
};

export interface HexTileMapChartProps extends ChartProps {
  formData: HexTileMapFormData;
  queriesData: ChartDataResponseResult[];
}

export interface HexTileMapTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  regionColumn: string;
  metricLabel: string;
  cells: HexTileCell[];
  minValue: number;
  maxValue: number;
  tileShape: HexTileShape;
  colorPalette: HexPaletteName;
  showTileValues: boolean;
  showLegendBar: boolean;
  selectedKeys: string[];
  formatter: NumberFormatter | CurrencyFormatter;
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
