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

import { escapeHtml } from '@shared/services/HtmlEscape';

/**
 * The text as HTML with every match of the query marked, whatever its case. The text comes out of a
 * recording, so the matches are found in it as it is and every piece is escaped on its own: escaping
 * first would let a query such as "amp" match inside an entity.
 */
export function highlightMatches(text: string, query: string): string {
  if (!query) {
    return escapeHtml(text);
  }
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Split on a captured group: the pieces alternate between what is around a match and the match
  return text
    .split(new RegExp(`(${literal})`, 'gi'))
    .map((piece, index) => {
      const escaped = escapeHtml(piece);
      return index % 2 === 1 ? `<strong class="highlight">${escaped}</strong>` : escaped;
    })
    .join('');
}
