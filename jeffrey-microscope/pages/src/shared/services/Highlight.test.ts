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
import { highlightMatches } from './Highlight';

const SCRIPTED = 'find<img src=x onerror=alert(1)>';

describe('highlightMatches', () => {
  it('marks every match whatever its case', () => {
    expect(highlightMatches('findUser by userId', 'user')).toBe(
      'find<strong class="highlight">User</strong> by <strong class="highlight">user</strong>Id'
    );
  });

  it('escapes markup in the text with and without a query', () => {
    expect(highlightMatches(SCRIPTED, '')).toBe('find&lt;img src=x onerror=alert(1)&gt;');
    expect(highlightMatches(SCRIPTED, 'find')).toBe(
      '<strong class="highlight">find</strong>&lt;img src=x onerror=alert(1)&gt;'
    );
  });

  it('escapes markup inside the match itself', () => {
    expect(highlightMatches(SCRIPTED, '<img')).toBe(
      'find<strong class="highlight">&lt;img</strong> src=x onerror=alert(1)&gt;'
    );
  });

  it('never matches inside an entity', () => {
    expect(highlightMatches('a & b', 'amp')).toBe('a &amp; b');
  });

  it('takes the query literally', () => {
    expect(highlightMatches('count(*)', '(*)')).toBe('count<strong class="highlight">(*)</strong>');
  });
});
