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

const HEADROOM = 1.1;
const BYTE_UNIT = 1024;
/** Multiples of a byte unit an axis may end on. */
const NICE_BYTE_MULTIPLIERS = [
  1, 2, 4, 5, 8, 10, 16, 20, 32, 50, 64, 100, 128, 200, 256, 500, 512, 1024
];
const INTERVALS = 4;

/**
 * The end of a byte axis that fits `max` with some headroom: a round number of KB, MB or GB, which
 * ECharts' own decimal rounding would miss. Zero when there is nothing to fit.
 */
function niceByteMax(max: number): number {
  if (max <= 0) {
    return 0;
  }
  const target = max * HEADROOM;
  let unit = 1;
  while (target > BYTE_UNIT * unit) {
    unit *= BYTE_UNIT;
  }
  const multiplier = NICE_BYTE_MULTIPLIERS.find(candidate => candidate * unit >= target);
  return (multiplier ?? BYTE_UNIT) * unit;
}

/** The scale of a byte axis over values up to `max`, or nothing when there are none to fit. */
export function byteScale(max: number): { max: number; interval: number } | undefined {
  const end = niceByteMax(max);
  return end > 0 ? { max: end, interval: end / INTERVALS } : undefined;
}
