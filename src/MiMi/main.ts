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
  type Form,
  type PagedResults,
  type Request,
  type SearchQuery,
  type SearchResultItem,
  type SourceManga,
} from "@paperback/types";

import { SearchForm, SettingsForm } from "./forms";
import {
  API,
  DISCOVER_SORT,
  DOMAIN,
  FEATURED_URL,
  type PageMetadata,
  type SearchMetadata,
} from "./models";
import {
  completeVerification,
  interceptor,
  makeRequest,
  rateLimiter,
  verificationRequest,
} from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseFeaturedTitles,
  parseGenres,
  parseMangaDetails,
  parseTitleList,
} from "./parsers";
import type pbconfig from "./pbconfig";

export class MiMiExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    rateLimiter.registerInterceptor();
    interceptor.registerInterceptor();
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    await completeVerification(cookies);
  }

  async getSettingsForm(): Promise<Form> {
    return new SettingsForm(await verificationRequest());
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      { id: "featured", title: "Truyện đề cử", type: DiscoverSectionType.featured },
      { id: "popular", title: "Phổ biến nhất", type: DiscoverSectionType.prominentCarousel },
      { id: "latest", title: "Mới cập nhật", type: DiscoverSectionType.simpleCarousel },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata?: PageMetadata,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    if (section.id === "featured") {
      const body = await makeRequest({ url: FEATURED_URL, method: "GET" });
      return {
        items: parseFeaturedTitles(body).map((item) => ({ ...item, type: "featuredCarouselItem" })),
      };
    }

    const sort = DISCOVER_SORT[section.id];
    if (typeof sort !== "string") throw new Error(`Unknown MiMi section: ${section.id}`);
    const page = metadata?.page ?? 1;
    const url = new URL(`${API}/manga`).setQueryItems({
      sort,
      exclude_genre: "196",
      page: String(page),
      page_size: "25",
    });
    const body = await makeRequest({ url: url.toString(), method: "GET" });
    const { items, hasNextPage } = parseTitleList(body);
    return {
      items: items.map((item) => ({
        ...item,
        type:
          section.type === DiscoverSectionType.prominentCarousel
            ? "prominentCarouselItem"
            : "simpleCarouselItem",
      })),
      metadata: hasNextPage ? { page: page + 1 } : undefined,
    };
  }

  async getAdvancedSearchForm(query: SearchQuery<SearchMetadata>): Promise<AdvancedSearchForm> {
    const body = await makeRequest({ url: `${API}/genres`, method: "GET" });
    return new SearchForm(query.metadata, parseGenres(body));
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata?: PageMetadata,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 1;
    const { genres, excludedGenres } = query.metadata ?? {};
    const path = genres?.length || excludedGenres?.length ? "advanced-search" : "search";
    const url = new URL(`${API}/manga/${path}`);
    const title = query.title.trim();
    if (title) url.setQueryItem("title", title);
    if (genres?.length) url.setQueryItem("genre", genres);
    if (excludedGenres?.length) url.setQueryItem("exclude_genre", excludedGenres);
    url.setQueryItem("page", String(page));
    url.setQueryItem("page_size", "24");
    const body = await makeRequest({ url: url.toString(), method: "GET" });
    const { items, hasNextPage } = parseTitleList(body);
    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const body = await makeRequest({ url: `${API}/manga/${mangaId}`, method: "GET" });
    return {
      mangaId,
      mangaInfo: { ...parseMangaDetails(body), shareUrl: `${DOMAIN}/manga/${mangaId}` },
    };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const body = await makeRequest({
      url: `${API}/manga/${sourceManga.mangaId}/chapters`,
      method: "GET",
    });
    return parseChapters(body).map((chapter) => ({
      ...chapter,
      chapterId: `${sourceManga.mangaId}/${chapter.chapterId}`,
      sourceManga,
    }));
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    // Paperback 0.8 stored mangaId/chapterId, but the endpoint needs only the chapter ID.
    const id = chapter.chapterId.split("/").pop();
    const body = await makeRequest({ url: `${API}/chapters/${id}`, method: "GET" });
    return {
      id: chapter.chapterId,
      mangaId: chapter.sourceManga.mangaId,
      pages: parseChapterPages(body),
    };
  }
}

export const MiMi = new MiMiExtension();
