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

import { describe, expect, it } from 'vitest';
import { escapeKeepingParagraphs } from './HtmlEscape';

describe('escapeKeepingParagraphs', () => {
  it('keeps the paragraphs a rule writes', () => {
    expect(escapeKeepingParagraphs('First.<p>Second.')).toBe('First.<p>Second.');
  });

  it('escapes everything else, a known tag with an attribute included', () => {
    expect(escapeKeepingParagraphs('<script>x</script><p onclick="x">')).toBe(
      '&lt;script&gt;x&lt;/script&gt;&lt;p onclick="x"&gt;'
    );
  });
});
