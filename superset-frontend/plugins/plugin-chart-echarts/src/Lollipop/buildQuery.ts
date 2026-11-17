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
  QueryFormData,
  QueryFormOrderBy,
} from '@superset-ui/core';

export default function buildQuery(formData: QueryFormData) {
  const columns = ensureIsArray(formData.groupby);
  const baseMetrics = ensureIsArray(formData.metric);
  const sizeMetrics = ensureIsArray(formData.size_metric);
  const metrics = [...baseMetrics, ...sizeMetrics];

  const sortBy = formData.sort_by ?? 'value_desc';
  let orderby: QueryFormOrderBy[] | undefined;
  if (sortBy === 'value_desc' && baseMetrics.length) {
    orderby = [[baseMetrics[0], false]];
  } else if (sortBy === 'value_asc' && baseMetrics.length) {
    orderby = [[baseMetrics[0], true]];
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
