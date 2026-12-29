// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  AdvancedSearchForm,
  closureSelector,
  Form,
  LabelRow,
  Section,
  TriStateSelectSection,
  WebViewRow,
  type Cookie,
  type FormSectionElement,
  type Request,
  type Tag,
  type TriStateSelectSectionInfo,
} from "@paperback/types";

import type { SearchMetadata } from "./models";
import { cancelVerification, completeVerification, verificationStatus } from "./network";

export class SettingsForm extends Form {
  constructor(private readonly request: Request) {
    super();
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      Section(
        {
          id: "cloudflare",
          header: "Cloudflare",
          footer:
            "Hoàn tất xác minh trên trang MiMi rồi nhấn Xong. Nếu truyện chưa hiện, hãy tải lại.",
        },
        [
          LabelRow("status", { title: "Trạng thái", value: verificationStatus() }),
          WebViewRow("verify", {
            title: "Xác minh Cloudflare",
            request: this.request,
            onComplete: closureSelector(this, "verified", async (cookies: Cookie[]) => {
              try {
                await completeVerification(cookies);
              } finally {
                this.reloadForm();
              }
            }),
            onCancel: closureSelector(this, "cancel", async () => {
              cancelVerification();
              this.reloadForm();
            }),
          }),
        ],
      ),
    ];
  }
}

export class SearchForm extends AdvancedSearchForm {
  private readonly genres: Tag[];
  private readonly selected: TriStateSelectSectionInfo["value"] = {};

  constructor(metadata: SearchMetadata | undefined, genres: Tag[]) {
    super();
    this.genres = genres;
    for (const { id } of genres) {
      if (metadata?.excludedGenres?.includes(id)) this.selected[id] = "excluded";
      else if (metadata?.genres?.includes(id)) this.selected[id] = "included";
    }
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      TriStateSelectSection(this, {
        id: "genres",
        header: "Thể loại",
        footer: "Chạm một lần để chọn, hai lần để loại trừ và ba lần để bỏ chọn.",
        layout: "flow",
        items: this.genres,
        value: this.selected,
        allowExclusion: true,
        allowEmptySelection: true,
      }),
    ];
  }

  override getSearchQueryMetadata(): SearchMetadata {
    const genres: string[] = [];
    const excludedGenres: string[] = [];
    for (const [id, state] of Object.entries(this.selected)) {
      if (state === "included") genres.push(id);
      if (state === "excluded") excludedGenres.push(id);
    }
    return { genres, excludedGenres };
  }
}
