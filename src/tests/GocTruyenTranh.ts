// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type LabelRowProps, type TestLogger } from "@paperback/types";
import { expect } from "chai";

import { GocTruyenTranh } from "../GocTruyenTranh/main.js";
import { DOMAIN } from "../GocTruyenTranh/models.js";
import { interceptor } from "../GocTruyenTranh/network.js";
import {
  parseApiResponse,
  parseChapterPages,
  parseChapters,
  parseHTML,
  parseMangaDetails,
  parseSearchFilters,
  parseTitleList,
} from "../GocTruyenTranh/parsers.js";
import sourceInfo from "../GocTruyenTranh/pbconfig.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

const title = {
  id: "0000000015",
  nameEn: "dao-hai-tac",
  name: "Đảo Hải Tặc",
  photo: "/image/cover 1.jpg?code=test",
  chapterLatest: ["799.5"],
  categoryCode: ["SHO"],
};
const titleUrl = `${DOMAIN}/truyen/dao-hai-tac`;
const searchPage = `<div class="block-status">
  <div><div class="cbox" data-code="END"></div><span>Hoàn thành</span></div>
  <div><div class="cbox" data-code="novel"></div><span>Có Truyện Chữ</span></div>
</div><div class="block-category">
  <div><div class="cbox" data-code="MAW"></div><span>Manhwa</span></div>
  <div><div class="cbox" data-code="HUNT"></div><span>Săn Bắn</span></div>
</div><div class="block-order">
  <div><div class="cbox" data-code="viewCount"></div><span>Lượt xem</span></div>
  <div><div class="cbox" data-code="recentDate"></div><span>Ngày Cập Nhật</span></div>
</div>`;
const details = `<main><div class="v-card-title">Đảo Hải Tặc</div>
  <div class="v-image"><img src="/image/cover.jpg"></div>
  <div class="information-section"><div>Tên khác: <span class="other-name">One Piece</span></div>
    <div>Tác giả: <span>Updating</span></div><div>Trạng thái: <span>Đang thực hiện</span></div></div>
  <div class="group-content"><a href="/danh-sach?category=SHO"><span></span><span>Shounen</span></a></div>
  <div class="pr-3"><b>4</b> /5</div><div class="v-card-text">A &amp; B</div></main>`;
