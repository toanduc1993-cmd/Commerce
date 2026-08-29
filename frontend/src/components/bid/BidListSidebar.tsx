// F-BID-B: BidListSidebar — single source of truth cho sidebar list bids.
// Thay thế sidebar dup ở B4 (so-sanh-bao-gia) và B5 (duyet-bao-gia) — identical.
//
// 22/08/2026 — anh Hưng: "danh mục này quá dài, cần được phân chia lại theo nhóm vật tư,
// theo nhà cung cấp... bổ sung: chia theo dự án, lọc theo dự án, lọc theo nhóm".
//
// ĐO ĐƯỢC TRƯỚC KHI SỬA (251 đợt, 1.778 dòng):
//  · 154/251 đợt (61%) KHÔNG có một dòng nào có đơn giá — 153 trong số đó có đúng 0 bản ghi
//    báo giá. Đó mới là lý do danh mục dài, không phải vì thiếu cách chia nhóm.
//  · 118/251 đợt chỉ có 1 NCC chào giá → không có gì để so sánh.
//  · 30 đợt đã gán xong đang chờ tạo PO, nằm lẫn trong 251 hàng nên không ai thấy.
//  · Chia theo NCC: có nghĩa ở 1/63 đợt lớn → KHÔNG làm trục chia (xem docs).
//  · Chia theo nhóm vật tư: 201/251 đợt chỉ ra đúng 1 nhóm → làm trục PHỤ, không phải trục chính.
//
// Nên trục CHÍNH là VIỆC CẦN LÀM; dự án và nhóm vật tư là trục thay thế + bộ lọc.
'use client';

import { useMemo, useState } from 'react';
import type { BidAnalysisRow } from '@/lib/api';
import { KhungChuaCoDuLieu, cauSoLieuDuAn } from '@/components/KhungChuaCoDuLieu';
import type { SoLieuDuAn } from '@/components/KhungChuaCoDuLieu';

interface BidListSidebarProps {
  bids: BidAnalysisRow[];
  selectedBidId: string | null;
  onSelect: (bidId: string) => void;
  isLoading?: boolean;
  title?: string;
  subtitle?: (bids: BidAnalysisRow[]) => string;
  /** Số liệu giá của TỪNG dự án để câu báo rỗng có số thật. Trang cha nạp sống rồi
   *  truyền xuống — 26/08/2026 gỡ hai con số ghi cứng "1.067 dòng giá, 194 item";
   *  27/08/2026 mở rộng từ riêng 095 sang mọi dự án, vì câu cũ chỉ nói về 095 rồi
   *  ghi cứng rằng 090 không có gì — trong khi 090 có 220 dòng giá thật. */
  soLieuDuAn?: SoLieuDuAn[] | null;
}

type TrucChia = 'viec' | 'duan' | 'nhom';

/** Một rổ trong danh sách. `moSan` quyết định lúc mở trang thấy ngay hay phải bấm. */
interface Ro {
  khoa: string;
  ten: string;
  moSan: boolean;
  vach: string; // màu vạch trái — MANG NGHĨA theo UI_DESIGN_SYSTEM, không phải trang trí
  bids: BidAnalysisRow[];
}

const soNcc = (b: BidAnalysisRow) => b.soNccCoGia ?? 0;
const soGan = (b: BidAnalysisRow) => b.soDongDaGan ?? 0;
const soDong = (b: BidAnalysisRow) => b._count?.items ?? 0;
const maDot = (b: BidAnalysisRow) => b.bidCode || b.legacyBidCode || '(chưa có mã)';

/**
 * Xếp một đợt vào rổ việc.
 * Thứ tự kiểm CÓ CHỦ Ý: việc đã làm xong được xét TRƯỚC "không có báo giá", để một đợt
 * đã gán hết mà thiếu giá không bị chôn xuống rổ gập — công đã bỏ ra không được giấu đi.
 */
function roViec(b: BidAnalysisRow): Ro['khoa'] {
  if (b.status === 'CONTRACTED') return 'da-po';
  const dong = soDong(b);
  if (dong > 0 && soGan(b) >= dong) return 'gan-xong';
  if (soGan(b) > 0) return 'gan-do';
  if (soNcc(b) === 0) return 'khong-gia';
  return soNcc(b) >= 2 ? 'can-so-sanh' : 'xac-nhan';
}

const NHAN_VIEC: Record<string, { ten: string; moSan: boolean; vach: string }> = {
  'can-so-sanh': { ten: 'Cần so sánh',            moSan: true,  vach: 'bg-amber-400' },
  'xac-nhan':    { ten: 'Chỉ cần xác nhận',       moSan: true,  vach: 'bg-blue-400' },
  'gan-do':      { ten: 'Đang gán dở',            moSan: true,  vach: 'bg-orange-500' },
  'gan-xong':    { ten: 'Đã gán, chờ tạo PO',     moSan: true,  vach: 'bg-emerald-500' },
  'da-po':       { ten: 'Đã tạo PO',              moSan: false, vach: 'bg-slate-400' },
  'khong-gia':   { ten: 'Chưa có báo giá',        moSan: false, vach: 'bg-slate-300' },
};
const THU_TU_VIEC = ['can-so-sanh', 'xac-nhan', 'gan-do', 'gan-xong', 'da-po', 'khong-gia'];

