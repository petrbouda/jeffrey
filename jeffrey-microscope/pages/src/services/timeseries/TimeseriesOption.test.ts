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
import AxisFormatType from '@/services/timeseries/AxisFormatType';
import TimeConverter from '@/services/timeseries/TimeConverter';
import {
  highestValue,
  timeseriesOption,
  windowOfPercent,
  type TimeseriesChart,
  type TimeseriesLine
} from '@/services/timeseries/TimeseriesOption';

const MB = 1024 * 1024;

function line(name: string, values: number[], extra: Partial<TimeseriesLine> = {}): TimeseriesLine {
  return { name, color: '#2e93fa', data: values.map((value, time) => [time, value]), ...extra };
}

function chart(extra: Partial<TimeseriesChart> = {}): TimeseriesChart {
  return {
    lines: [line('Primary', [1, 2, 3, 4, 5])],
    axes: [{ title: 'Primary' }],
    bounds: { min: 0, max: 4 },
    window: { start: 1, end: 3 },
    time: new TimeConverter('seconds'),
    kind: 'area',
    stacked: false,
    markers: [],
    selectionColor: '#2e93fa',
    ...extra
  };
}

interface Series {
  type: string;
  xAxisIndex: number;
  yAxisIndex: number;
  stack?: string;
  z: number;
  data: number[][];
  markLine?: { data: { name: string; xAxis: number; label: { show: boolean } }[] };
}

const seriesOf = (description: TimeseriesChart): Series[] =>
  timeseriesOption(description).series as unknown as Series[];

describe('timeseriesOption', () => {
  it('draws the window above and the whole recording in the navigator, in milliseconds', () => {
    const [main, navigator] = seriesOf(chart());
    expect(main.data).toEqual([
      [1000, 2],
      [2000, 3],
      [3000, 4]
    ]);
    expect(navigator.data).toHaveLength(5);
    expect(navigator.xAxisIndex).toBe(1);
  });

  it('puts the slider on the window', () => {
    expect(timeseriesOption(chart()).dataZoom).toMatchObject([
      { startValue: 1000, endValue: 3000 }
    ]);
  });

  it('marks a lone sample, which has no line to be seen by', () => {
    const [lone] = seriesOf(chart({ lines: [line('Primary', [1])], window: { start: 0, end: 1 } }));
    const [several] = seriesOf(chart());
    expect(lone).toMatchObject({ showSymbol: true });
    expect(several).toMatchObject({ showSymbol: false });
  });

  it('never splits an empty byte axis below one byte', () => {
    const option = timeseriesOption(
      chart({
        lines: [line('Read', [0, 0])],
        axes: [{ title: 'Read', format: AxisFormatType.BYTES }]
      })
    );
    expect(option.yAxis).toMatchObject([{ minInterval: 1 }, { show: false }]);
  });

  it('draws the navigator as an area whatever the main chart is', () => {
    const types = seriesOf(chart({ kind: 'bar' })).map(series => series.type);
    expect(types).toEqual(['bar', 'line']);
  });

  it('measures a second unit on its own axis', () => {
    const description = chart({
      lines: [
        line('Calls', [1, 2]),
        line('Bytes', [MB, 2 * MB], { onSecondaryAxis: true, format: AxisFormatType.BYTES })
      ],
      axes: [{ title: 'Calls' }, { title: 'Bytes', format: AxisFormatType.BYTES }]
    });
    expect(seriesOf(description).map(series => series.yAxisIndex)).toEqual([0, 1, 2, 3]);
    expect(timeseriesOption(description).yAxis).toMatchObject([
      { name: 'Calls', position: 'left' },
      { name: 'Bytes', position: 'right', max: 4 * MB, interval: MB },
      { show: false },
      { show: false }
    ]);
  });

  it('stacks the series but lays the search highlight over them', () => {
    const [first, second, search] = seriesOf(
      chart({
        stacked: true,
        lines: [line('A', [1]), line('B', [1]), line('Search', [1], { overlay: true })]
      })
    );
    expect(first.stack).toBe(second.stack);
    expect(first.stack).toBeDefined();
    expect(first.z).toBeGreaterThan(second.z);
    expect(search.stack).toBeUndefined();
    expect(search.z).toBeGreaterThan(first.z);
  });

  it('labels the markers of the window and echoes all of them in the navigator', () => {
    const markers = [
      { x: 2, label: 'Deadlock', color: '#e63757' },
      { x: 4, label: 'Later', color: '#e63757' }
    ];
    const [main, navigator] = seriesOf(chart({ markers }));
    expect(main.markLine?.data).toMatchObject([
      { name: 'Deadlock', xAxis: 2000, label: { show: true } }
    ]);
    expect(navigator.markLine?.data).toMatchObject([
      { name: 'Deadlock', label: { show: false } },
      { name: 'Later', label: { show: false } }
    ]);
  });

  it('draws the reference lines on the main chart, in the unit of its axis', () => {
    const series = seriesOf(
      chart({
        axes: [{ title: 'Time', format: AxisFormatType.DURATION_IN_NANOS }],
        referenceLines: [{ label: 'p99', value: 5_000_000 }]
      })
    );
    expect(series).toHaveLength(3);
    expect(series[2]).toMatchObject({
      xAxisIndex: 0,
      yAxisIndex: 0,
      markLine: { data: [{ name: 'p99 5ms', yAxis: 5_000_000 }] }
    });
  });

  it('formats each tooltip value in the unit of its series, and none while a marker shows its own', () => {
    let suppressed = false;
    const option = timeseriesOption(
      chart({
        lines: [line('Calls', [1]), line('Heap', [MB], { format: AxisFormatType.BYTES })],
        tooltipSuppressed: () => suppressed
      })
    );
    const { formatter } = option.tooltip as { formatter: (params: unknown) => string };
    const points = [
      { seriesIndex: 0, value: [61_000, 7] },
      { seriesIndex: 1, value: [61_000, MB] }
    ];
    expect(formatter(points)).toContain('00:01:01');
    expect(formatter(points)).toContain('1.00 MiB');
    suppressed = true;
    expect(formatter(points)).toBe('');
  });
});

describe('highestValue', () => {
  const lines = [line('A', [1, 5]), line('B', [4, 3]), line('S', [9, 0], { overlay: true })];

  it('sums stacked series per point, leaving overlays on their own', () => {
    expect(highestValue(lines.slice(0, 2), true)).toBe(8);
    expect(highestValue(lines, true)).toBe(9);
  });

  it('takes the highest single value when nothing is stacked', () => {
    expect(highestValue(lines.slice(0, 2), false)).toBe(5);
  });
});

describe('windowOfPercent', () => {
  it('maps the slider onto the span of the data', () => {
    expect(windowOfPercent(25, 75, { min: 100, max: 300 })).toEqual({ start: 150, end: 250 });
  });
});
