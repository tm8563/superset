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

function normalizeOrderList(val: unknown): string[] {
  const raw = Array.isArray(val)
    ? val.map(v => String(v))
    : typeof val === 'string'
      ? val.split(',')
      : [];
  return raw.map(s => s.trim()).filter(Boolean);
}

/**
 * Parses per-dimension custom value orders from either:
 *   1. JSON object: {"事業投資・技術投資": ["パッケージ投資(GRD・ASS)", "調査開発費(KEN)", "その他"]}
 *   2. Plain text pairs: "区分: 直接工数, 間接工数; PJコード3桁区分: IND, COS"
 */
export function parseDimensionOrder(raw?: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!raw || typeof raw !== 'string') return result;
  const trimmed = raw.trim();
  if (!trimmed) return result;

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
          const key = String(k).trim();
          const list = normalizeOrderList(v);
          if (key && list.length > 0) {
            result[key] = list;
          }
        });
        return result;
      }
    } catch {
      return result;
    }
  }

  for (const part of trimmed.split(/[;\n]+/)) {
    const colonIdx = part.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = part.slice(0, colonIdx).trim();
    const list = normalizeOrderList(part.slice(colonIdx + 1));
    if (key && list.length > 0) {
      result[key] = list;
    }
  }
  return result;
}
