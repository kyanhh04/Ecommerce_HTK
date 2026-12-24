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

import { useEffect, useRef, useState, type FormEvent } from "react";
import { GatewayError } from "@/lib/api/client";
import { createIdempotencyKey } from "@/features/order/data";
import { formatVND } from "@/lib/format";
import type { SupportedLocale } from "@/lib/i18n/client";
import {
  formatDateTimeLocale,
  formatShortOrderId,
} from "./seller-dashboard-helpers";
import {
  getSellerWallet,
  pageSize,
  requestSellerWithdrawal,
  type WalletAmounts,
} from "./seller-wallet-api";
import "@/styles/seller-wallet.css";

type WalletData = Awaited<ReturnType<typeof getSellerWallet>>;
type Props = {
  shopId: string;
  active: boolean;
  locale: SupportedLocale;
  tx: (vi: string, en: string) => string;
};

export function SellerWalletPanel({ shopId, active, locale, tx }: Props) {
  const [data, setData] = useState<WalletData | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [showRequests, setShowRequests] = useState(false);
  const [page, setPage] = useState(1);
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const attempt = useRef<{ amount: number; key: string } | null>(null);
  const sending = useRef(false);

  const labels: Record<keyof WalletAmounts, string> = {
    availableVnd: tx("Khả dụng", "Available"),
    pendingVnd: tx("Chờ đối soát", "Pending settlement"),
    heldVnd: tx("Tạm giữ", "On hold"),
    withdrawingVnd: tx("Đang rút", "Withdrawing"),
    paidVnd: tx("Đã chi", "Paid out"),
    debtVnd: tx("Công nợ", "Outstanding debt"),
  };
  const keys = Object.keys(labels) as (keyof WalletAmounts)[];
  const kinds: Record<string, string> = {
    OPENING: tx("Số dư đầu kỳ", "Opening balance"),
    ORDER: tx("Ghi nhận đơn", "Order recorded"),
    AVAILABLE: tx("Đủ điều kiện rút", "Funds released"),
    HOLD: tx("Tạm giữ", "Hold"),
    UNHOLD: tx("Bỏ tạm giữ", "Hold removed"),
    RESERVE: tx("Yêu cầu rút", "Withdrawal requested"),
    RELEASE: tx("Hoàn tiền đã giữ", "Reservation released"),
    PAYOUT: tx("Chi trả", "Payout"),
    ADJUSTMENT: tx("Điều chỉnh", "Adjustment"),
  };

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    const load = async () => {
      try {
        const result = await getSellerWallet(shopId, page, controller.signal);
        if (controller.signal.aborted) return;
        setData(result);
        setFailed(false);
        if (
          result.summary.withdrawingVnd ||
          result.requests.some((r) => r.status === "PENDING")
        ) {
          timer = window.setTimeout(load, 5000);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [shopId, page, revision]);

  function refresh(nextPage = page) {
    setData(null);
    setFailed(false);
    setPage(nextPage);
    setRevision((n) => n + 1);
  }

  const limit = data?.summary.maxWithdrawalVnd ?? 0;
  const demo = data?.summary.payoutMode === "SIMULATOR";
  const canWithdraw = demo && active && limit > 0 && !submitting && !failed;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWithdraw || sending.current) return;
    const value = Number(amount);
    setNotice("");
    if (
      !/^\d+$/.test(amount) ||
      !Number.isSafeInteger(value) ||
      value < 1 ||
      value > limit
    ) {
      setError(
        tx(
          `Nhập số nguyên từ 1 đến ${formatVND(limit)}.`,
          `Enter a whole amount from 1 to ${formatVND(limit)}.`,
        ),
      );
      return;
    }
    setSubmitting(true);
    sending.current = true;
    setError("");
    try {
      // A retry after a lost response must not reserve the same amount twice.
      if (attempt.current?.amount !== value)
        attempt.current = { amount: value, key: createIdempotencyKey() };
      const result = await requestSellerWithdrawal(
        shopId,
        value,
        attempt.current.key,
      );
      attempt.current = null;
      setAmount("");
      setNotice(
        tx(
          `Đã gửi yêu cầu rút mô phỏng ${formatVND(result.amountVnd)}.`,
          `Simulation requested for ${formatVND(result.amountVnd)}.`,
        ),
      );
      setShowRequests(true);
      refresh(1);
    } catch (err) {
      setError(
        err instanceof GatewayError && err.status === 409
          ? tx(
              "Số dư đã thay đổi. Cập nhật ví rồi thử lại.",
              "Balance changed. Refresh your wallet and try again.",
            )
          : tx(
              "Chưa xác nhận được yêu cầu. Kiểm tra lịch sử hoặc thử lại.",
              "Request not confirmed. Check your history or retry.",
            ),
      );
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  const hasNext =
    data &&
    (showRequests
      ? page * pageSize < data.total
      : data.entries.length === pageSize);
  return (
    <section
      className="seller-wallet"
      aria-label={tx("Ví gian hàng", "Shop wallet")}
    >
      <div className="sw-heading">
        <h2>{tx("Ví gian hàng", "Shop wallet")}</h2>
        <button type="button" disabled={submitting} onClick={() => refresh()}>
          {failed
            ? tx("Thử lại", "Retry")
            : tx("Cập nhật ví", "Refresh wallet")}
        </button>
      </div>
      <p>
        {tx(
          "Phí sàn 5% trên tiền hàng sau giảm giá của shop. Tiền có thể rút sau 72 giờ kể từ khi giao thành công nếu đã đủ tiền đối soát và không có tranh chấp hoặc hoàn tiền.",
          "The 5% fee applies to merchandise after shop discounts. Funds become available 72 hours after delivery once reconciled, unless disputed or refunded.",
        )}
      </p>
      {notice && <p role="status">{notice}</p>}
      {failed ? (
        <p role="alert">
          {tx(
            "Không tải được ví. Hãy thử lại.",
            "Could not load wallet. Please retry.",
          )}
        </p>
      ) : !data ? (
        <div role="status" className="sw-skeleton">
          {tx("Đang tải ví…", "Loading wallet…")}
        </div>
      ) : (
        <>
          <dl className="sw-balances">
            {keys.map((k) => (
              <div key={k}>
                <dt>{labels[k]}</dt>
                <dd>{formatVND(data.summary[k])}</dd>
              </div>
            ))}
          </dl>
          {demo && active ? (
            <form onSubmit={submit}>
              <label htmlFor="sw-amount">
                {tx("Số tiền rút (đồng)", "Withdrawal amount (VND)")}
              </label>
              <div className="sw-controls">
                <input
                  id="sw-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  value={amount}
                  disabled={!canWithdraw}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setError("");
                  }}
                  aria-describedby="sw-help sw-error"
                  aria-invalid={!!error}
                />
                <button
                  type="button"
                  disabled={!canWithdraw}
                  onClick={() => {
                    setAmount(String(limit));
                    setError("");
                  }}
                >
                  {tx("Tối đa", "Maximum")}
                </button>
                <button
                  type="submit"
                  disabled={!canWithdraw}
                  className="sw-submit"
                >
                  {submitting
                    ? tx("Đang gửi…", "Sending…")
                    : tx("Rút tiền mô phỏng", "Simulate withdrawal")}
                </button>
              </div>
              <span id="sw-error" role="alert">
                {error}
              </span>
              <p id="sw-help">
                {tx(
                  `Tối đa ${formatVND(limit)} mỗi lần. Chỉ mô phỏng, không chuyển tiền qua ngân hàng.`,
                  `Up to ${formatVND(limit)} per request. Simulation only; no bank transfer.`,
                )}
              </p>
            </form>
          ) : (
            <p>
              {tx(
                "Gian hàng hiện chưa thể gửi yêu cầu rút tiền.",
                "Withdrawals are not available for this shop.",
              )}
            </p>
          )}
          <div className="sw-controls">
            {[false, true].map((requests) => (
              <button
                key={String(requests)}
                type="button"
                aria-pressed={showRequests === requests}
                onClick={() => {
                  setShowRequests(requests);
                  if (page !== 1) refresh(1);
                }}
              >
                {requests
                  ? tx("Yêu cầu rút tiền", "Withdrawals")
                  : tx("Lịch sử ví", "Wallet history")}
              </button>
            ))}
          </div>
          {showRequests ? (
            data.requests.length ? (
              <ul>
                {data.requests.map((row) => (
                  <li key={row.id}>
                    <div>
                      <strong>{formatVND(row.amountVnd)}</strong>
                      <small>
                        {formatDateTimeLocale(row.createdAt, locale)} ·{" "}
                        {formatShortOrderId(row.id)}
                      </small>
                    </div>
                    <div>
                      {row.status === "SIMULATED"
                        ? tx("Đã chi mô phỏng", "Simulated payout")
                        : row.status === "PENDING"
                          ? tx("Chờ duyệt", "Pending")
                          : tx("Đã từ chối", "Rejected")}
                      {(row.reason || row.reference) && (
                        <small>{row.reason || row.reference}</small>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{tx("Chưa có yêu cầu rút tiền.", "No withdrawals yet.")}</p>
            )
          ) : data.entries.length ? (
            <ul>
              {data.entries.map((row) => (
                <li key={row.id}>
                  <div>
                    <strong>{kinds[row.kind] ?? row.kind}</strong>
                    <small>
                      {formatDateTimeLocale(row.createdAt, locale)} ·{" "}
                      {formatShortOrderId(row.shopOrderId)}
                    </small>
                  </div>
                  <div>
                    {keys
                      .filter((k) => row[k] !== 0)
                      .map((k) => (
                        <span key={k}>
                          {labels[k]}: {row[k] > 0 ? "+" : ""}
                          {formatVND(row[k])}
                        </span>
                      ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {tx(
                "Chưa có biến động số dư trên trang này.",
                "No balance movements on this page.",
              )}
            </p>
          )}
          {(page > 1 || hasNext) && (
            <div className="sw-controls">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => refresh(page - 1)}
              >
                {tx("Trang trước", "Previous")}
              </button>
              <span>
                {tx("Trang", "Page")} {page}
              </span>
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => refresh(page + 1)}
              >
                {tx("Trang sau", "Next")}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
