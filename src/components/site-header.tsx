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

import React, { useState, useMemo, useSyncExternalStore, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { getPublicShops } from "@/features/catalog/data";
import type {
  ImageSearchPage,
  PublicShopInfo,
  SearchSuggestionsResult,
} from "@/features/catalog/types";
import { ImageSearchPanel } from "@/features/catalog/image-search-panel";
import {
  clearSuggestionHistory,
  getHeaderSuggestions,
  getPersonalizationServerSnapshot,
  getPersonalizationSnapshot,
  subscribePersonalizationPreference,
  trackProductBehaviorEvent,
} from "@/features/catalog/recommendation-client";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import {
  getSessionAccessToken,
  hasAuthSession,
  logoutUser,
  syncSessionUserProfile,
  type AuthSession,
} from "@/features/user/auth-client";
import { isAdminSession } from "@/features/user/role-policy";
import { getMyShop, type SellerShop } from "@/features/shop/data";
import {
  subscribeToCart,
  getCartCountSnapshot,
  getCartServerSnapshot,
} from "@/features/order/cart-client";
import { useNotificationUnreadCount } from "@/features/notification/notification-client";
import { formatVnd } from "@/lib/format";
import {
  getLocaleServerSnapshot,
  getLocaleSnapshot,
  setStoredLocale,
  subscribeToLocale,
  translate,
  type SupportedLocale,
} from "@/lib/i18n/client";

const RECENT_SEARCHES_KEY = "app_recent_searches";

function subscribeToRecentSearches(callback: () => void) {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("recent-searches-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("recent-searches-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

function getRecentSearchesSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  return localStorage.getItem(RECENT_SEARCHES_KEY) || "[]";
}

function getRecentSearchesServerSnapshot(): string {
  return "[]";
}

function saveRecentSearchTerm(term: string) {
  if (typeof window === "undefined") return;
  const clean = term.trim();
  if (!clean) return;
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const prev = raw ? (JSON.parse(raw) as string[]) : [];
    const next = [
      clean,
      ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 5);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("recent-searches-changed"));
  } catch {
    // ignore storage errors
  }
}

function clearRecentSearchTerms() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
    window.dispatchEvent(new Event("recent-searches-changed"));
  } catch {
    // ignore storage errors
  }
}

function normalizeViText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .trim();
}

