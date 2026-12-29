// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  BasicRateLimiter,
  CloudflareError,
  CookieStorageInterceptor,
  type Request,
} from "@paperback/types";

import { DOMAIN } from "./models";

export const rateLimiter = new BasicRateLimiter("mimi", {
  numberOfRequests: 3,
  bufferInterval: 1,
  ignoreImages: true,
});

class MiMiInterceptor extends CookieStorageInterceptor {
  override async interceptRequest(request: Request): Promise<Request> {
    return super.interceptRequest({
      ...request,
      headers: {
        ...request.headers,
        referer: `${DOMAIN}/`,
        "user-agent": await Application.getDefaultUserAgent(),
      },
    });
  }
}

export const interceptor = new MiMiInterceptor({ storage: "stateManager" });

export async function makeRequest(request: Request): Promise<string> {
  const [response, buffer] = await Application.scheduleRequest({
    ...request,
    headers: { accept: "application/json", ...request.headers },
  });
  if (
    Object.entries(response.headers).some(
      ([name, value]) => name.toLowerCase() === "cf-mitigated" && value === "challenge",
    )
  ) {
    throw new CloudflareError({
      url: `${DOMAIN}/`,
      method: "GET",
      headers: { "user-agent": await Application.getDefaultUserAgent() },
    });
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Request to ${request.url} failed with status ${response.status}`);
  }
  return Application.arrayBufferToUTF8String(buffer);
}
