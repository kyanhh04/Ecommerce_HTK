"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";

const quickTags = [
  "Áo thun basic",
  "Tai nghe bluetooth",
  "Túi canvas",
  "Bàn phím cơ",
  "Bình giữ nhiệt",
  "Giày sneaker",
];

export function HomeSearch() {
  const router = useRouter();
  const { tx } = useI18n();
  const [query, setQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/products");
    }
  };

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
      <form className="home-search-form" onSubmit={handleSearch}>
        <svg
          aria-hidden="true"
          className="home-search-icon"
          fill="none"
          height="18"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
          viewBox="0 0 24 24"
          width="18"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" x2="16.65" y1="21" y2="16.65" />
        </svg>
        <input
          aria-label={tx("Tìm kiếm sản phẩm", "Search products")}
          className="home-search-input"
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tx("Tìm sản phẩm...", "Search products...")}
          type="text"
          value={query}
        />
        <button className="home-search-btn" type="submit">
          {tx("Tìm kiếm", "Search")}
        </button>
      </form>

      <div className="home-search-tags">
        <span style={{ fontWeight: 600 }}>{tx("Gợi ý:", "Suggestions:")}</span>
        {quickTags.map((tag) => (
          <Link
            className="home-search-tag"
            href={`/products?search=${encodeURIComponent(tag)}`}
            key={tag}
          >
            {tag}
          </Link>
        ))}
      </div>
    </div>
  );
}

