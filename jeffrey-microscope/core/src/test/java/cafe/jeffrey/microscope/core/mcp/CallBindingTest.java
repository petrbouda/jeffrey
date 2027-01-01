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

package cafe.jeffrey.microscope.core.mcp;

import cafe.jeffrey.microscope.core.utils.Json;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class CallBindingTest {

    private static final String DELETE = "recordings_delete";

    private static String bound(String tool, String arguments) {
        return CallBinding.of(tool, Json.readTree(arguments));
    }

    @Test
    void isTheSameForTheSameCallInAnyFieldOrder() {
        assertEquals(
                bound(DELETE, "{\"a\":1,\"b\":{\"c\":[1,2],\"d\":null}}"),
                bound(DELETE, "{\"b\":{\"d\":null,\"c\":[1,2]},\"a\":1}"));
    }

    @Test
    void differsByArgumentAndByTool() {
        String binding = bound(DELETE, "{\"recordingId\":\"one\"}");

        assertNotEquals(binding, bound(DELETE, "{\"recordingId\":\"two\"}"));
        assertNotEquals(binding, bound("connector_download", "{\"recordingId\":\"one\"}"));
        assertNotEquals(binding, bound(DELETE, "{}"));
    }

    @Test
    void differsByTypeAndByOrderInAnArray() {
        assertNotEquals(bound(DELETE, "{\"a\":1}"), bound(DELETE, "{\"a\":\"1\"}"));
        assertNotEquals(bound(DELETE, "{\"a\":[1,2]}"), bound(DELETE, "{\"a\":[2,1]}"));
    }
}
