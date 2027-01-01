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

package cafe.jeffrey.microscope.core.profile.manager.gc.builder;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import cafe.jeffrey.microscope.core.profile.manager.model.gc.GCPauseBucket;
import cafe.jeffrey.microscope.core.profile.manager.model.gc.GCPauseDistribution;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("SimpleTimeDistributionCollector")
class SimpleTimeDistributionCollectorTest {

    @Nested
    @DisplayName("Bucket distribution across multiple ranges")
    class BucketDistribution {

        @Test
        @DisplayName("Values are distributed into correct buckets with accurate percentages")
        void valuesDistributedIntoCorrectBuckets() {
            var collector = new SimpleTimeDistributionCollector(
                    new int[]{10, 50, 100},
                    new String[]{"0-10", "10-50", "50-100"}
            );

            collector.record(5);
            collector.record(15);
            collector.record(75);
            collector.record(3);
            collector.record(45);

            GCPauseDistribution distribution = collector.build();
            List<GCPauseBucket> buckets = distribution.buckets();

            assertEquals(3, buckets.size());

            assertEquals("0-10", buckets.get(0).range());
            assertEquals(2, buckets.get(0).count());

            assertEquals("10-50", buckets.get(1).range());
            assertEquals(2, buckets.get(1).count());

            assertEquals("50-100", buckets.get(2).range());
            assertEquals(1, buckets.get(2).count());

            BigDecimal totalPercentage = buckets.stream()
                    .map(GCPauseBucket::percentage)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            assertEquals(0, totalPercentage.compareTo(new BigDecimal("100.00")),
                    "Percentages should sum to ~100%, but got: " + totalPercentage);
        }
    }

    @Nested
    @DisplayName("Bounds of the ranges")
    class Bounds {

        @Test
        @DisplayName("Each range starts where the one before it ends, and the last one is open")
        void rangesCarryTheirBounds() {
            var collector = new SimpleTimeDistributionCollector(
                    new int[]{10, 50, Integer.MAX_VALUE},
                    new String[]{"0-10", "10-50", "50+"}
            );

            List<GCPauseBucket> buckets = collector.build().buckets();

            assertEquals(List.of(0L, 10L, 50L), buckets.stream().map(GCPauseBucket::fromMillis).toList());
            assertEquals(10L, buckets.get(0).toMillis());
            assertEquals(50L, buckets.get(1).toMillis());
            assertNull(buckets.get(2).toMillis());
        }
    }

    @Nested
    @DisplayName("All values fall into a single bucket")
    class AllInOneBucket {

        @Test
        @DisplayName("Only the target bucket has non-zero count when all values are in same range")
        void allValuesInSameBucket() {
            var collector = new SimpleTimeDistributionCollector(
                    new int[]{10, 50, 100},
                    new String[]{"0-10", "10-50", "50-100"}
            );

            collector.record(1);
            collector.record(5);
            collector.record(8);
            collector.record(10);

            GCPauseDistribution distribution = collector.build();
            List<GCPauseBucket> buckets = distribution.buckets();

            assertEquals(4, buckets.get(0).count());
            assertEquals(0, buckets.get(1).count());
            assertEquals(0, buckets.get(2).count());
        }
    }

    @Nested
    @DisplayName("Value exceeding all bucket thresholds")
    class ExceedsAllBuckets {

        @Test
        @DisplayName("Value larger than all buckets is placed in the last bucket")
        void valueLargerThanAllBucketsGoesToLast() {
            var collector = new SimpleTimeDistributionCollector(
                    new int[]{10, 50, 100},
                    new String[]{"0-10", "10-50", "50-100"}
            );

            collector.record(999);

            GCPauseDistribution distribution = collector.build();
            List<GCPauseBucket> buckets = distribution.buckets();

            assertEquals(0, buckets.get(0).count());
            assertEquals(0, buckets.get(1).count());
            assertEquals(1, buckets.get(2).count());
        }
    }

    @Nested
    @DisplayName("No values recorded")
    class ZeroTotal {

        @Test
        @DisplayName("All counts are zero and all percentages are 0.00 when nothing is recorded")
        void allCountsAndPercentagesAreZero() {
            var collector = new SimpleTimeDistributionCollector(
                    new int[]{10, 50, 100},
                    new String[]{"0-10", "10-50", "50-100"}
            );

            GCPauseDistribution distribution = collector.build();
            List<GCPauseBucket> buckets = distribution.buckets();

            BigDecimal expectedPercentage = new BigDecimal("0.00");

            for (GCPauseBucket bucket : buckets) {
                assertEquals(0, bucket.count(), "Count should be 0 for bucket: " + bucket.range());
                assertEquals(0, bucket.percentage().compareTo(expectedPercentage),
                        "Percentage should be 0.00 for bucket: " + bucket.range());
            }
        }
    }

    @Nested
    @DisplayName("Negative value handling")
    class NegativeValueThrows {

        @Test
        @DisplayName("Recording a negative value throws IllegalArgumentException")
        void negativeValueThrowsException() {
            var collector = new SimpleTimeDistributionCollector(
                    new int[]{10, 50, 100},
                    new String[]{"0-10", "10-50", "50-100"}
            );

            assertThrows(IllegalArgumentException.class, () -> collector.record(-1));
        }
    }

    @Nested
    @DisplayName("Null buckets array handling")
    class NullBucketsThrows {

        @Test
        @DisplayName("Passing null buckets array throws NullPointerException")
        void nullBucketsThrowsNpe() {
            assertThrows(NullPointerException.class,
                    () -> new SimpleTimeDistributionCollector(null, new String[]{"0-10"}));
        }
    }

    @Nested
    @DisplayName("Mismatched array lengths handling")
    class MismatchedLengthsThrows {

        @Test
        @DisplayName("Buckets and labels arrays of different lengths throw IllegalArgumentException")
        void mismatchedLengthsThrowsException() {
            assertThrows(IllegalArgumentException.class,
                    () -> new SimpleTimeDistributionCollector(
                            new int[]{10, 50, 100},
                            new String[]{"0-10", "10-50"}
                    ));
        }
    }
}
