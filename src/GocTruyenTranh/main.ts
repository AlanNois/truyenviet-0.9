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
import type { CheerioAPI } from "cheerio";

import { getSearchSelection, requireAuthorization, SearchForm, SettingsForm } from "./forms";
import {
  API,
  DISCOVER_PATHS,
  DOMAIN,
  SEARCH_PAGE,
  type ApiChapter,
  type ApiReader,
  type ApiResponse,
  type ApiTitlePage,
  type PageMetadata,
  type SearchMetadata,
} from "./models";
import { interceptor, rateLimiter, saveVerificationCookies, verificationRequest } from "./network";
import {
  parseApiResponse,
  parseChapterPages,
  parseChapters,
  parseHTML,
  parseMangaDetails,
  parseMangaId,
  parseSearchFilters,
  parseTitleList,
} from "./parsers";
import type pbconfig from "./pbconfig";

export class GocTruyenTranhExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    rateLimiter.registerInterceptor();
    interceptor.registerInterceptor();
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    saveVerificationCookies(cookies);
  }

  async getSettingsForm(): Promise<Form> {
    return new SettingsForm(await verificationRequest());
  }

  protected async domHTMLRequest(url: string): Promise<CheerioAPI> {
    const body = await interceptor.makeRequest({ url, method: "GET" });
    return parseHTML(body);
  }

  protected async apiRequest<T = unknown>(url: string, xToken?: string): Promise<ApiResponse<T>> {
    const body = await interceptor.makeRequest({
      url,
      method: "GET",
      headers: xToken ? { "x-token": xToken } : undefined,
      cookies: xToken ? { "X-TOKEN": xToken } : undefined,
    });
    return parseApiResponse<T>(body);
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      { id: "hot", title: "Truyện hot nhất", type: DiscoverSectionType.prominentCarousel },
      { id: "new_added", title: "Truyện mới", type: DiscoverSectionType.simpleCarousel },
      {
        id: "new_updated",
        title: "Truyện cập nhật gần đây",
        type: DiscoverSectionType.simpleCarousel,
      },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata?: PageMetadata,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    const path = DISCOVER_PATHS[section.id];
    if (typeof path !== "string") throw new Error(`Unknown GocTruyenTranh section: ${section.id}`);
    const page = metadata?.page ?? 0;
    const response = await this.apiRequest<ApiTitlePage>(`${API}/comic/search/${path}?p=${page}`);
    const { items, hasNextPage } = parseTitleList(response.result);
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
    const $ = await this.domHTMLRequest(SEARCH_PAGE);
    return new SearchForm(query.metadata, parseSearchFilters($));
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata?: PageMetadata,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 0;
    const title = query.title.trim();
    const { status, categories, orders } = getSearchSelection(query.metadata);
    const url = new URL(`${API}/v2/search`).setQueryItems({
      p: String(page),
      ...(title ? { searchValue: title } : {}),
      "status[]": status,
      "categories[]": categories,
      "orders[]": orders,
    });
    const body = await interceptor.makeRequest({
      url: url.toString(),
      method: "GET",
      headers: {
        referer: SEARCH_PAGE,
        accept: "application/json, text/javascript, */*; q=0.01",
        "x-requested-with": "XMLHttpRequest",
      },
    });
    const { result } = parseApiResponse<ApiTitlePage>(body);
    const { items, hasNextPage } = parseTitleList(result);
    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const { slug } = parseMangaId(mangaId);
    const shareUrl = `${DOMAIN}/truyen/${slug}`;
    const $ = await this.domHTMLRequest(shareUrl);
    return { mangaId, mangaInfo: { ...parseMangaDetails($), shareUrl } };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const { slug, id } = parseMangaId(sourceManga.mangaId);
    const xToken = await interceptor.getXToken(`${DOMAIN}/truyen/${slug}`);
    const response = await this.apiRequest<{ chapters: ApiChapter[] }>(
      `${API}/comic/${id}/chapter?offset=0&limit=-1`,
      xToken,
    );
    return parseChapters(response.result).map((chapter) => ({ ...chapter, sourceManga }));
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const mangaId = chapter.sourceManga.mangaId;
    const { slug, id } = parseMangaId(mangaId);
    const number = chapter.chapterId.match(/^chuong-(\d+(?:\.\d+)?)$/)?.[1];
    if (!number) throw new Error("Mã chương không hợp lệ.");
    const titleUrl = `${DOMAIN}/truyen/${slug}`;
    const headers = {
      referer: `${titleUrl}/${chapter.chapterId}`,
      authorization: requireAuthorization(),
      "x-requested-with": "XMLHttpRequest",
      "sec-fetch-site": "same-origin",
      "sec-fetch-mode": "cors",
      "sec-fetch-dest": "empty",
    };
    const formHeaders = {
      ...headers,
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
    };

    // Keep the authenticated 0.8 reader requests sequential, including the title refresh.
    await interceptor.makeRequest({
      url: `${API}/chapter/reportFixed`,
      method: "POST",
      headers: { ...formHeaders, accept: "application/json, text/javascript, */*; q=0.01" },
      body: "localSessionId=",
    });
    await interceptor.makeRequest({ url: `${API}/user/getCountReminder`, method: "GET", headers });
    await interceptor.makeRequest({
      url: `${API}/user/tracking`,
      method: "POST",
      headers: formHeaders,
      body: `width=414&name=false|${slug}&number=${number}&direct=false`,
    });
    const xToken = await interceptor.getXToken(titleUrl);
    const body = await interceptor.makeRequest({
      url: `${API}/chapter/loadAll`,
      method: "POST",
      headers: formHeaders,
      cookies: { "X-TOKEN": xToken },
      body: `comicId=${id}&chapterNumber=${number}&nameEn=${slug}`,
    });
    const { result } = parseApiResponse<ApiReader>(body);
    return { id: chapter.chapterId, mangaId, pages: parseChapterPages(result) };
  }
}

export const GocTruyenTranh = new GocTruyenTranhExtension();
