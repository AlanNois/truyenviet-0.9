// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter, SearchResultItem, Tag } from "@paperback/types";

export const DOMAIN = "https://doctruyen3qhub.co";

export const DISCOVER_PATHS: Record<string, string> = {
  featured: "/",
  viewest: "/tim-truyen?sort=2",
  hot: "/hot",
  new_updated: "/",
  full: "/tim-truyen?status=1&sort=2",
};

export type PageMetadata = { page: number };
export type SearchMetadata = { genre?: string; status?: string; sort?: string };
export type SearchFilters = Record<keyof SearchMetadata, Tag[]>;

export type ParsedTitleList = {
  items: Omit<SearchResultItem, "metadata">[];
  hasNextPage: boolean;
};

export type ParsedChapter = Omit<Chapter, "sourceManga">;

export const TIME_UNITS: Record<string, number> = {
  giây: 1000,
  phút: 60_000,
  giờ: 3_600_000,
  ngày: 86_400_000,
  tuần: 604_800_000,
  tháng: 2_592_000_000,
  năm: 31_536_000_000,
};
