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

package cafe.jeffrey.microscope.core.manager.recordings;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class UploadedFileNameTest {

    @Test
    void keepsAPlainNameAsItIs() {
        assertEquals("rec-20260912-121559+0000.jfr", UploadedFileName.of("rec-20260912-121559+0000.jfr"));
    }

    @ParameterizedTest
    @CsvSource({
            "../../etc/app.jfr, app.jfr",
            "x/../../app.jfr, app.jfr",
            "..\\..\\Startup\\app.jfr, app.jfr",
            "C:\\recordings\\app.jfr, app.jfr",
            "folder/app.jfr, app.jfr"})
    void takesTheLastElementOfAPath(String sent, String stored) {
        assertEquals(stored, UploadedFileName.of(sent));
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", " ", "folder/", "..\\", "app\n.jfr", "app\0.jfr"})
    void refusesWhatLeavesNoUsableName(String sent) {
        assertThrows(IllegalArgumentException.class, () -> UploadedFileName.of(sent));
    }
}
