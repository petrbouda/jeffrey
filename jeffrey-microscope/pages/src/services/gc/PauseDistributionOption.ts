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

import type { ChartOption } from '@shared/charts/echarts';
import { columnOption, type ColumnMarker } from '@shared/charts/barOptions';
import ChartColors from '@shared/services/ChartColors';
import FormattingService from '@shared/services/FormattingService';
import type GCHeader from '@/services/api/model/GCHeader';
import type { GCPauseBucket } from '@/services/api/model/GCPauseDistribution';

const NANOS_IN_MILLI = 1_000_000;
/** Where a pause is drawn in the last range, which has no end to measure it against. */
const MIDDLE = 0.5;

type PausePercentiles = Pick<GCHeader, 'p50PauseTime' | 'p95PauseTime' | 'p99PauseTime'>;

/**
 * Where a pause lies among the ranges, in bars from the left: 2.5 is the middle of the third one.
 * Within its range it is placed in proportion, so the position agrees with the range's labels.
 */
export function positionOf(pauseNanos: number, buckets: GCPauseBucket[]): number {
  const millis = pauseNanos / NANOS_IN_MILLI;
  const index = buckets.findIndex(({ toMillis }) => toMillis === null || millis <= toMillis);
  if (index === -1) {
    return buckets.length;
  }
  const { fromMillis, toMillis } = buckets[index];
  const share = toMillis === null ? MIDDLE : (millis - fromMillis) / (toMillis - fromMillis);
  return index + share;
}

/**
 * How the pauses of a recording are distributed, with its percentiles and, when the collector has
 * one, its pause target. The ranges past the target are drawn in red.
 */
export function pauseDistributionOption(
  buckets: GCPauseBucket[],
  percentiles: PausePercentiles | undefined,
  targetNanos: number | undefined
): ChartOption {
  const late = ChartColors.chartColor('color-danger');
  const hasPauses = buckets.some(bucket => bucket.count > 0);
  const target = targetNanos !== undefined && targetNanos > 0 ? targetNanos : undefined;

  const markerAt = (name: string, nanos: number, color?: string): ColumnMarker => ({
    at: positionOf(nanos, buckets),
    label: `${name} ${FormattingService.formatDuration2Units(nanos)}`,
    color
  });
  const markers: ColumnMarker[] = [];
  if (hasPauses && percentiles) {
    markers.push(
      markerAt('p50', percentiles.p50PauseTime),
      markerAt('p95', percentiles.p95PauseTime),
      markerAt('p99', percentiles.p99PauseTime)
    );
  }
  if (hasPauses && target !== undefined) {
    markers.push(markerAt('target', target, late));
  }

  return columnOption({
    bars: buckets.map(bucket => ({
      label: bucket.range,
      value: bucket.count,
      color: target !== undefined && bucket.fromMillis * NANOS_IN_MILLI >= target ? late : undefined
    })),
    seriesName: 'GC Events',
    color: ChartColors.chartColor('color-accent-blue'),
    categoryTitle: 'Pause Time Range',
    valueTitle: 'Number of Events',
    format: value => `${value} events`,
    showValues: true,
    markers
  });
}
