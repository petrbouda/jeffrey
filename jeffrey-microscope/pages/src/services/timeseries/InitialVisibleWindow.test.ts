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
import { clampWindow, initialVisibleWindow, zoomWindow } from './InitialVisibleWindow';
import TimeConverter from './TimeConverter';
import TimeRange from '@/services/api/model/TimeRange';

const SECONDS = new TimeConverter('seconds');
const DATA = { min: 0, max: 600 };
const FIFTEEN_MINUTES_SECONDS = 900;
const FIVE_MINUTES_SECONDS = 300;

describe('initialVisibleWindow', () => {
  it('opens on the configured visible span from the start of the data', () => {
    expect(initialVisibleWindow(DATA, FIVE_MINUTES_SECONDS, null, SECONDS)).toEqual({
      start: 0,
      end: 300
    });
  });

  it('shows all of the data when it is shorter than the visible span', () => {
    expect(initialVisibleWindow(DATA, FIFTEEN_MINUTES_SECONDS, null, SECONDS)).toEqual({
      start: 0,
      end: 600
    });
  });

  it('opens on the window a link named, converted to the chart time unit', () => {
    const linked = new TimeRange(120_000, 180_000, false);

    expect(initialVisibleWindow(DATA, FIVE_MINUTES_SECONDS, linked, SECONDS)).toEqual({
      start: 120,
      end: 180
    });
  });

  it('keeps a linked window inside the data', () => {
    const linked = new TimeRange(500_000, 700_000, false);

    expect(initialVisibleWindow(DATA, FIVE_MINUTES_SECONDS, linked, SECONDS)).toEqual({
      start: 500,
      end: 600
    });
  });

  it('falls back to the visible span when a linked window misses the data entirely', () => {
    const linked = new TimeRange(700_000, 800_000, false);

    expect(initialVisibleWindow(DATA, FIVE_MINUTES_SECONDS, linked, SECONDS)).toEqual({
      start: 0,
      end: 300
    });
  });
});

describe('clampWindow', () => {
  const data = { min: 10, max: 100 };

  it('keeps a window inside the data', () => {
    expect(clampWindow({ start: 0, end: 200 }, data)).toEqual({ start: 10, end: 100 });
    expect(clampWindow({ start: 20, end: 30 }, data)).toEqual({ start: 20, end: 30 });
  });

  it('cuts a window longer than allowed and keeps its start', () => {
    expect(clampWindow({ start: 30, end: 90 }, data, 20)).toEqual({ start: 30, end: 50 });
  });
});

describe('zoomWindow', () => {
  const data = { min: 0, max: 100 };
  const zoom = (start: number, end: number, around: number, factor: number) =>
    zoomWindow({ start, end }, around, factor, data, 2);

  it('zooms around a time that keeps its place', () => {
    expect(zoom(0, 100, 25, 0.5)).toEqual({ start: 12.5, end: 62.5 });
  });

  it('stays inside the data when zooming out', () => {
    expect(zoom(10, 30, 12, 2)).toEqual({ start: 8, end: 48 });
    expect(zoom(0, 20, 20, 2)).toEqual({ start: 0, end: 40 });
    expect(zoom(70, 100, 70, 2)).toEqual({ start: 40, end: 100 });
    expect(zoom(10, 90, 50, 5)).toEqual({ start: 0, end: 100 });
  });

  it('stops at the shortest span, and does not widen a window that is shorter already', () => {
    expect(zoom(40, 44, 42, 0.1)).toEqual({ start: 41, end: 43 });
    expect(zoom(41, 42, 41.5, 0.5)).toEqual({ start: 41, end: 42 });
  });
});
