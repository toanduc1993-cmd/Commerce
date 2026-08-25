/**
 * OMaVatTu — ô hiện MÃ VẬT TƯ, luôn đủ cả hai hệ mã.
 *
 * VÌ SAO CÓ THÀNH PHẦN NÀY
 * Phần mềm có hai hệ mã chạy song song và VĨNH VIỄN không hợp nhất:
 *   · dấu chấm  BL.M042.131  — khoá kế toán, sổ ngoài không đổi theo (lệnh 20/08/2026)
 *   · gạch nối  BL-M042-131  — khoá hiển thị và xuất dữ liệu
 * Đo ngày 25/08/2026 trên 16 nơi bày danh mục vật tư: mã dấu chấm chỉ hiện ở 4 nơi,
 * mã gạch nối chỉ 2 nơi — dù cơ sở dữ liệu có đủ cả hai ở 995/995 dòng. Ai tra mã ở
 * trang này rồi đối chiếu sổ kế toán ở trang kia sẽ thấy hai chuỗi khác nhau.
 *
 * KHÔNG suy mã gạch nối bằng replace('.','-'). Đo trên MatCodeMap 10.357 cặp thì 115
 * cặp ra sai: Ð (ETH, U+00D0) khác Đ (U+0110), dấu * phải thành X, khoảng trắng phải
 * bỏ. Luôn đọc trường matCodeMoi mà máy chủ trả về.
 *
 * Mẫu trình bày lấy từ MasterTrackingTable — nơi duy nhất đang làm đúng: gạch nối đậm
 * ở trên, dấu chấm nhỏ xám ở dưới, rê chuột đọc được cả hai kèm nguồn gán mã.
 */
'use client';

export interface OMaVatTuProps {
  /** Mã dấu chấm — khoá kế toán. */
  matCode?: string | null;
  /** Mã gạch nối — khoá hiển thị. Thiếu thì chỉ hiện mã dấu chấm, KHÔNG tự suy ra. */
  matCodeMoi?: string | null;
  /** 'NOI_MAY_CHUA_DUYET' thì gắn dấu ~ cảnh báo: máy nối theo quy cách, TM chưa duyệt. */
  matCodeSource?: string | null;
  /** 'sm' cho bảng dày, 'md' cho thẻ và khung chi tiết. */
  co?: 'sm' | 'md';
  className?: string;
}

export function OMaVatTu({
  matCode,
  matCodeMoi,
  matCodeSource,
  co = 'sm',
  className = '',
}: OMaVatTuProps) {
  if (!matCode && !matCodeMoi) {
    return (
      <span className={`text-slate-300 ${className}`} title="Chưa nối sang sổ mã anh Huyến">
        —
      </span>
    );
  }

  const chuaDuyet = matCodeSource === 'NOI_MAY_CHUA_DUYET';
  const tren = matCodeMoi ?? matCode;
  // Chỉ hiện dòng dưới khi hai mã THỰC SỰ khác nhau — không lặp lại cùng một chuỗi.
  const duoi = matCodeMoi && matCode && matCodeMoi !== matCode ? matCode : null;

  return (
    <span
      className={`inline-block font-mono leading-tight ${className}`}
      title={
        `Mã hệ thống: ${matCodeMoi ?? '—'}\nMã kế toán: ${matCode ?? '—'}` +
        (chuaDuyet ? '\n⚠ máy nối theo quy cách, phòng TM CHƯA duyệt' : '')
      }
    >
      <span className={`block truncate text-[#1B365D] ${co === 'md' ? 'text-body' : 'text-[11px]'}`}>
        {chuaDuyet && <span className="font-bold text-amber-600">~</span>}
        {tren}
      </span>
      {duoi && (
        /* 9px chứ không phải 7px như bản cũ ở MasterTrackingTable — 7px nhỏ tới mức
           phải ghé sát màn hình mới đọc được mã kế toán. */
        <span className={`block truncate text-slate-400 ${co === 'md' ? 'text-[11px]' : 'text-[9px]'}`}>
          {duoi}
        </span>
      )}
    </span>
  );
}
