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

export type ToastTone = "default" | "success" | "error";

export interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ToastOptions {
  tone?: ToastTone;
  description?: string;
  durationMs?: number;
  action?: ToastAction;
}

export interface ToastItem {
  id: string;
  message: string;
  description?: string;
  tone: ToastTone;
  durationMs: number;
  action?: ToastAction;
  createdAt: number;
}

type ToastListener = (event: ToastBusEvent) => void;

export type ToastBusEvent =
  | { type: "ADD"; item: ToastItem }
  | { type: "DISMISS"; id?: string };

const DEFAULT_DURATION_MS = 3000;
const listeners = new Set<ToastListener>();
let toastSequence = 0;

const ERROR_PATTERNS = [
  /không thể/i,
  /thất bại/i,
  /\blỗi\b/i,
  /không hợp lệ/i,
  /chưa thể/i,
  /vui lòng/i,
  /bắt buộc/i,
  /hết hàng/i,
  /vượt quá/i,
  /không đủ/i,
  /không tìm thấy/i,
  /tối đa/i,
  /tối thiểu/i,
  /cần nhập/i,
  /nhập đủ/i,
  /\bfailed\b/i,
  /\berror\b/i,
  /\binvalid\b/i,
  /\bcannot\b/i,
  /\bcould not\b/i,
  /\bunable\b/i,
  /\bplease\b/i,
  /\brequired\b/i,
];

function inferTone(message: string): ToastTone {
  for (const pattern of ERROR_PATTERNS) {
    if (pattern.test(message)) {
      return "error";
    }
  }
  return "success";
}

function stripLeadingSymbols(raw: string): string {
  return raw
    .replace(/^[\s✓✔✅❌⚠️🔔🎉🔥✨👍•\-–—]+/u, "")
    .trim();
}

function emit(event: ToastBusEvent): void {
  listeners.forEach((listener) => listener(event));
}

export function subscribeToToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function showToast(message: string, options?: ToastOptions): string {
  const cleaned = stripLeadingSymbols(message);
  if (!cleaned) return "";

  const id = `htk-toast-${Date.now()}-${++toastSequence}`;
  const item: ToastItem = {
    id,
    message: cleaned,
    description: options?.description?.trim() || undefined,
    tone: options?.tone ?? inferTone(cleaned),
    durationMs: options?.durationMs ?? DEFAULT_DURATION_MS,
    action: options?.action,
    createdAt: Date.now(),
  };

  emit({ type: "ADD", item });
  return id;
}

export const toast = {
  show: showToast,
  success: (message: string, options?: Omit<ToastOptions, "tone">) =>
    showToast(message, { ...options, tone: "success" }),
  error: (message: string, options?: Omit<ToastOptions, "tone">) =>
    showToast(message, { ...options, tone: "error" }),
  info: (message: string, options?: Omit<ToastOptions, "tone">) =>
    showToast(message, { ...options, tone: "default" }),
  dismiss: (id?: string) => emit({ type: "DISMISS", id }),
};

