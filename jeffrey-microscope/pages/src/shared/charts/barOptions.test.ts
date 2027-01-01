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
import { columnOption, rankedBarOption } from '@shared/charts/barOptions';

type Formatter = (params: unknown) => string;

function tooltipOf(option: { tooltip?: unknown }): Formatter {
  return (option.tooltip as { formatter: Formatter }).formatter;
}

describe('columnOption', () => {
  const option = columnOption({
    bars: [
      { label: '0-1ms', value: 3 },
      { label: '1-5ms', value: 11 }
    ],
    seriesName: 'GC Events',
    color: '#0d6efd',
    categoryTitle: 'Range',
    valueTitle: 'Events',
    format: value => `${value} events`
  });

  it('draws one bar per category', () => {
    expect(option.xAxis).toMatchObject([{ data: ['0-1ms', '1-5ms'], name: 'Range' }, {}]);
    expect(option.series).toMatchObject([{ type: 'bar', data: [{ value: 3 }, { value: 11 }] }]);
  });

  it('keeps an empty bar in the tooltip when it is the only one', () => {
    const html = tooltipOf(option)([
      { name: '0-1ms', seriesName: 'GC Events', color: '#0d6efd', value: 0 }
    ]);
    expect(html).toContain('0 events');
  });
});

describe('the markers of a columnOption', () => {
  const marked = (positions: number[]) =>
    columnOption({
      bars: [{ label: 'a', value: 1 }],
      seriesName: 'GC Events',
      color: '#0d6efd',
      categoryTitle: 'Range',
      valueTitle: 'Events',
      format: String,
      markers: positions.map(at => ({ at, label: `at ${at}` }))
    });
  const labelDistances = (positions: number[]): number[] => {
    const series = marked(positions).series as unknown as {
      markLine: { data: { label: { distance: number } }[] };
    }[];
    return series[1].markLine.data.map(line => line.label.distance);
  };

  it('counts columns on an axis of their own', () => {
    expect(marked([0.5]).xAxis).toMatchObject([{ type: 'category' }, { min: 0, max: 1 }]);
  });

  it('writes the labels of close markers in rows above each other', () => {
    const [first, close, far] = labelDistances([2, 2.5, 8]);
    expect(close).toBeGreaterThan(first);
    expect(far).toBe(first);
  });

  it('moves the value above a bar off a marker through its middle', () => {
    const offsetOf = (at: number) =>
      (marked([at]).series as unknown as { data: { label: { offset: number[] } }[] }[])[0].data[0]
        .label.offset[0];
    expect(offsetOf(0.45)).toBeGreaterThan(0);
    expect(offsetOf(0.55)).toBeLessThan(0);
    expect(offsetOf(0.9)).toBe(0);
  });

  it('makes room for the rows', () => {
    const topOf = (positions: number[]) => (marked(positions).grid as { top: number }).top;
    expect(topOf([2, 2.5])).toBeGreaterThan(topOf([2]));
  });
});

describe('rankedBarOption', () => {
  it('keeps the order from the top and each bar its color', () => {
    const option = rankedBarOption({
      bars: [
        { label: 'unstable_if', value: 9, color: '#111' },
        { label: 'null_check', value: 2, color: '#222' }
      ],
      seriesName: 'Events',
      format: String
    });
    expect(option.yAxis).toMatchObject({ inverse: true, data: ['unstable_if', 'null_check'] });
    expect(option.series).toMatchObject([
      {
        data: [
          { value: 9, itemStyle: { color: '#111' } },
          { value: 2, itemStyle: { color: '#222' } }
        ]
      }
    ]);
  });
});
