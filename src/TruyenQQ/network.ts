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

export const rateLimiter = new BasicRateLimiter("truyenqq", {
  numberOfRequests: 2,
  bufferInterval: 1,
  ignoreImages: true,
});

class TruyenQQInterceptor extends CookieStorageInterceptor {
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

export const interceptor = new TruyenQQInterceptor({ storage: "stateManager" });

export async function makeRequest(request: Request): Promise<string> {
  // A first visit to title search without the site's visitor cookie returns an empty body.
  if (
    request.url.startsWith(`${DOMAIN}/tim-kiem/`) &&
    !interceptor.cookiesForUrl(request.url).some((cookie) => cookie.name === "visit-read")
  ) {
    await makeRequest({ url: `${DOMAIN}/`, method: "GET" });
  }

  const [response, buffer] = await Application.scheduleRequest(request);
  if (response.headers["cf-mitigated"] === "challenge") {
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
