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
import Link from "next/link";
import {
  decideWithdrawal,
  loadFinance,
  parseStatement,
  reconcileStatement,
  type StatementEntry,
  type StatementReport,
  type Withdrawal,
  type WithdrawalStatus,
} from "@/features/admin/finance-api";
import { useMockData } from "@/lib/api/data-source";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import "@/styles/admin-finance.css";

const statusLabels = {
  PENDING: ["Chờ duyệt", "Pending"],
  SIMULATED: ["Đã chi mô phỏng", "Simulated"],
  REJECTED: ["Đã từ chối", "Rejected"],
} as const;

function StatementPanel() {
  const { tx } = useI18n();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<StatementReport | null>(null);
  const submission = useRef<{ body: string; key: string } | null>(null);
  const reasons = {
    UNRECORDED: tx("Chưa ghi sổ", "Not recorded"),
    MISSING_FROM_STATEMENT: tx("Thiếu trên sao kê", "Missing from statement"),
    DIRECTION_MISMATCH: tx("Sai chiều", "Wrong direction"),
    AMOUNT_MISMATCH: tx("Sai số tiền", "Wrong amount"),
  };
  function entry(value: StatementEntry | null) {
    return value
      ? (value.direction === "IN" ? tx("Thu", "In") : tx("Chi", "Out")) +
          " " +
          formatVnd(value.amountVnd)
      : "—";
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setReport(null);
    setError("");
    setBusy(true);
    try {
      const from = new Date(String(data.get("from")));
      const to = new Date(String(data.get("to")));
      if (!(from < to))
        throw new Error(
          tx(
            "Thời điểm kết thúc phải sau thời điểm bắt đầu.",
            "End must be after start.",
          ),
        );
      const input = {
        from: from.toISOString(),
        to: to.toISOString(),
        lines: parseStatement(String(data.get("lines"))),
      };
      const body = JSON.stringify(input);
      if (submission.current?.body !== body)
        submission.current = { body, key: crypto.randomUUID() };
      setReport(await reconcileStatement(input, submission.current.key));
      submission.current = null;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể đối chiếu sao kê.",
              "Could not compare the statement.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="af-panel">
      <summary>
        {tx("Đối chiếu sao kê ngân hàng", "Compare a bank statement")}
      </summary>
      <p>
        {tx(
          "Dùng giờ địa phương, không tính thời điểm kết thúc. Không đối chiếu khoản chi mô phỏng và không điều chỉnh số dư.",
          "Local time, excluding the end. Simulated payouts are excluded. No balances are changed.",
        )}
      </p>
      <form
        onSubmit={submit}
        onChange={() => {
          setReport(null);
          setError("");
        }}
      >
        <fieldset disabled={busy || useMockData}>
          <label>
            {tx("Từ lúc", "From")}
            <input name="from" type="datetime-local" required />
          </label>
          <label>
            {tx("Đến trước", "Until")}
            <input name="to" type="datetime-local" required />
          </label>
          <label className="af-wide">
            {tx("Giao dịch trên sao kê", "Statement entries")}
            <textarea
              name="lines"
              rows={4}
              aria-describedby="af-help"
              placeholder={"FT001, IN, 120000\nFT002, OUT, 50000"}
            />
          </label>
          <p id="af-help" className="af-wide">
            {tx(
              "Dán tối đa 500 dòng, không có tiêu đề: mã, IN (thu) hoặc OUT (chi), số tiền không có dấu phân cách. Để trống nếu sao kê không có giao dịch.",
              "Paste up to 500 rows without a header: reference, IN or OUT, amount in whole VND. Leave blank for an empty statement.",
            )}
          </p>
          {error && (
            <p className="af-wide" role="alert">
              {error}
            </p>
          )}
          <button className="af-primary" type="submit">
            {busy
              ? tx("Đang đối chiếu…", "Comparing…")
              : error
                ? tx("Thử lại", "Retry")
                : tx("Đối chiếu sao kê", "Compare statement")}
          </button>
        </fieldset>
      </form>
      {busy && (
        <div
          className="af-skeleton"
          role="status"
          aria-label={tx("Đang đối chiếu", "Comparing")}
        />
      )}
      {report && (
        <section aria-live="polite">
          <h3>
            {report.matchedCount} {tx("khớp", "matched")} ·{" "}
            {report.discrepancyCount} {tx("sai lệch", "discrepancies")}
          </h3>
          <p>
            {tx("Chênh lệch ròng", "Net difference")}:{" "}
            {formatVnd(report.differenceVnd)}
          </p>
          {report.truncated && (
            <p>
              {tx(
                "Chỉ hiển thị 100 sai lệch đầu. Hãy thu hẹp khoảng thời gian.",
                "Only the first 100 discrepancies are shown. Narrow the time range.",
              )}
            </p>
          )}
          {report.discrepancies.map((row) => (
            <div className="af-row" key={row.reference}>
              <strong>
                {row.reference} · {reasons[row.reason]}
              </strong>
              <span>
                {tx("Sổ sàn", "Ledger")}: {entry(row.expected)}
              </span>
              <span>
                {tx("Sao kê", "Statement")}: {entry(row.actual)}
              </span>
            </div>
          ))}
        </section>
      )}
    </details>
  );
}

function Decision({
  row,
  canApprove,
  onDone,
}: {
  row: Withdrawal;
  canApprove: boolean;
  onDone: (message: string) => void;
}) {
  const { tx } = useI18n();
  const [action, setAction] = useState<"approve" | "reject" | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const key = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action === "reject" && !reason.trim()) {
      setError(tx("Nhập lý do từ chối.", "Enter a rejection reason."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      key.current ||= crypto.randomUUID();
      await decideWithdrawal(
        row.id,
        action === "approve" ? null : reason.trim(),
        key.current,
      );
      onDone(
        action === "approve"
          ? tx(
              "Đã chi mô phỏng. Không chuyển tiền thật.",
              "Simulated payout complete. No money was sent.",
            )
          : tx("Đã từ chối yêu cầu rút tiền.", "Withdrawal rejected."),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx(
              "Không xử lý được yêu cầu. Hãy tải lại danh sách.",
              "Unable to process. Refresh the list.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  if (!action)
    return (
      <div className="af-actions">
        {canApprove && (
          <button onClick={() => setAction("approve")}>
            {tx("Duyệt mô phỏng", "Simulate payout")}
          </button>
        )}
        <button onClick={() => setAction("reject")}>
          {tx("Từ chối", "Reject")}
        </button>
      </div>
    );
  return (
    <form className="af-wide" onSubmit={submit}>
      {action === "reject" ? (
        <label>
          {tx("Lý do từ chối", "Rejection reason")}
          <input
            required
            maxLength={300}
            disabled={busy}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              key.current = "";
              setError("");
            }}
          />
        </label>
      ) : (
        <p>
          {tx(
            "Ghi giảm số dư mô phỏng của shop",
            "Reduce the shop’s simulated balance by",
          )}{" "}
          {formatVnd(row.amountVnd)}?{" "}
          {tx("Không chuyển tiền thật.", "No real transfer.")}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="af-actions">
        <button type="submit" disabled={busy} className="af-primary">
          {busy
            ? tx("Đang xử lý…", "Working…")
            : error
              ? tx("Thử lại", "Retry")
              : action === "approve"
                ? tx("Xác nhận chi mô phỏng", "Confirm simulated payout")
                : tx("Xác nhận từ chối", "Confirm rejection")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setAction(null);
            setError("");
            key.current = "";
          }}
        >
          {tx("Hủy", "Cancel")}
        </button>
      </div>
    </form>
  );
}

export default function AdminFinancePage() {
  const { tx, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<WithdrawalStatus | "">("");
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof loadFinance>
  > | null>(null);
  const [error, setError] = useState("");
  function refresh() {
    setError("");
    setResult(null);
    setRevision((n) => n + 1);
  }
  useEffect(() => {
    let current = true;
    loadFinance(page, filter)
      .then((data) => {
        if (current) setResult(data);
      })
      .catch(() => {
        if (current)
          setError(
            tx(
              "Không tải được dữ liệu tài chính.",
              "Unable to load finance data.",
            ),
          );
      });
    return () => {
      current = false;
    };
  }, [page, filter, revision, tx]);
  const d = result?.dashboard;
  const rows = result?.withdrawals;
  const pages = rows ? Math.max(1, Math.ceil(rows.total / rows.pageSize)) : 1;
  return (
    <main className="af-page">
      <header className="af-heading">
        <div>
          <h1>{tx("Ví và rút tiền", "Wallets and withdrawals")}</h1>
          <p>
            {tx(
              "Phí sàn 5%. Tiền đủ điều kiện rút sau 72 giờ kể từ khi giao thành công, nếu đã đối soát và không có tranh chấp.",
              "5% commission. Funds become eligible 72 hours after delivery if reconciled and undisputed.",
            )}
          </p>
        </div>
        <button
          onClick={() => {
            setMessage("");
            refresh();
          }}
        >
          {tx("Làm mới", "Refresh")}
        </button>
      </header>
      {useMockData && (
        <p>{tx("Dữ liệu mẫu, chỉ để xem.", "Sample data, read only.")}</p>
      )}
      {message && <p role="status">{message}</p>}
      {error ? (
        <div role="alert">
          {error} <button onClick={refresh}>{tx("Thử lại", "Retry")}</button>
        </div>
      ) : !d || !rows ? (
        <div
          className="af-skeleton"
          role="status"
          aria-label={tx("Đang tải dữ liệu tài chính", "Loading finance data")}
        />
      ) : (
        <>
          <section className="af-panel">
            <div className="af-heading">
              <h2>{tx("Dòng tiền sàn", "Platform funds")}</h2>
              <Link href="/admin/reconciliation">
                {tx("Xem đối soát từng đơn", "Settlement by order")}
              </Link>
            </div>
            <dl className="af-grid">
              {(
                [
                  [tx("Đã ghi nhận thu", "Recorded receipts"), d.receivedVnd],
                  [
                    tx("Đã ghi nhận chi", "Recorded payments"),
                    d.recordedOutflowVnd,
                  ],
                  [
                    tx("Phí sàn phát sinh", "Accrued commission"),
                    d.accruedCommissionVnd,
                  ],
                  [tx("Chưa phân bổ", "Unallocated"), d.unallocatedVnd],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{formatVnd(value)}</dd>
                </div>
              ))}
            </dl>
            <p>
              {tx(
                "Giao dịch ngân hàng cần kiểm tra",
                "Flagged bank transactions",
              )}
              : {d.quarantinedBankEvents}
            </p>
          </section>
          <section className="af-panel">
            <h2>{tx("Số dư các shop", "Seller balances")}</h2>
            <dl className="af-grid">
              {(
                [
                  [tx("Chờ giải ngân", "Pending release"), d.wallet.pendingVnd],
                  [tx("Khả dụng", "Available"), d.wallet.availableVnd],
                  [tx("Đang giữ", "On hold"), d.wallet.heldVnd],
                  [tx("Đang rút", "Withdrawing"), d.wallet.withdrawingVnd],
                  [tx("Công nợ shop", "Seller debt"), d.wallet.debtVnd],
                  [
                    tx("Đã chi mô phỏng", "Simulated payouts"),
                    d.simulatedPayoutVnd,
                  ],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{formatVnd(value)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="af-panel">
            <div className="af-heading">
              <h2>
                {tx("Yêu cầu rút tiền", "Withdrawal requests")} ·{" "}
                {d.pendingWithdrawals} {tx("chờ duyệt", "pending")}
              </h2>
              <label>
                {tx("Trạng thái", "Status")}
                <select
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value as WithdrawalStatus | "");
                    setPage(1);
                    refresh();
                  }}
                >
                  <option value="">{tx("Tất cả", "All")}</option>
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {tx(label[0], label[1])}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              {d.payoutMode !== "SIMULATOR"
                ? tx("Chi hộ mô phỏng đang tắt.", "Simulated payouts disabled.")
                : d.automaticPayouts
                  ? tx(
                      "Tự động duyệt mô phỏng. Không chuyển tiền thật.",
                      "Automatic simulation. No real transfers.",
                    )
                  : tx(
                      "Duyệt thủ công trong chế độ mô phỏng. Không chuyển tiền thật.",
                      "Manual simulation. No real transfers.",
                    )}
            </p>
            {!rows.items.length && (
              <p>{tx("Chưa có yêu cầu phù hợp.", "No matching requests.")}</p>
            )}
            {rows.items.map((row) => (
              <article className="af-row" key={row.id}>
                <div>
                  <strong>{formatVnd(row.amountVnd)}</strong>
                  <p>
                    {new Date(row.createdAt).toLocaleString(
                      locale === "vi" ? "vi-VN" : "en-US",
                    )}
                  </p>
                </div>
                <div>
                  Shop: {row.shopId}
                  <p>
                    {tx("Mã yêu cầu", "Request")}: {row.id}
                  </p>
                </div>
                <div>
                  {tx(statusLabels[row.status][0], statusLabels[row.status][1])}
                  <p>{row.reason || row.reference}</p>
                </div>
                {!useMockData && row.status === "PENDING" && (
                  <Decision
                    row={row}
                    canApprove={d.payoutMode === "SIMULATOR"}
                    onDone={(note) => {
                      setMessage(note);
                      setPage(1);
                      refresh();
                    }}
                  />
                )}
              </article>
            ))}
            {(pages > 1 || page > 1) && (
              <div className="af-actions">
                <button
                  disabled={page === 1}
                  onClick={() => {
                    setPage(page - 1);
                    refresh();
                  }}
                >
                  {tx("Trang trước", "Previous")}
                </button>
                <span>
                  {page} / {pages}
                </span>
                <button
                  disabled={page >= pages}
                  onClick={() => {
                    setPage(page + 1);
                    refresh();
                  }}
                >
                  {tx("Trang sau", "Next")}
                </button>
              </div>
            )}
          </section>
        </>
      )}
      <StatementPanel />
    </main>
  );
}
