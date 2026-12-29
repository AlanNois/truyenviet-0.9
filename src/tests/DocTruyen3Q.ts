// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type TestLogger } from "@paperback/types";
import { expect } from "chai";

import { DocTruyen3Q } from "../DocTruyen3Q/main.js";
import { DOMAIN } from "../DocTruyen3Q/models.js";
import sourceInfo from "../DocTruyen3Q/pbconfig.js";
import { SearchForm } from "../generic/forms.js";
import { GenericParser } from "../generic/parsers.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("DocTruyen3Q tests", logger);
  const parser = new GenericParser(DOMAIN);
  registerDefaultTests(suite, DocTruyen3Q, sourceInfo, {
    searchResultsProviding: { getSearchResults: [{ title: "One Piece" }, undefined, undefined] },
  });

  suite.test("Preserve 0.8 title IDs and paginate only the regular cards", async () => {
    const home = `<div class="owl-carousel"><div class="slide-item">
      <a><img class="slide-img" src="//cdn.example/featured.jpg"></a>
      <div class="slide-info"><h3><a href="${DOMAIN}/truyen-tranh/de-cu/12">Đề cử</a></h3>
        <div class="detail-slide"><a class="chapter">Chapter 5</a></div></div>
    </div></div>
    <div class="main-left"><div class="item-manga"><div class="item">
      <div class="image-item"><a><img class="image-item" src="https://cdn.example/new.jpg"></a></div>
      <div class="caption"><h3><a href="${DOMAIN}/truyen-tranh/truyen-moi/42">Truyện mới</a></h3>
        <ul><li class="chapter-detail"><a class="chapter">Chap 2</a></li></ul></div>
    </div></div></div>`;
    const next = '<ul class="pagination"><li><a rel="next" href="?page=2">›</a></li></ul>';
    const last = '<ul class="pagination"><li><a rel="prev" href="?page=1">‹</a></li></ul>';
    const regular = parser.parseTitleList(home + next);
    expect(regular.items).to.have.length(1);
    expect(regular.items[0]).to.include({ mangaId: "truyen-moi/42", subtitle: "Chap 2" });
    expect(regular.hasNextPage).to.equal(true);
    expect(parser.parseTitleList(home + last).hasNextPage).to.equal(false);

    const featured = parser.parseTitleList(home + next, true);
    expect(featured.items).to.have.length(1);
    expect(featured.items[0]).to.include({
      mangaId: "de-cu/12",
      imageUrl: "https://cdn.example/featured.jpg",
      subtitle: "Chapter 5",
    });
    expect(featured.hasNextPage).to.equal(false);
  });

  suite.test("Distinguish empty search results from broken markup", async () => {
    const empty = '<div class="main-left search-cm-detail"><div class="row"></div></div>';
    expect(parser.parseTitleList(empty)).to.deep.equal({ items: [], hasNextPage: false });
    expect(() => parser.parseTitleList("")).to.throw();
    expect(() =>
      parser.parseTitleList('<div class="main-left search-cm-detail"></div>'),
    ).to.throw();
  });

  suite.test("Restore genre, status and sort selections from search metadata", async () => {
    const filters = parser.parseSearchFilters(`<ul class="categories-detail">
      <li><a href="/tim-truyen">Tất cả thể loại</a></li>
      <li><a href="/tim-truyen/action">Action</a></li></ul>
      <div id="status-comic"><a href="?status=2">Tất cả</a>
        <a href="?status=0">Đang tiến hành</a></div>
      <div class="list-select"><a href="?sort=1">Ngày cập nhật</a>
        <a href="?status=0&amp;sort=10">Bình luận</a></div>`);
    const defaults = new SearchForm(undefined, filters);
    expect(defaults.getSearchQueryMetadata()).to.deep.equal({
      genre: "all",
      status: "2",
      sort: "1",
    });
    const selected = { genre: "action", status: "0", sort: "10" };
    const form = new SearchForm(selected, filters);
    expect(form.getSections()).to.have.length(1);
    expect(form.getSearchQueryMetadata()).to.deep.equal(selected);
    expect(() => parser.parseSearchFilters("")).to.throw();
  });

  suite.test(
    "Read detail tags, age labels and alternate titles and normalize ratings",
    async () => {
      const body = `<h1 class="title-manga">Truyện mới</h1>
      <div class="image-info"><img class="image-comic" data-cfsrc="//cdn.example/cover.jpg"></div>
      <ul class="info-detail-comic">
        <li class="name-other"><p class="detail-info">Tên khác; Truyện mới</p></li>
        <li class="author"><p class="detail-info">Đang cập nhật</p></li>
        <li class="category"><p class="detail-info"><a href="/tim-truyen/18">18+</a></p></li>
      </ul><div class="summary-content"><p>Tóm tắt</p></div>
      <div class="star" data-rating="4.3"></div>`;
      const info = parser.parseMangaDetails(body);
      expect(info).to.include({
        primaryTitle: "Truyện mới",
        thumbnailUrl: "https://cdn.example/cover.jpg",
        synopsis: "Tóm tắt",
        rating: 0.86,
        contentRating: ContentRating.ADULT,
      });
      expect(info.secondaryTitles).to.deep.equal(["Tên khác"]);
      expect(info.author).to.equal(undefined);
      expect(info.tagGroups?.[0]?.tags).to.deep.equal([{ id: "18", title: "18+" }]);
      expect(() => parser.parseMangaDetails("")).to.throw();
    },
  );

  suite.test(
    "Skip hidden chapters and preserve the chapter path, number, volume and date",
    async () => {
      const chapters = parser.parseChapters(`<div id="list-chapter-dt"><nav><ul>
      <li class="row" style="display: none"><div class="chapters">
        <a href="/truyen-tranh/hidden/chapter-888/666" data-chapter="888">Chap 888</a></div></li>
      <li class="row less"><div class="chapters">
        <a href="${DOMAIN}/truyen-tranh/truyen-moi/chapter-4.5/123" class="chapter" data-chapter="4.5">Chap 4.5</a>
      </div><div class="style-chap">06-08-2025</div><div class="style-chap">383</div></li>
    </ul></nav></div>`);
      expect(chapters).to.have.length(1);
      expect(chapters[0]).to.include({
        chapterId: "truyen-moi/chapter-4.5/123",
        chapNum: 4.5,
        volume: 0,
        langCode: "vi",
      });
      expect(chapters[0]?.publishDate?.toISOString()).to.equal("2025-08-05T17:00:00.000Z");
    },
  );

  suite.test("Read numbered pages in order, skip banners and reject missing images", async () => {
    const reader = `<div class="list-image-detail">
      <div class="page-chapter"><img src="//cdn.example/banner.jpg"></div>
      <div class="page-chapter" id="page_1"><img src="//cdn.example/1.webp?data=3q"></div>
      <div class="page-chapter" id="page_2"><img src="/images/default/chapter_default.png"
        data-src="//cdn.example/2.webp"></div>
      <div class="page-chapter"><img src="//cdn.example/banner.jpg"></div>
    </div>`;
    expect(parser.parseChapterPages(reader)).to.deep.equal([
      "https://cdn.example/1.webp?data=3q",
      "https://cdn.example/2.webp",
    ]);
    expect(() =>
      parser.parseChapterPages(reader.replace('data-src="//cdn.example/2.webp"', "")),
    ).to.throw();
    expect(() => parser.parseChapterPages("")).to.throw();
  });

  await suite.run();
}
