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

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Sidebar } from '@/components/layout/Sidebar';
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
const TRANG_THAI: Record<string, { nhan: string; lop: string }> = {
  ISSUED: { nhan: 'Đã phát hành', lop: 'bg-blue-100 text-blue-700' },
  ORDERED: { nhan: 'Đã đặt', lop: 'bg-blue-100 text-blue-700' },
  PARTIAL: { nhan: 'Về một phần', lop: 'bg-amber-100 text-amber-700' },
  RECEIVED: { nhan: 'Đã về đủ', lop: 'bg-emerald-100 text-emerald-700' },
  CANCELLED: { nhan: 'Đã huỷ', lop: 'bg-red-100 text-red-700' },
};

export default function DonHangPage() {
  const [pos, setPos] = useState<PORow[]>([]);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [moRong, setMoRong] = useState<string | null>(null);
  const [tim, setTim] = useState('');

  useEffect(() => {
    (async () => {
      try {
        setPos(await fetchPOs());
      } catch (e) {
        const m = (e as Error).message;
        setLoi(m);
        toast.error(`Không tải được danh sách đơn hàng: ${m}`);
      } finally {
        setDangTai(false);
      }
    })();
  }, []);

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
    <div className="flex h-screen bg-slate-50">
      <Toaster position="top-right" />
      <Sidebar />

      <main className="flex-1 overflow-auto">
        <div className="px-6 py-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl font-bold text-[#1B365D]">Đơn hàng (PO)</h1>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Đơn đặt hàng sinh ra từ bước 3 · số hợp đồng chỉ điền sau khi ký giấy với nhà cung cấp
              </p>
            </div>
            <input
              value={tim}
              onChange={(e) => setTim(e.target.value)}
              placeholder="Tìm mã PO, nhà cung cấp, dự án…"
              className="text-xs border border-slate-300 rounded px-3 py-1.5 w-72 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/30"
            />
          </div>

          {/* ── số liệu ─────────────────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
            {[
              { nhan: 'Số đơn hàng', giatri: tong.soPO.toLocaleString('vi-VN') },
              { nhan: 'Dòng hàng', giatri: tong.soDong.toLocaleString('vi-VN') },
              { nhan: 'Dòng đã về', giatri: `${tong.daVe.toLocaleString('vi-VN')}/${tong.soDong.toLocaleString('vi-VN')}` },
              { nhan: 'Giá trị (VND, chưa VAT)', giatri: fmtMoney(tong.tienVND) },
            ].map((o) => (
              <div key={o.nhan} className="bg-white border border-slate-200 rounded px-4 py-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">{o.nhan}</div>
                <div className="text-lg font-bold text-[#1B365D] font-mono tabular-nums">{o.giatri}</div>
              </div>
            ))}
          </div>

          {/* ── bảng ────────────────────────────────────────────── */}
          <div className="mt-5 bg-white border border-slate-200 rounded overflow-hidden">
            {dangTai ? (
              <div className="p-10 text-center text-sm text-slate-400">Đang tải…</div>
            ) : loi ? (
              <div className="p-10 text-center text-sm text-red-600">{loi}</div>
            ) : hienThi.length === 0 ? (
              <div className="p-10 text-center">
                <div className="text-sm text-slate-500">
                  {pos.length === 0 ? 'Chưa có đơn hàng nào.' : 'Không có đơn hàng nào khớp từ khoá.'}
                </div>
                {pos.length === 0 && (
                  <Link href="/duyet" className="text-xs text-[#1B365D] underline mt-2 inline-block">
                    Sang bước 3 — So sánh &amp; Duyệt để tạo đơn hàng
                  </Link>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-[11px]">
                  <thead className="bg-[#1B365D] text-white sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2 text-left w-8"></th>
                      <th className="px-3 py-2 text-left">Mã PO</th>
                      <th className="px-3 py-2 text-left">Dự án</th>
                      <th className="px-3 py-2 text-left">Nhà cung cấp</th>
                      <th className="px-3 py-2 text-left">Từ đợt báo giá</th>
                      <th className="px-3 py-2 text-right">Giá trị</th>
                      <th className="px-3 py-2 text-right">Dòng</th>
                      <th className="px-3 py-2 text-left">Trạng thái</th>
                      <th className="px-3 py-2 text-left">Ngày</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hienThi.map((p) => {
                      const dong = p.contractDetails || [];
                      const ve = dong.filter((d) => d.arrivedDate).length;
                      const tt = TRANG_THAI[p.status] || { nhan: p.status, lop: 'bg-slate-100 text-slate-600' };
                      const dangMo = moRong === p.id;
                      const maDot = p.bid?.bidCode || p.bid?.legacyBidCode;
                      return (
                        <Fragment key={p.id}>
                          <tr
                            onClick={() => setMoRong(dangMo ? null : p.id)}
                            className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
                          >
                            <td className="px-3 py-2 text-slate-400">{dangMo ? '▾' : '▸'}</td>
                            <td className="px-3 py-2 font-mono font-bold text-[#1B365D]">{p.poCode}</td>
                            <td className="px-3 py-2 font-mono text-[10px] text-slate-500">
                              {p.bid?.project?.code || p.contractDetails?.[0]?.projectCode || '—'}
                            </td>
                            <td className="px-3 py-2 max-w-[200px] truncate" title={p.vendorName || ''}>
                              {p.vendorName || '—'}
                            </td>
                            <td className="px-3 py-2 max-w-[220px]">
                              {p.bid ? (
                                <Link
                                  href={`/duyet?bid=${p.bid.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[#1B365D] underline truncate block"
                                  title={p.bid.subject || ''}
                                >
                                  {maDot || p.bid.subject || 'đợt báo giá'}
                                </Link>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">
                              {fmtMoney(p.totalValue, p.currency)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {ve}/{dong.length}
                            </td>
                            <td className="px-3 py-2">
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${tt.lop}`}>
                                {tt.nhan}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-[10px] text-slate-500">
                              {fmtDate(p.issuedAt)}
                            </td>
                          </tr>

                          {dangMo && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={9} className="px-3 py-3">
                                {dong.length === 0 ? (
                                  <div className="text-[11px] text-slate-400">
                                    Đơn hàng này không có dòng hàng nào.
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto border border-slate-200 rounded bg-white">
                                    <table className="w-full min-w-max text-[10px]">
                                      <thead className="bg-slate-100 text-slate-600">
                                        <tr>
                                          <th className="px-2 py-1.5 text-left">Quy cách</th>
                                          <th className="px-2 py-1.5 text-left">Mác</th>
                                          <th className="px-2 py-1.5 text-left">Ghi chú</th>
                                          <th className="px-2 py-1.5 text-right">SL</th>
                                          <th className="px-2 py-1.5 text-right">KL (kg)</th>
                                          <th className="px-2 py-1.5 text-right">Đơn giá</th>
                                          <th className="px-2 py-1.5 text-right">Thành tiền</th>
                                          <th className="px-2 py-1.5 text-left">Hàng về</th>
                                          <th className="px-2 py-1.5 text-left">Số HĐ</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {dong.map((d) => (
                                          <tr key={d.id} className="border-t border-slate-100">
                                            <td
                                              className="px-2 py-1.5 max-w-[240px] truncate"
                                              title={d.actualProfile || ''}
                                            >
                                              {d.actualProfile || '—'}
                                            </td>
                                            <td className="px-2 py-1.5 font-mono max-w-[110px] truncate"
                                                title={d.actualGrade || ''}>
                                              {d.actualGrade || '—'}
                                            </td>
                                            <td className="px-2 py-1.5 max-w-[160px] truncate" title={d.notes || ''}>
                                              {d.notes || '—'}
                                            </td>
                                            <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                                              {fmtNum(d.contractQty)}
                                            </td>
                                            <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                                              {d.contractWeight ? fmtNum(d.contractWeight) : '—'}
                                            </td>
                                            <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                                              {fmtNum(d.unitPriceNoVAT)}
                                            </td>
                                            <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold text-emerald-700">
                                              {fmtMoney(d.totalNoVAT, d.currency || p.currency)}
                                            </td>
                                            <td className="px-2 py-1.5 font-mono text-slate-500">
                                              {d.arrivedDate ? fmtDate(d.arrivedDate) : '—'}
                                            </td>
                                            <td className="px-2 py-1.5 font-mono">
                                              {d.contractNo || (
                                                <span className="text-amber-600" title="Chưa ký hợp đồng nên chưa có số — đơn hàng chưa lên module 4">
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
          </div>

          <p className="text-[10px] text-slate-400 mt-3 max-w-3xl leading-relaxed">
            Cột <b>Số HĐ</b> trống nghĩa là chưa ký hợp đồng giấy với nhà cung cấp. Đơn hàng chỉ xuất hiện
            ở bước 4 (Hợp đồng) sau khi có số hợp đồng thật — module 4 gom theo số hợp đồng.
          </p>
        </div>
      </main>
    </div>
  );
}
