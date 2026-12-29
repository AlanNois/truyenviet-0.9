// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ExtensionImpl } from "@paperback/types";

import { GenericExtension } from "../generic/main";
import { DOMAIN, SECTIONS } from "./models";
import type pbconfig from "./pbconfig";

export class TopTruyenExtension extends GenericExtension implements ExtensionImpl<typeof pbconfig> {
  protected override readonly sections = SECTIONS;
}

export const TopTruyen = new TopTruyenExtension(DOMAIN);
