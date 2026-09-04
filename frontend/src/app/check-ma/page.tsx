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
  fetchMaChuaPhu,
  fetchTongQuanMa,
  type CheckMaResponse,
  type KetQuaCheckMa,
  type MaChuaPhuResponse,
  type NgoaiLeTenResponse,
  type TongQuanMa,
  fetchNgoaiLeTen,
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
  // Lỗi của bảng tổng quan tách riêng khỏi lỗi tra cứu: bảng hỏng thì ô tìm kiếm
  // vẫn phải dùng được, nên KHÔNG đẩy vào error của AppShell (sẽ nuốt cả ô tìm).
  const [loiTongQuan, setLoiTongQuan] = useState<string | null>(null);
  const [xemTrung, setXemTrung] = useState(false);

  // Danh mục mã CHƯA lên được bảng tra chéo. Anh Hưng muốn xem CHI TIẾT, nên
  // phải phân trang và lọc được — 1.836 + 3.631 dòng, đổ hết ra là treo màn.
  const [loaiThieu, setLoaiThieu] = useState<'KHONG-TEN' | 'CHUA-DOC-DUOC' | null>(null);
  const [dsThieu, setDsThieu] = useState<MaChuaPhuResponse | null>(null);
  const [tienTo, setTienTo] = useState('');
  const [timThieu, setTimThieu] = useState('');
  const [trangThieu, setTrangThieu] = useState(1);
  const [dangTaiThieu, setDangTaiThieu] = useState(false);
  const [loiThieu, setLoiThieu] = useState<string | null>(null);
  const [thuLaiThieu, setThuLaiThieu] = useState(0);

  // Sổ ngoại lệ mã không có tên. Anh Hưng nhắc ba lần: tìm được thì điền, không
  // tìm được thì phải thành NGOẠI LỆ có lý do — không để lửng lơ ở đâu cả.
  const [moNgoaiLe, setMoNgoaiLe] = useState(false);
  const [dsNgoaiLe, setDsNgoaiLe] = useState<NgoaiLeTenResponse | null>(null);
  const [doChac, setDoChac] = useState('');
  const [trangNgoaiLe, setTrangNgoaiLe] = useState(1);
  const [dangTaiNgoaiLe, setDangTaiNgoaiLe] = useState(false);
  const [loiNgoaiLe, setLoiNgoaiLe] = useState<string | null>(null);
  const [thuLaiNgoaiLe, setThuLaiNgoaiLe] = useState(0);

  useEffect(() => {
    if (!moNgoaiLe) return;
    let huy = false;
    setDangTaiNgoaiLe(true);
    setLoiNgoaiLe(null);
    void fetchNgoaiLeTen({ doChac, trang: trangNgoaiLe })
      .then((r) => { if (!huy) setDsNgoaiLe(r); })
      .catch((e) => {
        if (huy) return;
        setDsNgoaiLe(null);
        setLoiNgoaiLe(
          `${e instanceof Error ? e.message : 'Máy chủ không phản hồi'} — /api/v1/check-ma/ngoai-le-ten`
        );
      })
      .finally(() => { if (!huy) setDangTaiNgoaiLe(false); });
    return () => { huy = true; };
  }, [moNgoaiLe, doChac, trangNgoaiLe, thuLaiNgoaiLe]);

  useEffect(() => {
    if (!loaiThieu) { setDsThieu(null); setLoiThieu(null); return; }
    let huy = false;
    setDangTaiThieu(true);
    setLoiThieu(null);
    void fetchMaChuaPhu(loaiThieu, { tienTo, q: timThieu, trang: trangThieu })
      .then((r) => { if (!huy) setDsThieu(r); })
      .catch((e) => {
        if (huy) return;
        setDsThieu(null);
        setLoiThieu(
          `${e instanceof Error ? e.message : 'Máy chủ không phản hồi'} — /api/v1/check-ma/chua-phu`
        );
      })
      .finally(() => { if (!huy) setDangTaiThieu(false); });
    return () => { huy = true; };
  }, [loaiThieu, tienTo, timThieu, trangThieu, thuLaiThieu]);

  const napTongQuan = useCallback(async () => {
    setLoiTongQuan(null);
    try {
      setTq(await fetchTongQuanMa());
    } catch (e) {
      // Bảng tổng quan không chặn tra cứu — nhưng phải nói rõ là HỎNG, đừng để
      // màn hình trống trơn khiến người dùng tưởng chưa có dữ liệu.
      setLoiTongQuan(
        `${e instanceof Error ? e.message : 'Máy chủ không phản hồi'} — /api/v1/check-ma/tong-quan`
      );
    }
  }, []);

  useEffect(() => {
    void napTongQuan();
  }, [napTongQuan]);

  const tim = useCallback(async (tuKhoa: string) => {
    if (!tuKhoa.trim()) { setKq(null); return; }
    setDangTim(true);
    try {
      setKq(await checkMa(tuKhoa));
      setLoi(null);
    } catch (e) {
      // Xoá kết quả cũ: nếu không, kết quả của lần tra TRƯỚC đứng ngay dưới dải
      // lỗi của lần tra này, trông như thể lần này vẫn ra kết quả.
      setKq(null);
      setLoi(
        `${e instanceof Error ? e.message : 'Máy chủ không phản hồi'} — /api/v1/check-ma`
      );
    } finally {
      setDangTim(false);
    }
  }, []);

  return (
    <AppShell
      eyebrow="Dọn dữ liệu dự án"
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

      {/* Bảng tổng quan hỏng: nói rõ HỎNG, đừng để khoảng trống trông như "chưa có". */}
      {!tq && !kq && loiTongQuan && (
        <div className="note note-danger" role="alert">
          <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
          <span>
            <strong>Không tải được bảng tổng quan 5 nguồn.</strong> {loiTongQuan}
            <button
              type="button"
              className="btn btn-secondary btn-sm ml-2"
              onClick={() => void napTongQuan()}
            >
              <span className="material-symbols-outlined text-[14px]">refresh</span>
              Thử lại
            </button>
          </span>
        </div>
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
            </span>
          </div>

          <BangThieu
            tong={tq.tong.tong_matcode}
            daPhu={tq.tong.ma}
            loai={loaiThieu}
            setLoai={(l) => { setLoaiThieu(l); setTienTo(''); setTimThieu(''); setTrangThieu(1); }}
            ds={dsThieu}
            dangTai={dangTaiThieu}
            loi={loiThieu}
            thuLai={() => setThuLaiThieu((n) => n + 1)}
            tienTo={tienTo}
            setTienTo={(v) => { setTienTo(v); setTrangThieu(1); }}
            tim={timThieu}
            setTim={(v) => { setTimThieu(v); setTrangThieu(1); }}
            trang={trangThieu}
            setTrang={setTrangThieu}
          />

          <BangNgoaiLe
            mo={moNgoaiLe}
            setMo={setMoNgoaiLe}
            ds={dsNgoaiLe}
            dangTai={dangTaiNgoaiLe}
            loi={loiNgoaiLe}
            thuLai={() => setThuLaiNgoaiLe((n) => n + 1)}
            doChac={doChac}
            setDoChac={(v) => { setDoChac(v); setTrangNgoaiLe(1); }}
            trang={trangNgoaiLe}
            setTrang={setTrangNgoaiLe}
          />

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

/**
 * Danh mục mã CHƯA lên được bảng tra chéo 5 nguồn.
 *
 * Anh Hưng: "cho hiện danh mục mã không có tên ở phần check mã đi, anh muốn xem
 * chi tiết". Hai loại tách riêng vì NGUYÊN NHÂN và CÁCH CHỮA khác hẳn nhau —
 * gộp một chỗ là mất thông tin quan trọng nhất.
 */
function BangThieu({
  tong, daPhu, loai, setLoai, ds, dangTai, loi, thuLai, tienTo, setTienTo, tim, setTim, trang, setTrang,
}: {
  tong: number;
  daPhu: number;
  loai: 'KHONG-TEN' | 'CHUA-DOC-DUOC' | null;
  setLoai: (l: 'KHONG-TEN' | 'CHUA-DOC-DUOC' | null) => void;
  ds: MaChuaPhuResponse | null;
  dangTai: boolean;
  loi: string | null;
  thuLai: () => void;
  tienTo: string;
  setTienTo: (v: string) => void;
  tim: string;
  setTim: (v: string) => void;
  trang: number;
  setTrang: (n: number) => void;
}) {
  const soTrang = ds ? Math.max(1, Math.ceil(ds.tong / ds.moiTrang)) : 1;
  return (
    <div className="card">
      <div className="card-head flex-wrap gap-2">
        <span className="card-title">Mã chưa lên được bảng tra chéo</span>
        <span className="card-note">
          {daPhu.toLocaleString('vi-VN')}/{tong.toLocaleString('vi-VN')} mã đã phủ
        </span>
        <div className="card-actions">
          <button
            type="button"
            aria-pressed={loai === 'KHONG-TEN'}
            onClick={() => setLoai(loai === 'KHONG-TEN' ? null : 'KHONG-TEN')}
            className="chip"
          >
            Chưa có tên
          </button>
          <button
            type="button"
            aria-pressed={loai === 'CHUA-DOC-DUOC'}
            onClick={() => setLoai(loai === 'CHUA-DOC-DUOC' ? null : 'CHUA-DOC-DUOC')}
            className="chip"
          >
            Có tên, vân tay chưa đọc được
          </button>
        </div>
      </div>

      {!loai && (
        <div className="card-body text-caption text-[var(--color-muted)]">
          Bấm một trong hai nút trên để xem danh mục. Hai loại này{' '}
          <strong>nguyên nhân khác nhau</strong>:{' '}
          <em>chưa có tên</em> là sổ không ghi tên nên không tính được vân tay — chỉ chữa được
          bằng cách tìm tên ở nguồn khác. <em>Vân tay chưa đọc được</em> là có tên rồi nhưng thư
          viện chưa biết loại vật tư đó — chữa bằng cách thêm luật.
        </div>
      )}

      {loai && (
        <div className="card-body flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={!tienTo}
              onClick={() => setTienTo('')}
              className="chip"
            >
              Mọi tiền tố
              {/* Chưa nạp xong thì để trống hẳn. Trước đây vẫn in ra khoảng trắng
                  kèm ô số rỗng, nhìn như chip bị hụt mất con số. */}
              {ds && (
                <span className="opacity-60 tabular-nums">
                  {' '}
                  {ds.tong.toLocaleString('vi-VN')}
                </span>
              )}
            </button>
            {(ds?.theoTienTo ?? []).slice(0, 12).map((t) => (
              <button
                key={t.prefix ?? '?'}
                type="button"
                aria-pressed={tienTo === (t.prefix ?? '')}
                onClick={() => setTienTo(t.prefix ?? '')}
                className="chip mono"
              >
                {t.prefix ?? '(trống)'}{' '}
                <span className="opacity-60 tabular-nums">{t.so_ma}</span>
              </button>
            ))}
            <input
              value={tim}
              onChange={(e) => setTim(e.target.value)}
              aria-label="Tìm mã hoặc tên"
              placeholder="Tìm mã hoặc tên…"
              className="input ml-auto w-56"
            />
          </div>

          {dangTai ? (
            <div className="empty" role="status">
              <span className="material-symbols-outlined empty__icon animate-spin">
                progress_activity
              </span>
              <span className="empty__title">Đang tải danh mục…</span>
            </div>
          ) : loi ? (
            /* Trước đây gọi hỏng cũng rơi vào "Không có mã nào khớp bộ lọc" — hai
               cảnh khác hẳn nhau: một bên là lọc chặt, một bên là máy chủ hỏng. */
            <EmptyState
              icon="error"
              title="Không tải được danh mục"
              hint={loi}
              action={
                <button type="button" className="btn btn-secondary" onClick={thuLai}>
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                  Thử lại
                </button>
              }
            />
          ) : !ds || ds.dong.length === 0 ? (
            <EmptyState icon="search_off" title="Không có mã nào khớp bộ lọc" />
          ) : (
            <>
              <div className="tbl-wrap max-h-[34rem]">
                <table className="tbl min-w-max">
                  <thead>
                    <tr>
                      <th>Mã (dấu chấm)</th>
                      <th>Mã (gạch nối)</th>
                      <th>Tên trong sổ</th>
                      <th className="num">Phiếu nhập</th>
                      <th className="num">Tồn</th>
                      <th>Nguồn nạp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ds.dong.map((d) => (
                      <tr key={d.matCode}>
                        <td className="mono font-semibold whitespace-nowrap">{d.matCode}</td>
                        <td className="mono text-[var(--color-muted)] whitespace-nowrap">
                          {d.maMoi ?? '—'}
                        </td>
                        <td className="max-w-[26rem] truncate" title={d.name ?? ''}>
                          {d.name ?? (
                            <span className="text-[var(--color-warning)]">chưa có tên</span>
                          )}
                        </td>
                        <td className="num">
                          {d.so_phieu_nhap > 0 ? (
                            d.so_phieu_nhap
                          ) : (
                            <span className="text-[var(--color-muted)]">—</span>
                          )}
                        </td>
                        <td className="num">
                          {d.inKho ? (d.onHandQty ?? 0).toLocaleString('vi-VN') : '—'}
                        </td>
                        <td className="text-caption text-[var(--color-muted)]">{d.source ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center gap-2 text-caption text-[var(--color-muted)]">
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={trang <= 1}
                  onClick={() => setTrang(trang - 1)}
                >
                  Trang trước
                </button>
                <span className="tabular-nums">
                  trang {trang}/{soTrang} · {ds.tong.toLocaleString('vi-VN')} mã
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={trang >= soTrang}
                  onClick={() => setTrang(trang + 1)}
                >
                  Trang sau
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const NHAN_DO_CHAC: Record<string, { ten: string; giai: string; lop: string }> = {
  'XUNG-DOT': {
    ten: 'Khác loại với anh em cùng cụm',
    giai: 'Vét ra được tên, nhưng tên đó nói một loại vật tư khác hẳn các mã cùng cụm. '
        + 'Phần lớn chỉ là cặp Việt–Anh của cùng một thứ ("Ê cu M8" ↔ "Hex nut M16") — '
        + 'nhưng có cái sai thật, nên máy không tự quyết.',
    lop: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  'KHONG-NGUON': {
    ten: 'Không nguồn nào có tên',
    giai: 'Đã mở 10.540 tệp trong vault và sổ kế toán 17.244 dòng. Không tệp nào cho được tên. '
        + 'Muốn có tên thì phải hỏi người, không tra ra được nữa.',
    lop: 'border-slate-300 bg-slate-100 text-slate-700',
  },
  'TRANH-CHAP': {
    ten: 'Nhiều tên chia đều',
    giai: 'Các tệp nói những tên khác nhau, không tên nào áp đảo. Người chọn một cái.',
    lop: 'border-violet-300 bg-violet-50 text-violet-900',
  },
};

/**
 * Sổ ngoại lệ MÃ KHÔNG CÓ TÊN.
 *
 * Anh Hưng nhắc ba lần mới có bảng này: "nếu không thì làm NGOẠI LỆ đi em".
 * Nguyên tắc của anh — phần nào chưa có luật thì tạo ngoại lệ, thống kê ngoại lệ
 * rồi rút luật mới từ những cái trùng lặp. Bảng này là bước "ghi nhận" của vòng đó.
 */
function BangNgoaiLe({
  mo, setMo, ds, dangTai, loi, thuLai, doChac, setDoChac, trang, setTrang,
}: {
  mo: boolean;
  setMo: (v: boolean) => void;
  ds: NgoaiLeTenResponse | null;
  dangTai: boolean;
  loi: string | null;
  thuLai: () => void;
  doChac: string;
  setDoChac: (v: string) => void;
  trang: number;
  setTrang: (n: number) => void;
}) {
  const soTrang = ds ? Math.max(1, Math.ceil(ds.tong / ds.moiTrang)) : 1;
  const tongTatCa = ds?.theoDoChac.reduce((a, b) => a + b.so_ma, 0) ?? 0;

  return (
    <div>
      <button
        type="button"
        onClick={() => setMo(!mo)}
        aria-expanded={mo}
        className="btn btn-secondary"
      >
        <span className="material-symbols-outlined text-[16px]">
          {mo ? 'expand_less' : 'expand_more'}
        </span>
        Sổ ngoại lệ — mã đã vét hết nguồn mà vẫn không có tên
      </button>

      {mo && (
        <div className="mt-3 space-y-3">
          <div className="note note-info">
            <span className="material-symbols-outlined text-[18px] shrink-0">rule</span>
            <span>
              Quét <strong>10.540 tệp</strong> trong vault, dò từng ô, cộng sổ kế toán
              17.244 dòng. Điền được <strong>1.739</strong> tên. Số còn lại nằm cả ở đây —
              mỗi mã một lý do, không mã nào bị bỏ lửng.
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDoChac('')}
              className={`chip ${doChac === '' ? 'chip-active' : ''}`}
            >
              Tất cả <span className="tabular-nums opacity-70">{tongTatCa}</span>
            </button>
            {ds?.theoDoChac.map((t) => (
              <button
                key={t.do_chac}
                type="button"
                onClick={() => setDoChac(t.do_chac)}
                className={`chip ${doChac === t.do_chac ? 'chip-active' : ''}`}
              >
                {NHAN_DO_CHAC[t.do_chac]?.ten ?? t.do_chac}{' '}
                <span className="tabular-nums opacity-70">{t.so_ma}</span>
              </button>
            ))}
          </div>

          {doChac && NHAN_DO_CHAC[doChac] && (
            <div className={`rounded-[var(--radius-lg)] border px-3 py-2.5 text-caption
                             ${NHAN_DO_CHAC[doChac].lop}`}>
              {NHAN_DO_CHAC[doChac].giai}
            </div>
          )}

          {dangTai && <div className="text-caption text-[var(--color-muted)]">Đang tải…</div>}

          {/* Không có dòng này thì gọi hỏng chỉ để lại khoảng trống, không chữ nào. */}
          {!dangTai && loi && (
            <EmptyState
              icon="error"
              title="Không tải được sổ ngoại lệ"
              hint={loi}
              action={
                <button type="button" className="btn btn-secondary" onClick={thuLai}>
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                  Thử lại
                </button>
              }
            />
          )}

          {!dangTai && !loi && ds && ds.dong.length === 0 && (
            <EmptyState icon="check_circle" title="Không còn mã nào ở nhóm này" />
          )}

          {!dangTai && ds && ds.dong.length > 0 && (
            <>
              <div className="tbl-wrap max-h-[34rem]">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Mã (dấu chấm)</th>
                      <th>Mã (gạch nối)</th>
                      <th>Cụm</th>
                      <th>Tên vét được</th>
                      <th>Vì sao chưa điền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ds.dong.map((d) => (
                      <tr key={d.ma}>
                        <td className="mono whitespace-nowrap font-semibold">{d.ma}</td>
                        <td className="mono whitespace-nowrap text-[var(--color-muted)]">
                          {d.maMoi ?? '—'}
                        </td>
                        <td className="mono whitespace-nowrap text-[var(--color-muted)]">{d.cum}</td>
                        <td className="max-w-[20rem]">
                          {d.ten_suy_ra ?? (
                            <span className="text-[var(--color-muted)]">không tệp nào cho tên</span>
                          )}
                        </td>
                        <td className="max-w-[26rem] text-caption text-[var(--color-muted)]">
                          {d.ly_do}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {soTrang > 1 && (
                <div className="flex items-center gap-3 text-caption">
                  <button type="button" className="btn btn-secondary"
                          disabled={trang <= 1} onClick={() => setTrang(trang - 1)}>
                    Trang trước
                  </button>
                  <span className="tabular-nums">Trang {trang}/{soTrang} · {ds.tong} mã</span>
                  <button type="button" className="btn btn-secondary"
                          disabled={trang >= soTrang} onClick={() => setTrang(trang + 1)}>
                    Trang sau
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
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
