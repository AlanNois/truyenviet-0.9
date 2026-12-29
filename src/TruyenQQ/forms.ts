// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  AdvancedSearchForm,
  closureSelector,
  Section,
  SelectRow,
  TriStateSelectSection,
  type FormSectionElement,
  type TriStateSelectSectionInfo,
} from "@paperback/types";

import type { SearchFilters, SearchMetadata } from "./models";

export class SearchForm extends AdvancedSearchForm {
  private readonly filters: SearchFilters;
  private readonly genres: TriStateSelectSectionInfo["value"] = {};
  private readonly selected: Omit<SearchMetadata, "genres" | "excludedGenres"> = {};

  constructor(metadata: SearchMetadata | undefined, filters: SearchFilters) {
    super();
    this.filters = filters;
    for (const { id } of filters.genres) {
      if (metadata?.excludedGenres?.includes(id)) this.genres[id] = "excluded";
      else if (metadata?.genres?.includes(id)) this.genres[id] = "included";
    }

    for (const key of ["country", "status", "minchapter", "sort"] as const) {
      const items = filters[key];
      this.selected[key] = items.find((item) => item.id === metadata?.[key])?.id ?? items[0]?.id;
    }
  }

  private selectRow(key: keyof typeof this.selected, title: string) {
    const selected = this.selected[key];
    if (selected === undefined) return;

    return SelectRow(key, {
      title,
      items: this.filters[key],
      layout: "list",
      value: [selected],
      minItemCount: 1,
      maxItemCount: 1,
      onValueChange: closureSelector(this, key, async (value) => {
        this.selected[key] = value[0];
        this.reloadForm();
      }),
    });
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      Section({ id: "filters", footer: "Để trống tên truyện để tìm theo bộ lọc." }, [
        this.selectRow("country", "Quốc gia"),
        this.selectRow("status", "Tình trạng"),
        this.selectRow("minchapter", "Số chương tối thiểu"),
        this.selectRow("sort", "Sắp xếp theo"),
      ]),
      TriStateSelectSection(this, {
        id: "genres",
        header: "Thể loại",
        footer: "Chạm một lần để chọn, hai lần để loại trừ và ba lần để bỏ chọn.",
        layout: "flow",
        items: this.filters.genres,
        value: this.genres,
        allowExclusion: true,
        allowEmptySelection: true,
      }),
    ];
  }

  override getSearchQueryMetadata(): SearchMetadata {
    const genres: string[] = [];
    const excludedGenres: string[] = [];
    for (const [id, state] of Object.entries(this.genres)) {
      if (state === "included") genres.push(id);
      else excludedGenres.push(id);
    }
    return { ...this.selected, genres, excludedGenres };
  }
}
