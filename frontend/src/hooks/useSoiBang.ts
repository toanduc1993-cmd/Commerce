/**
 * useSoiBang — giữ toạ độ HÀNG / CỘT / Ô đang xem trong một bảng, để làm nổi chúng lên.
 *
 * VÌ SAO CÓ HOOK NÀY
 * Đo ngày 26/08/2026 trên 14 bảng có bày danh mục vật tư: kẻ dọc phân cột 3/14, sọc
 * dòng 0/14, tô sáng dòng đang chọn 2/14, tô sáng ô đang chọn 2/14. Bảng rộng nhất
 * là /theo-doi-mua-hang 68 cột, phải kéo ngang 3.031px — dò một dòng từ trái sang
 * phải là lạc.
 *
 * CÁCH DÙNG — gắn vào bảng bằng thuộc tính data, không phải bằng lớp CSS động, để
 * mỗi ô không phải tính lại chuỗi lớp trên từng lần dựng:
 *
 *   const soi = useSoiBang();
 *   <table className={`tbl ${soi.lopBang}`} {...soi.thuocTinhBang}>
 *     <tbody>
 *       {rows.map((r, i) => (
 *         <tr key={r.id} {...soi.thuocTinhDong(i)}>
 *           {cols.map((c, j) => <td key={j} {...soi.thuocTinhO(i, j)}>…</td>)}
 *         </tr>
 *       ))}
 *
 * Bấm vào ô nào thì ô đó, hàng đó VÀ cột đó cùng nổi — dò ngang dò dọc không lạc.
 * Bấm lại đúng ô đang chọn thì bỏ chọn. Phím Escape cũng bỏ chọn.
 *
 * KHÔNG tự bắt sự kiện trên thẻ <table> bằng cách đọc event.target: nhiều bảng có
 * nút và ô nhập bên trong, bắt kiểu đó sẽ nuốt mất cú bấm của chúng.
 */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

export interface ToaDoO {
  dong: number;
  cot: number;
}

export interface UseSoiBangTuyChon {
  /** Kẻ dọc phân cột. Mặc định bật — 11/14 bảng đang thiếu. */
  keDoc?: boolean;
  /** Sọc dòng chẵn–lẻ. Mặc định TẮT: bảng 997 dòng × 22 cột thì sọc là rối mắt. */
  soc?: boolean;
}

export function useSoiBang({ keDoc = true, soc = false }: UseSoiBangTuyChon = {}) {
  const [o, setO] = useState<ToaDoO | null>(null);

  // Escape bỏ chọn — lối thoát bằng bàn phím, không phải chỉ bấm ra chỗ khác.
  useEffect(() => {
    if (!o) return;
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setO(null);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [o]);

  const chonO = useCallback((dong: number, cot: number) => {
    setO((cu) => (cu && cu.dong === dong && cu.cot === cot ? null : { dong, cot }));
  }, []);

  const lopBang = useMemo(
    () => ['tbl--soi', keDoc ? 'tbl--ke-doc' : '', soc ? 'tbl--soc' : ''].filter(Boolean).join(' '),
    [keDoc, soc]
  );

  const thuocTinhDong = useCallback(
    (dong: number) => (o?.dong === dong ? { 'data-dong-xem': '1' as const } : {}),
    [o]
  );

  const thuocTinhO = useCallback(
    (dong: number, cot: number) => ({
      ...(o?.cot === cot ? { 'data-cot-xem': '1' as const } : {}),
      ...(o?.dong === dong && o?.cot === cot ? { 'data-o-xem': '1' as const } : {}),
      onClick: () => chonO(dong, cot),
    }),
    [o, chonO]
  );

  /** Cho <th>: chỉ cần biết cột, không có hàng. */
  const thuocTinhCot = useCallback(
    (cot: number) => (o?.cot === cot ? { 'data-cot-xem': '1' as const } : {}),
    [o]
  );

  return {
    o,
    chonO,
    boChon: useCallback(() => setO(null), []),
    lopBang,
    thuocTinhBang: {} as Record<string, never>,
    thuocTinhDong,
    thuocTinhO,
    thuocTinhCot,
  };
}
