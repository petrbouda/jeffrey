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
import { changeThresholds, differenceColors } from '@/services/subsecond/HeatmapColors';

interface Piece {
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
  color: string;
}

describe('differenceColors', () => {
  const { pieces } = differenceColors(-10, 100) as { pieces: Piece[] };
  const colorsOf = (value: number): string[] =>
    pieces
      .filter(
        ({ gt = -Infinity, gte = -Infinity, lt = Infinity, lte = Infinity }) =>
          value > gt && value >= gte && value < lt && value <= lte
      )
      .map(piece => piece.color);

  it('gives every change exactly one color', () => {
    for (let value = -120; value <= 120; value++) {
      expect(colorsOf(value)).toHaveLength(1);
    }
  });

  it('colors decreases green, increases red and no change grey', () => {
    expect(colorsOf(0)).toEqual(['#E6E6E6']);
    expect(colorsOf(-100)).toEqual(['#155724']);
    expect(colorsOf(100)).toEqual(['#721c24']);
  });
});

describe('changeThresholds', () => {
  it('grows with the largest change', () => {
    expect(changeThresholds(1)).toEqual([0.1, 0.3, 0.5, 0.8]);
    expect(changeThresholds(100)).toEqual([3, 8, 20, 50]);
  });
});
