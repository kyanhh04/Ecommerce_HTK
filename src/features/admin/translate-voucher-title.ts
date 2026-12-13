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

async function loadTranslator() {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowLocalModels = false;
  return pipeline("translation", "Xenova/opus-mt-vi-en", {
    device: "wasm",
    dtype: "q8",
  });
}

let translator: ReturnType<typeof loadTranslator> | undefined;

// Preserve exact VND amounts in the standard offer title, even offline.
const fixedOffer = /^giảm\s+(\d+(?:[.,]\d{3})*)\s*(đ|₫|vnd|k)\s+cho đơn từ\s+(\d+(?:[.,]\d{3})*)\s*(đ|₫|vnd|k)$/iu;

function formatAmount(digits: string, unit: string): string {
  const value = BigInt(digits.replace(/[.,]/g, ""));
  return (unit.toLowerCase() === "k" ? value * BigInt(1000) : value).toLocaleString("en-US");
}

export async function translateVoucherTitle(title: string): Promise<string> {
  const offer = fixedOffer.exec(title.trim());
  if (offer) {
    const discount = formatAmount(offer[1], offer[2]);
    const minimum = formatAmount(offer[3], offer[4]);
    return `Save ${discount} VND on orders of ${minimum} VND or more`;
  }

  translator ??= loadTranslator().catch((err: unknown) => {
    translator = undefined;
    throw err;
  });
  const translate = await translator;
  const result = await translate(title);
  const translation = result.flat()[0]?.translation_text.trim();
  if (!translation) throw new Error("Empty translation");
  return translation;
}
