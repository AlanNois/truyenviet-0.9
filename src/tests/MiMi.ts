// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  CloudflareError,
  ContentRating,
  DiscoverSectionType,
  type Cookie,
  type DiscoverSection,
  type Request,
  type TestLogger,
  type WebViewRowProps,
} from "@paperback/types";
import { expect } from "chai";

import { MiMi } from "../MiMi/main.js";
import { API, DOMAIN, VERIFICATION_WINDOW_MS } from "../MiMi/models.js";
import {
  cancelVerification,
  interceptor,
  makeRequest,
  verificationStatus,
} from "../MiMi/network.js";
import {
  parseChapterPages,
  parseChapters,
  parseFeaturedTitles,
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
  const top = {
    items: [
      { ...manga, chapter_count: 12, description: " Giới thiệu " },
      { id: 7, title: "Truyện khác", cover_url: "/covers/7.webp", description: null },
    ],
  };

  suite.test("Show the top list first as a single featured carousel in API order", async () => {
    const sections = await MiMi.getDiscoverSections();
    expect(sections.map((section) => section.id)).to.deep.equal(["featured", "popular", "latest"]);
    expect(sections[0]?.type).to.equal(DiscoverSectionType.featured);
    await withResponses([top], async (urls) => {
      const { items, metadata } = await MiMi.getDiscoverSectionItems(sections[0]!);
      expect(urls).to.deep.equal([`${API}/manga/top`]);
      expect(metadata).to.equal(undefined);
      expect(items).to.have.length(2);
      expect(items[0]).to.include({
        type: "featuredCarouselItem",
        mangaId: "42",
        title: "Truyện",
        imageUrl: "https://cdn.example/a%20b%20c.jpg",
        supertitle: "12 chương",
        summary: "Giới thiệu",
        contentRating: ContentRating.ADULT,
      });
      expect(items[1]).to.include({
        type: "featuredCarouselItem",
        mangaId: "7",
        imageUrl: `${DOMAIN}/covers/7.webp`,
        supertitle: undefined,
        summary: undefined,
      });
    });
  });

  suite.test("Keep the two Discover sorts, exclusions and last-page behavior", async () => {
    const [, popular, latest] = await MiMi.getDiscoverSections();
    await withResponses([list, { ...list, has_next: false }], async (urls) => {
      const first = await MiMi.getDiscoverSectionItems(popular!);
      expect(first.items[0]).to.include({
        mangaId: "42",
        title: "Truyện",
        imageUrl: "https://cdn.example/a%20b%20c.jpg",
        type: "prominentCarouselItem",
        contentRating: ContentRating.ADULT,
      });
      expect(first.metadata).to.deep.equal({ page: 2 });
      const last = await MiMi.getDiscoverSectionItems(latest!, { page: 2 });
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
    expect(parseFeaturedTitles('{"items":[]}')).to.deep.equal([]);
    expect(() => parseFeaturedTitles("{}")).to.throw("featured title list");
    expect(() => parseFeaturedTitles('{"items":[{"id":42,"title":" "}]}')).to.throw("title");
    expect(() => parseTitleList(JSON.stringify(top))).to.throw("pagination");
    expect(parseTitleList('{"items":[],"has_next":false}')).to.deep.equal({
      items: [],
      hasNextPage: false,
    });
    expect(() => parseTitleList("{}")).to.throw("title list");
    expect(() => parseTitleList("<html></html>")).to.throw("JSON");
    expect(() => parseTitleList('{"items":[{"title":"A"}],"has_next":false}')).to.throw("ID");
    expect(() => parseMangaDetails("{}")).to.throw("title");
    expect(() => parseChapters('[{"id":7}]')).to.throw("number");
    expect(() => parseChapterPages('{"pages":[{}]}')).to.throw("page 1");
    expect(() => parseChapterPages('{"pages":[]}')).to.throw("No pages");
  });

  const clearance: Cookie = {
    name: "cf_clearance",
    value: "fixture",
    domain: ".mimihentai.moe",
    path: "/",
  };
  const request = { url: `${API}/manga`, method: "GET" };

  async function checkDiscoverVerification(sections: DiscoverSection[]) {
    const original = Application.scheduleRequest;
    const invalidateDiscoverSections = Application.invalidateDiscoverSections;
    let refreshes = 0;
    const cookies = interceptor.cookies;
    const requests: Request[] = [];
    const scheduleRequest: typeof original = async (input) => {
      const sent = await interceptor.interceptRequest(input);
      requests.push(sent);
      const response = { url: input.url, cookies: [] };
      if (sent.cookies?.cf_clearance !== "fixture") {
        return [
          { ...response, status: 403, headers: { "Cf-Mitigated": "challenge" } },
          new ArrayBuffer(0),
        ];
      }
      const result = input.url === `${API}/manga/top` ? top : list;
      return [
        { ...response, status: 200, headers: {} },
        new TextEncoder().encode(JSON.stringify(result)).buffer,
      ];
    };
    Object.assign(Application, { scheduleRequest, invalidateDiscoverSections: () => refreshes++ });
    try {
      const errors = await Promise.all(
        sections.map((section) =>
          MiMi.getDiscoverSectionItems(section).catch((error: unknown) => error),
        ),
      );
      const challenges = errors.filter((error) => error instanceof CloudflareError);
      expect(challenges).to.have.length(1);
      expect(errors.every((error) => error instanceof Error)).to.equal(true);
      const error = challenges[0]!;
      expect(error.resolutionRequest.url).to.equal(`${DOMAIN}/`);
      const duplicate = await MiMi.getDiscoverSectionItems(sections[0]!).catch(
        (err: unknown) => err,
      );
      expect(duplicate).to.be.instanceOf(Error);
      expect(duplicate).not.to.be.instanceOf(CloudflareError);
      expect(requests).to.have.length(sections.length);
      await MiMi.cloudflareBypassCompleted(error.resolutionRequest, [clearance]);
      expect(refreshes).to.equal(1);
      expect(requests).to.have.length(sections.length * 2);
      for (const retry of requests.slice(sections.length)) {
        expect(retry.headers?.["user-agent"]).to.equal(
          error.resolutionRequest.headers?.["user-agent"],
        );
        expect(retry.headers?.referer).to.equal(`${DOMAIN}/`);
        expect(retry.cookies?.cf_clearance).to.equal("fixture");
      }
      for (const section of sections) {
        const result = await MiMi.getDiscoverSectionItems(section);
        expect(result.items[0]).to.include({ mangaId: "42" });
      }
      expect(requests).to.have.length(sections.length * 2);
      await MiMi.getDiscoverSectionItems(sections[0]!);
      expect(requests).to.have.length(sections.length * 2 + 1);
    } finally {
      Object.assign(Application, { scheduleRequest: original, invalidateDiscoverSections });
      cancelVerification();
      interceptor.cookies = [...cookies];
    }
  }

  suite.test("Share one prompt across Discover and reuse each verified retry once", async () => {
    await checkDiscoverVerification(await MiMi.getDiscoverSections());
  });

  suite.test("Refresh Discover when only the featured request needs verification", async () => {
    const [featured] = await MiMi.getDiscoverSections();
    await checkDiscoverVerification([featured!]);
  });

  suite.test(
    "Retry a late challenge from the previous session without reopening the banner",
    async () => {
      const original = Application.scheduleRequest;
      const cookies = interceptor.cookies;
      let calls = 0;
      const scheduleRequest: typeof original = async ({ url }) => {
        calls++;
        if (calls === 1) {
          await MiMi.cloudflareBypassCompleted({ url: `${DOMAIN}/`, method: "GET" }, [clearance]);
          return [
            { url, status: 403, headers: { "cf-mitigated": "challenge" }, cookies: [] },
            new ArrayBuffer(0),
          ];
        }
        return [
          { url, status: 200, headers: {}, cookies: [] },
          new TextEncoder().encode(JSON.stringify(list)).buffer,
        ];
      };
      Object.assign(Application, { scheduleRequest });
      try {
        const result = await MiMi.getSearchResults({ title: "Truyện" });
        expect(result.items[0]?.mangaId).to.equal("42");
        expect(calls).to.equal(2);
      } finally {
        Object.assign(Application, { scheduleRequest: original });
        cancelVerification();
        interceptor.cookies = [...cookies];
      }
    },
  );

  suite.test("Manual verification checks cookie scope, cancellation and expiry", async () => {
    const form = await MiMi.getSettingsForm();
    const section = form.getSections()[0]!;
    const row = section.items.find((item) => item.id === "verify") as unknown as WebViewRowProps;
    expect(row.request.url).to.equal(`${DOMAIN}/`);
    expect(row.request.headers?.["user-agent"]).to.equal(await Application.getDefaultUserAgent());
    const complete = Application.SelectorRegistry.selector(row.onComplete);
    const cancel = Application.SelectorRegistry.selector(row.onCancel);
    const cookies = interceptor.cookies;
    const now = Date.now;
    try {
      const foreign = { ...clearance, domain: "cdn.example" };
      for (const cookie of [
        foreign,
        { ...clearance, expires: new Date(0) },
        { ...clearance, path: "/other" },
      ]) {
        const failure = await complete([cookie]).catch((error: unknown) => error);
        expect(failure).to.be.instanceOf(Error);
      }
      const expires = new Date(now() + 60_000);
      await complete([{ ...clearance, expires }, foreign]);
      expect(interceptor.cookiesForUrl("https://cdn.example/a.jpg")).to.deep.equal([]);
      expect(verificationStatus()).to.contain("Đã lưu");
      expect(JSON.stringify(form.getSections())).not.to.contain(clearance.value);
      await cancel();
      expect(interceptor.cookiesForUrl(request.url)).to.have.length(1);
      Date.now = () => expires.getTime() + 1;
      expect(verificationStatus()).to.equal("Đã hết hạn");
      expect(interceptor.cookiesForUrl(request.url)).to.have.length(0);
    } finally {
      Date.now = now;
      interceptor.cookies = [...cookies];
    }
  });

  suite.test(
    "Allow a new prompt after dismissal, stop on a failed retry and report ordinary HTTP errors",
    async () => {
      const original = Application.scheduleRequest;
      const cookies = interceptor.cookies;
      const now = Date.now;
      const headers: Record<string, string> = { "cf-mitigated": "challenge" };
      let calls = 0;
      const scheduleRequest: typeof original = async ({ url }) => {
        calls++;
        return [{ url, status: 403, headers, cookies: [] }, new ArrayBuffer(0)];
      };
      Object.assign(Application, { scheduleRequest });
      try {
        const first = await makeRequest(request).catch((error: unknown) => error);
        expect(first).to.be.instanceOf(CloudflareError);
        Date.now = () => now() + VERIFICATION_WINDOW_MS + 1;
        const next = await makeRequest(request).catch((error: unknown) => error);
        expect(next).to.be.instanceOf(CloudflareError);
        if (!(next instanceof CloudflareError)) throw next;
        const failed = await MiMi.cloudflareBypassCompleted(next.resolutionRequest, [
          clearance,
        ]).catch((error: unknown) => error);
        expect(failed).to.be.instanceOf(Error);
        expect(failed).not.to.be.instanceOf(CloudflareError);
        expect(calls).to.equal(3);
        expect(verificationStatus()).to.contain("Cần xác minh");
        delete headers["cf-mitigated"];
        const denied = await makeRequest(request).catch((error: unknown) => error);
        expect(denied).not.to.be.instanceOf(CloudflareError);
        expect(String(denied)).to.contain("403");
      } finally {
        Date.now = now;
        Object.assign(Application, { scheduleRequest: original });
        cancelVerification();
        interceptor.cookies = [...cookies];
      }
    },
  );

  registerDefaultTests(suite, MiMi, sourceInfo);
  await suite.run();
}
