// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { TestLogger } from "@paperback/types";
import { expect } from "chai";

import { SearchForm } from "../TruyenQQ/forms.js";
import { TruyenQQ } from "../TruyenQQ/main.js";
import { DOMAIN } from "../TruyenQQ/models.js";
import {
  parseChapterPages,
  parseChapters,
  parseMangaDetails,
  parseSearchFilters,
  parseTitleList,
} from "../TruyenQQ/parsers.js";
import sourceInfo from "../TruyenQQ/pbconfig.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("TruyenQQ tests", logger);
  registerDefaultTests(suite, TruyenQQ, sourceInfo, {
    searchResultsProviding: { getSearchResults: [{ title: "One Piece" }, undefined, undefined] },
  });

  suite.test("Preserve 0.8 IDs and stop on the last page", async () => {
    const grid = `<ul class="list_grid"><li>
      <div class="book_avatar"><img src="//cdn.example/cover.jpg"></div>
      <div class="book_name"><h3><a href="/truyen-tranh/title-42">Truyện</a></h3></div>
    </li></ul>`;
    const last = `<div class="page_redirect"><a href="/tim-kiem/trang-1?q=a">1</a>
      <a><p class="active">2</p></a></div>`;
    const next = `<div class="page_redirect"><a><p class="active">1</p></a>
      <a href="/tim-kiem/trang-2?q=a">2</a></div>`;
    const page = parseTitleList(grid + next);
    expect(page.items[0]).to.include({
      mangaId: "title-42",
      imageUrl: "https://cdn.example/cover.jpg",
    });
    expect(page.hasNextPage).to.equal(true);
    expect(parseTitleList(grid + last).hasNextPage).to.equal(false);
    const featured = parseTitleList(`<div id="div_suggest">${grid}</div>${grid}${next}`);
    expect(featured.items).to.have.length(1);
    expect(featured.hasNextPage).to.equal(false);
  });

  suite.test("Distinguish a genuine empty result from a broken response", async () => {
    const result = parseTitleList(
      '<div class="warning-list">Xin lỗi, không tìm thấy kết quả nào!!</div>',
    );
    expect(result.items).to.deep.equal([]);
    expect(() => parseTitleList("")).to.throw("title list");
    expect(() => parseTitleList('<ul class="list_grid"><li></li></ul>')).to.throw("ID");
  });

  suite.test("Match title genres to advanced filters and restore excluded genres", async () => {
    const info = parseMangaDetails(`<div class="book_other"><h1>Truyện</h1></div>
      <ul class="list01"><li><a href="/the-loai/action-26">Action</a></li></ul>`);
    const filters =
      parseSearchFilters(`<div class="genre-item"><span data-id="26"></span>Action</div>
      <div class="genre-item"><span data-id="27"></span>Adventure</div>
      <select id="country"><option value="0">Tất cả</option></select>
      <select id="status"><option value="-1">Tất cả</option></select>
      <select id="minchapter"><option value="0">0</option><option value="50">50</option></select>
      <select id="sort"><option value="0">Mới đăng</option><option value="2" selected>Mới cập nhật</option></select>`);
    expect(info.tagGroups?.[0]?.tags[0]).to.deep.equal(filters.genres[0]);
    const form = new SearchForm(
      { genres: ["26"], excludedGenres: ["27"], minchapter: "50" },
      filters,
    );
    expect(form.getSections().map((section) => section.id)).to.deep.equal(["filters", "genres"]);
    expect(form.getSearchQueryMetadata()).to.deep.equal({
      genres: ["26"],
      excludedGenres: ["27"],
      country: "0",
      status: "-1",
      minchapter: "50",
      sort: "2",
    });
  });

  suite.test("Preserve decimal chapters and Vietnamese dates", async () => {
    const [chapter] =
      parseChapters(`<div class="works-chapter-list"><div class="works-chapter-item">
      <a href="${DOMAIN}/truyen-tranh/title-42-chap-12-5">Chương 12.5</a>
      <span class="time-chap">04/11/2015</span></div></div>`);
    expect(chapter).to.include({ chapterId: "title-42-chap-12-5", chapNum: 12.5, langCode: "vi" });
    expect(chapter?.publishDate?.toISOString()).to.equal("2015-11-03T17:00:00.000Z");
  });

  suite.test("Read lazy images in order and exclude the site banner", async () => {
    const pages = parseChapterPages(`<div class="chapter_content">
      <div class="page-chapter page-chapter-banner"><img src="/banner.jpg"></div>
      <div class="page-chapter"><img src="/loading.gif" data-original="//cdn.example/1.jpg"></div>
      <div class="page-chapter"><img src="/2.jpg"></div>
      <div class="page-chapter"><img src="data:image/gif;base64,AA" data-cdn="https://cdn.example/3.jpg"></div>
    </div>`);
    expect(pages).to.deep.equal([
      "https://cdn.example/1.jpg",
      `${DOMAIN}/2.jpg`,
      "https://cdn.example/3.jpg",
    ]);
    expect(() =>
      parseChapterPages('<div class="chapter_content"><div class="page-chapter"></div></div>'),
    ).to.throw("page 1");
    expect(() => parseChapterPages("")).to.throw("No pages");
  });

  await suite.run();
}
