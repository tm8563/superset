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
import type { LegendState, QueryFormData } from '@superset-ui/core';
import {
  BaseTransformedProps,
  CrossFilterTransformedProps,
  EventHandlers,
} from '../types';
import { allEventHandlers, type Event } from '../utils/eventHandlers';
import { useLegendEventHandlers } from '../utils/legendEventHandlers';
import Echart from './Echart';

type CategoricalChartClickParams = {
  name?: string;
  data?: { name?: string; categoryKey?: string };
  event?: Event['event'];
};

function resolveCategoryKey(params: CategoricalChartClickParams): string {
  return params.data?.categoryKey ?? params.data?.name ?? params.name ?? '';
}

export type CategoricalChartTransformedProps<
  FormData extends QueryFormData = QueryFormData,
> = BaseTransformedProps<FormData> &
  CrossFilterTransformedProps & {
    onLegendStateChanged?: (state: LegendState) => void;
    onLegendScroll?: (scrollDataIndex: number) => void;
  };

/**
 * Shared thin ECharts component wrapper wiring cross-filtering, Drill context menus,
 * and single/double-click legend synchronization for categorical charts.
 */
export default function EchartsCategoricalChart<
  FormData extends QueryFormData = QueryFormData,
>(props: CategoricalChartTransformedProps<FormData>) {
  const {
    height,
    width,
    echartOptions,
    selectedValues,
    refs,
    onLegendStateChanged,
    onLegendScroll,
    formData,
  } = props;

  const { click, contextmenu } = allEventHandlers(props);
  const legendEventHandlers = useLegendEventHandlers(
    onLegendStateChanged,
    onLegendScroll,
  );

  const eventHandlers: EventHandlers = {
    ...legendEventHandlers,
    click: (params: CategoricalChartClickParams) => {
      const key = resolveCategoryKey(params);
      if (key) {
        click({ name: key });
      }
    },
    contextmenu: (params: CategoricalChartClickParams) => {
      const key = resolveCategoryKey(params);
      if (key && params.event) {
        contextmenu({
          event: params.event,
          name: key,
        });
      }
    },
  };

  return (
    <Echart
      refs={refs}
      height={height}
      width={width}
      echartOptions={echartOptions}
      eventHandlers={eventHandlers}
      selectedValues={selectedValues}
      vizType={(formData as { vizType?: any }).vizType}
    />
  );
}
