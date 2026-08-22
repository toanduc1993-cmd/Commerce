'use client';

/**
 * /anh-xa-ncc — Duyệt ánh xạ tên NCC trong tracker → mã NCC đã khoá
 *
 * Tên NCC trong tracker của anh Đức là chữ gõ tay: "hOÀNG HÀ" / "HOÀNG HÀ" /
 * "Hoàng Hà" là cùng một nhà cung cấp; lại có cột chào CHUNG của 2-3 NCC
 * ("NGỌC HIẾU/APEC"). Sổ mã NCC đã khoá — không cấp mã mới.
 *
 * Máy chỉ ĐỀ XUẤT. Anh Hưng bấm duyệt. Cột chào chung chọn được nhiều mã.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchAnhXaNcc,
  capNhatAnhXaNcc,
  duyetHangLoatAnhXaNcc,
  type AnhXaNccResponse,
  type DongAnhXaNcc,
  type SoNccItem,
} from '@/lib/api';

type Loc = 'TAT-CA' | 'CHO-DUYET' | 'DA-DUYET' | 'NGOAI-SO' | 'GHEP';

const NHAN_TRANG_THAI: Record<string, { chu: string; lop: string }> = {
  'CHO-DUYET': { chu: 'Chờ duyệt', lop: 'bg-amber-100 text-amber-800 border-amber-300' },
  'DA-DUYET': { chu: 'Đã duyệt', lop: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  'NGOAI-SO': { chu: 'Ngoài sổ', lop: 'bg-rose-100 text-rose-800 border-rose-300' },
};

function mauDiem(diem: number) {
  if (diem >= 96) return 'bg-emerald-100 text-emerald-800';
  if (diem >= 90) return 'bg-lime-100 text-lime-800';
  if (diem >= 78) return 'bg-amber-100 text-amber-800';
  return 'bg-slate-200 text-slate-700';
}

export default function AnhXaNccPage() {
  const [duLieu, setDuLieu] = useState<AnhXaNccResponse | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [loc, setLoc] = useState<Loc>('CHO-DUYET');
  const [timKiem, setTimKiem] = useState('');
  const [dangLuu, setDangLuu] = useState<string | null>(null);
  const [moChonTay, setMoChonTay] = useState<string | null>(null);
  const [timNcc, setTimNcc] = useState('');
  const [chonTam, setChonTam] = useState<string[]>([]);

  const nap = useCallback(async () => {
    setDangTai(true);
    try {
      setDuLieu(await fetchAnhXaNcc('095'));
      setLoi(null);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không tải được dữ liệu');
    } finally {
      setDangTai(false);
    }
  }, []);

  useEffect(() => {
    void nap();
  }, [nap]);

  async function luu(
    ten: string,
    vendorCodes: string[],
    trangThai: 'DA-DUYET' | 'NGOAI-SO' | 'CHO-DUYET'
  ) {
    setDangLuu(ten);
    try {
      await capNhatAnhXaNcc({ duAn: '095', tenTrongSheet: ten, vendorCodes, trangThai });
      await nap();
      setMoChonTay(null);
      setChonTam([]);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Lưu không được');
    } finally {
      setDangLuu(null);
    }
  }

  async function duyetHangLoat() {
    setDangLuu('__hangloat__');
    try {
      const r = await duyetHangLoatAnhXaNcc('095', 92);
      await nap();
      setLoi(r.soDuyet === 0 ? 'Không còn dòng nào đủ chắc để duyệt hàng loạt' : null);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Duyệt hàng loạt không được');
    } finally {
      setDangLuu(null);
    }
  }

  const dongHienThi = useMemo(() => {
    if (!duLieu) return [];
    const q = timKiem.trim().toLowerCase();
    return duLieu.dong.filter((d) => {
      if (loc === 'GHEP' && d.loai !== 'GHEP') return false;
      if (loc !== 'TAT-CA' && loc !== 'GHEP' && d.trangThai !== loc) return false;
      if (q && !d.tenTrongSheet.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [duLieu, loc, timKiem]);

  const nccLoc = useMemo(() => {
    if (!duLieu) return [];
    const q = timNcc.trim().toLowerCase();
    const ds = duLieu.soNcc;
    if (!q) return ds.slice(0, 40);
    return ds
      .filter(
        (v) =>
          v.code.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          (v.shortName ?? '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [duLieu, timNcc]);

  const tenTheoMa = useMemo(() => {
    const m = new Map<string, SoNccItem>();
    duLieu?.soNcc.forEach((v) => m.set(v.code, v));
    return m;
  }, [duLieu]);

  const soDem: Record<Loc, number> = useMemo(() => {
    const d = duLieu?.dong ?? [];
    return {
      'TAT-CA': d.length,
      'CHO-DUYET': d.filter((x) => x.trangThai === 'CHO-DUYET').length,
      'DA-DUYET': d.filter((x) => x.trangThai === 'DA-DUYET').length,
      'NGOAI-SO': d.filter((x) => x.trangThai === 'NGOAI-SO').length,
      GHEP: d.filter((x) => x.loai === 'GHEP').length,
    };
  }, [duLieu]);

  if (dangTai && !duLieu) {
    return <div className="p-8 text-slate-500">Đang tải bảng ánh xạ…</div>;
  }

  const t = duLieu?.tong;
  const phanTram = t && t.dongGia ? Math.round((t.dongGiaDaDuyet / t.dongGia) * 100) : 0;

  return (
    <div className="p-6 max-w-[1500px] mx-auto flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold text-slate-900">
          Ánh xạ nhà cung cấp — dự án 095
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl">
          Tên nhà cung cấp trong tracker là chữ gõ tay nên có nhiều biến thể của cùng một
          người. Sổ mã đã khoá, không cấp mã mới. Máy chỉ đề xuất ứng viên —{' '}
          <strong>anh bấm duyệt</strong>. Cột chào chung của nhiều nhà cung cấp thì chọn nhiều mã.
        </p>
      </header>

      {t && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <ThongKe nhan="Tên trong tracker" so={t.dong} phu={`${t.dongGia} dòng giá`} />
          <ThongKe
            nhan="Đã duyệt"
            so={t.daDuyet}
            phu={`${t.dongGiaDaDuyet} dòng giá · ${phanTram}%`}
            mau="text-emerald-700"
          />
          <ThongKe nhan="Chờ duyệt" so={t.choDuyet} phu="cần anh quyết" mau="text-amber-700" />
          <ThongKe nhan="Ngoài sổ" so={t.ngoaiSo} phu="trả về DA cấp mã" mau="text-rose-700" />
        </div>
      )}

      {loi && (
        <div className="px-4 py-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm">
          {loi}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['CHO-DUYET', 'DA-DUYET', 'NGOAI-SO', 'GHEP', 'TAT-CA'] as Loc[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setLoc(k)}
            className={`px-3 py-1.5 rounded-lg text-sm border transition ${
              loc === k
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
            }`}
          >
            {k === 'TAT-CA'
              ? 'Tất cả'
              : k === 'GHEP'
                ? 'Cột chào chung'
                : NHAN_TRANG_THAI[k].chu}{' '}
            <span className="opacity-60">{soDem[k]}</span>
          </button>
        ))}

        <input
          value={timKiem}
          onChange={(e) => setTimKiem(e.target.value)}
          placeholder="Tìm tên…"
          className="ml-auto px-3 py-1.5 rounded-lg border border-slate-300 text-sm w-56
                     focus:outline-none focus:ring-2 focus:ring-slate-400"
        />

        <button
          type="button"
          onClick={() => void duyetHangLoat()}
          disabled={dangLuu === '__hangloat__' || soDem['CHO-DUYET'] === 0}
          className="px-3 py-1.5 rounded-lg text-sm border border-emerald-600 bg-emerald-600
                     text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
          title="Chỉ duyệt các dòng có đúng một ứng viên đạt từ 92 điểm và bỏ xa ứng viên sau"
        >
          Duyệt nhanh các dòng chắc chắn
        </button>
      </div>

      <div className="overflow-auto max-h-[68vh] border border-slate-200 rounded-lg bg-white">
        <table className="w-full min-w-max text-sm">
          <thead className="bg-slate-100 sticky top-0 z-10">
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 font-medium">Tên trong tracker</th>
              <th className="px-3 py-2 font-medium text-right">Đợt</th>
              <th className="px-3 py-2 font-medium text-right">Dòng giá</th>
              <th className="px-3 py-2 font-medium">Máy đề xuất — bấm để duyệt</th>
              <th className="px-3 py-2 font-medium">Đã chốt</th>
              <th className="px-3 py-2 font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {dongHienThi.map((d) => (
              <Dong
                key={d.tenTrongSheet}
                d={d}
                tenTheoMa={tenTheoMa}
                dangLuu={dangLuu === d.tenTrongSheet}
                moChonTay={moChonTay === d.tenTrongSheet}
                onMoChonTay={() => {
                  setMoChonTay(moChonTay === d.tenTrongSheet ? null : d.tenTrongSheet);
                  setChonTam(d.vendorCodes);
                  setTimNcc('');
                }}
                onDuyet={(codes) => void luu(d.tenTrongSheet, codes, 'DA-DUYET')}
                onNgoaiSo={() => void luu(d.tenTrongSheet, [], 'NGOAI-SO')}
                onBoDuyet={() => void luu(d.tenTrongSheet, [], 'CHO-DUYET')}
              />
            ))}
            {dongHienThi.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  Không có dòng nào trong mục này.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {moChonTay && (
        <div className="border border-slate-300 rounded-lg bg-white p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-slate-800">
              Chọn tay cho “{moChonTay}”
              <span className="ml-2 text-sm font-normal text-slate-500">
                {chonTam.length} mã đang chọn
              </span>
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void luu(moChonTay, chonTam, 'DA-DUYET')}
                disabled={chonTam.length === 0}
                className="px-3 py-1.5 rounded-lg text-sm bg-emerald-600 text-white
                           hover:bg-emerald-700 disabled:opacity-40"
              >
                Duyệt {chonTam.length > 1 ? `${chonTam.length} mã` : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoChonTay(null);
                  setChonTam([]);
                }}
                className="px-3 py-1.5 rounded-lg text-sm border border-slate-300 hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </div>

          <input
            value={timNcc}
            onChange={(e) => setTimNcc(e.target.value)}
            placeholder="Gõ mã hoặc tên nhà cung cấp…"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm
                       focus:outline-none focus:ring-2 focus:ring-slate-400"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-72 overflow-auto">
            {nccLoc.map((v) => {
              const dangChon = chonTam.includes(v.code);
              return (
                <button
                  key={v.code}
                  type="button"
                  onClick={() =>
                    setChonTam(
                      dangChon ? chonTam.filter((c) => c !== v.code) : [...chonTam, v.code]
                    )
                  }
                  className={`text-left px-3 py-2 rounded-lg border text-xs transition ${
                    dangChon
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-slate-200 hover:border-slate-400 bg-white'
                  }`}
                >
                  <div className="font-mono text-[11px] text-slate-800">{v.code}</div>
                  <div className="text-slate-600 truncate">{v.name}</div>
                </button>
              );
            })}
            {nccLoc.length === 0 && (
              <div className="text-sm text-slate-400 px-2 py-3">Không tìm thấy nhà cung cấp nào.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ThongKe({
  nhan,
  so,
  phu,
  mau = 'text-slate-900',
}: {
  nhan: string;
  so: number;
  phu: string;
  mau?: string;
}) {
  return (
    <div className="border border-slate-200 rounded-lg bg-white px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{nhan}</div>
      <div className={`text-2xl font-bold tabular-nums ${mau}`}>{so}</div>
      <div className="text-xs text-slate-500">{phu}</div>
    </div>
  );
}

function Dong({
  d,
  tenTheoMa,
  dangLuu,
  moChonTay,
  onMoChonTay,
  onDuyet,
  onNgoaiSo,
  onBoDuyet,
}: {
  d: DongAnhXaNcc;
  tenTheoMa: Map<string, SoNccItem>;
  dangLuu: boolean;
  moChonTay: boolean;
  onMoChonTay: () => void;
  onDuyet: (codes: string[]) => void;
  onNgoaiSo: () => void;
  onBoDuyet: () => void;
}) {
  const tt = NHAN_TRANG_THAI[d.trangThai];
  return (
    <tr
      className={`border-t border-slate-100 hover:bg-slate-50 ${
        moChonTay ? 'bg-sky-50' : ''
      } ${dangLuu ? 'opacity-50' : ''}`}
    >
      <td className="px-3 py-2 align-top">
        <div className="font-medium text-slate-900">{d.tenTrongSheet}</div>
        {d.loai === 'GHEP' && (
          <span className="text-[11px] text-violet-700 bg-violet-100 border border-violet-300 px-1.5 py-0.5 rounded">
            cột chào chung
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-right tabular-nums text-slate-600 align-top">{d.soDot}</td>
      <td className="px-3 py-2 text-right tabular-nums font-medium align-top">{d.soDongGia}</td>

      <td className="px-3 py-2 align-top">
        <div className="flex flex-wrap gap-1.5 items-center">
          {d.loai === 'GHEP' ? (
            <span className="text-xs text-slate-500 italic">
              Nhiều nhà cung cấp chào chung — chọn tay từng mã
            </span>
          ) : d.ungVien.length === 0 ? (
            <span className="text-xs text-slate-400 italic">Máy không tìm được ứng viên</span>
          ) : (
            d.ungVien.map((u) => (
              <button
                key={u.code}
                type="button"
                disabled={dangLuu}
                onClick={() => onDuyet([u.code])}
                title={`${u.name} — ${u.ly_do}`}
                className="group inline-flex items-center gap-1.5 px-2 py-1 rounded-md border
                           border-slate-300 bg-white hover:border-emerald-500 hover:bg-emerald-50
                           text-xs transition disabled:opacity-40"
              >
                <span className={`px-1 rounded tabular-nums ${mauDiem(u.diem)}`}>{u.diem}</span>
                <span className="font-mono text-[11px]">{u.code}</span>
              </button>
            ))
          )}
          <button
            type="button"
            onClick={onMoChonTay}
            className="px-2 py-1 rounded-md border border-dashed border-slate-400 text-xs
                       text-slate-600 hover:border-slate-600 hover:bg-slate-50"
          >
            Chọn tay…
          </button>
        </div>
      </td>

      <td className="px-3 py-2 align-top">
        {d.vendorCodes.length === 0 ? (
          <span className="text-slate-300">—</span>
        ) : (
          <div className="flex flex-col gap-0.5">
            {d.vendorCodes.map((c) => (
              <div key={c} className="text-xs">
                <span className="font-mono text-[11px] text-slate-800">{c}</span>
                <span className="text-slate-500"> · {tenTheoMa.get(c)?.name ?? '(không rõ)'}</span>
              </div>
            ))}
          </div>
        )}
      </td>

      <td className="px-3 py-2 align-top">
        <div className="flex flex-col gap-1.5 items-start">
          <span className={`text-[11px] px-1.5 py-0.5 rounded border ${tt.lop}`}>{tt.chu}</span>
          {d.nguoiDuyet && (
            <span className="text-[10px] text-slate-400">{d.nguoiDuyet}</span>
          )}
          <div className="flex gap-1">
            {d.trangThai === 'CHO-DUYET' && (
              <button
                type="button"
                onClick={onNgoaiSo}
                disabled={dangLuu}
                className="text-[11px] px-1.5 py-0.5 rounded border border-rose-300
                           text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                title="Không có trong sổ mã — trả về DA cấp mã"
              >
                Ngoài sổ
              </button>
            )}
            {d.trangThai !== 'CHO-DUYET' && (
              <button
                type="button"
                onClick={onBoDuyet}
                disabled={dangLuu}
                className="text-[11px] px-1.5 py-0.5 rounded border border-slate-300
                           text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                Bỏ duyệt
              </button>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}
