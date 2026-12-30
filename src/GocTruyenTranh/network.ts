// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  BasicRateLimiter,
  CloudflareError,
  CookieStorageInterceptor,
  type Cookie,
  type Request,
} from "@paperback/types";

import { API, DOMAIN } from "./models";

export const rateLimiter = new BasicRateLimiter("goctruyentranh", {
  numberOfRequests: 3,
  bufferInterval: 1,
  ignoreImages: true,
});

export async function verificationRequest(): Promise<Request> {
  return {
    url: `${DOMAIN}/trang-chu`,
    method: "GET",
    headers: {
      referer: `${DOMAIN}/`,
      origin: DOMAIN,
      "user-agent": await Application.getDefaultUserAgent(),
    },
  };
}

export function saveVerificationCookies(cookies: Cookie[]): void {
  for (const cookie of cookies) {
    if (`https://${cookie.domain.replace(/^\./, "").toLowerCase()}` === DOMAIN) {
      interceptor.setCookie(cookie);
    }
  }
}

export class GocTruyenTranhInterceptor extends CookieStorageInterceptor {
  override async interceptRequest(request: Request): Promise<Request> {
    const headers: Record<string, string> = { referer: `${DOMAIN}/` };
    for (const [name, value] of Object.entries(request.headers ?? {})) {
      headers[name.toLowerCase()] = value;
    }
    if ((headers.authorization || headers["x-token"]) && !request.url.startsWith(`${API}/`)) {
      throw new Error("Chỉ gửi thông tin xác thực đến API của GocTruyenTranh.");
    }
    headers["user-agent"] = await Application.getDefaultUserAgent();
    return super.interceptRequest({ ...request, headers });
  }

  async getXToken(url: string): Promise<string> {
    if (!url.startsWith(`${DOMAIN}/`)) throw new Error("URL GocTruyenTranh không hợp lệ.");
    await this.makeRequest({
      url,
      method: "GET",
      headers: { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
    });
    // The title page sets X-TOKEN with Path=/api, so it isn't visible at the title URL.
    const token = this.cookiesForUrl(`${API}/`).find(
      (cookie) => cookie.name.toLowerCase() === "x-token",
    )?.value;
    if (!token) throw new Error("GocTruyenTranh không trả về X-TOKEN.");
    return token;
  }

  async makeRequest(request: Request): Promise<string> {
    const [response, buffer] = await Application.scheduleRequest(request);
    if (
      Object.entries(response.headers).some(
        ([name, value]) => name.toLowerCase() === "cf-mitigated" && value === "challenge",
      )
    ) {
      throw new CloudflareError(await verificationRequest());
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Request to ${request.url} failed with status ${response.status}`);
    }
    return Application.arrayBufferToUTF8String(buffer);
  }
}

export const interceptor = new GocTruyenTranhInterceptor({ storage: "stateManager" });
