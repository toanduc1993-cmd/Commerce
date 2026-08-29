/**
 * useSoiBangLon — làm nổi HÀNG / CỘT / Ô đang xem trên bảng LỚN.
 *
 * VÌ SAO CÓ HOOK NÀY, KHÁC GÌ useSoiBang
 * useSoiBang giữ toạ độ trong state React và gắn thuộc tính data vào từng ô.
 * Cách đó gọn cho bảng nhỏ, nhưng bảng 1a (/mua-hang) có 995 dòng × 19 cột
 * ≈ 19.000 ô: mỗi lần rê chuột sang cột khác là React dựng lại toàn bộ chừng ấy
 * ô. Hook này không đụng tới state — nó ghi vài dòng luật CSS vào một thẻ
 * <style> riêng của bảng. Đổi cột đang rê = viết lại một chuỗi, không dựng lại gì.
 *
 * GẮN VÀO BẢNG — hai chỗ, hết:
 *
 *   const soi = useSoiBangLon();
 *   <table ref={soi.ref} data-soi={soi.id} className={`... ${soi.lopBang}`}>
 *     <tbody>
 *       {rows.map((r, i) => <tr key={r.id} data-d={i}> … </tr>)}
 *
 * `data-d` CHỈ đặt ở dòng dữ liệu thật. Dòng tiêu đề nhóm và dòng tổng cộng có
 * ô gộp (colSpan) nên số thứ tự ô không khớp cột — đánh dấu chúng là tô lệch cột.
 *
 * Bấm vào một ô: ô đó + cả hàng + cả cột cùng nổi. Bấm lại chính ô đó thì bỏ.
 * Rê chuột tới đâu, cột dưới con trỏ mờ sáng tới đó — để người dùng NHÌN LÀ BIẾT
 * bảng này bấm được, không phải đọc hướng dẫn mới biết.
 * Phím Esc bỏ chọn.
 *
 * KHÔNG bắt sự kiện bằng cách đọc event.target rồi tự xử lý: trong ô có liên kết
 * và nút bấm, nuốt mất cú bấm của chúng là hỏng. Ở đây chỉ ĐỌC toạ độ rồi thôi,
 * không gọi preventDefault, nên liên kết trong ô vẫn bấm được như thường.
 */
'use client';

import { useCallback, useEffect, useId, useRef } from 'react';

export interface UseSoiBangLonTuyChon {
  /** Sọc dòng chẵn–lẻ. Mặc định TẮT: bảng ngàn dòng mà sọc là rối mắt. */
  soc?: boolean;
  /** Làm mờ sáng cột đang rê chuột. Mặc định BẬT — đây là thứ khiến người dùng
   *  nhận ra bảng bấm được mà không cần ai chỉ. */
  reCot?: boolean;
  /** Bấm ô để CHỐT hàng/cột/ô. Mặc định BẬT.
   *  TẮT ở bảng mà bản thân DÒNG đã có việc riêng khi bấm — /vendors bấm dòng là mở
   *  hồ sơ nhà cung cấp. Bật cả hai thì mỗi lần muốn soi một ô lại bật lên một hộp
   *  thoại che mất chính thứ vừa soi. Tắt bấm thì rê chuột vẫn soi cột, vẫn được
   *  phần dò ngang dò dọc, chỉ mất phần chốt lại. */
  bamChon?: boolean;
}

interface ToaDo {
  d: string;
  c: number;
}

