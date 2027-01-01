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

import tools.jackson.databind.JsonNode;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;

/**
 * Ties the user's answers to the call they were asked about. A question's {@code requestState} is
 * the binding of the call that asked it, sealed by the SDK; the retry's own binding must equal it.
 * Without that, a confirmation given for one recording would confirm the deletion of any other.
 */
final class CallBinding {

    private static final String DIGEST = "SHA-256";

    private CallBinding() {
    }

    /** The tool and its arguments, whatever order the client wrote an object's fields in. */
    static String of(String toolName, JsonNode arguments) {
        StringBuilder call = new StringBuilder(toolName).append('\n');
        appendCanonical(call, arguments);
        try {
            byte[] digest = MessageDigest.getInstance(DIGEST).digest(call.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Every JVM has " + DIGEST, e);
        }
    }

    private static void appendCanonical(StringBuilder target, JsonNode node) {
        if (node.isObject()) {
            Map<String, JsonNode> fields = new TreeMap<>();
            node.properties().forEach(field -> fields.put(field.getKey(), field.getValue()));
            target.append('{');
            fields.forEach((name, value) -> {
                target.append(name.length()).append(':').append(name).append('=');
                appendCanonical(target, value);
                target.append(',');
            });
            target.append('}');
            return;
        }
        if (node.isArray()) {
            target.append('[');
            node.forEach(element -> {
                appendCanonical(target, element);
                target.append(',');
            });
            target.append(']');
            return;
        }
        target.append(node);
    }
}
