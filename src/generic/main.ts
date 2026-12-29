// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  DiscoverSectionType,
  URL,
  type AdvancedSearchForm,
  type Chapter,
  type ChapterDetails,
  type DiscoverSection,
  type DiscoverSectionItem,
  type ExtensionImpl,
  type PagedResults,
  type SearchQuery,
  type SearchResultItem,
  type SourceManga,
} from "@paperback/types";

import type { baseConfig } from "./config";
import { SearchForm } from "./forms";
import { DISCOVER_SECTIONS, type PageMetadata, type SearchMetadata } from "./models";
import { GenericInterceptor, rateLimiter } from "./network";
import { GenericParser } from "./parsers";

export class GenericExtension implements ExtensionImpl<typeof baseConfig> {
  protected readonly sections = DISCOVER_SECTIONS;

  constructor(
    protected readonly domain: string,
    protected readonly interceptor = new GenericInterceptor(domain),
    protected readonly limiter = rateLimiter,
    protected readonly parser = new GenericParser(domain),
  ) {}

  async initialise(): Promise<void> {
    this.limiter.registerInterceptor();
    this.interceptor.registerInterceptor();
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return this.sections.map(({ id, title, type }) => ({ id, title, type }));
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata?: PageMetadata,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    const path = this.sections.find((item) => item.id === section.id)?.path;
    if (!path) throw new Error(`Unknown Discover section: ${section.id}`);
    const page = metadata?.page ?? 1;
    const url = new URL(this.domain + path);
    if (page > 1) url.setQueryItem("page", String(page));
    const body = await this.interceptor.makeRequest({ url: url.toString(), method: "GET" });
    const { items, hasNextPage } = this.parser.parseTitleList(body, section.id === "featured");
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
    const body = await this.interceptor.makeRequest({
      url: `${this.domain}/tim-truyen`,
      method: "GET",
    });
    return new SearchForm(query.metadata, this.parser.parseSearchFilters(body));
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata?: PageMetadata,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 1;
    const { genre, status, sort } = query.metadata ?? {};
    const url = new URL(`${this.domain}/tim-truyen`);
    if (genre && genre !== "all") url.addPathComponent(genre);
    if (query.title.trim()) url.setQueryItem("keyword", query.title.trim());
    if (status) url.setQueryItem("status", status);
    if (sort) url.setQueryItem("sort", sort);
    url.setQueryItem("page", String(page));
    const body = await this.interceptor.makeRequest({ url: url.toString(), method: "GET" });
    const { items, hasNextPage } = this.parser.parseTitleList(body);
    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const url = `${this.domain}/truyen-tranh/${mangaId}`;
    const body = await this.interceptor.makeRequest({ url, method: "GET" });
    return { mangaId, mangaInfo: { ...this.parser.parseMangaDetails(body), shareUrl: url } };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const body = await this.interceptor.makeRequest({
      url: `${this.domain}/truyen-tranh/${sourceManga.mangaId}`,
      method: "GET",
    });
    return this.parser.parseChapters(body).map((chapter) => ({ ...chapter, sourceManga }));
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const body = await this.interceptor.makeRequest({
      url: `${this.domain}/truyen-tranh/${chapter.chapterId}`,
      method: "GET",
    });
    return {
      id: chapter.chapterId,
      mangaId: chapter.sourceManga.mangaId,
      pages: this.parser.parseChapterPages(body),
    };
  }
}