const chapters = {
  chapters: [{ numberChapter: "799.5", name: "N/A", updateTime: 1611388113915, viewCount: 0 }],
};
const reader = {
  state: true,
  codeState: "00",
  data: ["//cdn.example/1.jpg?ref=1", "/image/2%20a.jpg"],
};

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("GocTruyenTranh tests", logger);
  const source = GocTruyenTranh;
  const calls: string[] = [];
  let failAt = "";
  const original = Application.scheduleRequest;
  // Never send account requests or record their headers in test output.
  const scheduleRequest: typeof original = async (request) => {
    const { url, method, headers } = await interceptor.interceptRequest(request);
    const path = url.slice(DOMAIN.length);
    calls.push(`${method} ${path}`);
    const authenticated = /^\/api\/(chapter|user)\//.test(path);
    expect(Boolean(headers?.authorization?.startsWith("Bearer "))).to.equal(authenticated);
    if (authenticated) expect(headers?.referer).to.equal(`${titleUrl}/chuong-799.5`);
    let result: unknown;
    if (path === "/danh-sach") result = searchPage;
    else if (path.startsWith("/api/v2/search?")) {
      expect(headers?.referer).to.equal(`${DOMAIN}/danh-sach`);
      expect(headers?.accept).to.equal("application/json, text/javascript, */*; q=0.01");
      expect(headers?.["x-requested-with"]).to.equal("XMLHttpRequest");
      const p = Number(path.match(/\?p=(\d+)/)?.[1]);
      const empty = path.includes("searchValue=NoMatch");
      result = { p, limit: 30, data: empty ? [] : [title], next: !empty && p === 0 };
    } else if (url === titleUrl) result = details;
    else if (path === "/api/comic/0000000015/chapter?offset=0&limit=-1") {
      expect(headers?.["x-token"]).to.equal("fixture");
      result = chapters;
    } else if (path === "/api/chapter/reportFixed") {
      expect(request.body).to.equal("localSessionId=");
      result = {};
    } else if (path === "/api/user/getCountReminder") result = 0;
    else if (path === "/api/user/tracking") {
      expect(request.body).to.equal("width=414&name=false|dao-hai-tac&number=799.5&direct=false");
      result = {};
    } else if (path === "/api/chapter/loadAll") {
      expect(request.cookies?.["X-TOKEN"]).to.equal("fixture");
      expect(request.body).to.equal("comicId=0000000015&chapterNumber=799.5&nameEn=dao-hai-tac");
      result = reader;
    } else if (path.startsWith("/api/comic/search/"))
      result = { data: [title, title], next: path.includes("p=0") };
    else throw new Error("Unexpected request in GocTruyenTranh test");
    const body =
      typeof result === "string" ? result : JSON.stringify({ status: true, code: 200, result });
    const response = {
      url,
      status: path === failAt ? 401 : 200,
      headers: {},
      cookies:
        url === titleUrl
          ? [{ name: "X-TOKEN", value: "fixture", domain: DOMAIN.slice(8), path: "/api" }]
          : [],
    };
    const buffer = new TextEncoder().encode(body).buffer;
    await interceptor.interceptResponse(request, response, buffer);
    return [response, buffer];
  };

  registerDefaultTests(suite, source, sourceInfo, {
    searchResultsProviding: { getSearchResults: [{ title: "One Piece" }, undefined, undefined] },
  });

  suite.test(
    "Keep the authenticated 0.8 request order and refresh the API cookie before loading images",
    async () => {
      expect(calls.slice(-5)).to.deep.equal([
        "POST /api/chapter/reportFixed",
        "GET /api/user/getCountReminder",
        "POST /api/user/tracking",
        "GET /truyen/dao-hai-tac",
        "POST /api/chapter/loadAll",
      ]);
    },
  );

  suite.test(
    "Stop after an authentication failure without requesting pages as a guest",
    async () => {
      const manga = await source.getMangaDetails("dao-hai-tac::0000000015");
      const [chapter] = await source.getChapters(manga);
      if (!chapter) throw new Error("Expected chapter");
      const start = calls.length;
      failAt = "/api/user/getCountReminder";
      try {
        const error = await source.getChapterDetails(chapter).then(
          () => undefined,
          (e: unknown) => e,
        );
        expect(error).to.be.instanceOf(Error);
        expect(String(error)).to.contain("401");
        expect(calls.slice(start)).to.deep.equal([
          "POST /api/chapter/reportFixed",
          "GET /api/user/getCountReminder",
        ]);
      } finally {
        failAt = "";
      }
    },
  );

  suite.test("Page all three feeds from zero and deduplicate cards", async () => {
    const sections = await source.getDiscoverSections();
    const start = calls.length;
    for (const section of sections) {
      const first = await source.getDiscoverSectionItems(section);
      expect(first.items).to.have.length(1);
      expect(first.items[0]).to.include({
        mangaId: "dao-hai-tac::0000000015",
        subtitle: "Chương 799.5",
        imageUrl: `${DOMAIN}/image/cover%201.jpg?code=test`,
        type: section.id === "hot" ? "prominentCarouselItem" : "simpleCarouselItem",
      });
      expect(first.metadata).to.deep.equal({ page: 1 });
      const last = await source.getDiscoverSectionItems(section, { page: 1 });
      expect(last.metadata).to.equal(undefined);
    }
    expect(calls.slice(start)).to.deep.equal(
      ["view", "new", "recent"].flatMap((path) =>
        [0, 1].map((page) => `GET /api/comic/search/${path}?p=${page}`),
      ),
    );
  });

  suite.test("Combine a title and all three v2 filters across pages", async () => {
    const query = {
      title: " Vu ",
      metadata: { status: ["END"], categories: ["MAW"], orders: ["recentDate"] },
    };
    const start = calls.length;
    const first = await source.getSearchResults(query);
    expect(first.items[0]?.mangaId).to.equal("dao-hai-tac::0000000015");
    const nextPage = { page: 1 };
    expect(first.metadata).to.deep.equal(nextPage);
    const last = await source.getSearchResults(query, nextPage);
    expect(last.metadata).to.equal(undefined);
    const filters = "searchValue=Vu&status%5B%5D=END&categories%5B%5D=MAW&orders%5B%5D=recentDate";
    expect(calls.slice(start)).to.deep.equal([
      `GET /api/v2/search?p=0&${filters}`,
      `GET /api/v2/search?p=1&${filters}`,
    ]);
  });

  suite.test("Restore saved filters, toggle multiple choices and clear them", async () => {
    const form = await source.getAdvancedSearchForm({
      title: "",
      metadata: { genre: "HUNT", status: ["novel", "old"], orders: ["recentDate"] },
    });
    expect(calls.at(-1)).to.equal("GET /danh-sach");
    expect(form.getSections().map(({ id }) => id)).to.deep.equal([
      "status",
      "categories",
      "orders",
    ]);
    expect(form.getSearchQueryMetadata()).to.deep.equal({
      status: ["novel"],
      categories: ["HUNT"],
      orders: ["recentDate"],
    });
    async function toggle(id: string) {
      const items = form.getSections().flatMap((section) => section.items);
      const option = items.find((item) => item.id === id) as LabelRowProps | undefined;
      if (!option?.onSelect) throw new Error(`Missing search option ${id}`);
      await Application.SelectorRegistry.selector(option.onSelect)();
    }
    for (const id of ["END", "MAW", "viewCount"]) await toggle(id);
    expect(form.getSearchQueryMetadata()).to.deep.equal({
      status: ["END", "novel"],
      categories: ["MAW", "HUNT"],
      orders: ["viewCount", "recentDate"],
    });
    for (const id of ["END", "novel", "MAW", "HUNT", "viewCount", "recentDate"]) await toggle(id);
    expect(form.getSearchQueryMetadata()).to.deep.equal({});
  });

  suite.test("Encode repeated keys and omit blank titles and filters", async () => {
    const start = calls.length;
    await source.getSearchResults({
      title: " Vũ & + ",
      metadata: {
        status: ["END", "novel"],
        categories: ["MAW", "HUNT"],
        orders: ["viewCount", "recentDate"],
      },
    });
    await source.getSearchResults({ title: " ", metadata: { genre: "MAW" } });
    await source.getSearchResults({ title: "", metadata: { categories: [] } });
    const empty = await source.getSearchResults({ title: "NoMatch" });
    expect(empty.items).to.deep.equal([]);
    expect(empty.metadata).to.equal(undefined);
    expect(calls.slice(start)).to.deep.equal([
      "GET /api/v2/search?p=0&searchValue=V%C5%A9%20%26%20%2B&status%5B%5D=END&status%5B%5D=novel" +
        "&categories%5B%5D=MAW&categories%5B%5D=HUNT&orders%5B%5D=viewCount&orders%5B%5D=recentDate",
      "GET /api/v2/search?p=0&categories%5B%5D=MAW",
      "GET /api/v2/search?p=0",
      "GET /api/v2/search?p=0&searchValue=NoMatch",
    ]);
  });

  suite.test("Read HTML details, category codes and five-star scores", async () => {
    const info = parseMangaDetails(parseHTML(details));
    expect(info).to.include({
      primaryTitle: title.name,
      rating: 0.8,
      synopsis: "A & B",
      status: "Đang thực hiện",
      contentRating: ContentRating.MATURE,
    });
    expect(info.author).to.equal(undefined);
    expect(info.secondaryTitles).to.deep.equal(["One Piece"]);
    expect(info.tagGroups?.[0]?.tags).to.deep.equal([{ id: "SHO", title: "Shounen" }]);
    const adult = parseTitleList({ data: [{ ...title, categoryCode: ["ADU"] }], next: false });
    expect(adult.items[0]?.contentRating).to.equal(ContentRating.ADULT);
  });

  suite.test("Preserve chapter IDs, volume zero, timestamps and image order", async () => {
    const [chapter] = parseChapters(chapters);
    expect(chapter).to.include({
      chapterId: "chuong-799.5",
      chapNum: 799.5,
      volume: 0,
      langCode: "vi",
    });
    expect(chapter?.publishDate?.getTime()).to.equal(1611388113915);
    expect(chapter?.title).to.equal(undefined);
    expect(parseChapterPages(reader)).to.deep.equal([
      "https://cdn.example/1.jpg?ref=1",
      `${DOMAIN}/image/2%20a.jpg`,
    ]);
  });

  suite.test("Distinguish empty results from failed API responses and missing pages", async () => {
    expect(parseTitleList({ data: [], next: false })).to.deep.equal({
      items: [],
      hasNextPage: false,
    });
    expect(() => parseSearchFilters(parseHTML(details))).to.throw();
    expect(() =>
      parseSearchFilters(parseHTML(searchPage.replace('data-code="END"', ""))),
    ).to.throw();
    expect(() => parseApiResponse('{"status":false,"message":"Unavailable"}')).to.throw(
      "Unavailable",
    );
    expect(() => parseApiResponse("not JSON")).to.throw();
    expect(() => parseTitleList({ data: [{ ...title, id: "" }], next: false })).to.throw();
    expect(() => parseChapterPages({ state: true, codeState: "01", data: null })).to.throw();
    expect(() => parseChapterPages({ state: true, data: ["/image/1.jpg", ""] })).to.throw();
  });

  const getSecureState = Application.getSecureState;
  Object.assign(Application, { scheduleRequest, getSecureState: () => "fixture" });
  try {
    await suite.run();
  } finally {
    Object.assign(Application, { scheduleRequest: original, getSecureState });
  }
}
