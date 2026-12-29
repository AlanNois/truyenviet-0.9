// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  AdvancedSearchForm,
  closureSelector,
  Section,
  SelectRow,
  type FormSectionElement,
} from "@paperback/types";

import type { SearchFilters, SearchMetadata } from "./models";

export class SearchForm extends AdvancedSearchForm {
  private readonly filters: SearchFilters;
  private readonly selected: SearchMetadata = {};

  constructor(metadata: SearchMetadata | undefined, filters: SearchFilters) {
    super();
    this.filters = filters;
    for (const key of ["genre", "status", "sort"] as const) {
      const items = filters[key];
      this.selected[key] = items.find((item) => item.id === metadata?.[key])?.id ?? items[0]?.id;
    }
  }

  private selectRow(key: keyof SearchMetadata, title: string) {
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
      Section("filters", [
        this.selectRow("genre", "Thể loại"),
        this.selectRow("status", "Tình trạng"),
        this.selectRow("sort", "Sắp xếp theo"),
      ]),
    ];
  }

  override getSearchQueryMetadata(): SearchMetadata {
    return { ...this.selected };
  }
}
