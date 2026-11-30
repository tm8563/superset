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
  buildQueryContext,
  ensureIsArray,
  getXAxisColumn,
  QueryFormData,
  QueryFormOrderBy,
} from '@superset-ui/core';

export default function buildQuery(formData: QueryFormData) {
  const xAxisCol = getXAxisColumn(formData);
  const columns = [
    ...ensureIsArray(xAxisCol),
    ...ensureIsArray(formData.groupby),
  ];
  const y1Metrics = ensureIsArray(formData.metrics);
  const y2Metrics = ensureIsArray(formData.y2_metrics);
  const metrics = [...y1Metrics, ...y2Metrics];

  const sortBy = formData.sort_by ?? 'y1_desc';
  let orderby: QueryFormOrderBy[] | undefined;
  if (sortBy === 'y1_desc' && y1Metrics.length) {
    orderby = [[y1Metrics[0], false]];
  } else if (sortBy === 'y1_asc' && y1Metrics.length) {
    orderby = [[y1Metrics[0], true]];
  } else if (sortBy === 'y2_desc' && y2Metrics.length) {
    orderby = [[y2Metrics[0], false]];
  } else if (sortBy === 'y2_asc' && y2Metrics.length) {
    orderby = [[y2Metrics[0], true]];
  } else if (sortBy === 'alpha_asc' && columns.length) {
    orderby = [[columns[0], true]];
  } else if (sortBy === 'alpha_desc' && columns.length) {
    orderby = [[columns[0], false]];
  }

  return buildQueryContext(formData, baseQueryObject => [
    {
      ...baseQueryObject,
      columns,
      metrics,
      orderby,
    },
  ]);
}
