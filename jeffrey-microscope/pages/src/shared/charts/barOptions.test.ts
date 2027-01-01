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
import { columnOption, rankedBarOption, stackedBytesOption } from '@shared/charts/barOptions';

const MB = 1024 * 1024;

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
    expect(option.xAxis).toMatchObject({ data: ['0-1ms', '1-5ms'], name: 'Range' });
    expect(option.series).toMatchObject([{ type: 'bar', data: [3, 11] }]);
  });

  it('keeps an empty bar in the tooltip when it is the only one', () => {
    const html = tooltipOf(option)([
      { name: '0-1ms', seriesName: 'GC Events', color: '#0d6efd', value: 0 }
    ]);
    expect(html).toContain('0 events');
  });
});

describe('stackedBytesOption', () => {
  const option = stackedBytesOption({
    categories: ['1', '2'],
    series: [
      { name: 'Age 1', values: [10 * MB, 100 * MB] },
      { name: 'Age 2', values: [5 * MB, 50 * MB] }
    ],
    categoryTitle: 'GC ID',
    valueTitle: 'Bytes',
    formatAxis: String,
    format: value => `${value / MB} MB`
  });

  it('ends the axis on a round number of bytes above the tallest stack', () => {
    expect(option.yAxis).toMatchObject({ max: 200 * MB, interval: 50 * MB });
  });

  it('names only the segments a bar has', () => {
    const html = tooltipOf(option)([
      { name: '1', seriesName: 'Age 1', color: '#000', value: 10 * MB },
      { name: '1', seriesName: 'Age 2', color: '#000', value: 0 }
    ]);
    expect(html).toContain('Age 1');
    expect(html).not.toContain('Age 2');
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