export function BidListSidebar({
  bids,
  selectedBidId,
  onSelect,
  isLoading = false,
  title = 'Danh Sách Báo Giá',
  subtitle,
  soLieuDuAn = null,
}: BidListSidebarProps) {
  const [truc, setTruc] = useState<TrucChia>('viec');
  const [tim, setTim] = useState('');
  const [locDuAn, setLocDuAn] = useState('');
  const [locNhom, setLocNhom] = useState('');
  const [dongLai, setDongLai] = useState<Record<string, boolean>>({});

  // ── danh sách giá trị cho hai bộ lọc, kèm số đếm ──────────────────────────
  const { duAnCo, nhomCo } = useMemo(() => {
    const d = new Map<string, number>();
    const n = new Map<string, number>();
    for (const b of bids) {
      const dc = b.project?.code || '(chưa gán dự án)';
      d.set(dc, (d.get(dc) || 0) + 1);
      const nc = b.nhomVatTuTroiLabel || b.nhomVatTuTroi || '(chưa rõ)';
      n.set(nc, (n.get(nc) || 0) + 1);
    }
    const sx = (m: Map<string, number>) => [...m].sort((a, b2) => b2[1] - a[1]);
    return { duAnCo: sx(d), nhomCo: sx(n) };
  }, [bids]);

  // ── lọc trước, chia rổ sau ────────────────────────────────────────────────
  const daLoc = useMemo(() => {
    const q = tim.trim().toLowerCase();
    return bids.filter((b) => {
      if (locDuAn && (b.project?.code || '(chưa gán dự án)') !== locDuAn) return false;
      if (locNhom && (b.nhomVatTuTroiLabel || b.nhomVatTuTroi || '(chưa rõ)') !== locNhom) return false;
      if (!q) return true;
      return [b.bidCode, b.legacyBidCode, b.subject, b.project?.code]
        .some((x) => (x || '').toLowerCase().includes(q));
    });
  }, [bids, tim, locDuAn, locNhom]);

  const roList = useMemo<Ro[]>(() => {
    if (truc === 'viec') {
      const m = new Map<string, BidAnalysisRow[]>();
      for (const b of daLoc) {
        const k = roViec(b);
        (m.get(k) ?? m.set(k, []).get(k)!).push(b);
      }
      return THU_TU_VIEC.filter((k) => m.has(k)).map((k) => ({
        khoa: k, ...NHAN_VIEC[k], bids: m.get(k)!,
      }));
    }
    // trục dự án / nhóm vật tư: rổ nhiều đợt lên trước, rổ >=5 đợt mở sẵn
    const m = new Map<string, BidAnalysisRow[]>();
    for (const b of daLoc) {
      const k = truc === 'duan'
        ? (b.project?.code || '(chưa gán dự án)')
        : (b.nhomVatTuTroiLabel || b.nhomVatTuTroi || '(chưa rõ)');
      (m.get(k) ?? m.set(k, []).get(k)!).push(b);
    }
    return [...m].sort((a, b2) => b2[1].length - a[1].length).map(([k, v]) => ({
      khoa: k, ten: k, moSan: v.length >= 5, vach: 'bg-[#1B365D]/40', bids: v,
    }));
  }, [daLoc, truc]);

  const coLoc = Boolean(tim || locDuAn || locNhom);
  const subtitleText = subtitle
    ? subtitle(daLoc)
    : coLoc ? `${daLoc.length}/${bids.length} đợt` : `${bids.length} đợt báo giá`;

  const oLoc = 'text-[11px] border border-slate-300 rounded px-1.5 py-1 bg-white max-w-[8.5rem] truncate';

  return (
    <div className="w-72 border-r border-slate-200 bg-white overflow-y-auto shrink-0">
      <div className="px-3 py-2.5 border-b border-slate-200 sticky top-0 bg-white z-20 space-y-2">
        <div>
          <h2 className="text-sm font-black text-[#1B365D]">{title}</h2>
          <p className="text-[11px] text-slate-400">{subtitleText}</p>
        </div>

        <input
          value={tim}
          onChange={(e) => setTim(e.target.value)}
          placeholder="Tìm mã đợt, tên gói, dự án…"
          className="w-full text-[11px] border border-slate-300 rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/30"
        />

        <div className="flex items-center gap-1">
          <span className="text-[11px] uppercase tracking-wide text-slate-400 shrink-0">Chia theo</span>
          {([['viec', 'Việc'], ['duan', 'Dự án'], ['nhom', 'Nhóm VT']] as const).map(([k, nhan]) => (
            <button
              key={k}
              onClick={() => setTruc(k)}
              className={`text-[11px] px-1.5 py-0.5 rounded font-bold transition-colors ${
                truc === k ? 'bg-[#1B365D] text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {nhan}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <select value={locDuAn} onChange={(e) => setLocDuAn(e.target.value)} className={oLoc}>
            <option value="">Mọi dự án</option>
            {duAnCo.map(([ma, n]) => <option key={ma} value={ma}>{ma} ({n})</option>)}
          </select>
          <select value={locNhom} onChange={(e) => setLocNhom(e.target.value)} className={oLoc}>
            <option value="">Mọi nhóm VT</option>
            {nhomCo.map(([ma, n]) => <option key={ma} value={ma}>{ma} ({n})</option>)}
          </select>
          {coLoc && (
            <button
              onClick={() => { setTim(''); setLocDuAn(''); setLocNhom(''); }}
              className="text-[11px] text-red-600 underline shrink-0"
            >
              Xoá lọc
            </button>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="p-4 text-center text-slate-400 text-xs">
          <span className="material-symbols-outlined animate-spin">progress_activity</span>
        </div>
      )}

      {/* Phân biệt HAI nguyên nhân trắng bảng — trước đây gộp làm một nên báo sai:
          lọc quá tay (xoá lọc là xong) khác hẳn với KHÔNG CÓ dữ liệu nào (23/08/2026:
          BidAnalysis 0 dòng sau đợt nạp lại, giá thật nằm ở màn hình Báo giá dự án). */}
      {!isLoading && daLoc.length === 0 && bids.length > 0 && (
        <div className="p-6 text-center text-[11px] text-slate-400">
          Không có đợt nào khớp bộ lọc.
        </div>
      )}

      {!isLoading && bids.length === 0 && (
        <KhungChuaCoDuLieu
          co="nho"
          tieuDe="Chưa có đợt báo giá nào trong bảng này."
          giaiThich={
            <>
              Dữ liệu báo giá bóc từ tracker phòng Thương mại nằm ở màn hình riêng
              {cauSoLieuDuAn(soLieuDuAn) ? ` — ${cauSoLieuDuAn(soLieuDuAn)}.` : '.'}
            </>
          }
          loiRa={{ href: '/bao-gia-du-an', nhan: 'Mở Báo giá dự án' }}
        />
      )}

      {roList.map((ro) => {
        const mo = dongLai[ro.khoa] === undefined ? ro.moSan : !dongLai[ro.khoa];
        return (
          <div key={ro.khoa}>
            <button
              onClick={() => setDongLai((s) => ({ ...s, [ro.khoa]: mo }))}
              className="w-full flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border-y border-slate-200 sticky top-[8.75rem] z-10 hover:bg-slate-100"
            >
              <span className={`w-1 h-3.5 rounded-sm shrink-0 ${ro.vach}`} />
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide truncate">
                {ro.ten}
              </span>
              <span className="text-[11px] font-mono text-slate-400 ml-auto shrink-0">{ro.bids.length}</span>
              <span className="text-[11px] text-slate-400 shrink-0">{mo ? '▾' : '▸'}</span>
            </button>

            {mo && ro.bids.map((b) => {
              const isActive = b.id === selectedBidId;
              const ncc = soNcc(b);
              const gan = soGan(b);
              const dong = soDong(b);
              return (
                <button
                  key={b.id}
                  onClick={() => onSelect(b.id)}
                  className={`w-full text-left px-4 py-2.5 border-b border-slate-100 transition-colors ${
                    isActive ? 'bg-[#1B365D]/10 border-l-4 border-l-[#1B365D]' : 'hover:bg-slate-50'
                  }`}
                >
                  {/* 154/251 đợt bidCode NULL — cả 154 đều có legacyBidCode. Và 251 đợt trải
                      trên 12 dự án nên phải hiện mã dự án mới biết đang xem phần nào. */}
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] font-bold text-[#1B365D] truncate">{maDot(b)}</span>
                    {b.project?.code && (
                      <span className="text-[8px] font-mono text-slate-400 shrink-0">{b.project.code}</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{b.subject}</div>
                  <div className="flex items-center gap-1 mt-1 flex-wrap">
                    <span className="text-[8px] bg-slate-100 px-1.5 py-0.5 rounded font-mono">
                      {dong} items
                    </span>
                    {/* Huy hiệu cũ in vendors.length — 153 đợt khoe 1-4 NCC mà phía sau
                        KHÔNG có bản ghi giá nào. Nay đếm NCC thật sự có giá. */}
                    {ncc > 0 ? (
                      <span className="text-[8px] bg-slate-100 px-1.5 py-0.5 rounded font-mono">
                        {ncc} NCC
                      </span>
                    ) : (
                      <span className="text-[8px] bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded">
                        chưa có báo giá
                      </span>
                    )}
                    {gan > 0 && (
                      <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold ${
                        gan >= dong ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'
                      }`}>
                        {gan}/{dong} đã gán
                      </span>
                    )}
                    {b.nhomVatTuTroiLabel && truc !== 'nhom' && (
                      <span className="text-[8px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded font-mono">
                        {b.nhomVatTuTroiLabel}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
