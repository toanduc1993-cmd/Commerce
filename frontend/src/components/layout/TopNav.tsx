'use client';

import Link from 'next/link';

/* 26/08/2026 — dọn ba khối nút chết khỏi thanh đầu. Lý do gỡ, không phải ẩn:
   nút trên thanh đầu trông y hệt nút thật (có hiệu ứng rê chuột, có trạng thái
   "Đang xử lý…") nên người dùng bấm và tin là đã làm được việc.

   1. "Upload Dữ Liệu" — onClick={onOpenUpload}, mà nơi gọi duy nhất
      (components/mua-hang/TrangVatTu.tsx) KHÔNG truyền prop này: bấm không ra gì.
      Việc nạp tệp thật đã dời vào dropdown "Hành động" của TrangVatTu.
   2. "Cấp PO Hàng Loạt" — chỉ hiện toast "Tính năng sẽ hoạt động khi backend kết
      nối", trong khi backend ĐÃ có POST /api/v1/pos/generate và việc phát PO thật
      chạy ở /duyet (nút "Tạo PO / HĐ"), xem lại ở /don-hang. Toast nói sai sự thật.
   3. Cả khối "Tiến độ mua hàng" (nút mở menu + 7 mục lọc theo bước) bị rào bằng
      {workflowSteps && …}; nơi gọi duy nhất không truyền workflowSteps/activeStep/
      onStepChange nên khối này CHƯA BAO GIỜ hiện trên bất kỳ trang nào. Việc lọc
      theo bước do dropdown "Tình trạng hàng hóa" của TrangVatTu đảm nhiệm.

   Kéo theo: prop onFileChange (khai báo nhưng không hề dùng), prop isLoading (chỉ
   nút Upload đọc), interface WorkflowStep, bảng STEP_CLS, state dropOpen và biến
   pathname/activeStepObj đều không còn ai dùng — xoá hết để không để lại mã chết. */

interface TopNavProps {
  onSearch?: (q: string) => void;
  searchPlaceholder?: string;
}

export function TopNav({ onSearch, searchPlaceholder = 'Tìm kiếm...' }: TopNavProps) {
  return (
    <header className="fixed top-0 right-0 left-64 h-16 z-40 bg-white border-b border-slate-200/80 flex items-center px-6 shadow-sm gap-4">
      {/* Brand */}
      <div className="text-base font-black text-[#1B365D] tracking-tighter whitespace-nowrap shrink-0">
        IBS HI PROCUREMENT
      </div>

      {/* Search */}
      <div className="relative flex-1 max-w-xs">
        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[14px]">
          search
        </span>
        <input
          className="w-full pl-8 pr-4 py-1.5 bg-slate-50 border border-slate-200 focus:border-[#1B365D]/40 focus:ring-2 focus:ring-[#1B365D]/10 rounded-lg text-xs outline-none transition-all"
          placeholder={searchPlaceholder}
          type="text"
          onChange={(e) => onSearch?.(e.target.value)}
        />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* ── Right: điều hướng nhanh ─────────────────────────── */}
      <div className="flex items-center gap-3 shrink-0">
        {/* 26/08/2026 — ba biểu tượng này trước đây là <button> KHÔNG có onClick: có
            hiệu ứng rê chuột, bấm không ra gì. Nay:
              chuông  → nối vào /alerts (79 cảnh báo đối soát tiền, 28 mức HIGH)
              bánh răng → nối vào /settings
              dấu hỏi → GỠ HẲN. Nó vốn trỏ ý niệm sang /support, mà trang đó KHÔNG
                        tồn tại — mục "Hỗ Trợ" trong menu bấm vào là 404. Không dựng
                        trang thì không để nút. */}
        <div className="flex items-center gap-2 text-slate-400">
          <Link
            href="/alerts"
            title="Trung tâm cảnh báo"
            aria-label="Trung tâm cảnh báo"
            className="hover:text-[#1B365D] transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
          </Link>
          <Link
            href="/settings"
            title="Cài đặt"
            aria-label="Cài đặt"
            className="hover:text-[#1B365D] transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">settings</span>
          </Link>
        </div>

        <div className="w-8 h-8 rounded-full bg-[#1B365D]/10 flex items-center justify-center border-2 border-[#1B365D]/20 shrink-0">
          <span className="material-symbols-outlined text-[#1B365D] text-[16px]">person</span>
        </div>
      </div>
    </header>
  );
}
