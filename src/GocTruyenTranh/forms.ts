// SPDX-FileCopyrightText: 2026 TruyenViet contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  AdvancedSearchForm,
  ButtonRow,
  closureSelector,
  Form,
  InputRow,
  LabelRow,
  Section,
  TriStateSelectSection,
  WebViewRow,
  type Cookie,
  type FormSectionElement,
  type Request,
  type TriStateSelectSectionInfo,
} from "@paperback/types";

import type { SearchFilters, SearchMetadata } from "./models";
import { AUTH } from "./models";
import { saveVerificationCookies } from "./network";

function getAuth(): string {
  const value = AUTH || Application.getSecureState("gttAuth");
  return typeof value === "string" ? value.trim() : "";
}

function setAuth(value: string): void {
  Application.setSecureState(value, "gttAuth");
}

export function requireAuthorization(): string {
  const token = getAuth().replace(/^Bearer\s+/i, "");
  if (!token || /\s/.test(token)) {
    throw new Error("Cần mã xác thực hợp lệ để đọc chương. Hãy kiểm tra cài đặt GocTruyenTranh.");
  }
  return `Bearer ${token}`;
}

export class SettingsForm extends Form {
  private input = "";

  constructor(private readonly request: Request) {
    super();
  }

  override getSections(): FormSectionElement<unknown>[] {
    const configured = Boolean(getAuth());
    return [
      Section({ id: "account", header: "Tài khoản GocTruyenTranh" }, [
        LabelRow("status", {
          title: "Mã xác thực",
          value: AUTH ? "Đã cấu hình trong bản cục bộ" : configured ? "Đã lưu" : "Chưa thiết lập",
        }),
        !AUTH && !configured
          ? InputRow("token", {
              title: "Mã xác thực cá nhân",
              value: this.input,
              isSecureEntry: true,
              onValueChange: closureSelector(this, "token", async (value) => {
                this.input = value;
              }),
            })
          : undefined,
        !AUTH
          ? ButtonRow("save", {
              title: configured ? "Xóa mã xác thực" : "Lưu mã xác thực",
              onSelect: closureSelector(this, "save", async () => {
                setAuth(configured ? "" : this.input.trim());
                this.input = "";
                this.reloadForm();
              }),
            })
          : undefined,
      ]),
      Section(
        {
          id: "cloudflare",
          header: "Cloudflare",
          footer: "Hoàn tất xác minh rồi nhấn Xong và tải lại trang.",
        },
        [
          WebViewRow("verify", {
            title: "Xác minh Cloudflare",
            request: this.request,
            onComplete: closureSelector(this, "verified", async (cookies: Cookie[]) => {
              saveVerificationCookies(cookies);
            }),
            onCancel: closureSelector(this, "cancel", async () => {}),
          }),
        ],
      ),
    ];
  }
}

export function getSearchSelection(metadata?: SearchMetadata) {
  return {
    status: metadata?.status ?? [],
    categories: metadata?.categories ?? (metadata?.genre ? [metadata.genre] : []),
    orders: metadata?.orders ?? [],
  };
}

export class SearchForm extends AdvancedSearchForm {
  private readonly selected: Record<keyof SearchFilters, TriStateSelectSectionInfo["value"]> = {
    status: {},
    categories: {},
    orders: {},
  };

  constructor(
    metadata: SearchMetadata | undefined,
    private readonly filters: SearchFilters,
  ) {
    super();
    const selection = getSearchSelection(metadata);
    for (const key of ["status", "categories", "orders"] as const) {
      for (const { id } of filters[key]) {
        if (selection[key].includes(id)) this.selected[key][id] = "included";
      }
    }
  }

  private filterSection(key: keyof SearchFilters, header: string) {
    return TriStateSelectSection(this, {
      id: key,
      header,
      layout: "flow",
      items: this.filters[key],
      value: this.selected[key],
      allowExclusion: false,
      allowEmptySelection: true,
    });
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      this.filterSection("status", "Trạng thái"),
      this.filterSection("categories", "Thể loại"),
      this.filterSection("orders", "Sắp xếp theo"),
    ];
  }

  override getSearchQueryMetadata(): SearchMetadata {
    const metadata: SearchMetadata = {};
    // The site submits checked options in display order, even for multiple sort keys.
    for (const key of ["status", "categories", "orders"] as const) {
      const ids = this.filters[key].filter(({ id }) => this.selected[key][id]).map(({ id }) => id);
      if (ids.length) metadata[key] = ids;
    }
    return metadata;
  }
}
