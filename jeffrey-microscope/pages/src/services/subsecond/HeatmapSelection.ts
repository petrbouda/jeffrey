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

import type HeatmapPoint from '@/services/subsecond/model/HeatmapPoint';

const MILLIS_IN_SECOND = 1000;

/** A time as `[second, millisecond within it]`, the way the selection callbacks take it. */
export type SecondMillis = [number, number];

/** A rectangle of cells: columns are seconds, rows are buckets counted from the bottom. */
export interface CellBlock {
  fromColumn: number;
  toColumn: number;
  fromRow: number;
  toRow: number;
}

/**
 * The cells between two picked ones, in the order of time: up one second's buckets, then on to the
 * next second.
 */
export default class HeatmapSelection {
  private readonly first: HeatmapPoint;
  private readonly last: HeatmapPoint;

  constructor(a: HeatmapPoint, b: HeatmapPoint) {
    const aIsFirst =
      a.dataPointIndex < b.dataPointIndex ||
      (a.dataPointIndex === b.dataPointIndex && a.seriesIndex <= b.seriesIndex);
    this.first = aIsFirst ? a : b;
    this.last = aIsFirst ? b : a;
  }

  startTime(bucketMillis: number): SecondMillis {
    return [this.first.dataPointIndex, this.first.seriesIndex * bucketMillis];
  }

  /**
   * The last millisecond of the selection. The bound is exclusive of the next bucket: bucket N holds
   * the events of N * bucket <= millis < (N + 1) * bucket.
   */
  endTime(bucketMillis: number): SecondMillis {
    const millis = (this.last.seriesIndex + 1) * bucketMillis - 1;
    if (millis >= MILLIS_IN_SECOND) {
      return [this.last.dataPointIndex + 1, 0];
    }
    return [this.last.dataPointIndex, millis];
  }

  /** What to shade: the rest of the first second, the seconds between, the start of the last one. */
  blocks(rowCount: number): CellBlock[] {
    const top = rowCount - 1;
    const from = this.first.dataPointIndex;
    const to = this.last.dataPointIndex;
    if (from === to) {
      return [column(from, this.first.seriesIndex, this.last.seriesIndex)];
    }
    const blocks = [column(from, this.first.seriesIndex, top)];
    if (to - from > 1) {
      blocks.push({ fromColumn: from + 1, toColumn: to - 1, fromRow: 0, toRow: top });
    }
    blocks.push(column(to, 0, this.last.seriesIndex));
    return blocks;
  }
}

function column(index: number, fromRow: number, toRow: number): CellBlock {
  return { fromColumn: index, toColumn: index, fromRow, toRow };
}
