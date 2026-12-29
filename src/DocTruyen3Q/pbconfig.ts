// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { SourceIntents, type ExtensionInfo } from "@paperback/types";

import { baseConfig } from "../generic/config";
import { DOMAIN } from "./models";

export default {
  ...baseConfig,
  name: "DocTruyen3Q",
  description: `Extension that pulls content from ${DOMAIN.replace("https://", "")}.`,
  capabilities: [...baseConfig.capabilities, SourceIntents.CLOUDFLARE_BYPASS_PROVIDING],
} satisfies ExtensionInfo;
