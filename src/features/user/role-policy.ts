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

export interface SessionLike {
  user?: {
    role?: string | null;
    email?: string | null;
  } | null;
}

export function isAdminRole(role?: string | null): boolean {
  return typeof role === "string" && role.toUpperCase() === "ADMIN";
}

export function isAdminSession(session?: SessionLike | null): boolean {
  return isAdminRole(session?.user?.role);
}

export function canUseShoppingFeatures(session?: SessionLike | null): boolean {
  return !isAdminSession(session);
}

export function getAdminShoppingBlockedMessage(
  locale: "vi" | "en" = "vi",
): string {
  return locale === "en"
    ? "Administrator accounts cannot use shopping or cart features. Please sign in with a separate buyer account."
    : "Tài khoản quản trị không hỗ trợ chức năng mua sắm. Vui lòng đăng nhập bằng tài khoản người mua riêng.";
}

export function getAdminSellerBlockedMessage(
  locale: "vi" | "en" = "vi",
): string {
  return locale === "en"
    ? "Administrator accounts cannot open or manage a personal shop."
    : "Tài khoản quản trị không thể mở hoặc quản lý gian hàng bán hàng cá nhân.";
}

function isSafeRelativeRedirect(path: string | null | undefined): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  return trimmed.startsWith("/") && !trimmed.startsWith("//");
}

export function getPostLoginRedirect(
  role?: string | null,
  requestedRedirect?: string | null,
): string {
  if (isAdminRole(role)) {
    if (
      isSafeRelativeRedirect(requestedRedirect) &&
      requestedRedirect.startsWith("/admin")
    ) {
      return requestedRedirect;
    }
    return "/admin";
  }

  if (
    isSafeRelativeRedirect(requestedRedirect) &&
    !requestedRedirect.startsWith("/admin")
  ) {
    return requestedRedirect;
  }

  return "/";
}
