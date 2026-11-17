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
} from '@superset-ui/core';

export default function buildQuery(formData: QueryFormData) {
  const columns = ensureIsArray(formData.groupby);
  const metrics = ensureIsArray(formData.metrics);
  const effectiveMetrics =
    columns.length === 0 && metrics.length === 0
      ? [
          {
            expressionType: 'SQL' as const,
            sqlExpression: 'COUNT(*)',
            label: '__action_app_ready',
          },
        ]
      : metrics;
  return buildQueryContext(formData, baseQueryObject => [
    {
      ...baseQueryObject,
      columns,
      metrics: effectiveMetrics,
      row_limit:
        columns.length === 0 && metrics.length === 0
          ? 1
          : Math.min(Number(baseQueryObject.row_limit) || 100, 500),
    },
  ]);
}
