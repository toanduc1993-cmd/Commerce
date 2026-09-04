'use client';

/**
 * /don-hang — Bước 3b: Đơn hàng (PO)
 *
 * Vì sao có trang này (anh Hưng 20/08/2026: "Duyệt PO xong làm gì tiếp??????"):
 * trước đây tạo PO xong thì đơn hàng biến mất. Chuỗi `poCode` xuất hiện đúng MỘT lần
 * trong toàn bộ giao diện — một dòng thông báo nổi ở /duyet — rồi thôi. Nút sau khi
 * duyệt lại chỉ sang /hop-dong, nơi chắc chắn không có nó: module 4 gom theo contractNo,
 * mà createPoFromBid không sinh contractNo, nên 0/1.760 hợp đồng ở đó đến từ PO.
 *
 * Anh Hưng chốt PO là BƯỚC RIÊNG, không phải hợp đồng. Nên trang này là chỗ đứng của
 * đơn hàng: xem lại đơn vừa tạo, xem nó mua gì, của ai, bao nhiêu, đã về chưa.
 * Số hợp đồng thật chỉ điền sau khi ký giấy với nhà cung cấp — lúc đó nó mới lên module 4.
 *
 * API GET /api/v1/pos đã có sẵn từ trước (listController.js:156) nhưng chưa trang nào gọi.
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell, EmptyState, StatCard } from '@/components/layout/AppShell';
import { fetchPOs, type PORow } from '@/lib/api';
import { Toaster, toast } from 'react-hot-toast';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—';

const fmtMoney = (v?: number | null, currency = 'VND') => {
  if (!v) return '—';
  if (currency === 'USD') return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (v >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} tr`;
  return v.toLocaleString('vi-VN');
};

const fmtNum = (v?: number | null) =>
  v == null ? '—' : v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/** Nhãn trạng thái — màu MANG NGHĨA, không mang thẩm mỹ (UI_DESIGN_SYSTEM mục 2). */
// Màu lấy từ 5 kênh ngữ nghĩa trong globals.css, không tự chọn sắc độ Tailwind.
const TRANG_THAI: Record<string, { nhan: string; lop: string }> = {
  ISSUED: { nhan: 'Đã phát hành', lop: 'badge-info' },
  ORDERED: { nhan: 'Đã đặt', lop: 'badge-info' },
  PARTIAL: { nhan: 'Về một phần', lop: 'badge-warning' },
  RECEIVED: { nhan: 'Đã về đủ', lop: 'badge-success' },
  CANCELLED: { nhan: 'Đã huỷ', lop: 'badge-danger' },
};

