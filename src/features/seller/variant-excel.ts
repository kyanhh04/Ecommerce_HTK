/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import * as XLSX from "xlsx";

export interface VariantExcelRow {
  name: string;
  price: string;
  stock: string;
}

const MAX_IMPORT_VARIANTS = 60;

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseNumericCell(raw: unknown): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return String(Math.max(0, Math.round(raw)));
  }
  const text = String(raw ?? "").trim();
  if (!text) return "";
  const digits = text.replace(/[^\d]/g, "");
  return digits ? String(Number(digits)) : "";
}

function slugifyFilePart(value: string): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return cleaned || "phan-loai-san-pham";
}

export function exportVariantsToExcel(
  variants: VariantExcelRow[],
  productTitle: string,
  locale: "vi" | "en" = "vi",
): { exportedCount: number; isTemplate: boolean } {
  const isEn = locale === "en";
  const filledRows = variants.filter(
    (v) => v.name.trim() || v.price.trim() || v.stock.trim(),
  );
  const isTemplate = filledRows.length === 0;

  const sourceRows: VariantExcelRow[] = isTemplate
    ? [
        { name: isEn ? "Black - M" : "Đen - M", price: "250000", stock: "50" },
        { name: isEn ? "Black - L" : "Đen - L", price: "250000", stock: "50" },
        { name: isEn ? "White - M" : "Trắng - M", price: "260000", stock: "30" },
      ]
    : filledRows;

  const colName = isEn ? "Variant name" : "Tên phân loại";
  const colPrice = isEn ? "Price (VND)" : "Giá bán (VND)";
  const colStock = isEn ? "Initial stock" : "Tồn kho ban đầu";

  const sheetData = sourceRows.map((row) => ({
    [colName]: row.name.trim(),
    [colPrice]: row.price.trim() ? Number(parseNumericCell(row.price)) : 0,
    [colStock]: row.stock.trim() ? Number(parseNumericCell(row.stock)) : 0,
  }));

  const worksheet = XLSX.utils.json_to_sheet(sheetData);
  worksheet["!cols"] = [{ wch: 28 }, { wch: 18 }, { wch: 18 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    isEn ? "Variants" : "PhanLoaiHang",
  );

  const fileName = `${slugifyFilePart(productTitle)}-${isTemplate ? "mau" : "phan-loai"}.xlsx`;
  XLSX.writeFile(workbook, fileName);

  return { exportedCount: sourceRows.length, isTemplate };
}

export async function importVariantsFromExcel(
  file: File,
): Promise<{ rows: VariantExcelRow[]; truncated: boolean }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("File Excel không có trang tính nào.");
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rawObjects.length === 0) {
    throw new Error("File Excel chưa có dòng dữ liệu phân loại nào.");
  }

  const parsed: VariantExcelRow[] = [];

  for (const record of rawObjects) {
    let name = "";
    let price = "";
    let stock = "";

    for (const [key, val] of Object.entries(record)) {
      const norm = normalizeHeader(key);
      if (
        !name &&
        (norm.includes("ten phan loai") ||
          norm.includes("phan loai") ||
          norm.includes("variant") ||
          norm === "ten" ||
          norm === "name")
      ) {
        name = String(val ?? "").trim();
      } else if (
        !price &&
        (norm.includes("gia ban") || norm === "gia" || norm.includes("price"))
      ) {
        price = parseNumericCell(val);
      } else if (
        !stock &&
        (norm.includes("ton kho") || norm.includes("kho") || norm.includes("stock"))
      ) {
        stock = parseNumericCell(val);
      }
    }

    // Fallback by column order if custom headers were used
    if (!name && !price && !stock) {
      const vals = Object.values(record);
      name = String(vals[0] ?? "").trim();
      price = parseNumericCell(vals[1]);
      stock = parseNumericCell(vals[2]);
    }

    if (!name && !price && !stock) continue;
    parsed.push({
      name: name || `Phân loại ${parsed.length + 1}`,
      price,
      stock: stock || "0",
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      "Không đọc được phân loại hợp lệ. Hãy bấm Xuất Excel để lấy đúng file mẫu.",
    );
  }

  const truncated = parsed.length > MAX_IMPORT_VARIANTS;
  return {
    rows: parsed.slice(0, MAX_IMPORT_VARIANTS),
    truncated,
  };
}

