/*
 * Jeffrey
 * Copyright (C) 2024 Petr Bouda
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

export default class FormattingService {
  static UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];

  // Long.MAX_VALUE as the JSON parser reads it: the nearest double, 2^63.
  static LONG_MAX: number = 2 ** 63;
  static NO_TIMESTAMP: number = -9223372036854776000;

  static format(value: any, jfrType: string) {
    if (jfrType === 'jdk.jfr.MemoryAddress') {
      return '0x' + parseInt(value).toString(16).toUpperCase();
    } else if (jfrType === 'jdk.jfr.DataAmount') {
      return FormattingService.formatBytes(parseInt(value));
    } else if (jfrType === 'jdk.jfr.Percentage') {
      return FormattingService.formatPercentage(parseFloat(value));
    } else if (jfrType === 'jdk.jfr.Timestamp') {
      return FormattingService.formatTimestamp(value);
    } else if (jfrType === 'jdk.jfr.Timespan') {
      return FormattingService.formatDuration2Units(value);
    } else if (jfrType === 'Class') {
      return FormattingService.formatClass(value);
    } else if (jfrType === 'Thread') {
      return FormattingService.formatThread(value);
    } else if (jfrType === 'Boolean') {
      return FormattingService.formatBoolean(value);
    } else {
      if (value === null) {
        return '-';
      }
      return value;
    }
  }

  static formatBytes(bytes: number) {
    if (bytes < 0) {
      return bytes + '';
    }

    if (bytes == 0) {
      return '0.00 B';
    }

    const e = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, e)).toFixed(2) + ' ' + FormattingService.UNITS[e];
  }

  /**
   * The same figure {@link formatBytes} produces, split into the number and its unit, for a view
   * that sets the two at different sizes.
   *
   * <p>Derived from formatBytes rather than written beside it, so a card showing a size as a
   * headline cannot round it differently from a table showing the same size inline. A value with
   * no unit at all — which is what formatBytes returns for a negative input — comes back with an
   * empty unit rather than losing its last character to the split.
   */
  static formatBytesParts(bytes: number): { value: string; unit: string } {
    const formatted = FormattingService.formatBytes(bytes);
    const separator = formatted.lastIndexOf(' ');
    if (separator < 0) {
      return { value: formatted, unit: '' };
    }
    return {
      value: formatted.substring(0, separator),
      unit: formatted.substring(separator + 1)
    };
  }

  /**
   * Formats bytes with a single decimal place and short SI-style units (KB/MB/...),
   * trimming trailing zeros (e.g. "1.5 KB", "1 KB").
   */
  static formatBytesShort(bytes: number): string {
    if (bytes === 0) {
      return '0 B';
    }
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  }

  /** Formats a fraction — 0.2193 renders as "21.93%". For a value already on a 0–100 scale use
   *  {@link formatPercentValue}, or it comes out a hundred times too large. */
  static formatPercentage(value: number) {
    const percentage = (value * 100).toFixed(2);
    return percentage + '%';
  }

  /**
   * Formats a value already expressed on a 0–100 scale — 21.93 renders as "21.9%". Profile shares
   * (a frame's self/total percentage of samples) arrive from the backend this way.
   */
  static formatPercentValue(value: number, decimals: number = 1): string {
    return value.toFixed(decimals) + '%';
  }

  static formatSuccessRate(rate: number): string {
    const pct = rate * 100;
    // Floor to 1 decimal so it never rounds up to 100% when there are errors
    const floored = Math.floor(pct * 10) / 10;
    return floored.toFixed(1) + '%';
  }

  static formatClass(value: string | null): string {
    if (value === null) {
      return '-';
    } else {
      return value;
    }
  }

  static formatThread(value: string): string {
    if (value === null) {
      return '-';
    } else {
      return value;
    }
  }

  static formatBoolean(value: boolean | null) {
    if (value === null) {
      return '-';
    } else {
      return value;
    }
  }

  static formatDurationInMillis2Units(nanos: number): string {
    return FormattingService.formatDuration2Units(nanos * 1_000_000);
  }

  static formatDuration(nanos: number): string {
    if (nanos === undefined || nanos === null || nanos < 0) {
      return '-';
    } else if (nanos === FormattingService.LONG_MAX) {
      return '∞';
    } else if (nanos === 0) {
      return '0';
    }

    const time = {
      d: Math.floor(nanos / 86_400_000_000_000),
      h: Math.floor(nanos / 3_600_000_000_000) % 24,
      m: Math.floor(nanos / 60_000_000_000) % 60,
      s: Math.floor(nanos / 1_000_000_000) % 60,
      ms: Math.floor(nanos / 1_000_000) % 1_000,
      us: Math.floor(nanos / 1_000) % 1_000,
      ns: Math.floor(nanos) % 1_000
    };
    return Object.entries(time)
      .filter(val => val[1] !== 0)
      .map(([key, val]) => `${val}${key}`)
      .join(' ');
  }

  static formatDuration2Units(nanos: number) {
    const durationString = FormattingService.formatDuration(nanos);
    return durationString.split(' ').slice(0, 2).join(' ');
  }

  /**
   * Formats elapsed milliseconds compactly: whole milliseconds below one second
   * (clamped to zero), otherwise seconds with one decimal (e.g. "350ms", "2.5s").
   */
  static formatDurationMillisCompact(ms: number): string {
    if (ms < 1000) {
      return `${Math.max(0, Math.round(ms))}ms`;
    }
    return `${(ms / 1000).toFixed(1)}s`;
  }

  /**
   * Formats milliseconds with a single coarse unit: "350ms", "2.5s" or "1.5m".
   */
  static formatDurationMillisCoarse(ms: number): string {
    if (ms < 1000) {
      return `${ms}ms`;
    }
    if (ms < 60000) {
      return `${(ms / 1000).toFixed(1)}s`;
    }
    return `${(ms / 60000).toFixed(1)}m`;
  }

  static formatTimestamp(millis: number): string {
    if (millis === undefined || millis === null || millis === FormattingService.NO_TIMESTAMP) {
      return '-';
    } else if (millis === 0) {
      return '0';
    } else {
      return new Date(millis).toISOString().replace('T', ' ');
    }
  }

  /**
   * An exact count with its digits grouped — 21506 renders as "21,506". Fixed to one locale so a
   * figure reads the same in every browser; {@link formatNumber} is the compact "21.5K" form.
   */
  static formatCount(num: number | null | undefined): string {
    if (num === undefined || num === null) {
      return '-';
    }
    return num.toLocaleString('en-US');
  }

  static formatNumber(num: number): string {
    if (num === undefined || num === null) {
      return '-';
    }
    if (num >= 1000000) {return (num / 1000000).toFixed(1) + 'M';}
    if (num >= 1000) {return (num / 1000).toFixed(1) + 'K';}
    return num.toString();
  }

  static formatRelativeTime(timestamp: number | undefined): string {
    if (!timestamp || timestamp === FormattingService.NO_TIMESTAMP) {
      return 'Unknown';
    }

    const now = new Date();
    const diffMs = now.getTime() - timestamp;

    if (diffMs < 60000) {
      // less than 1 minute
      const seconds = Math.floor(diffMs / 1000);
      return seconds <= 1 ? 'just now' : `${seconds} secs ago`;
    } else if (diffMs < 3600000) {
      // less than 1 hour
      const minutes = Math.floor(diffMs / 60000);
      return minutes === 1 ? '1 min ago' : `${minutes} mins ago`;
    } else if (diffMs < 86400000) {
      // less than 1 day
      const hours = Math.floor(diffMs / 3600000);
      return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
    } else {
      const days = Math.floor(diffMs / 86400000);
      return days === 1 ? '1 day ago' : `${days} days ago`;
    }
  }

  static formatTimestampUTC(millis: number | undefined | null): string {
    if (!millis) {return '-';}
    return new Date(millis)
      .toISOString()
      .replace('T', ' ')
      .replace(/\.\d{3}Z$/, ' UTC');
  }

  /**
   * Compact UTC form of an epoch-millis timestamp — "08-25 22:38 UTC".
   *
   * Deliberately UTC rather than local: it is used alongside
   * {@link formatTimestampUTC} on the same screens, and mixing the two zones
   * there would make two timestamps a few pixels apart disagree.
   */
  static formatTimestampUTCShort(millis: number | undefined | null): string {
    if (!millis) {return '-';}
    return new Date(millis).toISOString().slice(5, 16).replace('T', ' ') + ' UTC';
  }

  /**
   * Formats the time-of-day part of an epoch-millis timestamp in the local
   * timezone as "HH:MM:SS" (24-hour clock).
   */
  static formatTimeOfDay(millis: number): string {
    return new Date(millis).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  /**
   * Formats an epoch-millis timestamp as a short local date with the time of day,
   * e.g. "Jan 5, 02:32 PM" — the form used on cards and detail rows.
   */
  static formatDateFromMillis(millis: number): string {
    return new Date(millis).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Same output as {@link formatDateFromMillis}, for the few endpoints that still send a date
   * string instead of epoch millis (projects, settings). Prefer the millis variant — parsing here
   * keeps the remaining string payloads from growing their own parse call at each site.
   */
  static formatDate(dateString: string): string {
    return FormattingService.formatDateFromMillis(Date.parse(dateString));
  }

  static formatDateTime(date: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    );
  }

  static formatObjectId(objectId: number): string {
    return '@' + objectId.toString(16);
  }

  static formatDurationFromMillis(startMs: number, endMs: number | null | undefined): string {
    if (!startMs || !endMs) {return '\u2014';}
    const durationMs = endMs - startMs;
    if (durationMs <= 0) {return '\u2014';}
    return FormattingService.formatDurationInMillis2Units(durationMs);
  }

  static formatObjectParams(params: Record<string, string>): string {
    const entries = Object.entries(params);
    if (entries.length === 0) {return '';}
    return entries.map(([k, v]) => `${k}=${v}`).join(', ');
  }
}
