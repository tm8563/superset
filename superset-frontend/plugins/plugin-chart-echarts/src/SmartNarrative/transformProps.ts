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
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
} from '@superset-ui/core';
import { Refs } from '../types';
import {
  buildCurrencyAwareFormatter,
  resolveXAxisColumn,
} from '../utils/categoricalChart';
import { generateSmartNarrative, NarrativeLang } from '../utils/statsMath';
import {
  DEFAULT_SMART_NARRATIVE_FORM_DATA,
  SmartNarrativeChartProps,
  SmartNarrativeTransformedProps,
} from './types';

export default function transformProps(
  chartProps: SmartNarrativeChartProps,
): SmartNarrativeTransformedProps {
  const {
    width,
    height,
    formData,
    rawFormData,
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
    metrics,
    narrativeLang,
    maxBullets,
    showKpis,
    showHeadline,
    customIntro,
    colorScheme,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_SMART_NARRATIVE_FORM_DATA,
    ...formData,
  };

  const xAxisCol = resolveXAxisColumn(formData, rawFormData);
  const groupbyCols = ensureIsArray(groupby);
  const dimCols = [...(xAxisCol ? [xAxisCol] : []), ...groupbyCols];
  const dimLabels = dimCols.map(getColumnLabel);
  const metricLabels = ensureIsArray(metrics).map(getMetricLabel);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);
  const accentColor = colorFn(
    metricLabels[0] || dimLabels[0] || 'narrative',
    formData.sliceId,
  );
  const limit = maxBullets ?? 5;

  const narrativeByLang: Record<
    NarrativeLang,
    ReturnType<typeof generateSmartNarrative>
  > = {
    en: generateSmartNarrative(
      data,
      metricLabels,
      dimLabels,
      'en',
      v => formatter(v),
      limit,
    ),
    th: generateSmartNarrative(
      data,
      metricLabels,
      dimLabels,
      'th',
      v => formatter(v),
      limit,
    ),
    ja: generateSmartNarrative(
      data,
      metricLabels,
      dimLabels,
      'ja',
      v => formatter(v),
      limit,
    ),
  };

  const selected = ensureIsArray(filterState?.selectedValues)[0];

  return {
    width,
    height,
    refs,
    lang: narrativeLang ?? 'en',
    rowsCount: data.length,
    narrativeByLang,
    accentColor,
    showKpis: Boolean(showKpis),
    showHeadline: Boolean(showHeadline),
    customIntro: String(customIntro ?? '').trim(),
    selectedKey: selected !== undefined ? String(selected) : undefined,
    formatter,
    emitCrossFilters,
    setDataMask,
  };
}
