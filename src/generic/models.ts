// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  DiscoverSectionType,
  type Chapter,
  type DiscoverSection,
  type SearchResultItem,
  type Tag,
} from "@paperback/types";

export const DISCOVER_SECTIONS: (DiscoverSection & { path: string })[] = [
  { id: "featured", title: "Truyện đề cử", type: DiscoverSectionType.featured, path: "/" },
  {
    id: "viewest",
    title: "Truyện xem nhiều nhất",
    type: DiscoverSectionType.prominentCarousel,
    path: "/tim-truyen?sort=2",
  },
  { id: "hot", title: "Truyện hot nhất", type: DiscoverSectionType.simpleCarousel, path: "/hot" },
  {
    id: "new_updated",
    title: "Truyện mới cập nhật",
    type: DiscoverSectionType.simpleCarousel,
    path: "/",
  },
  {
    id: "full",
    title: "Truyện đã hoàn thành",
    type: DiscoverSectionType.simpleCarousel,
    path: "/tim-truyen?status=1&sort=2",
  },
];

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
