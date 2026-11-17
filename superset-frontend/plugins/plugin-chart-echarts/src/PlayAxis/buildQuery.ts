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
  const xAxis = getXAxisColumn(formData);
  const groupby = ensureIsArray(formData.groupby);
  const stepCols = xAxis ? [xAxis] : groupby.slice(0, 1);
  const metrics = stepCols.length
    ? [
        {
          expressionType: 'SQL' as const,
          sqlExpression: 'COUNT(*)',
          label: '__play_axis_cnt',
        },
      ]
    : [];
  const orderby: QueryFormOrderBy[] | undefined = stepCols.length
    ? [[stepCols[0], true]]
    : undefined;

  return buildQueryContext(formData, baseQueryObject => [
    {
      ...baseQueryObject,
      columns: stepCols,
      metrics,
      orderby,
    },
  ]);
}
