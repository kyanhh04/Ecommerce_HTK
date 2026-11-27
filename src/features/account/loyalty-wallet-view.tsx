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

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  claimMonthlyTierBenefit,
  redeemLoyaltyReward,
} from "@/features/order/data";
import {
  CHECKIN_REWARD_SCHEDULE,
  claimDailyCheckin,
  getDailyCheckinStatus,
  type DailyCheckinState,
} from "@/features/order/loyalty-extras";
import type {
  LoyaltyLedgerEntry,
  LoyaltyRewardItem,
  LoyaltyWalletSummary,
} from "@/features/order/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";

type LedgerFilterKey = "ALL" | "EARN" | "SPEND" | "EXPIRE" | "ADJUST";

interface LoyaltyWalletViewProps {
  wallet: LoyaltyWalletSummary | null;
  rewards: LoyaltyRewardItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNavigateTab?: (tab: "orders" | "vouchers") => void;
  showToast: (message: string) => void;
}

function classifyLedgerEntry(entry: LoyaltyLedgerEntry): LedgerFilterKey {
  const kind = (entry.kind || "").toUpperCase();
  if (kind.includes("EXPIRE")) return "EXPIRE";
  if (kind.includes("CLAWBACK") || kind.includes("ADJUST") || kind.includes("REFUND")) {
    return "ADJUST";
  }
  if (entry.deltaPoints < 0 || kind.includes("SPEND") || kind.includes("REDEEM")) {
    return "SPEND";
  }
  return "EARN";
}

