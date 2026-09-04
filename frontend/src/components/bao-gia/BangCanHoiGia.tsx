'use client';

/**
 * BangCanHoiGia — Module 2, Tab "Cần hỏi giá".
 *
 * Tab này đi ĐÚNG CHIỀU: nhu cầu (PR) → dòng chưa có giá → đi hỏi nhà cung cấp.
 * Hai tab cũ đi ngược chiều: chúng liệt kê các đợt báo giá đã NHẬN VỀ rồi gắn nhãn
 * "yêu cầu" — đo được 63/64 đợt trong tab "Yêu cầu báo giá" thì đã có giá sẵn.
 */

import { useEffect, useMemo, useState } from 'react';
import { fetchCanHoiGia, type CanHoiGiaResult, type DongCanHoiGia } from '@/lib/api';
import { OMaVatTu } from '@/components/OMaVatTu';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';

const TEN_HO: Record<string, string> = {
  thep_tam: 'Thép tấm', thep_hinh: 'Thép hình', thep_ong: 'Thép ống',
  thep_tron: 'Thép tròn', bulong: 'Bu lông · phụ kiện', vat_tu_han: 'Vật tư hàn', son: 'Sơn',
};

const ngay = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : null;

/** Ngày cần đã qua mà chưa hỏi giá thì phải nổi bật — đó là việc trễ. */
function ONgayCan({ iso }: { iso: string | null }) {
  /* 26/08/2026 — cả 421 dòng đều trống ngày cần vì CSDL chưa có requiredDate
     (0/995 dòng). Dấu gạch trơ đọc ra như "không cần ngày"; nói thẳng là chưa
     nhập. Việc nạp requiredDate là việc dữ liệu, không nằm ở đây. */
  if (!iso) return <span className="text-slate-400 italic">chưa nhập</span>;
  const treN = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  const mau = treN > 0 ? 'text-red-600 font-semibold' : treN > -14 ? 'text-amber-600' : 'text-slate-600';
  return (
    <span className={mau} title={treN > 0 ? `Đã quá hạn ${treN} ngày` : `Còn ${-treN} ngày`}>
      {ngay(iso)}
    </span>
  );
}

