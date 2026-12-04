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

export const MIN_COLUMN_WIDTH = 32;
export const MAX_COLUMN_WIDTH = 1200;

export function clampColumnWidth(value: number): number {
  return Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(value)));
}

/**
 * Parse a column width specification from either a JSON object string
 * (e.g. `{"PJ名": 240, "_data": 90}`) or comma/newline-separated `name:px`
 * pairs (e.g. `PJ名:240, _data:90`). Never throws on incomplete input.
 */
export function parseColumnWidths(
  raw?: string | Record<string, number>,
): Record<string, number> {
  if (!raw) {
    return {};
  }
  const result: Record<string, number> = {};
  const addEntry = (key: unknown, val: unknown) => {
    const trimmedKey = typeof key === 'string' ? key.trim() : '';
    if (!trimmedKey) {
      return;
    }
    const num =
      typeof val === 'number'
        ? val
        : typeof val === 'string'
          ? Number.parseFloat(val.trim().replace(/px$/i, ''))
          : Number.NaN;
    if (Number.isFinite(num) && num > 0) {
      result[trimmedKey] = clampColumnWidth(num);
    }
  };

  if (typeof raw === 'object') {
    Object.entries(raw).forEach(([k, v]) => addEntry(k, v));
    return result;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return {};
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.entries(parsed).forEach(([k, v]) => addEntry(k, v));
        return result;
      }
    } catch {
      // Fall through cleanly on malformed/in-progress JSON
      return {};
    }
  }

  trimmed.split(/[,\n]/).forEach(part => {
    const idx = part.lastIndexOf(':');
    if (idx <= 0) {
      return;
    }
    addEntry(part.slice(0, idx), part.slice(idx + 1));
  });
  return result;
}

/**
 * Resolve the first matching configured pixel width from candidate keys,
 * falling back to `fallbackKey` (`_data` or `_total`) if present.
 */
export function resolveColumnWidth(
  widths: Record<string, number>,
  candidates: (string | undefined | null)[],
  fallbackKey?: '_data' | '_total',
): number | undefined {
  for (let i = 0; i < candidates.length; i += 1) {
    const key = candidates[i]?.trim();
    if (key && widths[key] !== undefined) {
      return widths[key];
    }
  }
  if (fallbackKey && widths[fallbackKey] !== undefined) {
    return widths[fallbackKey];
  }
  return undefined;
}
