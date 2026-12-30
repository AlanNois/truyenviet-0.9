// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentFormatBadge, ContentSourceBadge } from "@inkdex/extension-badges";
import { ContentRating, SourceIntents, type ExtensionInfo } from "@paperback/types";

export default {
  name: "MiMi",
  description: "Extension that pulls content from mimihentai.moe.",
  version: "2.0.0-alpha.4",
  icon: "icon.png",
  language: "vi",
  contentRating: ContentRating.ADULT,
  capabilities: [
    SourceIntents.DISCOVER_SECTION_PROVIDING,
    SourceIntents.SEARCH_RESULT_PROVIDING,
    SourceIntents.CHAPTER_PROVIDING,
    SourceIntents.SETTINGS_FORM_PROVIDING,
    SourceIntents.CLOUDFLARE_BYPASS_PROVIDING,
  ],
  badges: [ContentFormatBadge.Manga, ContentSourceBadge.Aggregator, ContentSourceBadge.Scanlator],
  developers: [{ name: "AlanNois", github: "https://github.com/AlanNois" }],
} satisfies ExtensionInfo;
