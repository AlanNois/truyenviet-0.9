<!--
SPDX-FileCopyrightText: 2026 The Inkdex maintainers

SPDX-License-Identifier: CC-BY-SA-4.0
-->

# TruyenViet for Paperback 0.9

This repository tracks the migration of TruyenViet’s Vietnamese manga
extensions from Paperback 0.8 to 0.9.

## Available extensions

[TruyenQQ](src/TruyenQQ) is the first 0.9 port. It supports five Discover
sections, title search, advanced filters and chapter reading. Leave the title
blank to filter by genre, country, status or chapter count.

The [0.8 collection](https://github.com/AlanNois/TruyenViet-0.8/tree/0.8/src) includes CuuTruyen,
DocTruyen3Q, GocTruyenTranh, MiMi, TopTruyen and TruyenQQ.

## Installation

To test TruyenQQ on **Paperback 0.9**, run `npm install` with Node.js 24 or
later, then `npm run serve`. Add the local repository in Paperback and select
**TruyenQQ**. [ContentTemplate](src/ContentTemplate) is the Inkdex example.

For **Paperback 0.8**, open the [TruyenViet 0.8 installation page](https://alannois.github.io/TruyenViet-0.8/0.8/)
on your device and tap **Add to Paperback**.

## Contributing

Read the [contributing guidelines](.github/CONTRIBUTING.md) and
[AI tool use policy](.github/AI_TOOL_POLICY.md). Run `npm run conformance` and
`npm test -- TruyenQQ` to check the port. The extension tests use the live site.
