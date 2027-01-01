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
import { heatmapOption } from '@shared/charts/heatmapOption';
import ChartColors from '@shared/services/ChartColors';
import FormattingService from '@shared/services/FormattingService';
import type { TenuringGcSummary } from '@/services/api/model/GCTuningModels';

/**
 * The bytes that survived at each age, a column per collection in the order they ran and a row per
 * age from the youngest at the bottom. An age nothing survived at is left empty.
 */
export function tenuringOption(gcs: TenuringGcSummary[]): ChartOption {
  const collections = [...gcs].sort((a, b) => a.gcId - b.gcId);
  const oldest = collections
    .flatMap(gc => gc.buckets)
    .reduce((age, bucket) => Math.max(age, bucket.age), 0);

  return heatmapOption({
    columns: collections.map(gc => String(gc.gcId)),
    rows: Array.from({ length: oldest }, (_, index) => String(index + 1)),
    cells: collections.flatMap((gc, column) =>
      gc.buckets
        .filter(bucket => bucket.sizeBytes > 0)
        .map(bucket => ({ column, row: bucket.age - 1, value: bucket.sizeBytes }))
    ),
    color: ChartColors.chartColor('color-accent-blue'),
    columnTitle: 'GC ID',
    rowTitle: 'Age',
    format: value => FormattingService.formatBytesShort(value),
    tooltip: ({ column, row, value }) => ({
      title: `GC ${collections[column].gcId}, age ${row + 1}`,
      rows: [
        { name: 'Survived at this age', value: FormattingService.formatBytes(value) },
        {
          name: 'Survived in total',
          value: FormattingService.formatBytes(collections[column].totalSizeBytes)
        }
      ]
    })
  });
}
