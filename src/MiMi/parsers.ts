// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type MangaInfo, type Tag } from "@paperback/types";

import {
  DOMAIN,
  type ApiChapter,
  type ApiChapterDetails,
  type ApiGenre,
  type ApiManga,
  type ApiPagedTitleList,
  type ApiTitleList,
  type ParsedChapter,
  type ParsedTitleList,
} from "./models";

function parseResponse<T>(body: string): T {
  try {
    return JSON.parse(body) as T;
  } catch (cause) {
    throw new Error("MiMi trả về dữ liệu không đúng định dạng JSON.", { cause });
  }
}

function parseId(id: number): string {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Missing or invalid MiMi ID");
  return String(id);
}

function parseImageUrl(value: string | null | undefined): string {
  let url = value?.trim();
  if (!url) return "";
  if (url.startsWith("//")) url = "https:" + url;
  else if (url.startsWith("/")) url = DOMAIN + url;
  if (!/^https?:\/\//i.test(url)) return "";
  // Some URLs are already percent-encoded. Keep existing escapes intact.
  return encodeURI(url).replace(/%25([0-9a-f]{2})/gi, "%$1");
}

function parseGenre(genre: ApiGenre): Tag {
  const id = parseId(genre.id);
  const title = genre.name?.trim();
  if (!title) throw new Error(`Missing name for MiMi genre ${id}`);
  return { id, title };
}

export function parseGenres(body: string): Tag[] {
  const genres = parseResponse<ApiGenre[]>(body);
  if (!Array.isArray(genres) || !genres.length) throw new Error("No MiMi genres found");
  return genres.map(parseGenre);
}

function parseTitle(manga: ApiManga) {
  const mangaId = parseId(manga.id);
  const title = manga.title?.trim();
  if (!title) throw new Error(`Missing title for MiMi manga ${mangaId}`);
  return {
    mangaId,
    title,
    imageUrl: parseImageUrl(manga.cover_url),
    contentRating: ContentRating.ADULT,
  };
}

export function parseFeaturedTitles(body: string) {
  const data = parseResponse<ApiTitleList>(body);
  if (!Array.isArray(data?.items)) throw new Error("Invalid MiMi featured title list");
  return data.items.map((manga) => ({
    ...parseTitle(manga),
    supertitle: manga.chapter_count != null ? `${manga.chapter_count} chương` : undefined,
    summary: manga.description?.trim() || undefined,
  }));
}

export function parseTitleList(body: string): ParsedTitleList {
  const data = parseResponse<ApiPagedTitleList>(body);
  if (!Array.isArray(data?.items) || typeof data.has_next !== "boolean") {
    throw new Error("Invalid MiMi title list or pagination");
  }
  return { items: data.items.map(parseTitle), hasNextPage: data.has_next };
}

export function parseMangaDetails(body: string): MangaInfo {
  const manga = parseResponse<ApiManga>(body);
  const primaryTitle = manga?.title?.trim();
  if (!primaryTitle) throw new Error("Missing title in MiMi manga details");
  const secondaryTitles = (manga.alt_names ?? [])
    .map((name) => name.trim())
    .filter((name) => name && name !== primaryTitle);
  const author = manga.authors
    ?.map((person) => person.name.trim())
    .filter(Boolean)
    .join(", ");
  const authorIds = manga.authors
    ?.map((person) => person.id)
    .filter(Boolean)
    .join(", ");
  const parodies = manga.parodies
    ?.map((item) => item.name.trim())
    .filter(Boolean)
    .join(", ");
  const characters = manga.characters
    ?.map((item) => item.name.trim())
    .filter(Boolean)
    .join(", ");
  const additionalInfo: Record<string, string> = { "Mã truyện": parseId(manga.id) };
  if (authorIds) additionalInfo["Mã tác giả"] = authorIds;
  if (parodies) additionalInfo["Tác phẩm gốc"] = parodies;
  if (characters) additionalInfo["Nhân vật"] = characters;

  return {
    primaryTitle,
    secondaryTitles,
    thumbnailUrl: parseImageUrl(manga.cover_url),
    synopsis: manga.description?.trim() ?? "",
    author: author || undefined,
    contentRating: ContentRating.ADULT,
    tagGroups: [{ id: "genres", title: "Thể loại", tags: (manga.genres ?? []).map(parseGenre) }],
    additionalInfo,
  };
}

export function parseChapters(body: string): ParsedChapter[] {
  const chapters = parseResponse<ApiChapter[]>(body);
  if (!Array.isArray(chapters)) throw new Error("Invalid MiMi chapter list");
  return chapters.map((chapter) => {
    const chapterId = parseId(chapter.id);
    const chapNum = chapter.order;
    if (!Number.isFinite(chapNum)) throw new Error(`Missing number for MiMi chapter ${chapterId}`);
    const date = chapter.created_at ? Date.parse(chapter.created_at) : NaN;
    return {
      chapterId,
      title: chapter.title?.trim() || `Chương ${chapNum}`,
      chapNum,
      volume: 0,
      sortingIndex: chapNum,
      langCode: "vi",
      publishDate: Number.isFinite(date) ? new Date(date) : undefined,
    };
  });
}

export function parseChapterPages(body: string): string[] {
  const chapter = parseResponse<ApiChapterDetails>(body);
  if (!Array.isArray(chapter?.pages) || !chapter.pages.length) {
    throw new Error("No pages in this MiMi chapter");
  }
  return chapter.pages.map((page, index) => {
    const url = parseImageUrl(page.image_url);
    if (!url) throw new Error(`Missing image for MiMi page ${index + 1}`);
    return url;
  });
}
