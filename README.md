<!--
SPDX-FileCopyrightText: 2026 The Inkdex maintainers

SPDX-License-Identifier: CC-BY-SA-4.0
-->

# TruyenViet for Paperback 0.9

This repository tracks the migration of TruyenViet’s Vietnamese manga
extensions from Paperback 0.8 to 0.9.

## Available extensions

Both extensions support five Discover sections, title search and chapter reading.

- [DocTruyen3Q](src/DocTruyen3Q) lets you combine a title with a genre,
  publication status and sort order.
- [TruyenQQ](src/TruyenQQ) supports filters for genre, country, status and
  chapter count. Leave the title blank to use these filters.

The [0.8 collection](https://github.com/AlanNois/TruyenViet-0.8/tree/0.8/src) includes CuuTruyen,
DocTruyen3Q, GocTruyenTranh, MiMi, TopTruyen and TruyenQQ.

## Installation

To test on **Paperback 0.9**, run `npm install` with Node.js 24 or
later, then `npm run serve`. Add the local repository in Paperback and select
**DocTruyen3Q** or **TruyenQQ**. [ContentTemplate](src/ContentTemplate) is the
Inkdex example.

For **Paperback 0.8**, open the [TruyenViet 0.8 installation page](https://alannois.github.io/TruyenViet-0.8/0.8/)
on your device and tap **Add to Paperback**.

## Contributing

Read the [contributing guidelines](.github/CONTRIBUTING.md) and
[AI tool use policy](.github/AI_TOOL_POLICY.md). Run `npm run conformance` and
test the extension you changed with `npm test -- DocTruyen3Q` or
`npm test -- TruyenQQ`. The extension tests use the live sites.
