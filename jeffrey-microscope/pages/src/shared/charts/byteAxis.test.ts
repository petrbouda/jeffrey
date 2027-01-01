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
import { byteScale } from '@shared/charts/byteAxis';

const KB = 1024;
const MB = 1024 * KB;
const TB = MB * MB;

describe('byteScale', () => {
  it.each([
    [1, 2],
    [900, KB],
    [100 * KB, 128 * KB],
    [820 * MB, 1024 * MB],
    [3 * TB, 4 * TB],
    [5000 * TB, 8 * 1024 * TB]
  ])('fits %d below %d', (max, end) => {
    expect(byteScale(max)).toEqual({ max: end, interval: end / 4 });
  });

  it('has no scale without values', () => {
    expect(byteScale(0)).toBeUndefined();
  });
});
