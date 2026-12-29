// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter, SearchResultItem, Tag } from "@paperback/types";

export const DOMAIN = "https://truyenqqko.com";

export const DISCOVER_PATHS: Record<string, string> = {
  featured: "",
  hot: "truyen-yeu-thich",
  new_updated: "truyen-moi-cap-nhat",
  new_added: "truyen-tranh-moi",
  full: "truyen-hoan-thanh",
};

export type PageMetadata = { page: number };

export type SearchMetadata = {
  genres?: string[];
  excludedGenres?: string[];
  country?: string;
  status?: string;
  minchapter?: string;
  sort?: string;
};

export type SearchFilters = {
  genres: Tag[];
  country: Tag[];
  status: Tag[];
  minchapter: Tag[];
  sort: Tag[];
};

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
