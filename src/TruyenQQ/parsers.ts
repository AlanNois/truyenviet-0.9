// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type MangaInfo, type Tag } from "@paperback/types";
import * as cheerio from "cheerio";

import {
  DOMAIN,
  TIME_UNITS,
  type ParsedChapter,
  type ParsedTitleList,
  type SearchFilters,
} from "./models";

function parseId(href: string | undefined): string {
  const id = href?.match(/\/truyen-tranh\/([^/?#]+)\/?(?:[?#]|$)/)?.[1];
  if (!id) throw new Error("Missing TruyenQQ ID in title or chapter link");
  return id;
}

function parseImageUrl(attributes: Record<string, string> | undefined): string {
  for (const attribute of ["data-original", "data-src", "src", "data-cdn"]) {
    const value = attributes?.[attribute]?.trim();
    if (
      !value ||
      /\/(?:loading|lazyload|placeholder|blank|default)\.(?:gif|png|jpe?g|webp)(?:\?|$)/i.test(
        value,
      )
    )
      continue;
    if (value.startsWith("//")) return `https:${value}`;
    if (value.startsWith("/")) return `${DOMAIN}${value}`;
    if (/^https?:\/\//i.test(value)) return value;
  }
  return "";
}

export function parseTitleList(body: string): ParsedTitleList {
  const $ = cheerio.load(body);
  const featured = $("#div_suggest").length > 0;
  const cards = $(featured ? "#div_suggest .list_grid > li" : ".list_grid > li");
  if (!cards.length) {
    if (/không tìm thấy kết quả/i.test($(".warning-list").text())) {
      return { items: [], hasNextPage: false };
    }
    throw new Error("No TruyenQQ title list found");
  }
  const items = cards.toArray().map((card) => {
    const link = $(".book_name h3 a", card).first();
    const mangaId = parseId(link.attr("href"));
    const title = link.text().trim();
    if (!title) throw new Error(`Missing title for ${mangaId}`);
    return {
      mangaId,
      title,
      imageUrl: parseImageUrl($(".book_avatar img", card).attr()),
      subtitle: $(".last_chapter a", card).first().text().trim() || undefined,
    };
  });

  const current = Number($(".page_redirect .active").first().text().trim());
  const hasNextPage =
    !featured &&
    current > 0 &&
    $(".page_redirect a[href]")
      .toArray()
      .some((link) => {
        const page = $(link)
          .attr("href")
          ?.match(/\/trang-(\d+)/)?.[1];
        return Number(page) > current;
      });
  return { items, hasNextPage };
}

export function parseSearchFilters(body: string): SearchFilters {
  const $ = cheerio.load(body);
  const genres = $(".genre-item")
    .toArray()
    .map((element) => {
      const id = $("span[data-id]", element).attr("data-id");
      const title = $(element).text().trim();
      if (!id || !title) throw new Error("Missing TruyenQQ genre ID or name");
      return { id, title };
    });
  if (!genres.length) throw new Error("No genres on the advanced search page");

  function options(key: string): Tag[] {
    const select = $(`select#${key}`);
    const choices = select
      .find("option")
      .toArray()
      .map((element) => {
        const id = $(element).attr("value");
        const title = $(element).text().trim();
        if (!id || !title) throw new Error(`Missing option in TruyenQQ filter ${key}`);
        return { id, title };
      });
    if (!choices.length) throw new Error(`Missing TruyenQQ filter ${key}`);
    const selected = choices.findIndex((choice) => choice.id === select.val());
    if (selected > 0) choices.unshift(...choices.splice(selected, 1));
    return choices;
  }

  return {
    genres,
    country: options("country"),
    status: options("status"),
    minchapter: options("minchapter"),
    sort: options("sort"),
  };
}

export function parseMangaDetails(body: string): MangaInfo {
  const $ = cheerio.load(body);
  const primaryTitle = $(".book_other h1").first().text().trim();
  if (!primaryTitle) throw new Error("No title on the TruyenQQ details page");
  const secondaryTitles = $(".list-info .other-name")
    .text()
    .split(";")
    .map((name) => name.trim())
    .filter((name) => name && name !== primaryTitle);
  const tags = $(".list01 a[href*='/the-loai/']")
    .toArray()
    .map((link) => {
      const id = $(link)
        .attr("href")
        ?.match(/-(\d+)(?:\.html)?\/?(?:[?#]|$)/)?.[1];
      const title = $(link).text().trim();
      if (!id || !title) throw new Error("Missing genre ID or name on the TruyenQQ details page");
      return { id, title };
    });
  const age = $(".list-info li").has(".fa-child").find(".col-xs-9").text();
  return {
    primaryTitle,
    secondaryTitles,
    thumbnailUrl: parseImageUrl($(".book_avatar img").attr()),
    synopsis: $(".detail-content p")
      .toArray()
      .map((paragraph) => $(paragraph).text().trim())
      .filter(Boolean)
      .join("\n\n"),
    author: $(".list-info .author .col-xs-9").text().trim() || undefined,
    status: $(".list-info .status .col-xs-9").text().trim() || undefined,
    contentRating: age.includes("18+") ? ContentRating.ADULT : ContentRating.MATURE,
    tagGroups: [{ id: "genres", title: "Thể loại", tags }],
  };
}

export function parseChapters(body: string): ParsedChapter[] {
  const $ = cheerio.load(body);
  const chapters = $(".works-chapter-list .works-chapter-item")
    .toArray()
    .map((row) => {
      const link = $("a[href*='/truyen-tranh/']", row).first();
      const chapterId = parseId(link.attr("href"));
      const title = link.text().trim();
      const chapterNumber = title.match(/(?:chương|chap(?:ter)?)\s*(\d+(?:[.,]\d+)?)/i)?.[1];
      if (!chapterNumber) throw new Error(`Missing chapter number for ${chapterId}`);
      const time = $(".time-chap, .col-xs-4", row).first().text().trim().toLowerCase();
      const relative = time.match(/^(\d+)\s*(giây|phút|giờ|ngày|tuần|tháng|năm)/);
      const absolute = time.match(/^(?:(\d{1,2}):(\d{2})\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
      let publishDate: Date | undefined;
      if (relative) {
        const unit = TIME_UNITS[relative[2] ?? ""];
        if (unit) publishDate = new Date(Date.now() - Number(relative[1]) * unit);
      } else if (absolute) {
        // TruyenQQ shows recent timestamps in Vietnam time without a year.
        const [, hour, minute, day, month, year] = absolute;
        const vietnamYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
        publishDate = new Date(
          Date.UTC(
            Number(year ?? vietnamYear),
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
        volume: 0,
        chapNum: Number(chapterNumber.replace(",", ".")),
        langCode: "vi",
        publishDate,
      };
    });
  if (!chapters.length) throw new Error("No chapters on the TruyenQQ details page");
  return chapters;
}

export function parseChapterPages(body: string): string[] {
  const $ = cheerio.load(body);
  const pages = $(".chapter_content .page-chapter:not(.page-chapter-banner)")
    .toArray()
    .map((page, index) => {
      const url = parseImageUrl($("img", page).attr());
      if (!url) throw new Error(`Missing image for TruyenQQ page ${index + 1}`);
      return url;
    });
  if (!pages.length) throw new Error("No pages in this TruyenQQ chapter");
  return pages;
}
