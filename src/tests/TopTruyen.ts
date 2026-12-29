// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { TestLogger } from "@paperback/types";
import { expect } from "chai";

import { GenericInterceptor } from "../generic/network.js";
import { TopTruyen, TopTruyenExtension } from "../TopTruyen/main.js";
import { DOMAIN } from "../TopTruyen/models.js";
import sourceInfo from "../TopTruyen/pbconfig.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

const home = `<div class="owl-carousel"><div class="slide-item">
    <a><img class="owl-lazy" data-src="//cdn.example/featured.webp"></a>
    <h3><a href="/truyen-tranh/de-cu/7">Đề cử</a></h3>
    <div class="detail-slide"><a>Chapter 6</a><span class="slide-time">2 giờ trước</span></div>
  </div></div>
  <div class="main-left"><div class="item-manga"><div class="item">
    <a><img src="/images/default/image_default.png" data-original="/covers/42.jpg"></a>
    <div class="caption"><h3><a href="${DOMAIN}/truyen-tranh/truyen-moi/42">Truyện mới</a></h3>
      <ul><li><a>Chapter 4.5</a></li></ul></div>
  </div></div></div>
  <ul class="pagination"><li><a rel="next" href="?page=2">›</a></li></ul>`;

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("TopTruyen tests", logger);
  registerDefaultTests(suite, TopTruyen, sourceInfo, {
    searchResultsProviding: { getSearchResults: [{ title: "One Piece" }, undefined, undefined] },
  });

  suite.test("Keep rankings, favorites and updates distinct and load lazy covers", async () => {
    const interceptor = new GenericInterceptor(DOMAIN);
    const requests: string[] = [];
    interceptor.makeRequest = async ({ url }) => {
      requests.push(url);
      return home;
    };
    const source = new TopTruyenExtension(DOMAIN, interceptor);
    const sections = await source.getDiscoverSections();
    for (const section of sections) {
      const { items, metadata } = await source.getDiscoverSectionItems(section);
      expect(items).to.have.length(1);
      if (section.id === "featured") {
        expect(items[0]).to.include({
          type: "featuredCarouselItem",
          mangaId: "de-cu/7",
          imageUrl: "https://cdn.example/featured.webp",
          supertitle: "Chapter 6 · 2 giờ trước",
        });
        expect(metadata).to.equal(undefined);
      } else {
        expect(items[0]).to.include({
          mangaId: "truyen-moi/42",
          imageUrl: `${DOMAIN}/covers/42.jpg`,
          subtitle: "Chapter 4.5",
        });
        expect(metadata).to.deep.equal({ page: 2 });
      }
    }
    expect(requests).to.deep.equal([
      `${DOMAIN}/`,
      `${DOMAIN}/tim-truyen?sort=2`,
      `${DOMAIN}/hot`,
      `${DOMAIN}/`,
      `${DOMAIN}/tim-truyen?status=1&sort=2`,
      `${DOMAIN}/tim-truyen?sort=9`,
    ]);
  });

  suite.test("Keep the genre path and keyword when loading another search page", async () => {
    const interceptor = new GenericInterceptor(DOMAIN);
    interceptor.makeRequest = async ({ url }) => {
      expect(url).to.equal(
        `${DOMAIN}/tim-truyen/action?keyword=A%20%26%20B&status=0&sort=9&page=2`,
      );
      return '<div class="main-left search-cm-detail"><div class="row"></div></div>';
    };
    const source = new TopTruyenExtension(DOMAIN, interceptor);
    const result = await source.getSearchResults(
      { title: " A & B ", metadata: { genre: "action", status: "0", sort: "9" } },
      { page: 2 },
    );
    expect(result.items).to.deep.equal([]);
    expect(result.metadata).to.equal(undefined);
  });

  suite.test("Use 0.8 library paths, volume zero and only numbered reader images", async () => {
    const interceptor = new GenericInterceptor(DOMAIN);
    const mangaId = "truyen-moi/42";
    const chapterId = "truyen-moi/chapter-4.5/123";
    const shareUrl = `${DOMAIN}/truyen-tranh/${mangaId}`;
    interceptor.makeRequest = async ({ url }) => {
      if (url === shareUrl) {
        return `<h1 class="title-manga">Truyện mới</h1>
          <div class="star" data-rating="5"></div>
          <ul class="info-detail-comic"><li class="category"><p class="detail-info">
            <span class="cat-detail"><a href="/tim-truyen/phieu-luu">Adventure</a></span>
          </p></li></ul>
          <div id="list-chapter-dt"><nav><ul>
          <li class="row" style="display: none"><div class="chapters">Chapter 888</div></li>
          <li class="row less"><div class="chapters">
            <a href="/truyen-tranh/${chapterId}" data-chapter="4.5">Chapter 4.5</a>
          </div><div>06/08/25</div><div>389</div></li></ul></nav></div>`;
      }
      expect(url).to.equal(`${DOMAIN}/truyen-tranh/${chapterId}`);
      return `<div class="list-image-detail">
        <div class="page-chapter"><img src="/banner.jpg"></div>
        <div class="page-chapter" id="page_1"><img src="//cdn.example/001.jpg?data=vip"></div>
        <div class="page-chapter" id="page_2"><img data-original="//cdn.example/003.jpg"></div>
        <div class="page-chapter"><img src="/follow.png"></div>
      </div>`;
    };
    const source = new TopTruyenExtension(DOMAIN, interceptor);
    const manga = await source.getMangaDetails(mangaId);
    expect(manga.mangaInfo.shareUrl).to.equal(shareUrl);
    expect(manga.mangaInfo.rating).to.equal(1);
    expect(manga.mangaInfo.tagGroups?.[0]?.tags).to.deep.equal([
      { id: "phieu-luu", title: "Adventure" },
    ]);
    const chapters = await source.getChapters(manga);
    expect(chapters).to.have.length(1);
    const [chapter] = chapters;
    if (!chapter) throw new Error("Missing reader chapter");
    expect(chapter).to.include({ chapterId, chapNum: 4.5, volume: 0, langCode: "vi" });
    expect(chapter.publishDate?.toISOString()).to.equal("2025-08-05T17:00:00.000Z");
    expect(chapter.sourceManga).to.equal(manga);
    expect(await source.getChapterDetails(chapter)).to.deep.equal({
      id: chapterId,
      mangaId,
      pages: ["https://cdn.example/001.jpg?data=vip", "https://cdn.example/003.jpg"],
    });
  });

  await suite.run();
}
