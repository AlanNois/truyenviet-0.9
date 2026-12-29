// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Cookie, ExtensionImpl, Request } from "@paperback/types";

import { GenericExtension } from "../generic/main";
import { GenericInterceptor } from "../generic/network";
import { DOMAIN } from "./models";
import type pbconfig from "./pbconfig";

export class DocTruyen3QExtension
  extends GenericExtension
  implements ExtensionImpl<typeof pbconfig>
{
  constructor() {
    super(DOMAIN, new GenericInterceptor(DOMAIN, true));
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    for (const cookie of cookies) this.interceptor.setCookie(cookie);
  }
}

export const DocTruyen3Q = new DocTruyen3QExtension();
