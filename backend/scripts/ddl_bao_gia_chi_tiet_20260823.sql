-- ═══════════════════════════════════════════════════════════════════════════
-- BẢNG GIÁ CHÀO CHI TIẾT — item × nhà cung cấp × đợt          23/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Bảng `da_bao_gia` (908 dòng) GIỮ NGUYÊN theo lệnh anh Hưng 23/08 — nó trả lời
-- "item nào nằm trong đợt nào". Bảng này trả lời câu khác: "ai chào bao nhiêu".
--
-- Mỗi dòng truy được về ĐÚNG MỘT Ô trong workbook nhờ khoá
-- (du_an, nguon_tep, dot, so_dong_sheet, cot_don_gia) — soát lại được bằng mắt.
--
-- vendor_codes là MẢNG vì cột chào chung của 2-3 NCC là có thật trong tracker;
-- ép về một mã sẽ mất thông tin. Lấy từ bảng da_anh_xa_ncc anh Hưng đã duyệt.
--
-- KHÔNG quy đổi tiền tệ. Giá lẫn VND và USD, lại khác cơ sở tính (theo kg, theo
-- chiếc, giá CIF) và khác tình trạng VAT — quy đổi cần tỷ giá và một quyết định
-- nghiệp vụ, không phải việc của bộ nạp. Giữ nguyên số gốc + đơn vị đọc từ
-- tiêu đề cột, để tầng trên quyết.
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS da_bao_gia_chi_tiet (
  du_an          text NOT NULL,
  nguon_tep      text NOT NULL,
  dot            text NOT NULL,              -- tên sheet = một đợt chào giá
  so_dong_sheet  integer NOT NULL,
  cot_don_gia    text NOT NULL,              -- M, P, S… truy vết tận ô
  item           text NOT NULL,
  ten_ncc_sheet  text NOT NULL,              -- nguyên văn trong sheet
  vendor_codes   jsonb NOT NULL DEFAULT '[]',
  ncc_khop       text NOT NULL,              -- KHOP | NGOAI-SO | CHUA-DUYET
  pham_vi        text,                       -- V = có chào · X = không chào
  don_gia        double precision NOT NULL,
  thanh_tien     double precision,
  tien_te        text,                       -- VND | USD | (không rõ)
  co_so          text,                       -- KG | M2 | PSC | CIF | (không rõ)
  truoc_vat      boolean,                    -- NULL = tiêu đề không nói
  tieu_de_cot    text NOT NULL,              -- nguyên văn, để cãi nhau còn có bằng chứng
  xep_hang       integer,                    -- phòng TM tự chấm trong tracker
  nap_luc        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, nguon_tep, dot, so_dong_sheet, cot_don_gia),
  CONSTRAINT da_bgct_khop_hop_le CHECK (ncc_khop IN ('KHOP','NGOAI-SO','CHUA-DUYET')),
  CONSTRAINT da_bgct_khop_phai_co_ma
    CHECK ((ncc_khop = 'KHOP') = (jsonb_array_length(vendor_codes) > 0)),
  CONSTRAINT da_bgct_gia_duong CHECK (don_gia > 0)
);

CREATE INDEX IF NOT EXISTS da_bgct_item_idx  ON da_bao_gia_chi_tiet (du_an, item);
CREATE INDEX IF NOT EXISTS da_bgct_dot_idx   ON da_bao_gia_chi_tiet (du_an, dot);
CREATE INDEX IF NOT EXISTS da_bgct_khop_idx  ON da_bao_gia_chi_tiet (du_an, ncc_khop);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE tablename='da_bao_gia_chi_tiet') THEN
    RAISE EXCEPTION 'DỪNG — chưa dựng được bảng';
  END IF;
  IF (SELECT count(*) FROM da_bao_gia) <> 908 THEN
    RAISE EXCEPTION 'DỪNG — da_bao_gia không còn 908 dòng, phải giữ nguyên';
  END IF;
  RAISE NOTICE 'ĐẠT — bảng da_bao_gia_chi_tiet sẵn sàng · da_bao_gia vẫn nguyên 908 dòng';
END $$;

COMMIT;
