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

import { authFetch } from "@/lib/api/client";

export interface UploadedMedia {
  url: string;
  key: string;
  mimeType: string;
  size: number;
  originalName?: string;
}

export async function uploadMedia(
  file: File,
  folder = "images",
): Promise<UploadedMedia> {
  const formData = new FormData();
  formData.append("file", file);

  const query = folder ? `?folder=${encodeURIComponent(folder)}` : "";
  const response = await authFetch(`/v1/media/upload${query}`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(errorData.message || "Tải ảnh lên thất bại");
  }

  return response.json() as Promise<UploadedMedia>;
}

