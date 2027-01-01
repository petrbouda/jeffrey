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

import { describe, expect, it } from 'vitest';
import { GCPauseBucket } from '@/services/api/model/GCPauseDistribution';
import { pauseDistributionOption, positionOf } from '@/services/gc/PauseDistributionOption';

const MILLI = 1_000_000;

const buckets = [
  new GCPauseBucket('0-1ms', 0, 1, 2, 20),
  new GCPauseBucket('1-5ms', 1, 5, 7, 70),
  new GCPauseBucket('5ms+', 5, null, 1, 10)
];
const percentiles = { p50PauseTime: 3 * MILLI, p95PauseTime: 5 * MILLI, p99PauseTime: 80 * MILLI };

interface Series {
  data: { value: number; itemStyle: { color?: string } }[];
  markLine?: { data: { name: string; xAxis: number }[] };
}

const seriesOf = (target?: number, of = buckets): Series[] =>
  pauseDistributionOption(of, percentiles, target).series as unknown as Series[];

describe('positionOf', () => {
  it('places a pause in proportion within its range', () => {
    expect(positionOf(0.5 * MILLI, buckets)).toBe(0.5);
    expect(positionOf(3 * MILLI, buckets)).toBe(1.5);
  });

  it('places a pause on a bound at the end of the range that includes it', () => {
    expect(positionOf(5 * MILLI, buckets)).toBe(2);
  });

  it('places any pause of the open range in its middle', () => {
    expect(positionOf(900 * MILLI, buckets)).toBe(2.5);
  });
});

describe('pauseDistributionOption', () => {
  it('marks the percentiles, and no target when the collector has none', () => {
    for (const target of [undefined, 0]) {
      const [bars, markers] = seriesOf(target);
      expect(markers.markLine?.data.map(({ name }) => name)).toEqual([
        'p50 3ms',
        'p95 5ms',
        'p99 80ms'
      ]);
      expect(bars.data.every(bar => bar.itemStyle.color === undefined)).toBe(true);
    }
  });

  it('marks the target and colors only the ranges wholly past it', () => {
    const [bars, markers] = seriesOf(2 * MILLI);
    expect(markers.markLine?.data).toContainEqual(
      expect.objectContaining({ name: 'target 2ms', xAxis: 1.25 })
    );
    expect(bars.data.map(bar => bar.itemStyle.color !== undefined)).toEqual([false, false, true]);
  });

  it('has nothing to mark without pauses', () => {
    const empty = buckets.map(b => new GCPauseBucket(b.range, b.fromMillis, b.toMillis, 0, 0));
    expect(seriesOf(2 * MILLI, empty)).toHaveLength(1);
  });
});
