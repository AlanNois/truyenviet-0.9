// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type MangaInfo, type Tag } from "@paperback/types";
import { load, type CheerioAPI } from "cheerio";

import {
  DOMAIN,
  type ApiChapter,
  type ApiReader,
  type ApiResponse,
  type ApiTitlePage,
  type ParsedChapter,
  type ParsedTitleList,
  type SearchFilters,
} from "./models";

export function parseHTML(body: string): CheerioAPI {
  return load(body);
}

export function parseApiResponse<T = unknown>(body: string): ApiResponse<T> {
  let response: unknown;
  try {
    response = JSON.parse(body);
  } catch (cause) {
    throw new Error("GocTruyenTranh trả về dữ liệu không đúng định dạng JSON.", { cause });
  }
  if (!response || typeof response !== "object" || !("status" in response)) {
    throw new Error("Phản hồi API của GocTruyenTranh không hợp lệ.");
  }
  if (response.status !== true) {
    const message =
      "message" in response && typeof response.message === "string" && response.message.trim();
    throw new Error(message || "GocTruyenTranh không thể xử lý yêu cầu.");
  }
  if (!("result" in response) || response.result == null) {
    throw new Error("Phản hồi API của GocTruyenTranh thiếu dữ liệu.");
  }
  return response as ApiResponse<T>;
}

function parseImageUrl(value: string | null | undefined): string {
  const url = value?.trim().replaceAll(" ", "%20");
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;
  if (/^[a-z][a-z\d+.-]*:/i.test(url)) return "";
  return `${DOMAIN}/${url.replace(/^\//, "")}`;
}

export function parseMangaId(mangaId: string) {
  const [, slug, id] = /^([^/?#:\s]+)::(\d+)$/.exec(mangaId) ?? [];
  if (!slug || !id || slug === "." || slug === "..") throw new Error("Mã truyện không hợp lệ.");
  return { slug: encodeURIComponent(slug), id };
}

export function parseTitleList(result: ApiTitlePage): ParsedTitleList {
  const { data: titles, next: hasNextPage } = result;
  if (
    !Array.isArray(titles) ||
    typeof hasNextPage !== "boolean" ||
    (!titles.length && hasNextPage)
  ) {
    throw new Error("Danh sách truyện của GocTruyenTranh không hợp lệ.");
  }

  const items: ParsedTitleList["items"] = [];
  const seen = new Set<string>();
  for (const entry of titles) {
    const slug = entry.nameEn?.trim();
    const id = entry.id?.trim();
    const title = entry.name?.trim();
    if (!slug || !id || !title) throw new Error("Thiếu đường dẫn, mã hoặc tên truyện.");

    // Paperback 0.8 kept both the public slug and the zero-padded API ID.
    const mangaId = `${slug}::${id}`;
    if (seen.has(mangaId)) continue;
    seen.add(mangaId);
    const latest = entry.chapterLatest?.[0];
    items.push({
      mangaId,
      title,
      imageUrl: parseImageUrl(entry.photo),
      subtitle: latest ? `Chương ${latest}` : undefined,
      contentRating:
        entry.categoryCode?.includes("ADU") || entry.category?.includes("Người Lớn")
          ? ContentRating.ADULT
          : ContentRating.MATURE,
    });
  }
  return { items, hasNextPage };
}

function parseTag(id: string | undefined, title: string): Tag {
  if (!id || !title) throw new Error("Thiếu mã hoặc tên thẻ.");
  return { id, title };
}

export function parseSearchFilters($: CheerioAPI): SearchFilters {
  function options(selector: string): Tag[] {
    const items = $(selector)
      .find(".cbox")
      .toArray()
      .map((element) => {
        const box = $(element);
        return parseTag(box.attr("data-code")?.trim(), box.parent().text().trim());
      });
    if (!items.length) throw new Error(`Không tìm thấy bộ lọc ${selector} trên trang tìm kiếm.`);
    return items;
  }

  return {
    status: options(".block-status"),
    categories: options(".block-category"),
    orders: options(".block-order"),
  };
}

export function parseMangaDetails($: CheerioAPI): MangaInfo {
  const primaryTitle = $(".v-card-title").first().text().trim();
  if (!primaryTitle) throw new Error("Không tìm thấy tên truyện trên trang chi tiết.");

  const tags = $(".group-content a")
    .toArray()
    .map((link) => {
      const id = $(link)
        .attr("href")
        ?.match(/[?&]category=([^&#]+)/)?.[1];
      return parseTag(id, $(link).text().trim());
    });
  const secondaryTitles = $(".information-section .other-name")
    .text()
    .split(";")
    .map((name) => name.trim())
    .filter((name) => name && name !== primaryTitle && name !== "Updating" && name !== "N/A");
  const info = $(".information-section > div");
  const author = info.filter(':contains("Tác giả:")').find("span").text().trim();
  const status = info.filter(':contains("Trạng thái:")').find("span").text().trim();
  const rating = Number.parseFloat($(".pr-3 > b").first().text());
  return {
    primaryTitle,
    secondaryTitles,
    thumbnailUrl: parseImageUrl($(".v-image > img").first().attr("src")),
    synopsis: $(".v-card-text").first().text().trim(),
    contentRating: tags.some((tag) => tag.id === "ADU")
      ? ContentRating.ADULT
      : ContentRating.MATURE,
    author: author && author !== "Updating" && author !== "N/A" ? author : undefined,
    status: status || undefined,
    rating: Number.isFinite(rating) ? rating / 5 : undefined,
    tagGroups: [{ id: "genres", title: "Thể loại", tags }],
  };
}

export function parseChapters(result: { chapters: ApiChapter[] }): ParsedChapter[] {
  if (!Array.isArray(result.chapters) || !result.chapters.length) {
    throw new Error("Không tìm thấy danh sách chương.");
  }
  return result.chapters.map((chapter) => {
    const number = String(chapter.numberChapter ?? "")
      .trim()
      .replace(",", ".");
    const chapNum = Number(number);
    if (!number || !Number.isFinite(chapNum)) throw new Error("Số chương không hợp lệ.");
    const title = chapter.name?.trim();
    let publishDate: Date | undefined;
    if (chapter.updateTime) {
      publishDate = new Date(chapter.updateTime);
    } else {
      const date = chapter.stringUpdateTime?.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
      if (date)
        publishDate = new Date(Date.UTC(Number(date[3]), Number(date[2]) - 1, Number(date[1]), -7));
    }
    return {
      chapterId: `chuong-${chapNum}`,
      chapNum,
      title: title && title !== "N/A" ? title : undefined,
      volume: 0,
      langCode: "vi",
      publishDate,
      version: chapter.translationTeam?.trim() || undefined,
      additionalInfo:
        chapter.viewCount != null ? { "Lượt xem": String(chapter.viewCount) } : undefined,
    };
  });
}

export function parseChapterPages(result: ApiReader): string[] {
  if (!result.state || !Array.isArray(result.data) || !result.data.length) {
    throw new Error(result.message?.trim() || "GocTruyenTranh không trả về ảnh cho chương này.");
  }
  return result.data.map((page, index) => {
    const url = parseImageUrl(page);
    if (!url) throw new Error(`Thiếu ảnh ở trang ${index + 1}.`);
    return url;
  });
}
