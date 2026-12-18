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
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  centerRequest,
  type Campaign,
  type CampaignInput,
} from "@/features/notification/center-api";
import { getStoredSession } from "@/features/user/auth-client";
import { showToast } from "@/lib/toast";
import "@/styles/notification-center.css";

const audiences = {
  ALL: "Tất cả tài khoản",
  BUYER: "Người mua",
  SELLER: "Người bán",
  USER: "Một tài khoản",
  TIER: "Hạng thành viên",
};
const blank = {
  id: "",
  audience: "ALL",
  target: "",
  category: "SYSTEM",
  title: "",
  body: "",
  href: "",
  image: "",
  time: "",
};
export default function AdminNotifications() {
  const [form, setForm] = useState(blank);
  const [rows, setRows] = useState<Campaign[]>();
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [asOf, setAsOf] = useState(0);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const id = ++generation.current;
    try {
      const page = await centerRequest<Campaign[]>("campaigns");
      if (id === generation.current) {
        setAsOf(Date.now());
        setRows(page);
        setError(false);
      }
    } catch {
      if (id === generation.current) setError(true);
    }
  }, []);
  useEffect(() => {
    const start = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [load]);
  const field = (key: keyof typeof blank) => ({
    value: form[key],
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setForm({
        ...form,
        [key]: event.target.value,
        ...(key === "audience"
          ? { target: event.target.value === "TIER" ? "NEW" : "" }
          : {}),
      }),
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "draft";
    if (busy) return;
    if (!draft && form.time && Date.parse(form.time) <= Date.now()) {
      setMessage("Chọn thời gian trong tương lai hoặc bỏ trống để gửi ngay.");
      return;
    }
    const id = form.id || crypto.randomUUID();
    const payload: CampaignInput = {
      id,
      title: form.title,
      body: form.body,
      category: form.category,
      audience: form.audience,
      target: form.target || null,
      href: form.href,
      image: form.image,
      scheduledAt: draft
        ? null
        : new Date(form.time || Date.now()).toISOString(),
    };
    setBusy(true);
    setMessage("");
    setForm({ ...form, id });
    try {
      await centerRequest("campaigns", payload);
      setForm(blank);
      showToast(
        draft
          ? "Đã lưu bản nháp"
          : form.time
            ? "Đã lên lịch gửi"
            : "Đã đưa thông báo vào hàng đợi",
      );
      await load();
    } catch {
      setMessage(
        "Không lưu được thông báo. Kiểm tra người nhận, đường dẫn và lịch sử gửi trước khi thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nc nc-admin">
      <h1>Quản lý thông báo</h1>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>{form.id ? "Chỉnh sửa thông báo" : "Tạo thông báo"}</legend>
          <label>
            Tiêu đề
            <input required maxLength={120} {...field("title")} />
          </label>
          <label>
            Nội dung
            <textarea required rows={4} maxLength={1000} {...field("body")} />
          </label>
          <div className="nc-pair">
            <label>
              Danh mục
              <select {...field("category")}>
                <option value="SYSTEM">Hệ thống</option>
                <option value="PROMO">Khuyến mãi</option>
              </select>
            </label>
            <label>
              Người nhận
              <select {...field("audience")}>
                {Object.entries(audiences).map(([key, text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {form.audience === "USER" && (
            <label>
              ID tài khoản
              <input
                required
                placeholder="UUID của người nhận"
                {...field("target")}
              />
            </label>
          )}
          {form.audience === "TIER" && (
            <label>
              Hạng thành viên
              <select {...field("target")}>
                <option value="NEW">Mới</option>
                <option value="SILVER">Bạc</option>
                <option value="GOLD">Vàng</option>
                <option value="DIAMOND">Kim cương</option>
              </select>
            </label>
          )}
          <div className="nc-pair">
            <label>
              Đường dẫn nội bộ
              <input
                placeholder="/account/vouchers"
                maxLength={500}
                {...field("href")}
              />
            </label>
            <label>
              Ảnh trên website
              <input
                placeholder="/images/banner.webp"
                maxLength={500}
                {...field("image")}
              />
            </label>
          </div>
          <label>
            Thời gian gửi theo giờ địa phương (để trống để gửi ngay)
            <input type="datetime-local" {...field("time")} />
          </label>
          {message && <p role="alert">{message}</p>}
          <div className="nc-row">
            <button type="submit" value="draft">
              Lưu nháp
            </button>
            {form.id && (
              <button
                type="button"
                onClick={() => {
                  setForm(blank);
                  setMessage("");
                }}
              >
                Hủy chỉnh sửa
              </button>
            )}
            <button type="submit" value="send" className="nc-primary">
              {form.time ? "Lên lịch gửi" : "Gửi ngay"}
            </button>
          </div>
        </fieldset>
      </form>
      <div className="nc-row">
        <h2>Lịch sử và bản nháp</h2>
        <button type="button" onClick={() => void load()}>
          Làm mới
        </button>
      </div>
      {error ? (
        <div role="alert">
          Không tải được lịch sử.{" "}
          <button onClick={() => void load()}>Thử lại</button>
        </div>
      ) : !rows ? (
        <div className="nc-skeleton" aria-label="Đang tải lịch sử" />
      ) : !rows.length ? (
        <div className="nc-empty">Chưa có thông báo nào.</div>
      ) : (
        rows.map((row) => (
          <article key={row.id}>
            <div className="nc-copy">
              <strong>{row.content.title}</strong>
              <span>
                {audiences[row.audience as keyof typeof audiences]} {row.target}{" "}
                ·{" "}
                {!row.scheduledAt
                  ? "Bản nháp"
                  : row.completedAt
                    ? "Đã xử lý"
                    : Date.parse(row.scheduledAt) > asOf
                      ? "Đã lên lịch"
                      : "Đang xử lý"}{" "}
                {row.scheduledAt &&
                  new Date(row.scheduledAt).toLocaleString("vi-VN")}
              </span>
              <span>
                Đã nhận trên web: {row.sent} · Đã đọc: {row.read}
              </span>
            </div>
            {!row.scheduledAt &&
              row.authorId === getStoredSession()?.user.userId && (
                <button
                  onClick={() => {
                    setForm({
                      ...blank,
                      ...row.content,
                      id: row.id,
                      category: row.category,
                      audience: row.audience,
                      target: row.target ?? "",
                    });
                    setMessage("");
                    window.scrollTo(0, 0);
                  }}
                >
                  Chỉnh sửa
                </button>
              )}
          </article>
        ))
      )}
    </div>
  );
}
