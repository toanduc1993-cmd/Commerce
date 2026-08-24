'use client';

/**
 * /check-ma — CHECK MÃ: tra một vật tư trên cả 5 nguồn
 *
 * Bốn nguồn cấp mã chạy song song, mỗi nguồn một logic và một điểm yếu riêng.
 * Nguồn 5 nối chúng bằng VÂN TAY VẬT TƯ — suy tất định từ quy cách nên tính được
 * mà không cần tra sổ nào. Cùng vân tay ⇒ cùng vật tư, nên gõ mã của BẤT KỲ nguồn
 * nào cũng ra đủ các mã còn lại, và lộ ra chỗ một vật tư đang mang nhiều mã.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell, EmptyState, StatCard } from '@/components/layout/AppShell';
import {
  checkMa,
  fetchTongQuanMa,
  type CheckMaResponse,
  type KetQuaCheckMa,
  type TongQuanMa,
} from '@/lib/api';

const NGUON: Record<string, { ten: string; lop: string; manh: string }> = {
  HUYEN:  { ten: '1 · anh Huyến', lop: 'border-sky-300 bg-sky-50 text-sky-800',
            manh: 'Sổ gốc — mã ngắn, ổn định' },
  KETOAN: { ten: '2 · Kế toán',   lop: 'border-emerald-300 bg-emerald-50 text-emerald-800',
            manh: 'Tên chuẩn hoá, có đơn vị tính' },
  PR:     { ten: '3 · PR kỹ thuật', lop: 'border-violet-300 bg-violet-50 text-violet-800',
            manh: 'Tự mô tả, suy thẳng từ quy cách' },
  SO_DA:  { ten: '4 · Sổ cấp mã DA', lop: 'border-amber-300 bg-amber-50 text-amber-800',
            manh: 'Có căn cứ, người cấp, ngày' },
  ERP:    { ten: '5 · ERP cấp',   lop: 'border-slate-400 bg-slate-100 text-slate-700',
            manh: 'Máy đề xuất, người duyệt' },
};

export default function CheckMaPage() {
  const [q, setQ] = useState('');
  const [kq, setKq] = useState<CheckMaResponse | null>(null);
  const [tq, setTq] = useState<TongQuanMa | null>(null);
  const [dangTim, setDangTim] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [xemTrung, setXemTrung] = useState(false);

  useEffect(() => {
    void (async () => {
      try { setTq(await fetchTongQuanMa()); } catch { /* bảng tổng quan không chặn tra cứu */ }
    })();
  }, []);

  const tim = useCallback(async (tuKhoa: string) => {
    if (!tuKhoa.trim()) { setKq(null); return; }
    setDangTim(true);
    try {
      setKq(await checkMa(tuKhoa));
      setLoi(null);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không tra được');
    } finally {
      setDangTim(false);
    }
  }, []);

  return (
    <AppShell
      step="5"
      eyebrow="Nguồn thống nhất"
      title="Check mã vật tư"
      subtitle={
        <>
          Gõ <strong>mã của bất kỳ nguồn nào</strong> — sổ anh Huyến, mã kế toán, mã kỹ thuật
          trong PR, mã sổ DA — hoặc gõ thẳng <strong>quy cách / tên vật tư</strong>. Máy quy về{' '}
          <span className="mono">vân tay vật tư</span> rồi trả về đủ mã ở mọi nguồn, và báo nếu
          một vật tư đang mang nhiều mã.
        </>
      }
    >
      <div className="card">
        <div className="card-body flex flex-col gap-3">
          <div className="flex gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void tim(q); }}
              aria-label="Mã, quy cách hoặc tên vật tư cần tra"
              placeholder='VLC.P010.001  ·  VLC-PL10x2000x12000-SS400  ·  Thép tấm 10x2000x12000  ·  NUT-3/4"'
              className="input input-lg flex-1 mono"
            />
            <button
              type="button"
              onClick={() => void tim(q)}
              disabled={dangTim}
              className="btn btn-primary btn-lg"
            >
              <span className="material-symbols-outlined text-[18px]">manage_search</span>
              {dangTim ? 'Đang tra…' : 'Tra mã'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label mr-1">Thử nhanh</span>
            {['VLC.P010.001', 'VLC-L100X100X10x12000-SS400', 'Thép tấm 8x1500x12000',
              'NUT-3/4"', 'Long đen inox M8'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => { setQ(v); void tim(v); }}
                className="chip mono"
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loi && <div className="note note-danger" role="alert">{loi}</div>}

      {/* ── Kết quả tra ─────────────────────────────────────────────────── */}
      {kq && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline gap-2 border-b border-[var(--color-border)] pb-2">
            <h2 className="text-h3">
              {kq.ketQua.length > 0
                ? `Tìm thấy ${kq.ketQua.length} vật tư`
                : 'Không tìm thấy vật tư nào'}
            </h2>
            {kq.cachTra && (
              <span className="text-caption text-[var(--color-muted)]">({kq.cachTra})</span>
            )}
          </div>

          {kq.ketQua.length === 0 && (
            <div className="card">
              <EmptyState
                icon="search_off"
                title="Chưa có vật tư nào khớp"
                hint={
                  <>
                    Nếu đây là vật tư mới thì nó chưa có mã ở nguồn nào — sang màn hình cấp mã
                    để cấp.
                  </>
                }
                action={
                  <Link href="/cap-ma" className="btn btn-secondary">
                    <span className="material-symbols-outlined text-[16px]">tag</span>
                    Cấp mã vật tư
                  </Link>
                }
              />
            </div>
          )}

          {kq.ketQua.map((r) => <TheVatTu key={r.vanTay} r={r} />)}
        </section>
      )}

      {/* ── Toàn cảnh 5 nguồn ───────────────────────────────────────────── */}
      {tq && !kq && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Vật tư nhận diện được" value={tq.tong.vat_tu.toLocaleString('vi-VN')} hint="có vân tay" />
            <StatCard label="Mã tra chéo được" value={tq.tong.ma.toLocaleString('vi-VN')} hint="trên cả 5 nguồn" />
            <StatCard
              label="Nối được ≥2 nguồn"
              value={tq.tong.noi_nhieu_nguon.toLocaleString('vi-VN')}
              hint="cùng vật tư, khác nguồn"
              tone="success"
            />
            <StatCard
              label="Vật tư mang nhiều mã"
              value={tq.tong.trung_ma.toLocaleString('vi-VN')}
              hint="lỗi các nguồn cũ tự sinh"
              tone="danger"
            />
          </div>

          <div>
            <div className="label mb-2">Năm nguồn cấp mã</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {tq.theoNguon.map((n) => {
                const c = NGUON[n.nguon] ?? { ten: n.nguon, lop: '', manh: '' };
                return (
                  <div key={n.nguon} className={`rounded-[var(--radius-lg)] border px-3 py-2.5 ${c.lop}`}>
                    <div className="text-caption font-semibold">{c.ten}</div>
                    <div className="text-xl font-bold tabular-nums leading-tight">
                      {n.so_ma.toLocaleString('vi-VN')}
                    </div>
                    <div className="text-caption opacity-80 leading-snug">
                      {n.so_vat_tu.toLocaleString('vi-VN')} vật tư · {c.manh}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="note note-warning">
            <span className="material-symbols-outlined text-[18px] shrink-0">info</span>
            <span>
              <strong>Vì sao cần nguồn thứ 5.</strong> Bốn nguồn cũ không nguồn nào tự thấy được
              mình trùng với nguồn khác. Vân tay vật tư suy tất định từ quy cách nên nối được
              chúng, và nhờ đó lộ ra <strong>{tq.tong.trung_ma} vật tư đang mang nhiều mã</strong>.
              Còn {tq.tong.khong_ten.toLocaleString('vi-VN')} mã lịch sử không có tên ở bất kỳ đâu
              thì không logic nào tính được vân tay — không mô tả thì không nhận diện được.
            </span>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setXemTrung(!xemTrung)}
              aria-expanded={xemTrung}
              className="btn btn-secondary"
            >
              <span className="material-symbols-outlined text-[16px]">
                {xemTrung ? 'expand_less' : 'expand_more'}
              </span>
              Xem {tq.trung.length} vật tư đang mang nhiều mã
            </button>

            {xemTrung && (
              <div className="tbl-wrap mt-3 max-h-[32rem]">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Vân tay</th>
                      <th>Tên</th>
                      <th className="num">Số mã</th>
                      <th>Các mã</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tq.trung.map((t) => (
                      <tr key={t.van_tay}>
                        <td className="mono whitespace-nowrap">{t.van_tay}</td>
                        <td className="max-w-[18rem] truncate">{t.ten_chuan}</td>
                        <td className="num font-semibold text-[var(--color-danger)]">{t.so_ma}</td>
                        <td className="mono text-[var(--color-muted)]">{t.cac_ma}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}

function TheVatTu({ r }: { r: KetQuaCheckMa }) {
  return (
    <div className={`card overflow-hidden ${r.canhBao ? 'border-[var(--color-danger)]' : ''}`}>
      <div className="card-head flex-wrap gap-x-3 gap-y-1">
        <span className="card-title">{r.tenChuan || r.loai}</span>
        <span className="mono text-caption px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-surface-container-low)] text-[var(--color-on-surface-variant)]">
          {r.vanTay}
        </span>
        {r.maHeThong && (
          <span className="text-caption text-[var(--color-muted)]">
            mã hệ thống{' '}
            <span className="mono font-semibold text-[var(--color-on-surface)]">{r.maHeThong}</span>
          </span>
        )}
        <span className="card-actions text-caption text-[var(--color-muted)]">
          {r.soMa} mã · {r.soNguon} nguồn
        </span>
      </div>

      {r.canhBao && (
        <div className="note note-danger rounded-none border-x-0 border-t-0">
          <span className="material-symbols-outlined text-[18px] shrink-0">warning</span>
          <span>
            <strong>{r.canhBao}</strong> — cùng một vật tư nhưng các nguồn cấp mã khác nhau. Cần
            chốt một mã để dùng chung, các mã còn lại giữ làm mã tham chiếu.
          </span>
        </div>
      )}

      <div className="divide-y divide-[var(--color-border)]">
        {r.nguon.map((n, i) => {
          const c = NGUON[n.nguon] ?? { ten: n.nguon, lop: '', manh: '' };
          return (
            <div
              key={`${n.nguon}-${n.ma}-${i}`}
              className="px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1"
            >
              <span
                className={`text-caption px-1.5 py-0.5 rounded border font-semibold whitespace-nowrap w-[8.5rem] text-center ${c.lop}`}
              >
                {c.ten}
              </span>
              <span className="mono text-body font-medium text-[var(--color-on-surface)]">
                {n.ma}
              </span>
              {n.ten && (
                <span className="text-caption text-[var(--color-muted)] truncate max-w-[26rem]">
                  {n.ten}
                </span>
              )}
              {n.ghiChu && (
                <span className="ml-auto text-caption text-[var(--color-muted)]">{n.ghiChu}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
