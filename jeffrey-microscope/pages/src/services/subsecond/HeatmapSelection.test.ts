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
import HeatmapSelection from '@/services/subsecond/HeatmapSelection';
import HeatmapPoint from '@/services/subsecond/model/HeatmapPoint';

const BUCKET = 20;
const ROWS = 50;

/** A cell by its second and its bucket. */
const cell = (second: number, bucket: number): HeatmapPoint => new HeatmapPoint(bucket, second);

describe('HeatmapSelection', () => {
  it('spans from the start of the first cell to the end of the last, whichever was picked first', () => {
    for (const selection of [
      new HeatmapSelection(cell(2, 10), cell(5, 3)),
      new HeatmapSelection(cell(5, 3), cell(2, 10))
    ]) {
      expect(selection.startTime(BUCKET)).toEqual([2, 200]);
      expect(selection.endTime(BUCKET)).toEqual([5, 79]);
    }
  });

  it('orders two cells of one second by their bucket', () => {
    const selection = new HeatmapSelection(cell(2, 30), cell(2, 10));
    expect(selection.startTime(BUCKET)).toEqual([2, 200]);
    expect(selection.endTime(BUCKET)).toEqual([2, 619]);
    expect(selection.blocks(ROWS)).toEqual([
      { fromColumn: 2, toColumn: 2, fromRow: 10, toRow: 30 }
    ]);
  });

  it('ends within the second when its last bucket is picked', () => {
    expect(new HeatmapSelection(cell(2, 0), cell(2, 49)).endTime(BUCKET)).toEqual([2, 999]);
  });

  it('shades the rest of the first second, the seconds between and the start of the last', () => {
    expect(new HeatmapSelection(cell(2, 10), cell(5, 3)).blocks(ROWS)).toEqual([
      { fromColumn: 2, toColumn: 2, fromRow: 10, toRow: 49 },
      { fromColumn: 3, toColumn: 4, fromRow: 0, toRow: 49 },
      { fromColumn: 5, toColumn: 5, fromRow: 0, toRow: 3 }
    ]);
  });

  it('has nothing between two neighbouring seconds', () => {
    expect(new HeatmapSelection(cell(2, 10), cell(3, 3)).blocks(ROWS)).toHaveLength(2);
  });
});
