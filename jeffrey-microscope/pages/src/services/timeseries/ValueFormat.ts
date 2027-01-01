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

import FormattingService from '@shared/services/FormattingService';
import AxisFormatType from '@/services/timeseries/AxisFormatType';

const NANOS_IN_MILLI = 1_000_000;

/** A value as the axis and the tooltip write it. */
export function formatAxisValue(value: number, type?: AxisFormatType): string {
  switch (type) {
    case AxisFormatType.DURATION_IN_NANOS:
      return FormattingService.formatDuration2Units(value);
    case AxisFormatType.DURATION_IN_MILLIS:
      return FormattingService.formatDuration2Units(value * NANOS_IN_MILLI);
    case AxisFormatType.BYTES:
      return FormattingService.formatBytes(value);
    case AxisFormatType.PERCENT_IN_HUNDREDTHS:
      return (value / 100).toFixed(1) + '%';
    default:
      return Math.round(value).toString();
  }
}
