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
import { tenuringOption } from '@/services/gc/TenuringOption';

const option = tenuringOption([
  {
    gcId: 9,
    totalSizeBytes: 3072,
    buckets: [
      { age: 1, sizeBytes: 1024 },
      { age: 2, sizeBytes: 0 },
      { age: 3, sizeBytes: 2048 }
    ]
  },
  { gcId: 4, totalSizeBytes: 512, buckets: [{ age: 1, sizeBytes: 512 }] }
]);

describe('tenuringOption', () => {
  it('puts the collections in the order they ran and the ages from the youngest', () => {
    expect(option.xAxis).toMatchObject({ data: ['4', '9'] });
    expect(option.yAxis).toMatchObject({ data: ['1', '2', '3'] });
  });

  it('leaves an age without survivors empty', () => {
    expect(option.series).toMatchObject([
      {
        data: [
          [0, 0, 512],
          [1, 0, 1024],
          [1, 2, 2048]
        ]
      }
    ]);
  });

  it('names the collection, the age and both amounts in the tooltip', () => {
    const { formatter } = option.tooltip as { formatter: (params: unknown) => string };
    const html = formatter({ dataIndex: 2 });
    expect(html).toContain('GC 9, age 3');
    expect(html).toContain('2.00 KiB');
    expect(html).toContain('3.00 KiB');
  });

  it('draws an empty chart without collections', () => {
    expect(tenuringOption([]).xAxis).toMatchObject({ data: [] });
  });
});
