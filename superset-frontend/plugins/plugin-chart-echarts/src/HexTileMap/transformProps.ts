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
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
} from '@superset-ui/core';
import { Refs } from '../types';
import { buildCurrencyAwareFormatter } from '../utils/categoricalChart';
import { resolveHexCartogramLayout } from '../utils/statsMath';
import {
  DEFAULT_HEX_TILE_MAP_FORM_DATA,
  HexTileMapChartProps,
  HexTileMapTransformedProps,
} from './types';

export default function transformProps(
  chartProps: HexTileMapChartProps,
): HexTileMapTransformedProps {
  const {
    width,
    height,
    formData,
    queriesData,
    hooks,
    filterState,
    emitCrossFilters,
  } = chartProps;
  const refs: Refs = {};
  const { data = [] } = queriesData[0] ?? {};
  const { setDataMask = () => {} } = hooks;

  const {
    groupby,
    hexColColumn,
    hexRowColumn,
    metric,
    layoutPreset,
    tileShape,
    colorPalette,
    showTileValues,
    showLegendBar,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_HEX_TILE_MAP_FORM_DATA,
    ...formData,
  };

  const regionCol = ensureIsArray(groupby)[0]
    ? getColumnLabel(ensureIsArray(groupby)[0])
    : '';
  const colKey = ensureIsArray(hexColColumn)[0]
    ? getColumnLabel(ensureIsArray(hexColColumn)[0])
    : undefined;
  const rowKey = ensureIsArray(hexRowColumn)[0]
    ? getColumnLabel(ensureIsArray(hexRowColumn)[0])
    : undefined;
  const metricLabel = metric ? getMetricLabel(metric) : '__hex_count';
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);

  const cells = regionCol
    ? resolveHexCartogramLayout(
        data,
        regionCol,
        metricLabel,
        layoutPreset ?? 'auto_hex',
        colKey,
        rowKey,
      )
    : [];

  let minValue = Infinity;
  let maxValue = -Infinity;
  cells.forEach(c => {
    if (c.value !== null && Number.isFinite(c.value)) {
      minValue = Math.min(minValue, c.value);
      maxValue = Math.max(maxValue, c.value);
    }
  });

  return {
    width,
    height,
    refs,
    regionColumn: regionCol,
    metricLabel,
    cells,
    minValue: Number.isFinite(minValue) ? minValue : 0,
    maxValue: Number.isFinite(maxValue) ? maxValue : 1,
    tileShape: tileShape ?? 'hex_pointy',
    colorPalette: colorPalette ?? 'blue',
    showTileValues: Boolean(showTileValues),
    showLegendBar: Boolean(showLegendBar),
    selectedKeys: ensureIsArray(filterState?.selectedValues).map(String),
    formatter,
    emitCrossFilters,
    setDataMask,
  };
}
