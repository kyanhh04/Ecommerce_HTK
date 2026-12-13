"use client";

import React, { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  adminAllocateSettlementReceipt,
  adminCreateSettlementReceipt,
  adminGetSettlementPositions,
  adminGetSettlementReceipts,
  adminGetSettlementShopOrder,
  adminSettlementShopOrderAction,
} from "@/features/admin/admin-api";
import type {
  AdminSettlementAllocationKind,
  AdminSettlementPosition,
  AdminSettlementReceipt,
} from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type ReceiptKind = Parameters<typeof adminCreateSettlementReceipt>[0]["kind"];

interface SuggestedReceiptSource {
  provider: string;
  sourceAccountKey: string;
  bankAccountKey: string;
  label?: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const defaultBankAccountKey = "htk-settlement-bank-local";

function buildPayoutReference(shopOrderId: string): string {
  return `PAY-${shopOrderId.slice(0, 8)}-${Date.now()}`;
}

function currentVietnamDatetimeLocal(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

function allowedAllocationKinds(
  receiptKind: string,
): AdminSettlementAllocationKind[] {
  if (receiptKind === "CARRIER") return ["RECEIVABLE", "CARRIER_REFUND"];
  if (receiptKind === "TREASURY") return ["FUNDING"];
  if (receiptKind === "SHOP") return ["SHOP_DEBT"];
  return ["RECEIVABLE"];
}

function getCompatiblePositions(
  positions: AdminSettlementPosition[],
  receipt: AdminSettlementReceipt,
  allocKind: AdminSettlementAllocationKind,
): AdminSettlementPosition[] {
  if (allocKind === "RECEIVABLE") {
    const targetChannel = receipt.kind === "CARRIER" ? "COD" : "ONLINE";
    return positions.filter(
      (p) =>
        p.channel === targetChannel &&
        p.provider === receipt.provider &&
        p.sourceAccountKey === receipt.sourceAccountKey,
    );
  }
  if (allocKind === "FUNDING") {
    if (receipt.provider !== "PLATFORM") return [];
    const needing = positions.filter(
      (p) => (p.platformSubsidyVnd ?? 0) + (p.providerFeeVnd ?? 0) > 0,
    );
    return needing.length > 0 ? needing : positions;
  }
  if (allocKind === "CARRIER_REFUND") {
    return positions.filter(
      (p) =>
        p.carrierProvider === receipt.provider &&
        p.carrierAccountKey === receipt.sourceAccountKey,
    );
  }
  return positions.filter((p) => p.shopId === receipt.sourceAccountKey);
}

function suggestedAllocationNet(
  receipt: AdminSettlementReceipt,
  pos: AdminSettlementPosition,
  allocKind: AdminSettlementAllocationKind,
): number {
  const remaining = Math.max(0, receipt.amountVnd - receipt.allocatedVnd);
  if (remaining <= 0) return 0;
  if (allocKind === "RECEIVABLE") {
    const due = Math.max(
      0,
      (pos.buyerPayableVnd ?? remaining) - pos.grossReceivedVnd,
    );
    return due > 0 ? Math.min(remaining, due) : remaining;
  }
  if (allocKind === "FUNDING") {
    const need = Math.max(
      0,
      pos.platformSubsidyVnd + pos.providerFeeVnd - pos.platformFundedVnd,
    );
    return need > 0 ? Math.min(remaining, need) : remaining;
  }
  return remaining;
}

export default function AdminReconciliationPage() {
  const { locale, tx } = useI18n();
  const [tab, setTab] = useState<"POSITIONS" | "RECEIPTS">("POSITIONS");
  const [positions, setPositions] = useState<AdminSettlementPosition[]>([]);
  const [receipts, setReceipts] = useState<AdminSettlementReceipt[]>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [lookupId, setLookupId] = useState("");
  const [inspected, setInspected] = useState<AdminSettlementPosition | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [kind, setKind] = useState<ReceiptKind>("PROVIDER");
  const [provider, setProvider] = useState("");
  const [sourceAccountKey, setSourceAccountKey] = useState("");
  const [bankAccountKey, setBankAccountKey] = useState(defaultBankAccountKey);
  const [reference, setReference] = useState("");
  const [amountVnd, setAmountVnd] = useState("");
  const [receivedAt, setReceivedAt] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [statementRow, setStatementRow] = useState("");
  const [statementError, setStatementError] = useState("");
  const [receiptError, setReceiptError] = useState("");

  // Allocation modal state
  const [allocReceipt, setAllocReceipt] = useState<AdminSettlementReceipt | null>(null);
  const [allocKind, setAllocKind] = useState<AdminSettlementAllocationKind>("RECEIVABLE");
  const [allocShopOrderId, setAllocShopOrderId] = useState("");
  const [allocNetVnd, setAllocNetVnd] = useState("");
  const [allocFeeWithheldVnd, setAllocFeeWithheldVnd] = useState("0");
  const [allocError, setAllocError] = useState("");

  const kindLabels: Record<ReceiptKind, string> = {
    PROVIDER: tx("Cổng thanh toán", "Payment provider"),
    CARRIER: tx("Hãng vận chuyển", "Carrier"),
    TREASURY: tx("Ngân quỹ sàn", "Platform treasury"),
    SHOP: tx("Cửa hàng", "Shop"),
  };

  const allocKindLabels: Record<AdminSettlementAllocationKind, string> = {
    RECEIVABLE: tx("Thu hộ / tiền hàng (RECEIVABLE)", "Order receivable (RECEIVABLE)"),
    FUNDING: tx("Cấp bù trợ giá / phí cổng (FUNDING)", "Platform funding (FUNDING)"),
    CARRIER_REFUND: tx("Hoàn cước vận chuyển (CARRIER_REFUND)", "Carrier refund (CARRIER_REFUND)"),
    SHOP_DEBT: tx("Thu hồi công nợ Shop (SHOP_DEBT)", "Shop debt recovery (SHOP_DEBT)"),
  };

  const suggestedSources = useMemo(() => {
    const map = new Map<string, SuggestedReceiptSource>();
    const activeBank = bankAccountKey.trim() || defaultBankAccountKey;
    const seenProviderAccount = new Set<string>();

    for (const receipt of receipts) {
      if (receipt.kind !== kind) continue;
      const key = JSON.stringify([
        receipt.provider,
        receipt.sourceAccountKey,
        receipt.bankAccountKey,
      ]);
      seenProviderAccount.add(`${receipt.provider}|${receipt.sourceAccountKey}`);
      map.set(key, {
        provider: receipt.provider,
        sourceAccountKey: receipt.sourceAccountKey,
        bankAccountKey: receipt.bankAccountKey,
      });
    }

    const addDerived = (
      pProvider: string | undefined,
      pSource: string | undefined,
      label?: string,
    ) => {
      if (!pProvider || !pSource) return;
      if (seenProviderAccount.has(`${pProvider}|${pSource}`)) return;
      seenProviderAccount.add(`${pProvider}|${pSource}`);
      const key = JSON.stringify([pProvider, pSource, activeBank]);
      map.set(key, {
        provider: pProvider,
        sourceAccountKey: pSource,
        bankAccountKey: activeBank,
        label,
      });
    };

    if (kind === "PROVIDER") {
      for (const p of positions) {
        if (p.channel === "ONLINE") {
          addDerived(p.provider, p.sourceAccountKey);
        }
      }
    } else if (kind === "CARRIER") {
      for (const p of positions) {
        if (p.channel === "COD") {
          addDerived(p.provider, p.sourceAccountKey);
        }
        addDerived(p.carrierProvider, p.carrierAccountKey);
      }
    } else if (kind === "TREASURY") {
      addDerived("PLATFORM", "platform-treasury");
    } else if (kind === "SHOP") {
      for (const p of positions) {
        addDerived("SHOP", p.shopId);
      }
    }

    return map;
  }, [bankAccountKey, kind, positions, receipts]);

  const sourceKey = JSON.stringify([
    provider,
    sourceAccountKey,
    bankAccountKey.trim() || defaultBankAccountKey,
  ]);

  const sourceMismatchWarning = useMemo(() => {
    const trimmedProvider = provider.trim();
    const trimmedSource = sourceAccountKey.trim();
    if (!trimmedProvider || !trimmedSource) return null;
    if (kind === "TREASURY") {
      if (trimmedProvider !== "PLATFORM") {
        return tx(
          "Loại nguồn Ngân quỹ sàn bắt buộc dùng Mã đơn vị chuyển tiền là PLATFORM thì mới phân bổ được.",
          "Platform treasury receipts must use sender code PLATFORM to be allocatable.",
        );
      }
      return null;
    }
    if (positions.length === 0) return null;
    const hasMatch = positions.some((p) => {
      if (kind === "PROVIDER") {
        return (
          p.channel === "ONLINE" &&
          p.provider === trimmedProvider &&
          p.sourceAccountKey === trimmedSource
        );
      }
      if (kind === "CARRIER") {
        return (
          (p.channel === "COD" &&
            p.provider === trimmedProvider &&
            p.sourceAccountKey === trimmedSource) ||
          (p.carrierProvider === trimmedProvider &&
            p.carrierAccountKey === trimmedSource)
        );
      }
      return p.shopId === trimmedSource;
    });
    if (!hasMatch) {
      return tx(
        "Cặp Mã đơn vị chuyển tiền / Mã tài khoản nguồn hiện chưa khớp với đơn đối soát nào đang hiển thị — hãy kiểm tra kỹ trước khi lưu để tránh không phân bổ được.",
        "Sender code and source account key do not match any loaded settlement position — double-check before saving.",
      );
    }
    return null;
  }, [kind, positions, provider, sourceAccountKey, tx]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [posRes, recRes] = await Promise.all([
        adminGetSettlementPositions({
          page: 1,
          pageSize: 30,
          state: stateFilter || undefined,
        }),
        adminGetSettlementReceipts(1, 30),
      ]);
      const nextPositions = posRes.items ?? [];
      const nextReceipts = recRes.items ?? [];
      setPositions(nextPositions);
      setReceipts(nextReceipts);
      const firstReceiptBank = nextReceipts[0]?.bankAccountKey;
      if (firstReceiptBank) {
        setBankAccountKey((prev) =>
          !prev.trim() || prev === defaultBankAccountKey
            ? firstReceiptBank
            : prev,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Không thể tải dữ liệu đối soát tài chính.",
              "Unable to load financial reconciliation data.",
            );
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [stateFilter, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  useEffect(() => {
    if (!allocReceipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && busyKey === null) {
        setAllocReceipt(null);
        setAllocError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allocReceipt, busyKey]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    try {
      const pos = await adminGetSettlementShopOrder(lookupId.trim());
      setInspected(pos);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx(
              "Không tìm thấy vị thế đối soát cho shopOrderId này.",
              "No settlement position found for this shopOrderId.",
            ),
      );
      setInspected(null);
    }
  };

  const handlePositionAction = async (
    pos: AdminSettlementPosition,
    action: "hold" | "approve-payout" | "record-payout" | "reconcile",
  ) => {
    setBusyKey(`${pos.shopOrderId}:${action}`);
    try {
      let body: Record<string, unknown> = {
        expectedVersion: pos.version,
        evidenceRef: "admin-reconciliation-ui",
      };
      if (action === "hold") {
        body = {
          expectedVersion: pos.version,
          hold: !pos.manualHold,
          reason: pos.manualHold
            ? tx("Mở giữ tiền từ admin", "Released payout hold by admin")
            : tx("Giữ tiền kiểm tra", "Held for review"),
        };
      } else if (action === "record-payout") {
        const detailed = await adminGetSettlementShopOrder(pos.shopOrderId);
        const amount = detailed.sellerDueVnd ?? 0;
        body = {
          expectedVersion: detailed.version,
          bankAccountKey: bankAccountKey.trim() || defaultBankAccountKey,
          reference: buildPayoutReference(pos.shopOrderId),
          amountVnd: amount,
          evidenceRef: "admin-payout-ui",
        };
      }
      await adminSettlementShopOrderAction(pos.shopOrderId, action, body);
      toast.success(
        tx(
          `Đã thực hiện ${action} cho đơn shop ${pos.shopOrderId.slice(0, 8)}.`,
          `Executed ${action} for shop order ${pos.shopOrderId.slice(0, 8)}.`,
        ),
      );
      await loadAll();
      if (inspected?.shopOrderId === pos.shopOrderId) {
        const fresh = await adminGetSettlementShopOrder(pos.shopOrderId).catch(
          () => null,
        );
        setInspected(fresh);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx(`Thao tác ${action} thất bại.`, `Action ${action} failed.`),
      );
    } finally {
      setBusyKey(null);
    }
  };

  const fillStatementRow = () => {
    const columns = statementRow.trim().split("\t").map((column) => column.trim());
    const [bankReference, amount, dateTime] = columns;
    const normalizedDate = dateTime?.replace(" ", "T");
    const parsedDate = new Date(`${normalizedDate}:00Z`);
    if (
      columns.length !== 3 ||
      !bankReference ||
      /[\r\n]/.test(statementRow.trim()) ||
      !/^\d+$/.test(amount) ||
      !Number.isSafeInteger(Number(amount)) ||
      Number(amount) <= 0 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalizedDate ?? "") ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 16) !== normalizedDate
    ) {
      setStatementError(tx(
        "Dán đúng một dòng gồm mã giao dịch, số tiền nguyên dương và ngày giờ dạng YYYY-MM-DD HH:mm.",
        "Paste one row with a reference, a positive whole amount, and a YYYY-MM-DD HH:mm timestamp.",
      ));
      return;
    }
    setReference(bankReference);
    setAmountVnd(amount);
    setReceivedAt(normalizedDate);
    setStatementRow("");
    setStatementError("");
    setReceiptError("");
  };

  const handleCreateReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (busyKey !== null) return;
    setReceiptError("");
    const amount = Number(amountVnd);
    const receivedDate = new Date(`${receivedAt}:00+07:00`);
    if (!provider.trim() || !sourceAccountKey.trim() || !bankAccountKey.trim() ||
        !reference.trim() || !evidenceRef.trim() || !Number.isSafeInteger(amount) ||
        amount <= 0 || !Number.isFinite(receivedDate.getTime())) {
      setReceiptError(tx(
        "Điền đủ thông tin và nhập số tiền nguyên dương.",
        "Complete all fields and enter a positive whole amount.",
      ));
      return;
    }
    if (receivedDate.getTime() > Date.now() + 300_000) {
      setReceiptError(tx(
        "Ngày giờ nhận không được vượt quá thời điểm hiện tại.",
        "Received timestamp cannot be in the future.",
      ));
      return;
    }
    setBusyKey("create-receipt");
    try {
      const res = await adminCreateSettlementReceipt({
        kind,
        provider: provider.trim(),
        sourceAccountKey: sourceAccountKey.trim(),
        bankAccountKey: bankAccountKey.trim(),
        reference: reference.trim(),
        amountVnd: amount,
        evidenceRef: evidenceRef.trim(),
        receivedAt: receivedDate.toISOString(),
      });
      toast.success(
        tx(
          `Đã tạo chứng từ tiền về: ${res.receiptId}`,
          `Created settlement receipt: ${res.receiptId}`,
        ),
      );
      setReference("");
      setAmountVnd("");
      setReceivedAt("");
      setEvidenceRef("");
      await loadAll();
    } catch (err) {
      setReceiptError(
        err instanceof Error
          ? err.message
          : tx("Tạo chứng từ tiền về thất bại.", "Failed to create receipt."),
      );
    } finally {
      setBusyKey(null);
    }
  };

  const openAllocModal = (receipt: AdminSettlementReceipt) => {
    const defaultKind = allowedAllocationKinds(receipt.kind)[0];
    const matches = getCompatiblePositions(positions, receipt, defaultKind);
    const first = matches[0];
    const remaining = Math.max(0, receipt.amountVnd - receipt.allocatedVnd);
    setAllocReceipt(receipt);
    setAllocKind(defaultKind);
    setAllocShopOrderId(first ? first.shopOrderId : "");
    setAllocFeeWithheldVnd("0");
    setAllocNetVnd(
      first
        ? String(suggestedAllocationNet(receipt, first, defaultKind))
        : remaining > 0
          ? String(remaining)
          : "",
    );
    setAllocError("");
  };

  const handleAllocKindChange = (nextKind: AdminSettlementAllocationKind) => {
    setAllocKind(nextKind);
    setAllocFeeWithheldVnd("0");
    setAllocError("");
    if (!allocReceipt) return;
    const matches = getCompatiblePositions(positions, allocReceipt, nextKind);
    const first = matches[0];
    const remaining = Math.max(
      0,
      allocReceipt.amountVnd - allocReceipt.allocatedVnd,
    );
    setAllocShopOrderId(first ? first.shopOrderId : "");
    setAllocNetVnd(
      first
        ? String(suggestedAllocationNet(allocReceipt, first, nextKind))
        : remaining > 0
          ? String(remaining)
          : "",
    );
  };

  const handleAllocateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!allocReceipt || busyKey !== null) return;
    setAllocError("");
    const targetShopOrderId = allocShopOrderId.trim();
    if (!UUID_PATTERN.test(targetShopOrderId)) {
      setAllocError(
        tx(
          "Vui lòng chọn đơn hàng hợp lệ hoặc nhập đúng Shop Order UUID.",
          "Please select a valid order or enter a valid Shop Order UUID.",
        ),
      );
      return;
    }
    const net = Number(allocNetVnd);
    const fee = allocKind === "RECEIVABLE" ? Number(allocFeeWithheldVnd || "0") : 0;
    const remaining = Math.max(
      0,
      allocReceipt.amountVnd - allocReceipt.allocatedVnd,
    );
    if (!Number.isSafeInteger(net) || net < 1) {
      setAllocError(
        tx(
          "Số tiền thực nhận (netVnd) phải là số nguyên dương.",
          "Net amount (netVnd) must be a positive integer.",
        ),
      );
      return;
    }
    if (net > remaining) {
      setAllocError(
        tx(
          `Số tiền phân bổ (${formatVnd(net)}) vượt quá số dư còn lại của chứng từ (${formatVnd(remaining)}).`,
          `Allocation amount (${formatVnd(net)}) exceeds receipt remaining balance (${formatVnd(remaining)}).`,
        ),
      );
      return;
    }
    if (!Number.isSafeInteger(fee) || fee < 0) {
      setAllocError(
        tx(
          "Phí khấu trừ phải là số nguyên lớn hơn hoặc bằng 0.",
          "Withheld fee must be a non-negative integer.",
        ),
      );
      return;
    }
    const gross = net + fee;
    const targetPos = positions.find(
      (p) => p.shopOrderId.toLowerCase() === targetShopOrderId.toLowerCase(),
    );
    if (targetPos && allocKind === "RECEIVABLE") {
      if (
        targetPos.buyerPayableVnd !== undefined &&
        targetPos.grossReceivedVnd + gross > targetPos.buyerPayableVnd
      ) {
        setAllocError(
          tx(
            `Tổng tiền phân bổ (${formatVnd(targetPos.grossReceivedVnd + gross)}) vượt quá số tiền khách phải trả (${formatVnd(targetPos.buyerPayableVnd)}).`,
            `Total allocated (${formatVnd(targetPos.grossReceivedVnd + gross)}) exceeds buyer payable (${formatVnd(targetPos.buyerPayableVnd)}).`,
          ),
        );
        return;
      }
      if (
        targetPos.channel === "COD" &&
        (targetPos.carrierWithheldVnd ?? 0) + fee > targetPos.carrierFeeVnd
      ) {
        setAllocError(
          tx(
            `Phí vận chuyển khấu trừ vượt quá phí ship của đơn (${formatVnd(targetPos.carrierFeeVnd)}).`,
            `Carrier withheld fee exceeds order carrier fee (${formatVnd(targetPos.carrierFeeVnd)}).`,
          ),
        );
        return;
      }
    }

    setBusyKey(`allocate:${allocReceipt.id}`);
    try {
      const res = await adminAllocateSettlementReceipt(allocReceipt.id, {
        shopOrderId: targetShopOrderId,
        kind: allocKind,
        grossVnd: gross,
        feeWithheldVnd: fee,
        netVnd: net,
      });
      toast.success(
        tx(
          `Đã phân bổ ${formatVnd(net)} vào đơn ${targetShopOrderId.slice(0, 8)} (${res.allocationId.slice(0, 8)}).`,
          `Allocated ${formatVnd(net)} to order ${targetShopOrderId.slice(0, 8)} (${res.allocationId.slice(0, 8)}).`,
        ),
      );
      setAllocReceipt(null);
      setAllocError("");
      await loadAll();
      if (
        inspected?.shopOrderId.toLowerCase() === targetShopOrderId.toLowerCase()
      ) {
        const fresh = await adminGetSettlementShopOrder(targetShopOrderId).catch(
          () => null,
        );
        setInspected(fresh);
      }
    } catch (err) {
      setAllocError(
        err instanceof Error
          ? err.message
          : tx("Phân bổ tiền về thất bại.", "Failed to allocate receipt."),
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <main className="admin-users-page admin-reconciliation">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Đối soát tài chính", "Financial Reconciliation")}</h1>
          <p>
            {tx(
              "Quản lý vị thế đối soát đơn hàng, duyệt giải ngân cho Shop và chứng từ tiền về.",
              "Manage order settlement positions, approve shop payouts, and record incoming receipts.",
            )}
          </p>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button className="admin-btn admin-btn-secondary" onClick={() => void loadAll()} type="button">
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      )}

      <div className="admin-reconciliation-tabs" role="group" aria-label={tx("Chế độ đối soát", "Reconciliation view")}>
        <button
          aria-pressed={tab === "POSITIONS"}
          className="admin-btn"
          onClick={() => setTab("POSITIONS")}
          type="button"
        >
          {tx("Vị thế đối soát", "Settlement positions")}{!loading && !error && ` (${positions.length})`}
        </button>
        <button
          aria-pressed={tab === "RECEIPTS"}
          className="admin-btn"
          onClick={() => setTab("RECEIPTS")}
          type="button"
        >
          {tx("Chứng từ tiền về", "Incoming receipts")}{!loading && !error && ` (${receipts.length})`}
        </button>
      </div>

      {tab === "POSITIONS" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select
              onChange={(e) => setStateFilter(e.target.value)}
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              value={stateFilter}
            >
              <option value="">{tx("Tất cả trạng thái", "All statuses")}</option>
              <option value="OPEN">OPEN</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAID">PAID</option>
            </select>
            <form onSubmit={handleLookup} style={{ display: "flex", gap: 8 }}>
              <input
                onChange={(e) => setLookupId(e.target.value)}
                placeholder={tx(
                  "Tra cứu theo Shop Order UUID...",
                  "Lookup by Shop Order UUID...",
                )}
                style={{
                  minHeight: 36,
                  width: 290,
                  padding: "0 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: 6,
                }}
                type="text"
                value={lookupId}
              />
              <button className="admin-btn admin-btn-secondary" type="submit">
                {tx("Tra cứu", "Lookup")}
              </button>
            </form>
          </div>

          {inspected && (
            <section className="admin-card" style={{ padding: 14 }}>
              <strong>
                {tx("Kết quả tra cứu đơn", "Lookup result for order")}{" "}
                {inspected.shopOrderId}:
              </strong>{" "}
              {tx("Trạng thái", "State")} <b>{inspected.state}</b> ·{" "}
              {tx("Kênh", "Channel")} {inspected.channel} ·{" "}
              {tx("Đã nhận", "Received")} {formatVnd(inspected.grossReceivedVnd)} ·{" "}
              {tx("Cần trả shop", "Due to shop")}{" "}
              {formatVnd(inspected.sellerDueVnd ?? 0)} ·{" "}
              {inspected.manualHold
                ? tx("Đang giữ tiền", "On hold")
                : tx("Không giữ tiền", "No hold")}
            </section>
          )}

          {loading ? (
            <div className="admin-reconciliation-loading" role="status">
              {tx("Đang tải vị thế đối soát...", "Loading settlement positions...")}
            </div>
          ) : !error && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Shop Order</th>
                    <th>{tx("Kênh", "Channel")}</th>
                    <th>{tx("Buyer / Đã nhận", "Buyer / Received")}</th>
                    <th>{tx("Phí vận chuyển / Đã chi Shop", "Shipping / Paid to Shop")}</th>
                    <th>{tx("Trạng thái", "Status")}</th>
                    <th>{tx("Thao tác", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        {tx(
                          "Chưa có vị thế đối soát nào.",
                          "No settlement positions yet.",
                        )}
                      </td>
                    </tr>
                  ) : (
                    positions.map((p) => (
                      <tr key={p.shopOrderId}>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                          {p.shopOrderId.slice(0, 8)}... (v{p.version})
                        </td>
                        <td>{p.channel}</td>
                        <td>
                          {tx("Thu hộ:", "Payable:")} {formatVnd(p.buyerPayableVnd ?? 0)} /{" "}
                          {tx("Nhận:", "Received:")} {formatVnd(p.grossReceivedVnd)}
                        </td>
                        <td>
                          Ship: {formatVnd(p.carrierFeeVnd)} ·{" "}
                          {tx("Trả shop:", "Paid shop:")} {formatVnd(p.sellerPaidVnd)}
                        </td>
                        <td>
                          <span
                            className={`admin-badge ${
                              p.manualHold
                                ? "admin-badge-suspended"
                                : p.state === "PAID"
                                  ? "admin-badge-active"
                                  : "admin-badge-pending"
                            }`}
                          >
                            {p.manualHold ? `${p.state} (HOLD)` : p.state}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyKey !== null}
                              onClick={() => void handlePositionAction(p, "hold")}
                              type="button"
                            >
                              {p.manualHold
                                ? tx("Bỏ giữ", "Release hold")
                                : tx("Giữ tiền", "Hold")}
                            </button>
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyKey !== null}
                              onClick={() => void handlePositionAction(p, "reconcile")}
                              type="button"
                            >
                              {tx("Đối soát", "Reconcile")}
                            </button>
                            {p.state === "OPEN" && !p.manualHold && (
                              <button
                                className="admin-btn admin-btn-primary"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void handlePositionAction(p, "approve-payout")
                                }
                                type="button"
                              >
                                {tx("Duyệt chi", "Approve payout")}
                              </button>
                            )}
                            {p.state === "APPROVED" && !p.manualHold && (
                              <button
                                className="admin-btn admin-btn-primary"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void handlePositionAction(p, "record-payout")
                                }
                                type="button"
                              >
                                {tx("Đã chi", "Record payout")}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form className="admin-reconciliation-receipt" onSubmit={handleCreateReceipt}>
            <h2>{tx("Ghi nhận tiền về", "Record incoming funds")}</h2>
            <fieldset disabled={busyKey !== null}>
              <legend>{tx("Giao dịch trên sao kê", "Bank statement transaction")}</legend>
              <details className="admin-reconciliation-paste">
                <summary>{tx("Điền nhanh từ sao kê", "Fill from a statement")}</summary>
                <label>
                  {tx("Dòng sao kê", "Statement row")}
                  <textarea
                    aria-describedby="receipt-paste-help"
                    onChange={(e) => {
                      setStatementRow(e.target.value);
                      setStatementError("");
                    }}
                    rows={2}
                    value={statementRow}
                  />
                </label>
                <p id="receipt-paste-help">
                  {tx(
                    "Sao chép 3 ô trên Excel theo thứ tự: mã giao dịch, số tiền (chỉ chữ số), ngày giờ (YYYY-MM-DD HH:mm, UTC+7).",
                    "Copy three Excel cells in order: reference, amount (digits only), date and time (YYYY-MM-DD HH:mm, UTC+7).",
                  )}
                </p>
                {statementError && <p className="admin-reconciliation-error" role="alert">{statementError}</p>}
                <button className="admin-btn admin-btn-secondary" onClick={fillStatementRow} type="button">
                  {tx("Điền thông tin", "Fill transaction details")}
                </button>
              </details>
              <div className="admin-reconciliation-grid">
                <label>
                  {tx("Mã giao dịch ngân hàng", "Bank transaction reference")}
                  <input
                    placeholder={tx("VD: FT261213001", "e.g. FT261213001")}
                    required
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <label>
                  {tx("Số tiền nhận (VNĐ)", "Amount received (VND)")}
                  <input
                    placeholder={tx("VD: 250000", "e.g. 250000")}
                    required
                    min={1}
                    step={1}
                    type="number"
                    inputMode="numeric"
                    value={amountVnd}
                    onChange={(e) => setAmountVnd(e.target.value)}
                  />
                </label>
                <div style={{ display: "grid", minWidth: 0, alignContent: "start", gap: 4, fontSize: 13 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <label htmlFor="receipt-received-at">
                      {tx("Ngày giờ nhận (UTC+7)", "Received date and time (UTC+7)")}
                    </label>
                    <button
                      onClick={() => setReceivedAt(currentVietnamDatetimeLocal())}
                      style={{
                        border: "none",
                        background: "none",
                        padding: 0,
                        fontSize: 12,
                        textDecoration: "underline",
                        cursor: "pointer",
                        color: "inherit",
                      }}
                      type="button"
                    >
                      {tx("Dùng giờ hiện tại", "Use current time")}
                    </button>
                  </div>
                  <input
                    id="receipt-received-at"
                    required
                    type="datetime-local"
                    value={receivedAt}
                    onChange={(e) => setReceivedAt(e.target.value)}
                  />
                </div>
                <label>
                  {tx("Mã hoặc link chứng từ", "Evidence reference or link")}
                  <input
                    placeholder={tx("VD: UNC-20261213 hoặc URL ảnh", "e.g. UNC-20261213 or doc URL")}
                    required
                    value={evidenceRef}
                    onChange={(e) => setEvidenceRef(e.target.value)}
                  />
                </label>
              </div>
            </fieldset>
            <fieldset disabled={busyKey !== null}>
              <legend>{tx("Nguồn tiền và tài khoản nhận", "Source and receiving account")}</legend>
              <div className="admin-reconciliation-grid">
                <label>
                  {tx("Loại nguồn", "Source type")}
                  <select value={kind} onChange={(e) => {
                    const nextKind = e.target.value as ReceiptKind;
                    setKind(nextKind);
                    if (nextKind === "TREASURY") {
                      setProvider("PLATFORM");
                      setSourceAccountKey("platform-treasury");
                    } else {
                      setProvider("");
                      setSourceAccountKey("");
                    }
                  }}>
                    {Object.entries(kindLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                {suggestedSources.size > 0 && (
                  <label className="admin-reconciliation-source">
                    {tx("Chọn nhanh nguồn khớp với đơn đối soát", "Quick-select matching source")}
                    <select value={suggestedSources.has(sourceKey) ? sourceKey : ""} onChange={(e) => {
                      const src = suggestedSources.get(e.target.value);
                      if (!src) return;
                      setProvider(src.provider);
                      setSourceAccountKey(src.sourceAccountKey);
                      if (src.bankAccountKey) setBankAccountKey(src.bankAccountKey);
                    }}>
                      <option value="" disabled>{tx("Chọn để điền tài khoản", "Select to fill account details")}</option>
                      {Array.from(suggestedSources, ([key, src]) => (
                        <option key={key} value={key}>
                          {src.provider} · {src.sourceAccountKey} → {src.bankAccountKey}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  {tx("Mã đơn vị chuyển tiền", "Sender code")}
                  <input
                    placeholder={
                      kind === "TREASURY"
                        ? "PLATFORM"
                        : kind === "CARRIER"
                          ? tx("VD: GHN hoặc SIMULATOR", "e.g. GHN or SIMULATOR")
                          : tx("VD: MOMO, VNPAY, SIMULATOR", "e.g. MOMO, VNPAY, SIMULATOR")
                    }
                    required
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                  />
                </label>
                <label>
                  {tx("Mã tài khoản nguồn", "Source account key")}
                  <input
                    placeholder={
                      kind === "SHOP"
                        ? tx("Shop UUID", "Shop UUID")
                        : kind === "TREASURY"
                          ? "platform-treasury"
                          : tx("Khớp sourceAccountKey trên đơn", "Matches position sourceAccountKey")
                    }
                    required
                    value={sourceAccountKey}
                    onChange={(e) => setSourceAccountKey(e.target.value)}
                  />
                </label>
                <label>
                  {tx("Mã tài khoản nhận", "Receiving account key")}
                  <input
                    placeholder={defaultBankAccountKey}
                    required
                    value={bankAccountKey}
                    onChange={(e) => setBankAccountKey(e.target.value)}
                  />
                </label>
              </div>
            </fieldset>
            <p className="admin-reconciliation-note">
              {tx(
                "Lưu ý: Chứng từ tiền về sau khi lưu là bất biến (không sửa/xóa được, mã giao dịch ngân hàng không được trùng). Kiểm tra kỹ số tiền và cặp nguồn khớp với đơn đối soát.",
                "Note: Saved receipts are immutable (cannot be edited or deleted, and bank references cannot be reused). Verify amount and source keys carefully.",
              )}
            </p>
            {sourceMismatchWarning && (
              <p className="admin-reconciliation-warning" role="status">
                {sourceMismatchWarning}
              </p>
            )}
            {receiptError && <p className="admin-reconciliation-error" role="alert">{receiptError}</p>}
            <div>
              <button className="admin-btn admin-btn-primary" disabled={busyKey !== null} type="submit">
                {busyKey === "create-receipt"
                  ? tx("Đang lưu...", "Saving...")
                  : tx("Lưu chứng từ tiền về", "Save incoming receipt")}
              </button>
            </div>
          </form>

          {loading ? (
            <div className="admin-reconciliation-loading" role="status">
              {tx("Đang tải chứng từ tiền về...", "Loading incoming receipts...")}
            </div>
          ) : !error && (
          <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={tx("Danh sách chứng từ tiền về", "Incoming receipts list")}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{tx("Mã chứng từ", "Receipt ID")}</th>
                  <th>{tx("Loại / Nguồn", "Kind / Source")}</th>
                  <th>{tx("Tham chiếu", "Reference")}</th>
                  <th>{tx("Số tiền", "Amount")}</th>
                  <th>{tx("Đã phân bổ", "Allocated")}</th>
                  <th>{tx("Còn lại", "Remaining")}</th>
                  <th>{tx("Ngày nhận", "Received at")}</th>
                  <th>{tx("Thao tác", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {receipts.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      {tx(
                        "Chưa có chứng từ tiền về nào.",
                        "No incoming receipts yet.",
                      )}
                    </td>
                  </tr>
                ) : (
                  receipts.map((r) => {
                    const remaining = Math.max(0, r.amountVnd - r.allocatedVnd);
                    return (
                      <tr key={r.id}>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                          {r.id.slice(0, 8)}...
                        </td>
                        <td>
                          {kindLabels[r.kind as ReceiptKind] ?? r.kind} · {r.provider}
                        </td>
                        <td>{r.reference}</td>
                        <td>{formatVnd(r.amountVnd)}</td>
                        <td>{formatVnd(r.allocatedVnd)}</td>
                        <td>{formatVnd(remaining)}</td>
                        <td style={{ fontSize: 12 }}>
                          {new Date(r.receivedAt).toLocaleString(
                            locale === "en" ? "en-US" : "vi-VN",
                            { timeZone: "Asia/Ho_Chi_Minh" },
                          )}
                        </td>
                        <td>
                          {remaining > 0 ? (
                            <button
                              className="admin-btn admin-btn-primary"
                              disabled={busyKey !== null}
                              onClick={() => openAllocModal(r)}
                              type="button"
                            >
                              {tx("Phân bổ", "Allocate")}
                            </button>
                          ) : (
                            <span className="admin-badge admin-badge-active">
                              {tx("Đã phân bổ hết", "Fully allocated")}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}

          {allocReceipt && (
            <div
              className="admin-reconciliation-modal-backdrop"
              onClick={(e) => {
                if (e.target === e.currentTarget && busyKey === null) {
                  setAllocReceipt(null);
                  setAllocError("");
                }
              }}
            >
              <div
                aria-labelledby="alloc-modal-title"
                aria-modal="true"
                className="admin-reconciliation-modal admin-reconciliation-receipt"
                role="dialog"
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <h2 id="alloc-modal-title">
                    {tx("Phân bổ tiền về vào đơn hàng", "Allocate receipt to shop order")}
                  </h2>
                  <button
                    className="admin-btn admin-btn-secondary"
                    disabled={busyKey !== null}
                    onClick={() => {
                      setAllocReceipt(null);
                      setAllocError("");
                    }}
                    type="button"
                  >
                    {tx("Đóng", "Close")}
                  </button>
                </div>

                <div className="admin-reconciliation-summary-box">
                  <div>
                    <strong>{tx("Chứng từ:", "Receipt:")}</strong>{" "}
                    <code>{allocReceipt.reference}</code> ({allocReceipt.provider} · {allocReceipt.sourceAccountKey})
                  </div>
                  <div>
                    <strong>{tx("Số dư khả dụng:", "Remaining balance:")}</strong>{" "}
                    {formatVnd(Math.max(0, allocReceipt.amountVnd - allocReceipt.allocatedVnd))} /{" "}
                    {formatVnd(allocReceipt.amountVnd)}
                  </div>
                </div>

                <form onSubmit={handleAllocateSubmit} style={{ display: "grid", gap: 16 }}>
                  {(() => {
                    const compatible = getCompatiblePositions(
                      positions,
                      allocReceipt,
                      allocKind,
                    );
                    const netVal = Number(allocNetVnd || "0");
                    const feeVal =
                      allocKind === "RECEIVABLE"
                        ? Number(allocFeeWithheldVnd || "0")
                        : 0;
                    const grossPreview =
                      Number.isFinite(netVal) && Number.isFinite(feeVal)
                        ? netVal + feeVal
                        : 0;
                    return (
                      <>
                        <label>
                          {tx("Loại phân bổ", "Allocation kind")}
                          <select
                            disabled={busyKey !== null}
                            onChange={(e) =>
                              handleAllocKindChange(
                                e.target.value as AdminSettlementAllocationKind,
                              )
                            }
                            value={allocKind}
                          >
                            {allowedAllocationKinds(allocReceipt.kind).map((k) => (
                              <option key={k} value={k}>
                                {allocKindLabels[k]}
                              </option>
                            ))}
                          </select>
                        </label>

                        {compatible.length > 0 && (
                          <label>
                            {tx("Chọn đơn đối soát phù hợp", "Select matching position")}
                            <select
                              disabled={busyKey !== null}
                              onChange={(e) => {
                                const chosen = compatible.find(
                                  (p) => p.shopOrderId === e.target.value,
                                );
                                setAllocShopOrderId(e.target.value);
                                if (chosen) {
                                  setAllocNetVnd(
                                    String(
                                      suggestedAllocationNet(
                                        allocReceipt,
                                        chosen,
                                        allocKind,
                                      ),
                                    ),
                                  );
                                }
                              }}
                              value={
                                compatible.some((p) => p.shopOrderId === allocShopOrderId)
                                  ? allocShopOrderId
                                  : ""
                              }
                            >
                              <option value="" disabled>
                                {tx("Chọn một đơn hàng...", "Select an order...")}
                              </option>
                              {compatible.map((p) => (
                                <option key={p.shopOrderId} value={p.shopOrderId}>
                                  {p.shopOrderId.slice(0, 8)}... · {p.channel} ·{" "}
                                  {tx("Thu hộ:", "Payable:")}{" "}
                                  {formatVnd(p.buyerPayableVnd ?? 0)} /{" "}
                                  {tx("Đã nhận:", "Received:")}{" "}
                                  {formatVnd(p.grossReceivedVnd)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}

                        <label>
                          {tx("Shop Order UUID", "Shop Order UUID")}
                          <input
                            disabled={busyKey !== null}
                            onChange={(e) => setAllocShopOrderId(e.target.value)}
                            placeholder={tx("Nhập hoặc chọn Shop Order UUID...", "Select or paste Shop Order UUID...")}
                            required
                            type="text"
                            value={allocShopOrderId}
                          />
                        </label>

                        <div className="admin-reconciliation-grid">
                          <label>
                            {tx("Số tiền thực nhận (netVnd)", "Net received amount (netVnd)")}
                            <input
                              disabled={busyKey !== null}
                              inputMode="numeric"
                              min={1}
                              onChange={(e) => setAllocNetVnd(e.target.value)}
                              required
                              step={1}
                              type="number"
                              value={allocNetVnd}
                            />
                          </label>

                          {allocKind === "RECEIVABLE" ? (
                            <label>
                              {tx("Phí khấu trừ (feeWithheldVnd)", "Fee withheld (feeWithheldVnd)")}
                              <input
                                disabled={busyKey !== null}
                                inputMode="numeric"
                                min={0}
                                onChange={(e) => setAllocFeeWithheldVnd(e.target.value)}
                                required
                                step={1}
                                type="number"
                                value={allocFeeWithheldVnd}
                              />
                            </label>
                          ) : (
                            <label>
                              {tx("Phí khấu trừ (feeWithheldVnd)", "Fee withheld (feeWithheldVnd)")}
                              <input disabled type="number" value={0} />
                            </label>
                          )}

                          <label>
                            {tx("Tổng ghi có vào đơn (grossVnd)", "Gross credited to order (grossVnd)")}
                            <input
                              disabled
                              readOnly
                              type="text"
                              value={formatVnd(grossPreview)}
                            />
                          </label>
                        </div>
                      </>
                    );
                  })()}

                  {allocError && (
                    <p className="admin-reconciliation-error" role="alert">
                      {allocError}
                    </p>
                  )}

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <button
                      className="admin-btn admin-btn-secondary"
                      disabled={busyKey !== null}
                      onClick={() => {
                        setAllocReceipt(null);
                        setAllocError("");
                      }}
                      type="button"
                    >
                      {tx("Hủy", "Cancel")}
                    </button>
                    <button
                      className="admin-btn admin-btn-primary"
                      disabled={busyKey !== null}
                      type="submit"
                    >
                      {busyKey === `allocate:${allocReceipt.id}`
                        ? tx("Đang phân bổ...", "Allocating...")
                        : tx("Xác nhận phân bổ", "Confirm allocation")}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