function ONccDeXuat({ ds }: { ds: DongCanHoiGia['nccDeXuat'] }) {
  if (!ds.length) {
    // Không có bằng chứng lịch sử thì nói thẳng, KHÔNG bịa tên nhà cung cấp.
    return <span className="text-caption text-slate-300">chưa có gợi ý</span>;
  }
  return (
    /* 26/08/2026 — bỏ flex-wrap. Trước đây các chip NCC xuống hàng, kéo chiều cao dòng
       nhảy từ 31px lên 103px một cách lộn xộn (đo 60 dòng đầu: 31·82·83·103). Nay xếp
       một hàng, tràn thì cuộn trong ô — mọi dòng cao bằng nhau. */
    <div className="flex flex-nowrap gap-1 overflow-x-auto max-w-[260px]">
      {ds.slice(0, 3).map((v) => (
        <span
          key={v.id}
          title={`${v.name}\nNhóm ${v.groupCode} · ${v.soLanGiao} lần giao · ${(v.tongTien / 1e9).toFixed(1)} tỷ đ\nGần nhất ${ngay(v.lanCuoi) ?? '—'}`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700 whitespace-nowrap max-w-[150px]"
        >
          {/* Tên gọi từ sổ mã NCC có thể là tên pháp lý dài; cắt cho gọn hàng,
              tên đầy đủ vẫn đọc được khi rê chuột. */}
          <span className="truncate">{v.shortName || v.name}</span>
          <span className="text-slate-400 font-mono">{(v.tongTien / 1e9).toFixed(0)}t</span>
        </span>
      ))}
      {ds.length > 3 && <span className="text-[11px] text-slate-400">+{ds.length - 3}</span>}
    </div>
  );
}

export function BangCanHoiGia() {
  // 26/08/2026 — bộ soi hàng/cột/ô, xem hooks/useSoiBangLon.ts.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon();
  const [data, setData] = useState<CanHoiGiaResult | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [ho, setHo] = useState('');
  const [tim, setTim] = useState('');

  useEffect(() => {
    let huy = false;
    setDangTai(true);
    fetchCanHoiGia({ limit: 1000 })
      .then((d) => { if (!huy) { setData(d); setLoi(null); } })
      .catch((e) => { if (!huy) setLoi(e instanceof Error ? e.message : 'Lỗi tải dữ liệu'); })
      .finally(() => { if (!huy) setDangTai(false); });
    return () => { huy = true; };
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    const s = tim.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (ho && (r.materialFamily || '') !== ho) return false;
      if (!s) return true;
      return r.itemCode.toLowerCase().includes(s)
        || r.itemName.toLowerCase().includes(s)
        || (r.profile || '').toLowerCase().includes(s)
        || r.projectCode.toLowerCase().includes(s);
    });
  }, [data, ho, tim]);

  if (dangTai) return <div className="py-12 text-center text-slate-400 text-body">Đang tải…</div>;
  if (loi) return <div className="p-4 bg-red-50 rounded-lg text-red-600 text-body">{loi}</div>;
  if (!data) return null;

  const { summary } = data;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 bg-white rounded-xl border border-slate-200 px-4 py-3">
        {[
          { nhan: 'dòng chưa có giá', so: summary.total, mau: 'text-slate-800' },
          { nhan: 'có ngày cần', so: summary.coNgayCan, mau: 'text-slate-800' },
          { nhan: 'có gợi ý NCC', so: summary.coGoiYNcc, mau: 'text-emerald-600' },
        ].map((k) => (
          <div key={k.nhan} className="flex items-baseline gap-1.5">
            <span className={`text-title font-bold ${k.mau}`}>{k.so}</span>
            <span className="text-caption text-slate-500">{k.nhan}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={tim}
          onChange={(e) => setTim(e.target.value)}
          placeholder="Tìm mã, tên, quy cách, dự án…"
          className="px-3 py-2 border border-slate-200 rounded-lg text-caption w-64 focus:outline-none focus:ring-1 focus:ring-[var(--color-brand)]/30"
        />
        <button
          onClick={() => setHo('')}
          className={`px-3 py-1.5 rounded-lg text-caption font-medium ${ho === '' ? 'bg-[var(--color-brand,#002046)] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
        >
          Tất cả <span className="font-mono ml-1">{summary.total}</span>
        </button>
        {Object.entries(summary.theoHo)
          .filter(([k]) => k !== '(chưa phân họ)')
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => (
            <button
              key={k}
              onClick={() => setHo(k)}
              className={`px-3 py-1.5 rounded-lg text-caption font-medium ${ho === k ? 'bg-[var(--color-brand,#002046)] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {TEN_HO[k] ?? k} <span className="font-mono ml-1">{n}</span>
            </button>
          ))}
        {summary.theoHo['(chưa phân họ)'] ? (
          <span className="text-caption text-slate-400">
            {summary.theoHo['(chưa phân họ)']} dòng chưa phân họ → không gợi ý được NCC
          </span>
        ) : null}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table
          ref={gtSoi}
          data-soi={maSoi}
          className={`w-full text-caption bang-ghim ${lopSoi}`}
        >
          <thead className="bg-[var(--color-brand,#002046)] text-white">
            <tr>
              {/* 26/08/2026 — GHIM bốn cột đầu. Bảng rộng 1.471px trong khung 958px nên
                  phải kéo ngang 513px; không ghim thì kéo sang phải là mất luôn Mã kho và
                  Tên vật tư — đúng hai cột cần để biết đang đọc dòng nào.
                  Mẫu lấy từ MasterTrackingTable (ghim 4 cột) và TrangVatTu (ghim 5). */}
              {['Dự án', 'Mã dòng PR', 'Mã kho', 'Tên vật tư', 'Quy cách', 'Mác', 'ĐVT', 'Cần mua', 'Ngày cần', 'NCC đề xuất'].map((h, i) => (
                <th
                  key={h}
                  className={`px-3 py-2 text-left label text-white whitespace-nowrap${
                    i < 4 ? ' sticky z-20 bg-[var(--color-brand,#002046)]' : ''
                  }`}
                  style={i < 4 ? { left: [0, 88, 200, 312][i] } : undefined}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} data-d={r.id} className="group hover:bg-slate-50">
                <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500 whitespace-nowrap sticky left-0 z-10 bg-white group-hover:bg-slate-50">{r.projectCode}</td>
                <td className="px-3 py-1.5 font-mono text-[11px] whitespace-nowrap sticky left-[88px] z-10 bg-white group-hover:bg-slate-50">{r.itemCode}</td>
                <td className="px-3 py-1.5 font-mono text-[11px] text-[#1B365D] whitespace-nowrap sticky left-[200px] z-10 bg-white group-hover:bg-slate-50">
                  <OMaVatTu matCode={r.matCode} matCodeMoi={r.matCodeMoi} />
                </td>
                <td className="px-3 py-1.5 max-w-[220px] truncate sticky left-[312px] z-10 bg-white group-hover:bg-slate-50" title={r.itemName}>{r.itemName}</td>
                <td className="px-3 py-1.5 font-mono text-[11px] max-w-[280px] truncate" title={r.profile ?? ''}>{r.profile}</td>
                <td className="px-3 py-1.5 text-[11px] whitespace-nowrap">{r.grade}</td>
                <td className="px-3 py-1.5 text-[11px]">{r.uom}</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                  {r.toBuyQty?.toLocaleString('vi-VN') ?? '—'}
                </td>
                <td className="px-3 py-1.5 whitespace-nowrap"><ONgayCan iso={r.requiredDate} /></td>
                <td className="px-3 py-1.5"><ONccDeXuat ds={r.nccDeXuat} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="py-10 text-center text-slate-400 text-body">Không có dòng nào khớp bộ lọc</div>
        )}
      </div>
    </div>
  );
}