// Subscribe to auth changes
function subscribeToAuth(callback: () => void) {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("auth-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

function getAuthSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("app_auth_session");
}

function getAuthServerSnapshot(): null {
  return null;
}

export function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isImageSearchOpen, setIsImageSearchOpen] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [suggestionResult, setSuggestionResult] = useState<{
    owner: string;
    data: SearchSuggestionsResult;
  } | null>(null);
  const [publicShops, setPublicShops] = useState<PublicShopInfo[]>([]);
  const hasLoadedShopsRef = useRef(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const rawRecentSearches = useSyncExternalStore(
    subscribeToRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot,
  );

  const recentSearches = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(rawRecentSearches);
      return Array.isArray(parsed)
        ? parsed.filter((s): s is string => typeof s === "string")
        : [];
    } catch {
      return [];
    }
  }, [rawRecentSearches]);

  const rawLocale = useSyncExternalStore(
    subscribeToLocale,
    getLocaleSnapshot,
    getLocaleServerSnapshot,
  );
  const currentLocale = (rawLocale === "en" ? "en" : "vi") as SupportedLocale;

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setIsLangMenuOpen(false);
      }
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
        setIsImageSearchOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
        setIsImageSearchOpen(false);
        setIsUserMenuOpen(false);
        setIsLangMenuOpen(false);
      }
    }
    if (isUserMenuOpen || isLangMenuOpen || isSearchOpen || isImageSearchOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isUserMenuOpen, isLangMenuOpen, isSearchOpen, isImageSearchOpen]);

  const matchedShops = useMemo(() => {
    const clean = normalizeViText(searchQuery);
    if (!clean) return publicShops.slice(0, 3);
    const tokens = clean.split(/[^a-z0-9]+/).filter(Boolean);
    if (tokens.length === 0) return [];
    return publicShops
      .filter((s) => {
        const words = normalizeViText(`${s.name} ${s.slug}`)
          .split(/[^a-z0-9]+/)
          .filter(Boolean);
        return tokens.every((tok) =>
          tok.length <= 3
            ? words.some((w) => w === tok)
            : words.some((w) => w === tok || w.startsWith(tok)),
        );
      })
      .slice(0, 3);
  }, [publicShops, searchQuery]);

  const rawSession = useSyncExternalStore(
    subscribeToAuth,
    getAuthSnapshot,
    getAuthServerSnapshot,
  );

  const rawCartCount = useSyncExternalStore(
    subscribeToCart,
    getCartCountSnapshot,
    getCartServerSnapshot,
  );
  const cartCount = parseInt(rawCartCount || "0", 10) || 0;

  const activeSession = useMemo<AuthSession | null>(() => {
    if (!rawSession) return null;
    try {
      return JSON.parse(rawSession) as AuthSession;
    } catch {
      return null;
    }
  }, [rawSession]);

  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [myShop, setMyShop] = useState<SellerShop | null>(null);
  const [hasCheckedShop, setHasCheckedShop] = useState(false);

  const isAuthenticated = hasAuthSession(activeSession);
  const sessionAccessToken = getSessionAccessToken(activeSession);
  const sessionUserId = activeSession?.user?.userId || "";
  const isAdmin = isAdminSession(activeSession);
  const personalized = useSyncExternalStore(
    subscribePersonalizationPreference,
    getPersonalizationSnapshot,
    getPersonalizationServerSnapshot,
  );
  const personalUserId = personalized && isAuthenticated && !isAdmin ? sessionUserId : "";
  const suggestions = suggestionResult?.owner === personalUserId &&
    suggestionResult.data.query === searchQuery.trim() ? suggestionResult.data : null;

  // Load real search recommendations from Catalog API + Shop API when search bar is active
  useEffect(() => {
    if (!personalUserId) clearSuggestionHistory();
    if (!isSearchOpen) return;
    const controller = new AbortController();
    let active = true;

    if (!hasLoadedShopsRef.current) {
      void getPublicShops().then((items) => {
        if (active) {
          hasLoadedShopsRef.current = true;
          setPublicShops(items);
        }
      });
    }

    const timer = setTimeout(() => {
      setIsLoadingSuggestions(true);
      void getHeaderSuggestions(
        searchQuery,
        personalUserId,
        sessionAccessToken,
        controller.signal,
      )
        .then((res) => {
          if (active) setSuggestionResult({ owner: personalUserId, data: res });
        })
        .catch(() => {
          if (active) setSuggestionResult(null);
        })
        .finally(() => {
          if (active) setIsLoadingSuggestions(false);
        });
    }, 160);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [isSearchOpen, searchQuery, personalUserId, sessionAccessToken]);

  // Pending shop owners can still have the BUYER role.
  const hasShopSession =
    activeSession?.user?.role === "SELLER" || Boolean(activeSession?.user?.shop?.shopId);

  useEffect(() => {
    if (!isAuthenticated) return;
    void syncSessionUserProfile();
  }, [isAuthenticated, sessionUserId]);

  const unreadNotificationCount = useNotificationUnreadCount(isAuthenticated);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !sessionUserId || isAdmin || !hasShopSession) {
      Promise.resolve().then(() => {
        if (!active) return;
        setMyShop(null);
        setHasCheckedShop(true);
      });
      return () => {
        active = false;
      };
    }

    getMyShop(sessionAccessToken)
      .then((shop) => {
        if (!active) return;
        setMyShop(shop && shop.status !== "DELETED" ? shop : null);
        setHasCheckedShop(true);
      })
      .catch(() => {
        if (!active) return;
        setMyShop(null);
        setHasCheckedShop(true);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, sessionAccessToken, sessionUserId, isAdmin, hasShopSession]);

  const rawHeaderAvatar = activeSession?.user?.avatarUrl;
  const headerAvatarSrc =
    rawHeaderAvatar && rawHeaderAvatar !== failedAvatarUrl
      ? rawHeaderAvatar
      : "/images/user-avatar.png";

  const sellerLinkState = useMemo(() => {
    if (!activeSession) {
      return {
        hasRegisteredShop: false,
        href: "/login?redirect=/seller/register",
        label: translate("header.register_shop", currentLocale),
      };
    }

    if (hasCheckedShop) {
      if (!myShop) {
        return {
          hasRegisteredShop: false,
          href: "/seller/register",
          label: translate("header.register_shop", currentLocale),
        };
      }
      if (myShop.status === "PENDING") {
        return {
          hasRegisteredShop: true,
          href: "/seller",
          label: translate("header.pending_shop", currentLocale),
        };
      }
      return {
        hasRegisteredShop: true,
        href: "/seller",
        label: translate("header.seller_channel", currentLocale),
      };
    }

    const fallbackRegistered =
      activeSession.user?.role === "SELLER" ||
      activeSession.user?.shop?.status === "ACTIVE";
    return fallbackRegistered
      ? {
          hasRegisteredShop: true,
          href: "/seller",
          label: translate("header.seller_channel", currentLocale),
        }
      : {
          hasRegisteredShop: false,
          href: "/seller/register",
          label: translate("header.register_shop", currentLocale),
        };
  }, [activeSession, hasCheckedShop, myShop, currentLocale]);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
      router.push("/login");
      router.refresh();
    }
  };

  const navigateSearchTerm = (term: string) => {
    const trimmed = term.trim();
    setSearchQuery(trimmed);
    setIsSearchOpen(false);
    if (trimmed) {
      saveRecentSearchTerm(trimmed);
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/products");
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateSearchTerm(searchQuery);
  };

  // Hide header on login, register, admin portal, and dedicated checkout screens
  if (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname?.startsWith("/login/") ||
    pathname?.startsWith("/register/") ||
    pathname?.startsWith("/admin") ||
    pathname === "/checkout" ||
    pathname?.startsWith("/checkout/") ||
    pathname?.startsWith("/checkouts/") ||
    (pathname?.startsWith("/seller") && pathname !== "/seller/register")
  ) {
    return null;
  }

  return (
    <header className="craft-header">
      {/* 1. TOP UTILITY BAR (SHOPEE STYLE - SELLER & SUPPORT) */}
      <div className="craft-header-topbar">
        <div className="craft-header-topbar-inner">
          <div className="craft-topbar-left">
            {!isAdmin && (
              <>
                <Link className="craft-topbar-link" href={sellerLinkState.href}>
                  {sellerLinkState.label}
                </Link>
                <span className="craft-topbar-sep">|</span>
              </>
            )}
            <span className="craft-topbar-connect-label">
              {translate("header.connect", currentLocale)}
            </span>
            <div className="craft-topbar-socials">
              <a
                aria-label="Facebook HTK"
                className="craft-social-link"
                href="https://facebook.com"
                rel="noreferrer"
                target="_blank"
                title="Facebook HTK"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt="Facebook"
                  className="craft-social-img"
                  height={16}
                  src="/images/facebook-icon.svg"
                  width={16}
                />
              </a>
              <a
                aria-label="Zalo HTK"
                className="craft-social-link"
                href="https://zalo.me"
                rel="noreferrer"
                target="_blank"
                title="Zalo HTK"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt="Zalo"
                  className="craft-social-img"
                  height={16}
                  src="/images/zalo-icon.svg"
                  width={16}
                />
              </a>
            </div>
          </div>
          <div className="craft-topbar-right">
            <span className="craft-topbar-text">
              {translate("header.hotline", currentLocale)}
            </span>
            <span className="craft-topbar-sep">|</span>

            {/* Language Selector Dropdown matching media_1794818949564_5448dc7e.png */}
            <div className="craft-lang-dropdown-wrap" ref={langMenuRef}>
              <button
                aria-expanded={isLangMenuOpen}
                aria-haspopup="true"
                aria-label={translate("header.select_language", currentLocale)}
                className="craft-lang-trigger-btn"
                onClick={() => setIsLangMenuOpen((prev) => !prev)}
                type="button"
              >
                <svg
                  className="craft-lang-globe-icon"
                  fill="none"
                  height="14"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" x2="22" y1="12" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>{currentLocale === "vi" ? "Tiếng Việt" : "English"}</span>
                <svg
                  className={`craft-lang-chevron ${isLangMenuOpen ? "open" : ""}`}
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {isLangMenuOpen && (
                <div className="craft-lang-dropdown-menu" role="menu">
                  <button
                    className={`craft-lang-menu-item ${currentLocale === "vi" ? "active" : ""}`}
                    onClick={() => {
                      setStoredLocale("vi");
                      setIsLangMenuOpen(false);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <span className="craft-lang-flag">VI</span>
                    <span className="craft-lang-label">Tiếng Việt</span>
                    {currentLocale === "vi" && <span className="craft-lang-check">✓</span>}
                  </button>
                  <button
                    className={`craft-lang-menu-item ${currentLocale === "en" ? "active" : ""}`}
                    onClick={() => {
                      setStoredLocale("en");
                      setIsLangMenuOpen(false);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <span className="craft-lang-flag">EN</span>
                    <span className="craft-lang-label">English</span>
                    {currentLocale === "en" && <span className="craft-lang-check">✓</span>}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. MAIN HEADER (LOGO + SEARCH + ACTIONS) */}
      <div className="craft-header-main">
        <div className="craft-header-inner">
          {/* Brand Logo */}
          <Link
            className="craft-brand"
            href="/"
            title={currentLocale === "en" ? "HTK Home" : "Trang chủ HTK"}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="HTK"
              className="craft-brand-logo-img"
              src="/images/htk-logo.png"
            />
          </Link>

          {/* Search Bar */}
          <div className="craft-search-container" ref={searchContainerRef}>
            <form className="craft-search-form" onSubmit={handleSearchSubmit}>
              <input
                aria-autocomplete="list"
                aria-controls="craft-search-suggestions"
                aria-expanded={isSearchOpen}
                aria-label={translate("header.search_placeholder", currentLocale)}
                autoComplete="off"
                className="craft-search-input"
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                  setIsImageSearchOpen(false);
                }}
                onFocus={() => {
                  setIsSearchOpen(true);
                  setIsImageSearchOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setIsSearchOpen(false);
                    setIsImageSearchOpen(false);
                  }
                }}
                placeholder={translate("header.search_placeholder", currentLocale)}
                role="combobox"
                type="text"
                value={searchQuery}
              />
              <button
                aria-expanded={isImageSearchOpen}
                aria-label={
                  currentLocale === "en" ? "Search by image" : "Tìm kiếm bằng hình ảnh"
                }
                className={`craft-image-search-trigger ${isImageSearchOpen ? "active" : ""}`}
                onClick={() => {
                  setIsSearchOpen(false);
                  setIsImageSearchOpen((prev) => !prev);
                }}
                title={
                  currentLocale === "en" ? "Search by image" : "Tìm kiếm bằng hình ảnh"
                }
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </button>
              <button
                aria-label={translate("header.search_btn", currentLocale)}
                className="craft-search-btn"
                type="submit"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" x2="16.65" y1="21" y2="16.65" />
                </svg>
              </button>
            </form>

            {isSearchOpen && (
              <div
                aria-label={translate("header.keyword_suggestions", currentLocale)}
                className="craft-search-dropdown"
                id="craft-search-suggestions"
                role="region"
              >
                {!searchQuery.trim() && recentSearches.length > 0 && (
                  <div className="craft-search-section">
                    <div className="craft-search-section-head">
                      <span>{translate("header.recent_searches", currentLocale)}</span>
                      <button
                        className="craft-search-clear-btn"
                        onClick={clearRecentSearchTerms}
                        type="button"
                      >
                        {translate("header.clear_all", currentLocale)}
                      </button>
                    </div>
                    <div className="craft-search-chips">
                      {recentSearches.map((term) => (
                        <button
                          className="craft-search-chip"
                          key={term}
                          onClick={() => navigateSearchTerm(term)}
                          type="button"
                        >
                          <svg
                            fill="none"
                            height="12"
                            stroke="currentColor"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="12"
                          >
                            <circle cx="12" cy="12" r="9" />
                            <polyline points="12 7 12 12 15 14" />
                          </svg>
                          <span>{term}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {suggestions?.keywords && suggestions.keywords.length > 0 && (
                  <div className="craft-search-section">
                    <div className="craft-search-section-head">
                      <span>
                        {searchQuery.trim()
                          ? translate("header.keyword_suggestions", currentLocale)
                          : translate("header.trending_searches", currentLocale)}
                      </span>
                    </div>
                    {!searchQuery.trim() ? (
                      <div className="craft-search-chips">
                        {suggestions.keywords.map((kw) => (
                          <button
                            className="craft-search-chip"
                            key={kw}
                            onClick={() => navigateSearchTerm(kw)}
                            type="button"
                          >
                            {kw}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="craft-search-suggest-list">
                        {suggestions.keywords.map((kw) => (
                          <button
                            className="craft-search-suggest-row"
                            key={kw}
                            onClick={() => navigateSearchTerm(kw)}
                            type="button"
                          >
                            <svg
                              fill="none"
                              height="14"
                              stroke="#64748b"
                              strokeWidth="2"
                              viewBox="0 0 24 24"
                              width="14"
                            >
                              <circle cx="11" cy="11" r="8" />
                              <line x1="21" x2="16.65" y1="21" y2="16.65" />
                            </svg>
                            <span>{kw}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {matchedShops.length > 0 && (
                  <div className="craft-search-section">
                    <div className="craft-search-section-head">
                      <span>{translate("header.suggested_shops", currentLocale)}</span>
                    </div>
                    <div className="craft-search-chips">
                      {matchedShops.map((shopItem) => (
                        <Link
                          className="craft-search-chip"
                          href={`/shops/${shopItem.slug || shopItem.id}`}
                          key={shopItem.id}
                          onClick={() => setIsSearchOpen(false)}
                        >
                          <svg
                            fill="none"
                            height="12"
                            stroke="#0b5751"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="12"
                          >
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                            <polyline points="9 22 9 12 15 12 15 22" />
                          </svg>
                          <span>{shopItem.name}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                <div className="craft-search-section">
                  <div className="craft-search-section-head">
                    <span>
                      {searchQuery.trim()
                        ? translate("header.suggested_products", currentLocale)
                        : translate("header.featured_suggestions", currentLocale)}
                    </span>
                    {isLoadingSuggestions && (
                      <span style={{ textTransform: "none", fontWeight: 500 }}>
                        {translate("header.loading", currentLocale)}
                      </span>
                    )}
                  </div>

                  {suggestions?.products && suggestions.products.length > 0 ? (
                    <div className="craft-search-product-list">
                      {suggestions.products.map((item) => (
                        <Link
                          className="craft-search-product-row"
                          href={`/products/${item.productId}`}
                          key={item.productId}
                          onClick={() => {
                            trackProductBehaviorEvent({
                              type: "product.clicked.v1",
                              productId: item.productId,
                            });
                            setIsSearchOpen(false);
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            alt={item.name}
                            className="craft-search-product-thumb"
                            src={
                              item.imageUrls?.[0] ||
                              "/images/hero-collection-clean.jpg"
                            }
                          />
                          <div className="craft-search-product-meta">
                            <span className="craft-search-product-name">
                              {item.name}
                            </span>
                            <div className="craft-search-product-sub">
                              <span className="craft-search-product-price">
                                {formatVnd(item.minPriceVnd)}
                              </span>
                              {item.originalPriceVnd &&
                                item.originalPriceVnd > item.minPriceVnd && (
                                  <span className="craft-search-product-old">
                                    {formatVnd(item.originalPriceVnd)}
                                  </span>
                                )}
                              {item.categoryName && (
                                <span>• {item.categoryName}</span>
                              )}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    !isLoadingSuggestions && (
                      <p
                        style={{
                          margin: "4px 0",
                          fontSize: 12.5,
                          color: "#64748b",
                        }}
                      >
                        {searchQuery.trim()
                          ? translate("header.no_results", currentLocale, {
                            query: searchQuery.trim(),
                          })
                          : translate("header.search_hint", currentLocale)}
                      </p>
                    )
                  )}
                </div>

                {searchQuery.trim() && (
                  <Link
                    className="craft-search-footer-link"
                    href={`/products?search=${encodeURIComponent(
                      searchQuery.trim(),
                    )}`}
                    onClick={() => {
                      saveRecentSearchTerm(searchQuery);
                      setIsSearchOpen(false);
                    }}
                  >
                    <span>
                      {translate("header.view_all_results", currentLocale, {
                        query: searchQuery.trim(),
                      })}
                    </span>
                  </Link>
                )}
              </div>
            )}

            {isImageSearchOpen && (
              <ImageSearchPanel
                loginRedirectPath={pathname || "/search?mode=image"}
                onClose={() => setIsImageSearchOpen(false)}
                onResult={(result: ImageSearchPage) => {
                  setIsImageSearchOpen(false);
                  setIsSearchOpen(false);
                  router.push(`/search?imageQueryId=${encodeURIComponent(result.queryId)}`);
                }}
                variant="popover"
              />
            )}
          </div>

          {/* Right Header Actions */}
          <div className="craft-header-actions">
            {activeSession ? (
              <div className="craft-user-menu" ref={userMenuRef}>
                <button
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="true"
                  className="craft-user-profile-btn"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  title={activeSession.user.email}
                  type="button"
                >
                  <div className="craft-user-avatar-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      alt={activeSession.user.fullName || "Avatar"}
                      className="craft-user-avatar-img"
                      onError={() => {
                        if (rawHeaderAvatar) {
                          setFailedAvatarUrl(rawHeaderAvatar);
                        }
                      }}
                      src={headerAvatarSrc}
                    />
                  </div>
                  <span className="craft-user-name">
                    {activeSession.user.fullName || activeSession.user.email}
                  </span>
                  <svg
                    className={`craft-user-chevron ${isUserMenuOpen ? "open" : ""}`}
                    fill="none"
                    height="12"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    width="12"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {isUserMenuOpen && (
                  <div className="craft-user-dropdown" role="menu">
                    <Link
                      className="craft-user-dropdown-item"
                      href="/account"
                      onClick={() => setIsUserMenuOpen(false)}
                      role="menuitem"
                    >
                      <svg
                        fill="none"
                        height="16"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        width="16"
                      >
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span>{translate("header.my_account", currentLocale)}</span>
                    </Link>

                    {!isAdmin && (
                      <>
                        <Link
                          className="craft-user-dropdown-item"
                          href="/account/orders"
                          onClick={() => setIsUserMenuOpen(false)}
                          role="menuitem"
                        >
                          <svg
                            fill="none"
                            height="16"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="16"
                          >
                            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <path d="M16 10a4 4 0 0 1-8 0" />
                          </svg>
                          <span>{translate("header.my_orders", currentLocale)}</span>
                        </Link>

                        <Link
                          className="craft-user-dropdown-item"
                          href="/account/loyalty"
                          onClick={() => setIsUserMenuOpen(false)}
                          role="menuitem"
                        >
                          <svg
                            fill="none"
                            height="16"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="16"
                          >
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 7v10M9 10h6" />
                          </svg>
                          <span>{currentLocale === "en" ? "Loyalty points" : "Điểm tích lũy"}</span>
                        </Link>

                        <Link
                          className="craft-user-dropdown-item"
                          href="/messages"
                          onClick={() => setIsUserMenuOpen(false)}
                          role="menuitem"
                        >
                          <svg
                            fill="none"
                            height="16"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="16"
                          >
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                          </svg>
                          <span>{currentLocale === "en" ? "Messages" : "Tin nhắn"}</span>
                        </Link>

                        <Link
                          className="craft-user-dropdown-item"
                          href={sellerLinkState.href}
                          onClick={() => setIsUserMenuOpen(false)}
                          role="menuitem"
                        >
                          <svg
                            fill="none"
                            height="16"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="16"
                          >
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                            <polyline points="9 22 9 12 15 12 15 22" />
                          </svg>
                          <span>{sellerLinkState.label}</span>
                        </Link>
                      </>
                    )}

                    {isAdmin && (
                      <Link
                        className="craft-user-dropdown-item"
                        href="/admin"
                        onClick={() => setIsUserMenuOpen(false)}
                        role="menuitem"
                      >
                        <svg
                          fill="none"
                          height="16"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                          width="16"
                        >
                          <rect height="7" width="7" x="3" y="3" />
                          <rect height="7" width="7" x="14" y="3" />
                          <rect height="7" width="7" x="14" y="14" />
                          <rect height="7" width="7" x="3" y="14" />
                        </svg>
                        <span>{translate("header.admin_portal", currentLocale)}</span>
                      </Link>
                    )}

                    <div className="craft-user-dropdown-divider" />

                    <button
                      className="craft-user-dropdown-item logout"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        handleLogout();
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <svg
                        fill="none"
                        height="16"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        width="16"
                      >
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" x2="9" y1="12" y2="12" />
                      </svg>
                      <span>{translate("header.logout", currentLocale)}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="craft-auth-links">
                <Link className="craft-auth-link" href="/login">
                  {translate("header.login_register", currentLocale)}
                </Link>
              </div>
            )}

            {/* Notification Icon */}
            <Link
              aria-label={translate("header.notifications", currentLocale)}
              className="craft-icon-btn"
              href="/account/notifications"
              title={translate("header.notifications", currentLocale)}
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="19"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
                width="19"
              >
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadNotificationCount > 0 && (
                <span className="craft-dot-badge" />
              )}
            </Link>

            {/* Shopping Cart Icon with Count Badge (hidden for ADMIN accounts) */}
            {!isAdmin && (
              <Link
                aria-label={translate("header.view_cart", currentLocale)}
                className="craft-cart-btn"
                href="/cart"
                onNavigate={() => {
                  if (pathname === "/cart") {
                    window.dispatchEvent(new Event("cart-opened-from-header"));
                  }
                }}
                title={translate("header.cart", currentLocale)}
              >
                <div className="craft-cart-icon-wrap">
                  <svg
                    fill="none"
                    height="22"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="22"
                  >
                    <circle cx="9" cy="21" r="1" />
                    <circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6" />
                  </svg>
                  <span className="craft-cart-count">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                </div>
              </Link>
            )}
          </div>
        </div>
      </div>
      <LogoutConfirmModal
        loading={isLoggingOut}
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => void confirmLogout()}
        open={showLogoutConfirm}
      />
    </header>
  );
}
