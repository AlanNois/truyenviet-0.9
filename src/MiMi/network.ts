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

import {
  API,
  DOMAIN,
  FEATURED_URL,
  RETRY_RESULT_TTL_MS,
  VERIFICATION_WINDOW_MS,
  type VerificationBatch,
} from "./models";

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

let pending: VerificationBatch | undefined;
let generation = 0;
let needsVerification = false;
let lastExpiry: number | undefined;

// The banner ends the original call. Hand the retry back when Paperback asks
// for the same GET again, including while that retry is still in flight.
const retries = new Map<string, Promise<string>>();
let retryUntil = 0;

function activeBatch(): VerificationBatch | undefined {
  if (pending && Date.now() - pending.startedAt >= VERIFICATION_WINDOW_MS) pending = undefined;
  return pending;
}

function waitForVerification(): never {
  throw new Error("MiMi đang chờ xác minh Cloudflare. Mở cài đặt MiMi để xác minh.");
}

export async function verificationRequest(): Promise<Request> {
  return {
    url: `${DOMAIN}/`,
    method: "GET",
    headers: { "user-agent": await Application.getDefaultUserAgent() },
  };
}

export function verificationStatus(): string {
  const cookie = interceptor
    .cookiesForUrl(`${API}/manga`)
    .find((item) => item.name === "cf_clearance");
  if (!cookie && lastExpiry !== undefined && lastExpiry <= Date.now()) return "Đã hết hạn";
  if (needsVerification) return "Cần xác minh lại";
  if (cookie?.value) {
    lastExpiry = cookie.expires?.getTime();
    return cookie.expires
      ? `Đã lưu đến ${cookie.expires.toLocaleString("vi-VN")}`
      : "Đã lưu cho phiên này";
  }
  return "Chưa xác minh";
}

export function cancelVerification(): void {
  pending = undefined;
}

export async function completeVerification(cookies: Cookie[]): Promise<void> {
  const batch = activeBatch();
  const siteCookies = cookies.filter(
    (cookie) => `https://${cookie.domain.replace(/^\./, "").toLowerCase()}` === DOMAIN,
  );
  const clearance = siteCookies.find(
    (cookie) =>
      cookie.name === "cf_clearance" &&
      cookie.value &&
      (!cookie.expires || cookie.expires.getTime() > Date.now()) &&
      (!cookie.path || cookie.path === "/" || cookie.path === "/api" || cookie.path === "/api/"),
  );
  if (!clearance) {
    throw new Error("MiMi chưa nhận được xác minh Cloudflare. Hãy hoàn tất xác minh rồi thử lại.");
  }
  pending = undefined;
  for (const cookie of siteCookies) {
    if (cookie.name !== "cf_clearance") interceptor.setCookie(cookie);
  }
  interceptor.setCookie(clearance);
  lastExpiry = clearance.expires?.getTime();
  needsVerification = false;
  generation++;
  retries.clear();
  if (!batch) return;

  retryUntil = Math.min(Date.now() + RETRY_RESULT_TTL_MS, lastExpiry ?? Infinity);
  for (const url of batch.urls) {
    retries.set(url, makeRequest({ url, method: "GET" }, true));
  }
  try {
    await Promise.all(retries.values());
    if (
      batch.urls.has(FEATURED_URL) ||
      Array.from(batch.urls).some((url) => url.startsWith(`${API}/manga?sort=`))
    ) {
      Application.invalidateDiscoverSections();
    }
  } catch (error) {
    retries.clear();
    throw error;
  }
}

export async function makeRequest(request: Request, retry = false): Promise<string> {
  const read = request.method === "GET" && request.url.startsWith(`${API}/`);
  if (!retry && read) {
    if (Date.now() >= retryUntil) retries.clear();
    const result = retries.get(request.url);
    if (result) {
      retries.delete(request.url);
      return result;
    }
    if (activeBatch()?.urls.has(request.url)) waitForVerification();
  }
  const startedWith = generation;
  const [response, buffer] = await Application.scheduleRequest({
    ...request,
    headers: { accept: "application/json", ...request.headers },
  });
  if (
    Object.entries(response.headers).some(
      ([name, value]) => name.toLowerCase() === "cf-mitigated" && value === "challenge",
    )
  ) {
    // A response to a request sent before verification can arrive afterwards.
    if (startedWith !== generation && read && !retry) return makeRequest(request, true);
    if (startedWith === generation) needsVerification = true;
    if (retry)
      throw new Error("MiMi vẫn yêu cầu xác minh Cloudflare. Hãy xác minh lại trong cài đặt MiMi.");
    const batch = activeBatch();
    if (read) {
      pending = batch ?? { startedAt: Date.now(), urls: new Set() };
      pending.urls.add(request.url);
    }
    if (batch) waitForVerification();
    throw new CloudflareError(await verificationRequest());
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`MiMi trả về lỗi HTTP ${response.status}.`);
  }
  if (!retry && startedWith === generation && !activeBatch()) needsVerification = false;
  return Application.arrayBufferToUTF8String(buffer);
}
