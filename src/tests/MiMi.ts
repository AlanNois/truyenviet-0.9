// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CloudflareError, ContentRating, type TestLogger } from "@paperback/types";
import { expect } from "chai";

import { MiMi } from "../MiMi/main.js";
import { API, DOMAIN } from "../MiMi/models.js";
import { interceptor, makeRequest } from "../MiMi/network.js";
import {
  parseChapterPages,
  parseChapters,
  parseGenres,
  parseMangaDetails,
  parseTitleList,
} from "../MiMi/parsers.js";
import sourceInfo from "../MiMi/pbconfig.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

async function withResponses(responses: unknown[], run: (urls: string[]) => Promise<void>) {
  const original = Application.scheduleRequest;
  const urls: string[] = [];
  const scheduleRequest: typeof original = async ({ url, headers }) => {
    expect(headers?.accept).to.equal("application/json");
    const body = JSON.stringify(responses[urls.length]);
    urls.push(url);
    return [{ url, status: 200, headers: {}, cookies: [] }, new TextEncoder().encode(body).buffer];
  };
  Object.assign(Application, { scheduleRequest });
  try {
    await run(urls);
    expect(urls).to.have.length(responses.length);
  } finally {
    Object.assign(Application, { scheduleRequest: original });
  }
}

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("MiMi tests", logger);
  const manga = { id: 42, title: " Truyện ", cover_url: "//cdn.example/a b%20c.jpg" };
  const list = { items: [manga], has_next: true };

  suite.test("Keep the two Discover sorts, exclusions and last-page behavior", async () => {
    const sections = await MiMi.getDiscoverSections();
    expect(sections.map((section) => section.id)).to.deep.equal(["popular", "latest"]);
    await withResponses([list, { ...list, has_next: false }], async (urls) => {
      const first = await MiMi.getDiscoverSectionItems(sections[0]!);
      expect(first.items[0]).to.include({
        mangaId: "42",
        title: "Truyện",
        imageUrl: "https://cdn.example/a%20b%20c.jpg",
        type: "prominentCarouselItem",
        contentRating: ContentRating.ADULT,
      });
      expect(first.metadata).to.deep.equal({ page: 2 });
      const last = await MiMi.getDiscoverSectionItems(sections[1]!, { page: 2 });
      expect(last.items[0]?.type).to.equal("simpleCarouselItem");
      expect(last.metadata).to.equal(undefined);
      expect(urls).to.deep.equal([
        `${API}/manga?sort=views&exclude_genre=196&page=1&page_size=25`,
        `${API}/manga?sort=updated_at&exclude_genre=196&page=2&page_size=25`,
      ]);
    });
  });

  suite.test("Encode title searches and restore included and excluded genres", async () => {
    const tags = [
      { id: 1, name: "A" },
      { id: 2, name: "B" },
      { id: 3, name: "C" },
    ];
    const query = { title: " A & B ", metadata: { genres: ["1", "2"], excludedGenres: ["3"] } };
    await withResponses([tags, list, list], async (urls) => {
      const form = await MiMi.getAdvancedSearchForm(query);
      expect(form.getSections()[0]?.id).to.equal("genres");
      expect(form.getSearchQueryMetadata()).to.deep.equal(query.metadata);
      await MiMi.getSearchResults({ title: query.title });
      await MiMi.getSearchResults(query, { page: 2 });
      expect(urls).to.deep.equal([
        `${API}/genres`,
        `${API}/manga/search?title=A%20%26%20B&page=1&page_size=24`,
        `${API}/manga/advanced-search?title=A%20%26%20B&genre=1&genre=2&exclude_genre=3&page=2&page_size=24`,
      ]);
    });
  });

  suite.test("Map aliases, authors and genre IDs into title details", async () => {
    const genres = [{ id: 8, name: "Test" }];
    const info = parseMangaDetails(
      JSON.stringify({
        ...manga,
        alt_names: ["Truyện", " Tên khác "],
        authors: [{ id: 5, name: "A" }],
        genres,
        description: null,
      }),
    );
    expect(info).to.include({
      primaryTitle: "Truyện",
      author: "A",
      synopsis: "",
      contentRating: ContentRating.ADULT,
    });
    expect(info.secondaryTitles).to.deep.equal(["Tên khác"]);
    expect(info.tagGroups?.[0]?.tags).to.deep.equal(parseGenres(JSON.stringify(genres)));
    expect(info.additionalInfo).to.include({ "Mã truyện": "42", "Mã tác giả": "5" });
  });

  suite.test("Keep 0.8 chapter IDs, volume zero and the original page order", async () => {
    const chapters = [{ id: 7, order: 0, title: null, created_at: "2025-01-02T03:00:00+07:00" }];
    const pages = [{ image_url: "//cdn.example/2.png" }, { image_url: "/images/1.png" }];
    await withResponses([manga, chapters, { pages }], async (urls) => {
      const title = await MiMi.getMangaDetails("42");
      expect(title.mangaInfo.shareUrl).to.equal(`${DOMAIN}/manga/42`);
      const [chapter] = await MiMi.getChapters(title);
      expect(chapter).to.include({
        chapterId: "42/7",
        chapNum: 0,
        volume: 0,
        langCode: "vi",
        sourceManga: title,
      });
      expect(chapter?.publishDate?.toISOString()).to.equal("2025-01-01T20:00:00.000Z");
      expect(await MiMi.getChapterDetails(chapter!)).to.deep.equal({
        id: "42/7",
        mangaId: "42",
        pages: ["https://cdn.example/2.png", `${DOMAIN}/images/1.png`],
      });
      expect(urls).to.deep.equal([
        `${API}/manga/42`,
        `${API}/manga/42/chapters`,
        `${API}/chapters/7`,
      ]);
    });
  });

  suite.test("Distinguish empty lists from incomplete API responses", async () => {
    expect(parseTitleList('{"items":[],"has_next":false}')).to.deep.equal({
      items: [],
      hasNextPage: false,
    });
    expect(() => parseTitleList("{}")).to.throw("title list");
    expect(() => parseTitleList('{"items":[{"title":"A"}],"has_next":false}')).to.throw("ID");
    expect(() => parseMangaDetails("{}")).to.throw("title");
    expect(() => parseChapters('[{"id":7}]')).to.throw("number");
    expect(() => parseChapterPages('{"pages":[{}]}')).to.throw("page 1");
    expect(() => parseChapterPages('{"pages":[]}')).to.throw("No pages");
  });

  suite.test("Prompt for Cloudflare, keep the user agent and scope cookies to MiMi", async () => {
    const original = Application.scheduleRequest;
    const cookies = interceptor.cookies;
    const request = { url: `${API}/manga`, method: "GET" };
    const headers: Record<string, string> = { "Cf-Mitigated": "challenge" };
    const scheduleRequest: typeof original = async ({ url }) => [
      { url, status: 403, headers, cookies: [] },
      new ArrayBuffer(0),
    ];
    Object.assign(Application, { scheduleRequest });
    try {
      const error = await makeRequest(request).catch((err: unknown) => err);
      expect(error).to.be.instanceOf(CloudflareError);
      if (!(error instanceof CloudflareError)) throw error;
      expect(error.resolutionRequest.url).to.equal(`${DOMAIN}/`);
      await MiMi.cloudflareBypassCompleted(error.resolutionRequest, [
        { name: "cf_clearance", value: "fixture", domain: "mimihentai.moe", path: "/" },
      ]);
      const retry = await interceptor.interceptRequest(request);
      expect(retry.headers?.["user-agent"]).to.equal(
        error.resolutionRequest.headers?.["user-agent"],
      );
      expect(retry.headers?.referer).to.equal(`${DOMAIN}/`);
      expect(retry.cookies?.cf_clearance).to.equal("fixture");
      expect(interceptor.cookiesForUrl("https://cdn.example/a.jpg")).to.deep.equal([]);
      delete headers["Cf-Mitigated"];
      const denied = await makeRequest(request).catch((err: unknown) => err);
      expect(denied).not.to.be.instanceOf(CloudflareError);
      expect(String(denied)).to.contain("403");
    } finally {
      Object.assign(Application, { scheduleRequest: original });
      interceptor.cookies = [...cookies];
    }
  });

  registerDefaultTests(suite, MiMi, sourceInfo);
  await suite.run();
}