export function useSoiBangLon({
  soc = false,
  reCot = true,
  bamChon = true,
}: UseSoiBangLonTuyChon = {}) {
  // useId cho chuỗi giống nhau ở máy chủ và trình duyệt — Math.random() thì lệch
  // giữa hai lần dựng và React báo hydration mismatch.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const the = useRef<HTMLStyleElement | null>(null);
  const chon = useRef<ToaDo | null>(null);
  const cotRe = useRef<number | null>(null);

  const ve = useCallback(() => {
    const s = the.current;
    if (!s) return;
    const g = `[data-soi="${id}"]`;
    const sel = chon.current;
    const hov = cotRe.current;
    const l: string[] = [];

    // Thứ tự khai QUYẾT ĐỊNH ai thắng: cùng độ ưu tiên thì luật viết sau đè luật
    // viết trước. Nhạt trước, đậm sau — cột thua dòng, dòng thua ô.
    l.push(`${g} tbody tr[data-d]:hover > *{background:var(--soi-re)}`);
    if (hov != null) l.push(`${g} tbody tr[data-d] > *:nth-child(${hov}){background:var(--soi-cot)}`);
    if (sel) {
      l.push(`${g} tbody tr[data-d] > *:nth-child(${sel.c}){background:var(--soi-cot)}`);
      // `${g}[data-soi]` — lặp lại thuộc tính CÓ CHỦ Ý để nâng độ ưu tiên, không thừa.
      // 26/08/2026, bắt được khi bấm bằng chuột THẬT (bấm giả lập không sinh trạng thái
      // rê nên không lộ): luật rê chuột có :hover nên nặng (0,3,2), luật dòng đang chọn
      // chỉ (0,2,2) ⇒ chuột còn nằm trên dòng vừa bấm là màu chọn bị màu rê đè mất,
      // dòng đang chọn trông y hệt mọi dòng khác. Thêm một thuộc tính là cân bằng
      // (0,3,2), cùng độ ưu tiên thì luật viết SAU thắng — luật này viết sau luật rê.
      l.push(`${g}[data-soi] tbody tr[data-d="${sel.d}"] > *{background:var(--soi-dong)}`);
      // Vạch màu ở mép trái hàng — màu nền không được là dấu hiệu DUY NHẤT.
      l.push(
        `${g} tbody tr[data-d="${sel.d}"] > *:first-child{box-shadow:inset 3px 0 0 0 var(--color-brand),inset -1px 0 0 0 var(--vach-ghim,#cad5e2)}`
      );
      // TUYỆT ĐỐI KHÔNG đặt `position` ở đây.
      // 26/08/2026 — bản đầu có `position:relative;z-index:3` để ô nổi lên trên.
      // Ô của 5 cột ghim là position:sticky kèm `left` cứng (ví dụ left:496px).
      // Đổi sang relative thì `left:496px` thôi là mốc ghim, nó thành "dịch phải
      // 496px so với chỗ của mình" ⇒ bấm vào ô Quy cách là ô đó NHẢY sang nằm đè
      // lên cột Khối lượng, cột Quy cách thì trống. Ảnh chụp bắt được đúng lúc đó.
      // Bóng đổ inset vẽ bên trong ô nên không cần nổi lớp, bỏ position là xong.
      l.push(
        `${g} tbody tr[data-d="${sel.d}"] > *:nth-child(${sel.c})` +
          `{background:var(--soi-o);box-shadow:inset 0 0 0 2px var(--color-brand)}`
      );
    }
    s.textContent = l.join('\n');
  }, [id]);

  // Thẻ <style> riêng của bảng này. Gỡ khi rời trang.
  useEffect(() => {
    const s = document.createElement('style');
    s.setAttribute('data-soi-cua', id);
    document.head.appendChild(s);
    the.current = s;
    ve();
    return () => {
      s.remove();
      the.current = null;
    };
  }, [id, ve]);

  // Bộ nghe phải gắn bằng REF-HÀM, không phải useEffect.
  // 26/08/2026 — bài học: bản đầu dùng useEffect đọc ref.current. PR090DetailView
  // có `if (isLoading) return …` nên lượt dựng ĐẦU TIÊN chưa có thẻ <table>:
  // effect chạy khi ref.current còn rỗng, thoát ra, và vì danh sách phụ thuộc
  // không đổi nên KHÔNG BAO GIỜ chạy lại lúc bảng hiện ra. Kết quả: thẻ <style>
  // dựng đúng, data-d đủ 995 dòng, mà bấm vào ô không có gì xảy ra.
  // Ref-hàm thì React gọi đúng lúc thẻ vào và ra khỏi cây, không phụ thuộc thứ tự.
  const goRef = useRef<null | (() => void)>(null);

  const ref = useCallback(
    (node: HTMLTableElement | null) => {
      goRef.current?.();
      goRef.current = null;
      if (!node) return;

      const oCua = (e: Event): ToaDo | null => {
        const o = (e.target as HTMLElement | null)?.closest('td,th') as HTMLTableCellElement | null;
        if (!o) return null;
        const hang = o.closest('tr');
        const d = hang?.getAttribute('data-d');
        if (d == null) return null; // dòng nhóm / dòng tổng — có ô gộp, không soi
        return { d, c: o.cellIndex + 1 }; // nth-child đếm từ 1
      };

      const bam = (e: MouseEvent) => {
        const p = oCua(e);
        if (!p) return;
        const cu = chon.current;
        chon.current = cu && cu.d === p.d && cu.c === p.c ? null : p;
        ve();
      };

      const re = (e: MouseEvent) => {
        if (!reCot) return;
        const p = oCua(e);
        const c = p ? p.c : null;
        if (c === cotRe.current) return; // chỉ vẽ lại khi ĐỔI cột, không phải mỗi lần nhích chuột
        cotRe.current = c;
        ve();
      };

      const roi = () => {
        if (cotRe.current == null) return;
        cotRe.current = null;
        ve();
      };

      if (bamChon) node.addEventListener('click', bam);
      node.addEventListener('pointermove', re);
      node.addEventListener('pointerleave', roi);
      goRef.current = () => {
        if (bamChon) node.removeEventListener('click', bam);
        node.removeEventListener('pointermove', re);
        node.removeEventListener('pointerleave', roi);
      };
    },
    [ve, reCot, bamChon]
  );

  // Esc bỏ chọn — lối thoát bằng bàn phím, không bắt phải bấm lại đúng ô cũ.
  useEffect(() => {
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && chon.current) {
        chon.current = null;
        ve();
      }
    };
    window.addEventListener('keydown', phim);
    return () => window.removeEventListener('keydown', phim);
  }, [ve]);

  return {
    id,
    /** Bảng tắt bấm-chọn thì KHÔNG được đổi con trỏ thành 'cell' — con trỏ đó hứa một
     *  việc mà bảng không làm. Trả cờ ra để trang cha gắn đúng lớp. */
    bamChon,
    ref,
    lopBang: soc ? 'tbl--soc' : '',
    boChon: useCallback(() => {
      chon.current = null;
      ve();
    }, [ve]),
  };
}
