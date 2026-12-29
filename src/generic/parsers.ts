// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type MangaInfo, type Tag } from "@paperback/types";
import * as cheerio from "cheerio";

import { TIME_UNITS, type ParsedChapter, type ParsedTitleList, type SearchFilters } from "./models";

function parseId(href: string | undefined): string {
  // Paperback 0.8 stored the entire path, including the slug and numeric ID.
  const id = href?.match(/\/truyen-tranh\/([^?#]+)/)?.[1];
  if (!id) throw new Error("Missing ID in title or chapter link");
  return id;
}

function parseContentRating(genres: string[]): ContentRating {
  return genres.some((genre) => /^(?:18\+|Adult|Smut)$/i.test(genre))
    ? ContentRating.ADULT
    : ContentRating.MATURE;
}

function parseGenre(href: string | undefined, title: string): Tag {
  const match = href?.match(/\/tim-truyen(?:\/([^/?#]+))?\/?(?:[?#]|$)/);
  if (!match || !title) throw new Error("Missing genre ID or name");
  return { id: match[1] ?? "all", title };
}

export class GenericParser {
  constructor(protected readonly domain: string) {}

  protected parseImageUrl(attributes: Record<string, string> | undefined): string {
    for (const key of ["data-original", "data-src", "data-cfsrc", "src"]) {
      const url = attributes?.[key]?.trim();
      if (!url || /\/(?:image|chapter)_default\.png(?:[?#]|$)/i.test(url)) continue;
      if (url.startsWith("//")) return `https:${url}`;
      if (url.startsWith("/")) return this.domain + url;
      if (/^https?:\/\//i.test(url)) return url;
    }
    return "";
  }

  // The homepage contains both the featured carousel and a paginated list of updates.
  parseTitleList(body: string, featured = false): ParsedTitleList {
    const $ = cheerio.load(body);
    const cards = $(featured ? ".owl-carousel .slide-item" : ".main-left .item-manga > .item");
    if (!cards.length) {
      if (!featured && $(".main-left.search-cm-detail > .row:empty").length) {
        return { items: [], hasNextPage: false };
      }
      throw new Error("No title list found");
    }

    const items = cards.toArray().map((card) => {
      const link = $("h3 > a", card).first();
      const mangaId = parseId(link.attr("href"));
      const title = link.text().trim();
      if (!title) throw new Error(`Missing title for ${mangaId}`);
      const chapter = $(".detail-slide > a, .caption li > a", card).first().text().trim();
      const updated = featured ? $(".detail-slide .slide-time", card).text().trim() : "";
      const genres = $(card)
        .siblings(".pop-up")
        .find(".synopsis p")
        .first()
        .text()
        .replace(/^Thể loại:\s*/i, "")
        .trim();
      return {
        mangaId,
        title,
        imageUrl: this.parseImageUrl($("a > img", card).first().attr()),
        subtitle: [chapter, updated].filter(Boolean).join(" · ") || undefined,
        contentRating: genres ? parseContentRating(genres.split(/\s*,\s*/)) : undefined,
      };
    });
    return { items, hasNextPage: !featured && $('.pagination a[rel="next"]').length > 0 };
  }

  parseSearchFilters(body: string): SearchFilters {
    const $ = cheerio.load(body);
    const genre = $(".categories-detail li > a")
      .toArray()
      .map((link) => parseGenre($(link).attr("href"), $(link).text().trim()));
    if (!genre.length) throw new Error("No genres on the search page");

    function options(selector: string, pattern: RegExp): Tag[] {
      const items = $(selector)
        .toArray()
        .map((link) => {
          const id = $(link).attr("href")?.match(pattern)?.[1];
          const title = $(link).text().trim();
          if (!id || !title) throw new Error("Missing filter value or name");
          return { id, title };
        });
      if (!items.length) throw new Error(`Missing filter ${selector}`);
      return items;
    }

    return {
      genre,
      status: options("#status-comic a", /[?&]status=(\d+)/),
      sort: options(".list-select > a", /[?&]sort=(\d+)/),
    };
  }

  parseMangaDetails(body: string): MangaInfo {
    const $ = cheerio.load(body);
    const primaryTitle = $("h1.title-manga").first().text().trim();
    if (!primaryTitle) throw new Error("No title on the details page");
    const info = $(".info-detail-comic");
    const tags = info
      .find(".category .detail-info a")
      .toArray()
      .map((link) => parseGenre($(link).attr("href"), $(link).text().trim()));
    const author = info.find(".author .detail-info").text().trim();
    const secondaryTitles = info
      .find(".name-other .detail-info")
      .text()
      .split(";")
      .map((title) => title.trim())
      .filter((title) => title && title !== "Đang cập nhật" && title !== primaryTitle);
    const rating = Number($(".star").attr("data-rating"));
    return {
      primaryTitle,
      secondaryTitles,
      thumbnailUrl: this.parseImageUrl($(".image-info img.image-comic").attr()),
      synopsis: $(".summary-content > p")
        .toArray()
        .map((paragraph) => $(paragraph).text().trim())
        .filter(Boolean)
        .join("\n\n"),
      contentRating: parseContentRating(tags.map((tag) => tag.title)),
      author: author && author !== "Đang cập nhật" ? author : undefined,
      status: info.find(".status .detail-info").text().trim() || undefined,
      rating: Number.isFinite(rating) ? rating / 5 : undefined,
      tagGroups: [{ id: "genre", title: "Thể loại", tags }],
    };
  }

  parseChapters(body: string): ParsedChapter[] {
    const $ = cheerio.load(body);
    // The site injects a hidden promotional chapter ahead of the actual list.
    const chapters = $("#list-chapter-dt nav ul > li.row:not([style])")
      .toArray()
      .map((row) => {
        const link = $(".chapters > a", row).first();
        const chapterId = parseId(link.attr("href"));
        const title = link.text().trim();
        const number =
          link.attr("data-chapter")?.trim() ||
          title.match(/(?:chap(?:ter)?|chương)\s*(\d+(?:[.,]\d+)?)/i)?.[1];
        const chapNum = Number(number?.replace(",", "."));
        if (!Number.isFinite(chapNum)) throw new Error(`Missing chapter number for ${chapterId}`);

        const cells = $(row).children("div");
        const views = cells.eq(2).text().trim();
        const time = cells.eq(1).text().trim().toLowerCase();
        const relative = time.match(/^(\d+)\s*(giây|phút|giờ|ngày|tuần|tháng|năm)/);
        const absolute = time.match(
          /^(?:(\d{1,2}):(\d{2})\s+)?(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2}|\d{4}))?$/,
        );
        let publishDate: Date | undefined;
        if (relative) {
          const unit = TIME_UNITS[relative[2] ?? ""];
          if (unit) publishDate = new Date(Date.now() - Number(relative[1]) * unit);
        } else if (absolute) {
          const [, hour, minute, day, month, year] = absolute;
          const vietnamYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
          publishDate = new Date(
            Date.UTC(
              year?.length === 2 ? 2000 + Number(year) : Number(year ?? vietnamYear),
              Number(month) - 1,
              Number(day),
              Number(hour ?? 0) - 7,
              Number(minute ?? 0),
            ),
          );
          if (!year && publishDate.getTime() > Date.now())
            publishDate.setUTCFullYear(vietnamYear - 1);
        }
        return {
          chapterId,
          title,
          chapNum,
          volume: 0,
          langCode: "vi",
          publishDate,
          additionalInfo: views ? { "Lượt xem": views } : undefined,
        };
      });
    if (!chapters.length) throw new Error("No chapters on the details page");
    return chapters;
  }

  parseChapterPages(body: string): string[] {
    const $ = cheerio.load(body);
    const pages = $('.list-image-detail .page-chapter[id^="page_"]')
      .toArray()
      .map((page, index) => {
        const url = this.parseImageUrl($("img", page).attr());
        if (!url) throw new Error(`Missing image for page ${index + 1}`);
        return url;
      });
    if (!pages.length) throw new Error("No pages in this chapter");
    return pages;
  }
}
