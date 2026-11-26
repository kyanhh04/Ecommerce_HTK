import Link from "next/link";

export default function AdminTransactionDetailPage() {
  return (
    <main className="admin-unavailable-page">
      <Link href="/admin/transactions">Quay lại giao dịch</Link>
      <h1>Chi tiết giao dịch</h1>
      <section className="admin-unavailable-panel" role="status">
        <h2>Tính năng chưa khả dụng</h2>
      </section>
    </main>
  );
}
