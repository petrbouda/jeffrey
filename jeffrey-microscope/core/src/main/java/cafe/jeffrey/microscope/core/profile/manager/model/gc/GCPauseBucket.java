/*
 * Jeffrey
 * Copyright (C) 2025 Petr Bouda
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

package cafe.jeffrey.microscope.core.profile.manager.model.gc;

import java.math.BigDecimal;

/**
 * How many pauses fell into one range of durations.
 *
 * @param fromMillis where the range starts, exclusive except for the first one
 * @param toMillis   where the range ends, inclusive; null for the open range at the end
 */
public record GCPauseBucket(
    String range,
    long fromMillis,
    Long toMillis,
    long count,
    BigDecimal percentage
) {}
