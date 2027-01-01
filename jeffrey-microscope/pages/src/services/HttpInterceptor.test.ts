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

import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, registerHttpInterceptors } from './HttpInterceptor';
import { ToastService } from '@shared/services/ToastService';

/** A server that never answers: the request ends when it is aborted, as in a browser. */
const unanswered = (config: InternalAxiosRequestConfig): Promise<never> =>
  new Promise((_, reject) => {
    config.signal?.addEventListener?.('abort', () =>
      reject(new axios.CanceledError(undefined, config, {}))
    );
  });

const unreachable = (config: InternalAxiosRequestConfig): Promise<never> =>
  Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {}));

describe('the response error interceptor', () => {
  beforeAll(() => registerHttpInterceptors());

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows nothing for a request the page aborted', async () => {
    const toast = vi.spyOn(ToastService, 'error').mockImplementation(() => {});
    const controller = new AbortController();
    const request = axios.get('/graph', { signal: controller.signal, adapter: unanswered });
    const outcome = request.catch((error: unknown) => error);

    controller.abort();

    expect(axios.isCancel(await outcome)).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it('still reports a server that cannot be reached', async () => {
    const toast = vi.spyOn(ToastService, 'error').mockImplementation(() => {});

    await expect(axios.get('/graph', { adapter: unreachable })).rejects.toBeInstanceOf(ApiError);

    expect(toast).toHaveBeenCalledWith('Connection Error', expect.any(String));
  });
});
