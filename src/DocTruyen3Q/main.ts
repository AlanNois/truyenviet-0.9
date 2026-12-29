// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  DiscoverSectionType,
  URL,
  type AdvancedSearchForm,
  type Chapter,
  type ChapterDetails,
  type Cookie,
  type DiscoverSection,
  type DiscoverSectionItem,
  type ExtensionImpl,
  type PagedResults,
  type Request,
  type SearchQuery,
  type SearchResultItem,
  type SourceManga,
} from "@paperback/types";

import { SearchForm } from "./forms";
import { DISCOVER_PATHS, DOMAIN, type PageMetadata, type SearchMetadata } from "./models";
import { interceptor, makeRequest, rateLimiter } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseMangaDetails,
  parseSearchFilters,
  parseTitleList,
} from "./parsers";
import type pbconfig from "./pbconfig";

export class DocTruyen3QExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    rateLimiter.registerInterceptor();
    interceptor.registerInterceptor();
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    for (const cookie of cookies) interceptor.setCookie(cookie);
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      { id: "featured", title: "Truyện đề cử", type: DiscoverSectionType.featured },
      {
        id: "viewest",
        title: "Truyện xem nhiều nhất",
        type: DiscoverSectionType.prominentCarousel,
      },
      { id: "hot", title: "Truyện hot nhất", type: DiscoverSectionType.simpleCarousel },
      { id: "new_updated", title: "Truyện mới cập nhật", type: DiscoverSectionType.simpleCarousel },
      { id: "full", title: "Truyện đã hoàn thành", type: DiscoverSectionType.simpleCarousel },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata?: PageMetadata,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    const path = DISCOVER_PATHS[section.id];
    if (typeof path !== "string") throw new Error(`Unknown DocTruyen3Q section: ${section.id}`);
    const page = metadata?.page ?? 1;
    const url = new URL(DOMAIN + path);
    if (page > 1) url.setQueryItem("page", String(page));
    const body = await makeRequest({ url: url.toString(), method: "GET" });
    const { items, hasNextPage } = parseTitleList(body, section.id === "featured");
    return {
      items: items.map((item) => {
        switch (section.type) {
          case DiscoverSectionType.featured:
            return { ...item, type: "featuredCarouselItem", supertitle: item.subtitle };
          case DiscoverSectionType.prominentCarousel:
            return { ...item, type: "prominentCarouselItem" };
          default:
            return { ...item, type: "simpleCarouselItem" };
        }
      }),
      metadata: hasNextPage ? { page: page + 1 } : undefined,
    };
  }

  async getAdvancedSearchForm(query: SearchQuery<SearchMetadata>): Promise<AdvancedSearchForm> {
    const body = await makeRequest({ url: `${DOMAIN}/tim-truyen`, method: "GET" });
    return new SearchForm(query.metadata, parseSearchFilters(body));
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata?: PageMetadata,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 1;
    const { genre, status, sort } = query.metadata ?? {};
    const url = new URL(`${DOMAIN}/tim-truyen`);
    if (genre && genre !== "all") url.addPathComponent(genre);
    if (query.title.trim()) url.setQueryItem("keyword", query.title.trim());
    if (status) url.setQueryItem("status", status);
    if (sort) url.setQueryItem("sort", sort);
    url.setQueryItem("page", String(page));
    const body = await makeRequest({ url: url.toString(), method: "GET" });
    const { items, hasNextPage } = parseTitleList(body);
    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const url = `${DOMAIN}/truyen-tranh/${mangaId}`;
    const body = await makeRequest({ url, method: "GET" });
    return { mangaId, mangaInfo: { ...parseMangaDetails(body), shareUrl: url } };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const body = await makeRequest({
      url: `${DOMAIN}/truyen-tranh/${sourceManga.mangaId}`,
      method: "GET",
    });
    return parseChapters(body).map((chapter) => ({ ...chapter, sourceManga }));
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const body = await makeRequest({
      url: `${DOMAIN}/truyen-tranh/${chapter.chapterId}`,
      method: "GET",
    });
    return {
      id: chapter.chapterId,
      mangaId: chapter.sourceManga.mangaId,
      pages: parseChapterPages(body),
    };
  }
}

export const DocTruyen3Q = new DocTruyen3QExtension();
