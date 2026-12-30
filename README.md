<!--
SPDX-FileCopyrightText: 2026 The Inkdex maintainers

SPDX-License-Identifier: CC-BY-SA-4.0
-->

# TruyenViet for Paperback 0.9

This repository tracks the migration of TruyenViet’s Vietnamese manga
extensions from Paperback 0.8 to 0.9.

## Available extensions

All five extensions support Discover, title search and chapter reading.

- [DocTruyen3Q](src/DocTruyen3Q) has five Discover sections and lets you
  combine a title with a genre, publication status and sort order.
- [GocTruyenTranh](src/GocTruyenTranh) lists popular, new and recently updated
  titles. Search with or without a title and combine multiple statuses, genres
  and sort options. Reading chapters requires a GocTruyenTranh account token.
- [MiMi](src/MiMi) is an adult source with sections for featured, popular and recently
  updated titles. You can include or exclude genres when searching.
- [TopTruyen](src/TopTruyen) has six Discover sections, including most viewed
  and most followed. Search by title, genre and publication status, then
  choose a sort order.
- [TruyenQQ](src/TruyenQQ) has five Discover sections. Leave the title
  blank to filter by genre, country, status or chapter count.

The [0.8 collection](https://github.com/AlanNois/TruyenViet-0.8/tree/0.8/src) includes CuuTruyen,
DocTruyen3Q, GocTruyenTranh, MiMi, TopTruyen and TruyenQQ.

## Installation

To test on **Paperback 0.9**, run `npm install` with Node.js 24 or later,
then `npm run serve`. Add the local repository in Paperback and select
**DocTruyen3Q**, **GocTruyenTranh**, **MiMi**, **TopTruyen** or **TruyenQQ**.
[ContentTemplate](src/ContentTemplate) is the Inkdex example.

For **Paperback 0.8**, open the [TruyenViet 0.8 installation page](https://alannois.github.io/TruyenViet-0.8/0.8/)
on your device and tap **Add to Paperback**.

### Cloudflare verification in MiMi

Complete the Cloudflare check when Paperback prompts you. MiMi saves the
session and retries interrupted requests once. If the prompt disappears,
open **Settings → Extensions → MiMi → Settings** and tap **Xác minh Cloudflare**.
Finish the check, tap **Done**, then refresh Discover if the covers are still missing.

### Blurred covers after upgrading to Paperback 0.9 on iPhone

If covers look blurred or show **Unknown**, **Mature** or **Adult**, check
[Paperback’s content settings](https://inkdex.github.io/guides/content-settings).

1. On your iPhone, open **Settings → Apps → Paperback** and turn on
   **Content Settings**.
2. Fully close Paperback and reopen it.
3. In Paperback, open **Settings → General Settings**.
4. Under **Library Content Settings** and **Search Content Settings**, turn
   off **Blur** for the ratings you want to see.

![Blurred Covers](assets/blurred-covers.png)

## Contributing

Read the [contributing guidelines](.github/CONTRIBUTING.md) and
[AI tool use policy](.github/AI_TOOL_POLICY.md). Run `npm run conformance` and
test the extension you changed with `npm test -- DocTruyen3Q`,
`npm test -- GocTruyenTranh`, `npm test -- MiMi`, `npm test -- TopTruyen`
or `npm test -- TruyenQQ`. DocTruyen3Q and TopTruyen
share code in [src/generic](src/generic). Run `npm test` after changing shared
code. GocTruyenTranh tests use simulated responses to avoid account activity.
The other extensions use live sites.
