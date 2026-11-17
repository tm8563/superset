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
  CategoricalColorNamespace,
  DataRecordValue,
  ensureIsArray,
  getColumnLabel,
  getTimeFormatter,
  TimeGranularity,
} from '@superset-ui/core';
import { GenericDataType } from '@apache-superset/core/common';
import { Refs } from '../types';
import { resolveXAxisColumn } from '../utils/categoricalChart';
import { getColtypesMapping } from '../utils/series';
import { getTemporalXAxisDrillByFilter } from '../utils/xAxisDrillByFilter';
import {
  DEFAULT_PLAY_AXIS_FORM_DATA,
  PlayAxisChartProps,
  PlayAxisStep,
  PlayAxisTransformedProps,
} from './types';

export default function transformProps(
  chartProps: PlayAxisChartProps,
): PlayAxisTransformedProps {
  const {
    width,
    height,
    formData,
    rawFormData,
    queriesData,
    hooks,
    filterState,
  } = chartProps;
  const refs: Refs = {};
  const { data = [] } = queriesData[0] ?? {};
  const { setDataMask = () => {} } = hooks;

  const {
    groupby,
    stepDurationMs,
    loopPlayback,
    autoPlay,
    showStepPills,
    xAxisTimeFormat,
    colorScheme,
    timeGrainSqla,
  } = {
    ...DEFAULT_PLAY_AXIS_FORM_DATA,
    ...formData,
  };

  const xAxisCol = resolveXAxisColumn(formData, rawFormData);
  const groupbyCols = ensureIsArray(groupby);
  const stepCol = xAxisCol ?? groupbyCols[0];
  const colLabel = stepCol ? getColumnLabel(stepCol) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const isTemporal = coltypeMapping[colLabel] === GenericDataType.Temporal;
  const timeGrain =
    (timeGrainSqla as string | undefined) ||
    (rawFormData?.time_grain_sqla as string | undefined);

  const timeFormatter = getTimeFormatter(xAxisTimeFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);
  const accentColor = colorFn(colLabel || 'play_axis', formData.sliceId);

  const seen = new Set<string>();
  const steps: PlayAxisStep[] = [];

  if (colLabel) {
    data.forEach(datum => {
      const raw = datum[colLabel] as DataRecordValue;
      if (raw === null || raw === undefined) return;
      const key = String(raw);
      if (seen.has(key)) return;
      seen.add(key);

      const looksEpoch = typeof raw === 'number' && raw > 1e11;
      const formattedLabel =
        isTemporal || looksEpoch
          ? timeFormatter.format(new Date(raw as string | number))
          : key;

      const filterClause =
        isTemporal || looksEpoch
          ? (getTemporalXAxisDrillByFilter(
              colLabel,
              raw,
              timeGrain as TimeGranularity | undefined,
              formattedLabel,
            ) ?? null)
          : {
              col: colLabel,
              op: '==' as const,
              val: raw,
            };

      steps.push({
        index: steps.length,
        label: formattedLabel,
        rawValue: raw,
        filterClause,
      });
    });
  }

  const selectedLabel = ensureIsArray(filterState?.selectedValues)[0];
  const matchedIdx =
    selectedLabel !== undefined
      ? steps.findIndex(s => s.label === String(selectedLabel))
      : -1;

  return {
    width,
    height,
    refs,
    columnLabel: colLabel,
    steps,
    activeStepIndex: matchedIdx >= 0 ? matchedIdx : null,
    stepDurationMs: Math.max(300, stepDurationMs ?? 1400),
    loopPlayback: Boolean(loopPlayback),
    autoPlay: Boolean(autoPlay),
    showStepPills: Boolean(showStepPills),
    accentColor,
    setDataMask,
  };
}
