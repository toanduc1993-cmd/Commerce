/**
 * KhungChuaCoDuLieu — khung báo "màn này chưa có gì", dùng chung.
 *
 * VÌ SAO CÓ THÀNH PHẦN NÀY
 * 26/08/2026, anh Hưng: "Phần hợp đồng anh chưa thấy thông tin / Phần so sánh và
 * duyệt anh chưa thấy thông tin."
 *
 * Đo ra thì hai màn CHẠY ĐÚNG, API trả rỗng thật:
 *   /api/v1/contracts     → data: [], total: 0
 *   /api/v1/bid-analyses  → data: [], total: 0
 * Lý do đã truy ra: ngày 22/08/2026 chạy TRUNCATE 23 bảng nghiệp vụ theo lệnh của
 * chính anh Hưng (docs/NAP-LAI-DU-LIEU-20260822.md), rồi nạp lại CHỈ nền dùng chung
 * và dự án 095 — không có bước nào nạp đợt báo giá hay hợp đồng.
 *
 * Cái sai là ở CHỖ BÁO, không phải ở dữ liệu: khoảng giữa màn /duyet chỉ ghi mỗi
 * câu "Chọn 1 đợt báo giá để bắt đầu" trong khi danh sách có ĐÚNG 0 đợt để chọn.
 * Bảo người ta làm một việc không làm được thì đọc y như phần mềm hỏng.
 *
 * BA ĐIỀU BẮT BUỘC PHẢI CÓ, thiếu một là quay về màn trắng vô nghĩa:
 *   1. Nói thẳng đang trống — kèm TÊN BẢNG để người biết việc tra được.
 *   2. Nói dữ liệu thật đang nằm ở đâu, KÈM SỐ. Số phải lấy sống từ API,
 *      đừng ghi cứng vào chữ: ghi cứng thì hôm sau nạp thêm là nói dối.
 *   3. Chỉ một đường đi tiếp bấm được. Không có đường thì nói rõ vì sao chưa có.
 */
'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

export interface KhungChuaCoDuLieuProps {
  tieuDe: string;
  /** Vì sao trống + dữ liệu thật ở đâu. Nên kèm số lấy sống từ API. */
  giaiThich: ReactNode;
  /** Đường đi tiếp. Bỏ trống thì phải giải thích trong `giaiThich` vì sao chưa có. */
  loiRa?: { href: string; nhan: string };
  /** Dòng phụ, chữ nhạt — việc nằm ngoài màn này, hoặc điều kiện còn thiếu. */
  ghiChu?: ReactNode;
  /** 'lon' cho khoảng giữa màn · 'nho' cho dải bên và ô trong bảng. */
  co?: 'lon' | 'nho';
  className?: string;
}

export function KhungChuaCoDuLieu({
  tieuDe,
  giaiThich,
  loiRa,
  ghiChu,
  co = 'lon',
  className = '',
}: KhungChuaCoDuLieuProps) {
  const lon = co === 'lon';
  return (
    <div
      className={`flex flex-col ${lon ? 'items-center text-center gap-2.5 px-6 py-10 max-w-[62ch] mx-auto' : 'gap-2 p-5'} ${className}`}
    >
      {lon && (
        <span className="material-symbols-outlined text-[38px] text-[var(--color-border-strong)]">
          inbox
        </span>
      )}
      <p className={`font-bold text-slate-700 ${lon ? 'text-body' : 'text-[11px]'}`}>{tieuDe}</p>
      <div className={`text-slate-500 ${lon ? 'text-caption leading-relaxed' : 'text-[11px]'}`}>
        {giaiThich}
      </div>
      {loiRa && (
        <Link
          href={loiRa.href}
          className={`${lon ? 'mt-1' : 'self-start'} inline-flex items-center gap-1 rounded-md border
                      border-emerald-500 px-2.5 py-1 text-[11px] font-bold text-emerald-700
                      transition hover:bg-emerald-50`}
        >
          {loiRa.nhan}
          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
        </Link>
      )}
      {ghiChu && (
        <p className={`text-slate-400 ${lon ? 'text-caption' : 'text-[11px]'}`}>{ghiChu}</p>
      )}
    </div>
  );
}

/** Số liệu giá của MỘT dự án, lấy sống từ /api/v1/bao-gia-du-an. */
export interface SoLieuDuAn {
  duAn: string;
  dongGia: number;
  soItemSoSanh: number;
  daChon: number;
}

/**
 * Dựng câu "giá thật đang nằm ở đâu" từ số sống của TỪNG dự án.
 *
 * 27/08/2026 — thay câu ghi cứng "Dự án 090 chưa có dòng giá nào." Câu đó sai:
 * 090 có 220 dòng giá, 33 item so sánh được. Đúng cái lỗi mà chú thích đầu tệp
 * này đã cấm — ghi cứng số thì hôm sau nạp thêm là thành nói dối. Không dự án
 * nào được ghi cứng nữa, kể cả dự án đang thật sự trống.
 */
export function cauSoLieuDuAn(ds: SoLieuDuAn[] | null | undefined): string {
  if (!ds || ds.length === 0) return '';
  const n = (v: number) => v.toLocaleString('vi-VN');
  return ds
    .map((d) => {
      if (d.dongGia === 0) return `${d.duAn}: chưa có dòng giá nào`;
      const chot = d.daChon > 0 ? `đã chốt ${n(d.daChon)}` : 'chưa chốt NCC nào';
      return `${d.duAn}: ${n(d.dongGia)} dòng giá, ${n(d.soItemSoSanh)} item so sánh được, ${chot}`;
    })
    .join(' · ');
}
