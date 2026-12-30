// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter, SearchResultItem, Tag } from "@paperback/types";

export const DOMAIN = "https://goctruyentranhvui41.com";
export const API = `${DOMAIN}/api`;
export const SEARCH_PAGE = `${DOMAIN}/danh-sach`;

export const AUTH =
  "Bearer eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiJqbmkgcHJhdHR2b25kYSIsImNvbWljSWRzIjpbXSwicm9sZUlkIjpudWxsLCJncm91cElkIjpudWxsLCJhZG1pbiI6ZmFsc2UsInJhbmsiOjAsInBlcm1pc3Npb24iOltdLCJpZCI6IjAwMDExNjg0MzkiLCJ0ZWFtIjpmYWxzZSwiaWF0IjoxNzY3ODAzNDc4LCJlbWFpbCI6Im51bGwifQ.eWFypaV4dDZ_R5J9Gf0HqkbLaQDWCVwuja4yJJafl6KmPgaRk9TRHHX-0X94rP6xQtpeZRS25RNjOT0RpIdffg";

export const DISCOVER_PATHS: Record<string, string> = {
  hot: "view",
  new_added: "new",
  new_updated: "recent",
};

export type PageMetadata = { page: number };
export type SearchFilters = { status: Tag[]; categories: Tag[]; orders: Tag[] };
export type SearchMetadata = {
  status?: string[];
  categories?: string[];
  orders?: string[];
  genre?: string; // Saved searches from the single-genre form.
};

export type ApiResponse<T = unknown> = {
  status: true;
  code?: number;
  message?: string;
  result: T;
};

export type ApiTitle = {
  id: string;
  name: string;
  nameEn: string;
  photo?: string | null;
  chapterLatest?: string[] | null;
  categoryCode?: string[] | null;
  category?: string[] | null;
};

export type ApiTitlePage = { data: ApiTitle[]; next: boolean };

export type ApiChapter = {
  numberChapter: string | number;
  name?: string | null;
  viewCount?: number;
  translationTeam?: string | null;
  updateTime?: number;
  stringUpdateTime?: string;
};

export type ApiReader = {
  state: boolean;
  codeState?: string;
  message?: string | null;
  data: string[] | null;
};

export type ParsedTitleList = {
  items: Omit<SearchResultItem, "metadata">[];
  hasNextPage: boolean;
};

export type ParsedChapter = Omit<Chapter, "sourceManga">;