export default function DonHangPage() {
  const [pos, setPos] = useState<PORow[]>([]);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [moRong, setMoRong] = useState<string | null>(null);
  const [tim, setTim] = useState('');

  // Tách khối tải ra khỏi useEffect để nút "Thử lại" gọi lại đúng hàm này.
  // Mỗi lượt nạp tự đặt lại cờ đang tải và xoá lỗi cũ.
  const nap = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      setPos(await fetchPOs());
    } catch (e) {
      const m = (e as Error).message;
      setLoi(`Máy chủ không phản hồi — /api/v1/pos (${m})`);
      toast.error(`Không tải được danh sách đơn hàng: ${m}`);
    } finally {
      setDangTai(false);
    }
  }, []);

  useEffect(() => {
    nap();
  }, [nap]);

  const hienThi = useMemo(() => {
    const q = tim.trim().toLowerCase();
    if (!q) return pos;
    return pos.filter((p) =>
      [p.poCode, p.vendorName, p.bid?.project?.code, p.bid?.bidCode, p.bid?.legacyBidCode, p.bid?.subject]
        .some((x) => (x || '').toLowerCase().includes(q)),
    );
  }, [pos, tim]);

  const tong = useMemo(() => {
    const soDong = pos.reduce((s, p) => s + (p.contractDetails?.length || 0), 0);
    const daVe = pos.reduce(
      (s, p) => s + (p.contractDetails || []).filter((d) => d.arrivedDate).length, 0);
    const tienVND = pos.filter((p) => p.currency !== 'USD').reduce((s, p) => s + (p.totalValue || 0), 0);
    return { soPO: pos.length, soDong, daVe, tienVND };
  }, [pos]);

  return (
    <AppShell
      step="3b"
      eyebrow="Quy trình mua sắm"
      title="Đơn hàng (PO)"
      subtitle="Đơn đặt hàng sinh ra từ bước 3. Số hợp đồng chỉ điền sau khi ký giấy với nhà cung cấp."
      loading={dangTai}
      loadingText="Đang tải đơn hàng…"
      // Chỉ treo màn lỗi khi không còn dữ liệu cũ để bày.
      error={pos.length === 0 ? loi : null}
      onRetry={nap}
      actions={
        <div className="relative">
          <span className="material-symbols-outlined text-[18px] absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none">
            search
          </span>
          <input
            value={tim}
            onChange={(e) => setTim(e.target.value)}
            aria-label="Tìm đơn hàng"
            placeholder="Tìm mã PO, nhà cung cấp, dự án…"
            className="input w-72 pl-9"
          />
        </div>
      }
    >
      <Toaster position="top-right" />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Số đơn hàng" value={tong.soPO.toLocaleString('vi-VN')} />
        <StatCard label="Dòng hàng" value={tong.soDong.toLocaleString('vi-VN')} />
        <StatCard
          label="Dòng đã về"
          value={`${tong.daVe.toLocaleString('vi-VN')}/${tong.soDong.toLocaleString('vi-VN')}`}
          hint={tong.soDong ? `${Math.round((tong.daVe / tong.soDong) * 100)}% đã nhận` : undefined}
          tone={tong.soDong && tong.daVe === tong.soDong ? 'success' : undefined}
        />
        <StatCard label="Giá trị (VND, chưa VAT)" value={fmtMoney(tong.tienVND)} />
      </div>

          {hienThi.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={pos.length === 0 ? 'receipt_long' : 'search_off'}
                title={pos.length === 0 ? 'Chưa có đơn hàng nào' : 'Không có đơn hàng nào khớp từ khoá'}
                hint={
                  pos.length === 0
                    ? 'Đơn hàng sinh ra ở bước 3 sau khi chốt nhà cung cấp cho một đợt báo giá.'
                    : `Đang lọc theo “${tim}”. Xoá từ khoá để xem lại toàn bộ ${pos.length} đơn hàng.`
                }
                action={
                  pos.length === 0 ? (
                    <Link href="/duyet" className="btn btn-primary">
                      <span className="material-symbols-outlined text-[16px]">how_to_reg</span>
                      Sang bước 3 — So sánh &amp; Duyệt
                    </Link>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={() => setTim('')}>
                      Xoá từ khoá
                    </button>
                  )
                }
              />
            </div>
          ) : (
            <div className="tbl-wrap">
                <table className="tbl min-w-max">
                  <thead>
                    <tr>
                      <th className="w-8"></th>
                      <th>Mã PO</th>
                      <th>Dự án</th>
                      <th>Nhà cung cấp</th>
                      <th>Từ đợt báo giá</th>
                      <th className="num">Giá trị</th>
                      <th className="num">Dòng</th>
                      <th>Trạng thái</th>
                      <th>Ngày</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hienThi.map((p) => {
                      const dong = p.contractDetails || [];
                      const ve = dong.filter((d) => d.arrivedDate).length;
                      const tt = TRANG_THAI[p.status] || { nhan: p.status, lop: 'badge-brand' };
                      const dangMo = moRong === p.id;
                      const maDot = p.bid?.bidCode || p.bid?.legacyBidCode;
                      return (
                        <Fragment key={p.id}>
                          <tr
                            onClick={() => setMoRong(dangMo ? null : p.id)}
                            className="cursor-pointer"
                          >
                            <td className="text-[var(--color-muted)]">
                              <span className="material-symbols-outlined text-[16px] align-middle">
                                {dangMo ? 'expand_more' : 'chevron_right'}
                              </span>
                            </td>
                            <td className="mono font-bold text-[var(--color-brand)]">{p.poCode}</td>
                            <td className="mono text-[var(--color-muted)]">
                              {p.bid?.project?.code || p.contractDetails?.[0]?.projectCode || '—'}
                            </td>
                            <td className="max-w-[200px] truncate" title={p.vendorName || ''}>
                              {p.vendorName || '—'}
                            </td>
                            <td className="max-w-[220px]">
                              {p.bid ? (
                                <Link
                                  href={`/duyet?bid=${p.bid.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[var(--color-info)] hover:underline truncate block"
                                  title={p.bid.subject || ''}
                                >
                                  {maDot || p.bid.subject || 'đợt báo giá'}
                                </Link>
                              ) : (
                                <span className="text-[var(--color-muted)]">—</span>
                              )}
                            </td>
                            <td className="num mono font-bold whitespace-nowrap">
                              {fmtMoney(p.totalValue, p.currency)}
                            </td>
                            <td className="num mono">
                              {ve}/{dong.length}
                            </td>
                            <td>
                              <span className={`badge ${tt.lop}`}>{tt.nhan}</span>
                            </td>
                            <td className="mono text-[var(--color-muted)] whitespace-nowrap">
                              {fmtDate(p.issuedAt)}
                            </td>
                          </tr>

                          {dangMo && (
                            <tr className="bg-[var(--color-surface-container-low)]">
                              <td colSpan={9} className="p-3">
                                {dong.length === 0 ? (
                                  <div className="text-caption text-[var(--color-muted)]">
                                    Đơn hàng này không có dòng hàng nào.
                                  </div>
                                ) : (
                                  <div className="tbl-wrap">
                                    <table className="tbl min-w-max">
                                      <thead>
                                        <tr>
                                          <th>Quy cách</th>
                                          <th>Mác</th>
                                          <th>Ghi chú</th>
                                          <th className="num">SL</th>
                                          <th className="num">KL (kg)</th>
                                          <th className="num">Đơn giá</th>
                                          <th className="num">Thành tiền</th>
                                          <th>Hàng về</th>
                                          <th>Số HĐ</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {dong.map((d) => (
                                          <tr key={d.id}>
                                            <td className="max-w-[240px] truncate" title={d.actualProfile || ''}>
                                              {d.actualProfile || '—'}
                                            </td>
                                            <td className="mono max-w-[110px] truncate" title={d.actualGrade || ''}>
                                              {d.actualGrade || '—'}
                                            </td>
                                            <td className="max-w-[160px] truncate" title={d.notes || ''}>
                                              {d.notes || '—'}
                                            </td>
                                            <td className="num mono">{fmtNum(d.contractQty)}</td>
                                            <td className="num mono">
                                              {d.contractWeight ? fmtNum(d.contractWeight) : '—'}
                                            </td>
                                            <td className="num mono">{fmtNum(d.unitPriceNoVAT)}</td>
                                            <td className="num mono font-bold text-[var(--color-success)]">
                                              {fmtMoney(d.totalNoVAT, d.currency || p.currency)}
                                            </td>
                                            <td className="mono text-[var(--color-muted)] whitespace-nowrap">
                                              {d.arrivedDate ? fmtDate(d.arrivedDate) : '—'}
                                            </td>
                                            <td className="mono">
                                              {d.contractNo || (
                                                <span
                                                  className="text-[var(--color-warning)]"
                                                  title="Chưa ký hợp đồng nên chưa có số — đơn hàng chưa lên module 4"
                                                >
                                                  chưa có
                                                </span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
            </div>
          )}

      <p className="text-caption text-[var(--color-muted)] max-w-[78ch] leading-relaxed">
        Cột <b>Số HĐ</b> trống nghĩa là chưa ký hợp đồng giấy với nhà cung cấp. Đơn hàng chỉ xuất hiện
        ở bước 4 (Hợp đồng) sau khi có số hợp đồng thật — module 4 gom theo số hợp đồng.
        {' '}Dòng đơn hàng <b>không có cột mã vật tư</b>: bảng dòng đơn hàng lấy từ ContractDetail,
        bản ghi này không lưu mã vật tư mà chỉ lưu quy cách, mác và ghi chú. Đây là đúng thiết kế,
        không phải lỗi hiển thị — muốn tra theo mã thì xem ở phiếu mua (PR) tại bước 1.
      </p>
    </AppShell>
  );
}
