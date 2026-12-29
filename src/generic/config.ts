// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentFormatBadge, ContentSourceBadge } from "@inkdex/extension-badges";
import { ContentRating, SourceIntents, type ExtensionInfo } from "@paperback/types";

export const BASE_VERSION = "2.0.0-alpha.2";

export function customVersion(revision: number): string {
  return `${BASE_VERSION}.${revision}`;
}

export const baseConfig = {
  version: BASE_VERSION,
  icon: "icon.png",
  language: "vi",
  contentRating: ContentRating.MATURE,
  capabilities: [
    SourceIntents.DISCOVER_SECTION_PROVIDING,
    SourceIntents.SEARCH_RESULT_PROVIDING,
    SourceIntents.CHAPTER_PROVIDING,
  ],
  badges: [ContentFormatBadge.Manga, ContentSourceBadge.Aggregator],
  developers: [{ name: "AlanNois", github: "https://github.com/AlanNois" }],
} satisfies Omit<ExtensionInfo, "name" | "description">;