function formatDateTimeFull(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getTierLabel(code: string, isEn: boolean): string {
  switch (code.toUpperCase()) {
    case "DIAMOND":
      return isEn ? "Diamond" : "Kim Cương";
    case "GOLD":
      return isEn ? "Gold" : "Vàng";
    case "SILVER":
      return isEn ? "Silver" : "Bạc";
    default:
      return isEn ? "New member" : "Thành viên mới";
  }
}

export function LoyaltyWalletView({
  wallet,
  rewards,
  loading,
  error,
  onRefresh,
  onNavigateTab,
  showToast,
}: LoyaltyWalletViewProps) {
  const { locale, tx } = useI18n();
  const isEn = locale === "en";

  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilterKey>("ALL");
  const [ledgerLimit, setLedgerLimit] = useState<number>(10);
  const [showPendingDetails, setShowPendingDetails] = useState(false);

  const [confirmReward, setConfirmReward] = useState<LoyaltyRewardItem | null>(
    null,
  );
  const [redeemingRewardId, setRedeemingRewardId] = useState<string | null>(
    null,
  );
  const [claimingTierBenefit, setClaimingTierBenefit] = useState(false);

  const [checkinState, setCheckinState] = useState<DailyCheckinState | null>(
    null,
  );
  const [claimingCheckin, setClaimingCheckin] = useState(false);

  useEffect(() => {
    let active = true;
    void getDailyCheckinStatus().then((status) => {
      if (active) setCheckinState(status);
    });
    return () => {
      active = false;
    };
  }, [wallet?.userId]);

  useEffect(() => {
    if (!confirmReward) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmReward(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmReward]);

  const filteredLedger = useMemo(() => {
    if (!wallet) return [];
    if (ledgerFilter === "ALL") return wallet.ledger;
    return wallet.ledger.filter(
      (entry) => classifyLedgerEntry(entry) === ledgerFilter,
    );
  }, [wallet, ledgerFilter]);

  const visibleLedger = useMemo(
    () => filteredLedger.slice(0, ledgerLimit),
    [filteredLedger, ledgerLimit],
  );

  const handleDailyCheckin = async () => {
    if (claimingCheckin) return;
    setClaimingCheckin(true);
    try {
      const res = await claimDailyCheckin();
      if (res.state) {
        setCheckinState(res.state);
      } else {
        const refreshed = await getDailyCheckinStatus();
        if (refreshed) setCheckinState(refreshed);
      }
      await onRefresh();
      showToast(
        tx(
          `Điểm danh thành công! Bạn nhận được +${res.pointsAwarded} điểm tích lũy.`,
          `Checked in! You earned +${res.pointsAwarded} loyalty points.`,
        ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể điểm danh lúc này.", "Unable to check in right now."),
      );
    } finally {
      setClaimingCheckin(false);
    }
  };

  const handleConfirmRedeem = async () => {
    if (!confirmReward) return;
    const target = confirmReward;
    setRedeemingRewardId(target.id);
    try {
      await redeemLoyaltyReward(target.id);
      setConfirmReward(null);
      await onRefresh();
      showToast(
        tx(
          `Đã đổi voucher ${target.voucherCode} vào Kho Voucher.`,
          `Redeemed voucher ${target.voucherCode}.`,
        ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể đổi voucher.", "Failed to redeem voucher."),
      );
    } finally {
      setRedeemingRewardId(null);
    }
  };

  if (loading && !wallet) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div
          style={{
            height: 28,
            width: 240,
            background: "#f6f6f7",
            borderRadius: 4,
          }}
        />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
          }}
        >
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              style={{ height: 96, background: "#f6f6f7", borderRadius: 4 }}
            />
          ))}
        </div>
        <div style={{ height: 180, background: "#f6f6f7", borderRadius: 4 }} />
      </div>
    );
  }

  if (error && !wallet) {
    return (
      <div
        style={{
          padding: 24,
          border: "1px solid #e4e4e7",
          borderRadius: 4,
          background: "#ffffff",
          textAlign: "center",
        }}
      >
        <p style={{ margin: "0 0 12px", color: "#e5482d", fontSize: 14 }}>
          {error}
        </p>
        <button
          onClick={() => void onRefresh()}
          style={{
            minHeight: 44,
            padding: "0 16px",
            borderRadius: 4,
            border: "1px solid #18181b",
            background: "#ffffff",
            color: "#18181b",
            fontSize: 14,
            fontWeight: 600,
            cursor: "pointer",
          }}
          type="button"
        >
          {tx("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  if (!wallet) {
    return (
      <div
        style={{
          padding: 32,
          border: "1px solid #e4e4e7",
          borderRadius: 4,
          background: "#ffffff",
          textAlign: "center",
        }}
      >
        <p style={{ margin: "0 0 12px", color: "#71717a", fontSize: 14 }}>
          {tx(
            "Chưa có dữ liệu ví điểm tích lũy. Đặt đơn hàng đầu tiên để bắt đầu tích điểm.",
            "No loyalty wallet data yet. Place your first order to start earning points.",
          )}
        </p>
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 44,
            padding: "0 16px",
            borderRadius: 4,
            background: "#e5482d",
            color: "#ffffff",
            fontSize: 14,
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          {tx("Xem sản phẩm mới", "Browse products")}
        </Link>
      </div>
    );
  }

  const pendingLots = wallet.pendingLots ?? [];
  const expiringSoon = wallet.expiringSoonPoints ?? 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 22,
              fontWeight: 600,
              margin: 0,
              color: "#18181b",
            }}
          >
            {tx("Điểm tích lũy & Hạng thành viên", "Loyalty points & Tier")}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#71717a" }}>
            {tx(
              `1 điểm = ${(wallet.pointValueVnd ?? 1000).toLocaleString("vi-VN")}₫ · Tích ${wallet.earnRatePercent ?? 1}% tiền hàng (trừ phí ship) · Dùng tối đa ${wallet.limits?.maxRedeemPercent ?? 30}%/đơn`,
              `1 pt = ${(wallet.pointValueVnd ?? 1000).toLocaleString("vi-VN")} VND · Earn ${wallet.earnRatePercent ?? 1}% (excl. shipping) · Up to ${wallet.limits?.maxRedeemPercent ?? 30}%/order`,
            )}
          </p>
        </div>

        {wallet.tier && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                padding: "6px 12px",
                borderRadius: 999,
                background: "#f6f6f7",
                border: "1px solid #e4e4e7",
                fontSize: 13,
                fontWeight: 600,
                color: "#18181b",
              }}
            >
              {getTierLabel(wallet.tier.code, isEn)} (×{wallet.tier.multiplier})
            </span>
            {wallet.tier.monthlyVoucherClaimable && (
              <button
                disabled={claimingTierBenefit}
                onClick={async () => {
                  setClaimingTierBenefit(true);
                  try {
                    await claimMonthlyTierBenefit();
                    await onRefresh();
                    showToast(
                      tx(
                        "Đã nhận mã ưu đãi hàng tháng vào Kho Voucher.",
                        "Claimed monthly tier voucher.",
                      ),
                    );
                  } catch (err) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : tx(
                          "Chưa thể nhận ưu đãi lúc này.",
                          "Unable to claim right now.",
                        ),
                    );
                  } finally {
                    setClaimingTierBenefit(false);
                  }
                }}
                style={{
                  minHeight: 44,
                  padding: "0 14px",
                  borderRadius: 4,
                  border: "none",
                  background: "#e5482d",
                  color: "#ffffff",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: claimingTierBenefit ? "wait" : "pointer",
                }}
                type="button"
              >
                {claimingTierBenefit
                  ? tx("Đang nhận...", "Claiming...")
                  : tx("Nhận mã ưu đãi tháng", "Claim monthly voucher")}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expiring points inline alert */}
      {expiringSoon > 0 && (
        <div
          style={{
            padding: "12px 16px",
            border: "1px solid #e5482d",
            borderRadius: 4,
            background: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: 13.5, color: "#18181b" }}>
            <strong style={{ color: "#e5482d", fontVariantNumeric: "tabular-nums" }}>
              {expiringSoon} {tx("điểm sắp hết hạn", "points expiring soon")}
            </strong>
            {wallet.nextExpiryAt
              ? ` ${tx(`vào ngày ${formatDateShort(wallet.nextExpiryAt, locale)}. Dùng khi đặt hàng hoặc đổi voucher ngay.`, `on ${formatDateShort(wallet.nextExpiryAt, locale)}. Spend at checkout or redeem a voucher.`)}`
              : `. ${tx("Dùng khi đặt hàng hoặc đổi voucher trước khi hết hạn.", "Spend at checkout or redeem a voucher before expiry.")}`}
          </div>
          <Link
            href="/checkout"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "#e5482d",
              textDecoration: "underline",
              whiteSpace: "nowrap",
            }}
          >
            {tx("Dùng khi thanh toán", "Use at checkout")}
          </Link>
        </div>
      )}

      {/* Tier Progress */}
      {wallet.tier && wallet.tier.nextTier && (
        <div
          style={{
            padding: 14,
            background: "#f6f6f7",
            borderRadius: 4,
            border: "1px solid #e4e4e7",
            fontSize: 13,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ color: "#18181b", fontWeight: 600 }}>
              {tx(
                `Tiến độ lên hạng ${getTierLabel(wallet.tier.nextTier, false)}`,
                `Progress to ${getTierLabel(wallet.tier.nextTier, true)}`,
              )}
            </span>
            <span style={{ fontVariantNumeric: "tabular-nums", color: "#71717a" }}>
              {tx("Chi tiêu thêm", "Spend")} {formatVnd(wallet.tier.remainingVnd)}
            </span>
          </div>
          <div
            style={{
              height: 6,
              background: "#e4e4e7",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${Math.min(100, Math.max(0, wallet.tier.progressPercent))}%`,
                height: "100%",
                background: "#e5482d",
              }}
            />
          </div>
        </div>
      )}

      {/* Summary 3 Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
        }}
      >
        <div
          style={{
            padding: 16,
            border: "1px solid #e4e4e7",
            borderRadius: 4,
            background: "#ffffff",
          }}
        >
          <div style={{ fontSize: 12.5, color: "#71717a" }}>
            {tx("Điểm khả dụng", "Available points")}
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: wallet.balancePoints < 0 ? "#e5482d" : "#18181b",
              marginTop: 4,
            }}
          >
            {wallet.balancePoints} {tx("điểm", "pts")}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "#71717a",
              marginTop: 2,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {tx("Tương đương", "Worth")} {formatVnd(wallet.balanceVnd)}
          </div>
        </div>

        <div
          style={{
            padding: 16,
            border: "1px solid #e4e4e7",
            borderRadius: 4,
            background: "#ffffff",
          }}
        >
          <div style={{ fontSize: 12.5, color: "#71717a" }}>
            {tx("Đang chờ duyệt", "Pending approval")}
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: "#18181b",
              marginTop: 4,
            }}
          >
            {wallet.pendingPoints ?? 0} {tx("điểm", "pts")}
          </div>
          <div style={{ fontSize: 12.5, color: "#71717a", marginTop: 2 }}>
            {pendingLots.length > 0 ? (
              <button
                onClick={() => setShowPendingDetails((v) => !v)}
                style={{
                  padding: 0,
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: 12.5,
                  textDecoration: "underline",
                  cursor: "pointer",
                }}
                type="button"
              >
                {showPendingDetails
                  ? tx("Ẩn chi tiết lô chờ duyệt", "Hide pending lots")
                  : tx(
                    `Xem ${pendingLots.length} lô chờ mở khóa`,
                    `View ${pendingLots.length} pending lot(s)`,
                  )}
              </button>
            ) : (
              tx("Mở khóa sau thời hạn đổi trả", "Unlocks after return window")
            )}
          </div>
        </div>

        <div
          style={{
            padding: 16,
            border: "1px solid #e4e4e7",
            borderRadius: 4,
            background: "#ffffff",
          }}
        >
          <div style={{ fontSize: 12.5, color: "#71717a" }}>
            {tx("Sắp hết hạn (30 ngày)", "Expiring in 30 days")}
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: expiringSoon > 0 ? "#e5482d" : "#18181b",
              marginTop: 4,
            }}
          >
            {expiringSoon} {tx("điểm", "pts")}
          </div>
          <div style={{ fontSize: 12.5, color: "#71717a", marginTop: 2 }}>
            {wallet.nextExpiryAt
              ? `${tx("Hạn gần nhất:", "Next expiry:")} ${formatDateShort(wallet.nextExpiryAt, locale)}`
              : tx("Không có điểm sắp hết hạn", "None expiring soon")}
          </div>
        </div>
      </div>

      {/* Expandable Pending Lots Detail */}
      {showPendingDetails && pendingLots.length > 0 && (
        <section
          style={{
            padding: 16,
            border: "1px solid #e4e4e7",
            borderRadius: 4,
            background: "#ffffff",
          }}
        >
          <h2
            style={{
              fontSize: 15,
              fontWeight: 600,
              margin: "0 0 10px",
              color: "#18181b",
            }}
          >
            {tx(
              `Chi tiết các lô điểm đang chờ duyệt (${pendingLots.length})`,
              `Pending point lots (${pendingLots.length})`,
            )}
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {pendingLots.map((lot) => (
              <div
                key={lot.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "10px 12px",
                  background: "#f6f6f7",
                  borderRadius: 4,
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: "#18181b" }}>
                    {lot.shopOrderId
                      ? tx(
                        `Đơn hàng #${lot.shopOrderId.slice(0, 8).toUpperCase()}`,
                        `Order #${lot.shopOrderId.slice(0, 8).toUpperCase()}`,
                      )
                      : tx("Điểm thưởng chờ duyệt", "Pending reward points")}
                  </div>
                  <div style={{ fontSize: 12, color: "#71717a", marginTop: 2 }}>
                    {tx("Mở khóa:", "Unlocks:")}{" "}
                    {formatDateShort(lot.unlockAt, locale)}
                    {lot.expiresAt
                      ? ` · ${tx("Hết hạn:", "Expires:")} ${formatDateShort(lot.expiresAt, locale)}`
                      : ""}
                  </div>
                </div>
                <div
                  style={{
                    fontWeight: 600,
                    color: "#18181b",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  +{lot.points} {tx("điểm", "pts")}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Daily Check-in (rendered only when backend exposes /v1/loyalty/checkin) */}
      {checkinState && (
        <section
          style={{
            padding: 18,
            border: "1px solid #e4e4e7",
            borderRadius: 4,
            background: "#ffffff",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  margin: 0,
                  color: "#18181b",
                }}
              >
                {tx("Điểm danh hàng ngày", "Daily check-in")}
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: "#71717a" }}>
                {tx(
                  `Chuỗi hiện tại: ${checkinState.streakDays}/7 ngày · Điểm danh liên tiếp để nhận thêm điểm.`,
                  `Current streak: ${checkinState.streakDays}/7 days · Check in daily to earn bonus points.`,
                )}
              </p>
            </div>
            <button
              disabled={claimingCheckin || checkinState.checkedInToday}
              onClick={() => void handleDailyCheckin()}
              style={{
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 4,
                border: "none",
                background: checkinState.checkedInToday ? "#e4e4e7" : "#e5482d",
                color: checkinState.checkedInToday ? "#71717a" : "#ffffff",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: checkinState.checkedInToday ? "default" : "pointer",
              }}
              type="button"
            >
              {checkinState.checkedInToday
                ? tx("Đã điểm danh hôm nay", "Checked in today")
                : claimingCheckin
                  ? tx("Đang xử lý...", "Checking in...")
                  : tx(
                      `Điểm danh nhận +${checkinState.todayRewardPoints} điểm`,
                      `Check in for +${checkinState.todayRewardPoints} pts`,
                    )}
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(84px, 1fr))",
              gap: 8,
            }}
          >
            {(checkinState.schedule ?? CHECKIN_REWARD_SCHEDULE).map(
              (pts, idx) => {
                const dayNum = idx + 1;
                const completed = dayNum <= checkinState.streakDays;
                const isTodayTarget =
                  !checkinState.checkedInToday &&
                  dayNum === (checkinState.streakDays % 7) + 1;
                return (
                  <div
                    key={dayNum}
                    style={{
                      padding: "10px 8px",
                      borderRadius: 4,
                      border: isTodayTarget
                        ? "1px solid #e5482d"
                        : "1px solid #e4e4e7",
                      background: completed ? "#f6f6f7" : "#ffffff",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: 12, color: "#71717a" }}>
                      {tx(`Ngày ${dayNum}`, `Day ${dayNum}`)}
                    </div>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        marginTop: 4,
                        fontVariantNumeric: "tabular-nums",
                        color: isTodayTarget ? "#e5482d" : "#18181b",
                      }}
                    >
                      +{pts}
                    </div>
                    <div
                      style={{ fontSize: 11.5, color: "#71717a", marginTop: 2 }}
                    >
                      {completed
                        ? tx("Đã nhận", "Claimed")
                        : isTodayTarget
                          ? tx("Hôm nay", "Today")
                          : tx("Chưa mở", "Locked")}
                    </div>
                  </div>
                );
              },
            )}
          </div>
        </section>
      )}

      {/* Redeem Points for Vouchers */}
      <section
        style={{
          padding: 18,
          border: "1px solid #e4e4e7",
          borderRadius: 4,
          background: "#ffffff",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, color: "#18181b" }}>
            {tx("Đổi điểm lấy voucher", "Redeem points for vouchers")}
          </h2>
          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab("vouchers")}
              style={{
                padding: 0,
                border: "none",
                background: "transparent",
                color: "#18181b",
                fontSize: 13,
                textDecoration: "underline",
                cursor: "pointer",
              }}
              type="button"
            >
              {tx("Xem Kho Voucher của tôi", "View my voucher wallet")}
            </button>
          )}
        </div>

        {rewards.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13.5, color: "#71717a" }}>
            {tx(
              "Hiện chưa có ưu đãi đổi điểm nào đang mở.",
              "No voucher redemption offers are available right now.",
            )}
          </p>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 12,
            }}
          >
            {rewards.map((rw) => (
              <div
                key={rw.id}
                style={{
                  padding: 14,
                  border: "1px solid #e4e4e7",
                  borderRadius: 4,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: "#18181b",
                      marginBottom: 4,
                    }}
                  >
                    {rw.title}
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: "#71717a",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {rw.voucherCode} ·{" "}
                    <strong style={{ color: "#e5482d" }}>
                      {rw.pointsCost} {tx("điểm", "pts")}
                    </strong>
                  </div>
                  <div style={{ fontSize: 12, color: "#71717a", marginTop: 2 }}>
                    {tx(
                      `Đã đổi ${rw.usedByUser}/${rw.perUserLimit}`,
                      `Used ${rw.usedByUser}/${rw.perUserLimit}`,
                    )}
                    {rw.stock !== null && rw.stock !== undefined
                      ? ` · ${tx(`Còn ${rw.stock}`, `${rw.stock} left`)}`
                      : ""}
                  </div>
                </div>
                <button
                  disabled={!rw.redeemable || redeemingRewardId === rw.id}
                  onClick={() => setConfirmReward(rw)}
                  style={{
                    minHeight: 44,
                    padding: "0 14px",
                    borderRadius: 4,
                    border: "none",
                    background: rw.redeemable ? "#e5482d" : "#e4e4e7",
                    color: rw.redeemable ? "#ffffff" : "#71717a",
                    fontSize: 13,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    cursor: rw.redeemable ? "pointer" : "default",
                  }}
                  type="button"
                >
                  {tx("Đổi mã", "Redeem")}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Ledger History with Filter Tabs & Load More */}
      <section
        style={{
          padding: 18,
          border: "1px solid #e4e4e7",
          borderRadius: 4,
          background: "#ffffff",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, color: "#18181b" }}>
            {tx("Lịch sử giao dịch điểm", "Points history")}
          </h2>
          <span
            style={{
              fontSize: 12.5,
              color: "#71717a",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {filteredLedger.length} {tx("giao dịch", "transactions")}
          </span>
        </div>

        {/* Underline Filter Tabs */}
        <div
          role="tablist"
          style={{
            display: "flex",
            gap: 16,
            borderBottom: "1px solid #e4e4e7",
            overflowX: "auto",
            overflowY: "hidden",
            scrollbarWidth: "none",
          }}
        >
          {(
            [
              { key: "ALL", label: tx("Tất cả", "All") },
              { key: "EARN", label: tx("Cộng điểm", "Earned") },
              { key: "SPEND", label: tx("Đã tiêu / Đổi", "Spent") },
              { key: "EXPIRE", label: tx("Hết hạn", "Expired") },
              { key: "ADJUST", label: tx("Thu hồi & Điều chỉnh", "Adjustments") },
            ] as const
          ).map((tab) => {
            const active = ledgerFilter === tab.key;
            return (
              <button
                aria-selected={active}
                key={tab.key}
                onClick={() => {
                  setLedgerFilter(tab.key);
                  setLedgerLimit(10);
                }}
                role="tab"
                style={{
                  minHeight: 40,
                  padding: "0 2px",
                  border: "none",
                  borderBottom: active
                    ? "2px solid #e5482d"
                    : "2px solid transparent",
                  background: "transparent",
                  color: active ? "#18181b" : "#71717a",
                  fontSize: 13.5,
                  fontWeight: active ? 600 : 400,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                }}
                type="button"
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {visibleLedger.length === 0 ? (
          <div style={{ padding: "20px 0", fontSize: 13.5, color: "#71717a", textAlign: "center" }}>
            {tx(
              "Không có giao dịch điểm nào trong mục này.",
              "No point transactions in this category.",
            )}
          </div>
        ) : (
          <>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {visibleLedger.map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12,
                    padding: "12px 0",
                    borderBottom: "1px solid #f6f6f7",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, color: "#18181b" }}>
                      {entry.note}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "#71717a",
                        marginTop: 3,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {formatDateTimeFull(entry.createdAt, locale)}
                      {entry.shopOrderId
                        ? ` · #${entry.shopOrderId.slice(0, 8).toUpperCase()}`
                        : ""}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        fontVariantNumeric: "tabular-nums",
                        color: entry.deltaPoints >= 0 ? "#18181b" : "#e5482d",
                      }}
                    >
                      {entry.deltaPoints >= 0
                        ? `+${entry.deltaPoints}`
                        : entry.deltaPoints}{" "}
                      {tx("điểm", "pts")}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "#71717a",
                        marginTop: 2,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {tx("Số dư:", "Balance:")} {entry.balanceAfter}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {filteredLedger.length > visibleLedger.length && (
              <div style={{ display: "flex", justifyContent: "center", paddingTop: 4 }}>
                <button
                  onClick={() => setLedgerLimit((prev) => prev + 10)}
                  style={{
                    minHeight: 44,
                    padding: "0 20px",
                    borderRadius: 4,
                    border: "1px solid #18181b",
                    background: "#ffffff",
                    color: "#18181b",
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  type="button"
                >
                  {tx(
                    `Xem thêm (${filteredLedger.length - visibleLedger.length} giao dịch còn lại)`,
                    `Load more (${filteredLedger.length - visibleLedger.length} remaining)`,
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Redeem Confirmation Dialog */}
      {confirmReward && (
        <div
          onClick={() => {
            if (!redeemingRewardId) setConfirmReward(null);
          }}
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(24, 24, 27, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 1200,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#ffffff",
              borderRadius: 4,
              border: "1px solid #e4e4e7",
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#18181b" }}>
              {tx("Xác nhận đổi voucher", "Confirm voucher redemption")}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: "#18181b", lineHeight: 1.5 }}>
              {tx(
                `Bạn muốn dùng ${confirmReward.pointsCost} điểm để đổi mã ${confirmReward.voucherCode} (${confirmReward.title})?`,
                `Spend ${confirmReward.pointsCost} points to redeem ${confirmReward.voucherCode} (${confirmReward.title})?`,
              )}
            </p>
            <div
              style={{
                padding: 12,
                background: "#f6f6f7",
                borderRadius: 4,
                fontSize: 13,
                color: "#71717a",
                fontVariantNumeric: "tabular-nums",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tx("Số dư hiện tại", "Current balance")}</span>
                <strong style={{ color: "#18181b" }}>
                  {wallet.balancePoints} {tx("điểm", "pts")}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tx("Số điểm trừ", "Points deducted")}</span>
                <strong style={{ color: "#e5482d" }}>
                  -{confirmReward.pointsCost} {tx("điểm", "pts")}
                </strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingTop: 4,
                  borderTop: "1px solid #e4e4e7",
                }}
              >
                <span>{tx("Số dư còn lại", "Remaining balance")}</span>
                <strong style={{ color: "#18181b" }}>
                  {Math.max(0, wallet.balancePoints - confirmReward.pointsCost)}{" "}
                  {tx("điểm", "pts")}
                </strong>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 4,
              }}
            >
              <button
                disabled={Boolean(redeemingRewardId)}
                onClick={() => setConfirmReward(null)}
                style={{
                  minHeight: 44,
                  padding: "0 16px",
                  borderRadius: 4,
                  border: "1px solid #18181b",
                  background: "#ffffff",
                  color: "#18181b",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                type="button"
              >
                {tx("Hủy", "Cancel")}
              </button>
              <button
                disabled={Boolean(redeemingRewardId)}
                onClick={() => void handleConfirmRedeem()}
                style={{
                  minHeight: 44,
                  padding: "0 16px",
                  borderRadius: 4,
                  border: "none",
                  background: "#e5482d",
                  color: "#ffffff",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: redeemingRewardId ? "wait" : "pointer",
                }}
                type="button"
              >
                {redeemingRewardId
                  ? tx("Đang đổi...", "Redeeming...")
                  : tx("Xác nhận đổi", "Confirm redeem")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

