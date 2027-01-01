/*
 * Jeffrey
 * Copyright (C) 2026 Petr Bouda
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { ReferenceLine } from '@/services/timeseries/TimeseriesOption';

/** The 99th and 95th percentile as lines of a chart; one that is missing or zero is left out. */
export function percentileLines(p99: number | undefined, p95: number | undefined): ReferenceLine[] {
  return [
    { label: 'p99', value: p99 ?? 0 },
    { label: 'p95', value: p95 ?? 0 }
  ].filter(line => line.value > 0);
}
