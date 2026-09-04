/**
 * LocNhomVatTu — dải chip lọc theo NHÓM VẬT TƯ, dùng chung cho mọi trang danh mục.
 *
 * VÌ SAO CÓ THÀNH PHẦN NÀY
 * Nhóm vật tư có thật trong PR của cả hai dự án, nhưng ghi theo hai cách khác nhau:
 *   090 — hàng phân đoạn trong Excel:  A. Vật tư chính · B. Vật tư phụ · C. Vật tư kiện
 *   095 — token giữa mã dòng PR:       I95-VTC01-001 → VTC01
 * Ngày 26/08/2026 đã quy cả hai về MỘT bộ mã (VTC/VPK/VDK) và điền vào
 * PrDetail.materialGroupCode cho đủ 995/995 dòng.
 *
 * Anh Hưng chốt: HIỆN HẾT cả bảy nhóm, kể cả nhóm đang 0 dòng — nhìn là biết phần
 * mềm phân theo những nhóm nào, không phải đoán từ dữ liệu hôm nay có gì. Vì thế
 * danh sách nhóm lấy từ /api/v1/material-groups chứ KHÔNG dựng từ dữ liệu đang bày:
 * dựng từ dữ liệu thì nhóm rỗng biến mất khỏi bộ lọc.
 *
 * Chip của nhóm 0 dòng vẫn hiện nhưng KHÔNG bấm được — bấm vào chỉ ra bảng trắng.
 */
'use client';

import { useEffect, useState } from 'react';
import { fetchMaterialGroups, type NhomVatTu } from '@/lib/api';

export interface LocNhomVatTuProps {
  /** Mã nhóm đang chọn, hoặc 'all'. */
  giaTri: string;
  onDoi: (ma: string) => void;
  /** Đếm theo nhóm của CHÍNH tập đang bày. Bỏ trống thì dùng số toàn hệ thống. */
  soDem?: Record<string, number>;
  /** Lọc số đếm theo một dự án. Bỏ trống là mọi dự án. */
  projectCode?: string;
  /** Hiện thêm hàng nhóm con khi nhóm đang chọn có nhóm con. */
  hienNhomCon?: boolean;
  nhomConDangChon?: string;
  onDoiNhomCon?: (ma: string) => void;
  className?: string;
}

export function LocNhomVatTu({
  giaTri,
  onDoi,
  soDem,
  projectCode,
  hienNhomCon = false,
  nhomConDangChon = 'all',
  onDoiNhomCon,
  className = '',
}: LocNhomVatTuProps) {
  const [nhom, setNhom] = useState<NhomVatTu[]>([]);
  const [loi, setLoi] = useState<string | null>(null);

  useEffect(() => {
    let huy = false;
    (async () => {
      try {
        const d = await fetchMaterialGroups(projectCode);
        if (!huy) setNhom(d);
      } catch (e) {
        if (!huy) setLoi(e instanceof Error ? e.message : 'Không tải được danh sách nhóm');
      }
    })();
    return () => {
      huy = true;
    };
  }, [projectCode]);

  if (loi) {
    return (
      <div className={`text-caption text-[var(--color-danger)] ${className}`}>
        Không tải được danh sách nhóm vật tư — {loi}
      </div>
    );
  }
  if (nhom.length === 0) return null;

  const dem = (ma: string) => soDem?.[ma] ?? nhom.find((g) => g.code === ma)?.itemCount ?? 0;
  const tong = soDem
    ? Object.values(soDem).reduce((s, x) => s + x, 0)
    : nhom.reduce((s, g) => s + g.itemCount, 0);
  const dangChon = nhom.find((g) => g.code === giaTri);

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="label text-[var(--color-muted)]">Nhóm vật tư</span>
        <button
          type="button"
          onClick={() => onDoi('all')}
          aria-pressed={giaTri === 'all'}
          className={`chip${giaTri === 'all' ? ' chip--on' : ''}`}
        >
          Tất cả <span className="chip__dem">{tong}</span>
        </button>

        {nhom.map((g) => {
          const n = dem(g.code);
          const rong = n === 0;
          return (
            <button
              key={g.code}
              type="button"
              disabled={rong}
              onClick={() => onDoi(g.code)}
              aria-pressed={giaTri === g.code}
              /* Nhóm 0 dòng vẫn HIỆN (anh Hưng chốt) nhưng không bấm được, và nói rõ
                 vì sao — bấm vào chỉ ra bảng trắng thì thà chặn từ đầu. */
              title={
                rong
                  ? `${g.name} — chưa dòng nào thuộc nhóm này${g.letter ? ` (PR 090 ghi là mục ${g.letter})` : ''}`
                  : `${g.name}${g.letter ? ` · PR 090 ghi là mục ${g.letter}` : ''}`
              }
              className={`chip${giaTri === g.code ? ' chip--on' : ''}${rong ? ' chip--rong' : ''}`}
            >
              {g.name} <span className="chip__dem">{n}</span>
            </button>
          );
        })}
      </div>

      {hienNhomCon && dangChon && dangChon.subGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pl-3">
          <span className="label text-[var(--color-muted)]">Nhóm con</span>
          <button
            type="button"
            onClick={() => onDoiNhomCon?.('all')}
            aria-pressed={nhomConDangChon === 'all'}
            className={`chip chip--nho${nhomConDangChon === 'all' ? ' chip--on' : ''}`}
          >
            Tất cả
          </button>
          {dangChon.subGroups.map((s) => (
            <button
              key={s.code}
              type="button"
              disabled={s.itemCount === 0}
              onClick={() => onDoiNhomCon?.(s.code)}
              aria-pressed={nhomConDangChon === s.code}
              title={`${s.name} — chỉ dự án 095 chia nhóm con`}
              className={`chip chip--nho${nhomConDangChon === s.code ? ' chip--on' : ''}${
                s.itemCount === 0 ? ' chip--rong' : ''
              }`}
            >
              {s.name} <span className="chip__dem">{s.itemCount}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
