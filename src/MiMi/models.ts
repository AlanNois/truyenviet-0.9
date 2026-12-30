// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter, SearchResultItem } from "@paperback/types";

export const DOMAIN = "https://mimihentai.moe";
export const API = `${DOMAIN}/api`;
export const FEATURED_URL = `${API}/manga/top`;

// Paperback has no cancellation callback for the native challenge banner.
export const VERIFICATION_WINDOW_MS = 60_000;
export const RETRY_RESULT_TTL_MS = 15_000;

export type VerificationBatch = {
  startedAt: number;
  urls: Set<string>;
};

export const DISCOVER_SORT: Record<string, string> = {
  popular: "views",
  latest: "updated_at",
};

export type PageMetadata = { page: number };
export type SearchMetadata = { genres?: string[]; excludedGenres?: string[] };

export type ApiGenre = { id: number; name: string };
export type ApiPerson = { id?: number | null; name: string };

export type ApiManga = {
  id: number;
  title: string;
  cover_url?: string | null;
  description?: string | null;
  chapter_count?: number | null;
  alt_names?: string[];
  authors?: ApiPerson[];
  genres?: ApiGenre[];
  parodies?: ApiPerson[];
  characters?: ApiPerson[];
};

export type ApiTitleList = { items: ApiManga[] };
export type ApiPagedTitleList = ApiTitleList & { has_next: boolean };

export type ApiChapter = {
  id: number;
  order: number;
  title?: string | null;
  created_at?: string | null;
};

export type ApiChapterDetails = { pages: { image_url: string }[] };
export type ParsedChapter = Omit<Chapter, "sourceManga">;

export type ParsedTitleList = {
  items: Omit<SearchResultItem, "metadata">[];
  hasNextPage: boolean;
};
