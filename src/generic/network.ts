// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  BasicRateLimiter,
  CloudflareError,
  CookieStorageInterceptor,
  type Request,
} from "@paperback/types";

export const rateLimiter = new BasicRateLimiter("main", {
  numberOfRequests: 3,
  bufferInterval: 1,
  ignoreImages: true,
});

export class GenericInterceptor extends CookieStorageInterceptor {
  constructor(
    private readonly domain: string,
    private readonly cloudflare = false,
  ) {
    super({ storage: cloudflare ? "stateManager" : "memory" });
  }

  override async interceptRequest(request: Request): Promise<Request> {
    return super.interceptRequest({
      ...request,
      headers: {
        ...request.headers,
        referer: `${this.domain}/`,
        "user-agent": await Application.getDefaultUserAgent(),
      },
    });
  }

  async makeRequest(request: Request): Promise<string> {
    const [response, buffer] = await Application.scheduleRequest(request);
    if (this.cloudflare && response.headers["cf-mitigated"] === "challenge") {
      throw new CloudflareError({
        url: `${this.domain}/`,
        method: "GET",
        headers: { "user-agent": await Application.getDefaultUserAgent() },
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Request to ${request.url} failed with status ${response.status}`);
    }
    return Application.arrayBufferToUTF8String(buffer);
  }
}
