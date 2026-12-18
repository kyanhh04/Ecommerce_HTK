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

"use client";
import { useEffect, useState } from "react";
import { centerRequest, labels, type Settings } from "./center-api";
import { showToast } from "@/lib/toast";
export function Preferences() {
  const [settings, setSettings] = useState<Settings>();
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    void centerRequest<Settings>("preferences")
      .then((data) => {
        if (active) {
          setSettings(data);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  async function save() {
    if (!settings) return;
    setBusy(true);
    try {
      setSettings(await centerRequest<Settings>("preferences", settings));
      setError(false);
      showToast("Đã lưu cài đặt thông báo");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (!settings)
    return error ? (
      <p role="alert">
        Không tải được cài đặt.{" "}
        <button onClick={() => retry((v) => v + 1)}>Thử lại</button>
      </p>
    ) : (
      <div className="nc-skeleton" aria-label="Đang tải cài đặt" />
    );
  return (
    <section className="nc-settings">
      <h2>Kênh nhận thông báo</h2>
      <p>
        Email chỉ áp dụng cho các sự kiện quan trọng trong từng nhóm. Thông báo
        bảo mật luôn bật.
      </p>
      <div className="nc-setting">
        <strong>Loại thông báo</strong>
        <strong>Web</strong>
        <strong>Email</strong>
      </div>
      {(Object.keys(labels) as (keyof Settings)[]).map((key) => (
        <div className="nc-setting" key={key}>
          <span>{labels[key]}</span>
          {(["web", "email"] as const).map((channel) => (
            <label key={channel}>
              <input
                type="checkbox"
                aria-label={labels[key] + " - " + channel}
                checked={settings[key][channel]}
                disabled={busy || key === "security"}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    [key]: { ...settings[key], [channel]: e.target.checked },
                  })
                }
              />
            </label>
          ))}
        </div>
      ))}
      {error && <p role="alert">Chưa lưu được thay đổi. Hãy thử lại.</p>}
      <button
        type="button"
        className="nc-primary"
        onClick={() => void save()}
        disabled={busy}
      >
        {busy ? "Đang lưu…" : "Lưu cài đặt"}
      </button>
    </section>
  );
}
