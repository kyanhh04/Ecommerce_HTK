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

// @vitest-environment jsdom
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastHost } from "@/components/toast-host";
import { toast } from "@/lib/toast";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
  vi.useRealTimers();
});

describe("<ToastHost /> unified notifications", () => {
  it("renders success and error toasts, deduplicates identical messages, and auto-dismisses after 3s", () => {
    vi.useFakeTimers();
    render(<ToastHost />);

    act(() => {
      toast.success("Đã thêm vào giỏ", {
        description: "1 × Áo sơ mi trắng",
        action: { label: "Xem giỏ hàng", href: "/cart" },
      });
      toast.success("Đã thêm vào giỏ", {
        description: "1 × Áo sơ mi trắng",
        action: { label: "Xem giỏ hàng", href: "/cart" },
      });
      toast.error("Không thể áp dụng mã giảm giá");
    });

    expect(screen.getAllByText("Đã thêm vào giỏ")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Xem giỏ hàng" })).toHaveAttribute(
      "href",
      "/cart",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Không thể áp dụng mã giảm giá",
    );

    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(screen.queryByText("Đã thêm vào giỏ")).not.toBeInTheDocument();
  });

  it("caps visible toasts at 3 and supports closing via X button and Escape key", () => {
    render(<ToastHost />);

    act(() => {
      toast.info("Thông báo 1");
      toast.info("Thông báo 2");
      toast.info("Thông báo 3");
      toast.info("Thông báo 4");
    });

    expect(screen.queryByText("Thông báo 1")).not.toBeInTheDocument();
    expect(screen.getByText("Thông báo 2")).toBeInTheDocument();
    expect(screen.getByText("Thông báo 4")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText("Thông báo 4")).not.toBeInTheDocument();

    const closeButtons = screen.getAllByRole("button", {
      name: "Đóng thông báo",
    });
    fireEvent.click(closeButtons[0]);
    expect(screen.queryByText("Thông báo 2")).not.toBeInTheDocument();
  });
});

