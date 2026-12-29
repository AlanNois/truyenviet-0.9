// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { DiscoverSectionType } from "@paperback/types";

import { DISCOVER_SECTIONS } from "../generic/models";

export const DOMAIN = "https://www.toptruyenzone15.com";

export const SECTIONS = [
  ...DISCOVER_SECTIONS,
  {
    id: "favorites",
    title: "Truyện yêu thích",
    type: DiscoverSectionType.simpleCarousel,
    path: "/tim-truyen?sort=9",
  },
];
