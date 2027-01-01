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

/**
 * The name an uploaded file is stored under, out of the one its client sent. That one is any text at
 * all, and it becomes part of a path: only its last element is taken, whichever system's separator
 * the client wrote, so it can name nothing outside the store.
 */
final class UploadedFileName {

    private static final char SLASH = '/';
    private static final char BACKSLASH = '\\';

    private UploadedFileName() {
    }

    /**
     * @throws IllegalArgumentException when no name is left, or it holds a control character
     */
    static String of(String clientName) {
        if (clientName == null) {
            throw new IllegalArgumentException("An uploaded file needs a name");
        }
        int lastSeparator = Math.max(clientName.lastIndexOf(SLASH), clientName.lastIndexOf(BACKSLASH));
        String name = clientName.substring(lastSeparator + 1).strip();
        if (name.isEmpty()) {
            throw new IllegalArgumentException("An uploaded file needs a name");
        }
        if (name.chars().anyMatch(Character::isISOControl)) {
            throw new IllegalArgumentException("An uploaded file's name holds a control character");
        }
        return name;
    }
}
