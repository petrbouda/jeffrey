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

package cafe.jeffrey.microscope.core.profile.manager.gc.builder;

import cafe.jeffrey.microscope.core.profile.manager.model.gc.GCPauseBucket;
import cafe.jeffrey.microscope.core.profile.manager.model.gc.GCPauseDistribution;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;

public class SimpleTimeDistributionCollector {

    private static final BigDecimal ZERO_SCALED = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

    /** The upper bound of a last range without an end. */
    private static final int OPEN_END = Integer.MAX_VALUE;

    private final long[] values;
    private final int[] buckets;
    private final String[] labels;

    public SimpleTimeDistributionCollector(int[] buckets, String[] labels) {
        Objects.requireNonNull(buckets, "Values cannot be null");
        Objects.requireNonNull(labels, "Labels cannot be null");
        if (buckets.length != labels.length) {
            throw new IllegalArgumentException("Values and labels must have the same length");
        }

        this.buckets = buckets;
        this.labels = labels;
        this.values = new long[buckets.length];
    }

    public void record(long value) {
        if (value < 0) {
            throw new IllegalArgumentException("Value cannot be negative");
        }

        for (int i = 0; i < buckets.length; i++) {
            if (value <= buckets[i]) {
                values[i]++;
                return;
            }
        }

        // If value exceeds all defined buckets, it is recorded in the last bucket
        values[buckets.length - 1]++;
    }

    public GCPauseDistribution build() {
        List<GCPauseBucket> bucketList = new ArrayList<>();
        long total = Arrays.stream(values).sum();

        for (int i = 0; i < buckets.length; i++) {
            BigDecimal percentage = total > 0 ? bigDecimal((double) values[i] / total * 100) : ZERO_SCALED;
            long from = i == 0 ? 0 : buckets[i - 1];
            Long to = buckets[i] == OPEN_END ? null : (long) buckets[i];
            bucketList.add(new GCPauseBucket(labels[i], from, to, values[i], percentage));
        }

        return new GCPauseDistribution(bucketList);
    }

    private static BigDecimal bigDecimal(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP);
    }
}
