-- ═══════════════════════════════════════════════════════════════════════════
-- CHỌN NHÀ CUNG CẤP CĂN CỨ VÀO BÁO GIÁ                        23/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Lệnh anh Hưng: "làm theo danh sách các báo giá đã up … sau đó chuyển sang
-- chọn NCC căn cứ vào báo giá".
--
-- Khoá ngoại trỏ vào ĐÚNG DÒNG báo giá được chọn, không chỉ lưu mã NCC. Nhờ vậy:
--   · không chọn được một báo giá không tồn tại
--   · truy được về đúng ô trong workbook đã căn cứ để chọn
--   · nạp lại báo giá mà dòng đó biến mất thì lộ ra ngay, không âm thầm treo
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS da_chon_ncc (
  du_an         text NOT NULL,
  item          text NOT NULL,
  -- Khoá của dòng báo giá được chọn trong da_bao_gia_chi_tiet
  nguon_tep     text NOT NULL,
  dot           text NOT NULL,
  so_dong_sheet integer NOT NULL,
  cot_don_gia   text NOT NULL,
  nguoi_chon    text NOT NULL,
  chon_luc      timestamptz NOT NULL DEFAULT now(),
  ghi_chu       text,
  PRIMARY KEY (du_an, item),
  CONSTRAINT da_chon_ncc_phai_co_bao_gia
    FOREIGN KEY (du_an, nguon_tep, dot, so_dong_sheet, cot_don_gia)
    REFERENCES da_bao_gia_chi_tiet (du_an, nguon_tep, dot, so_dong_sheet, cot_don_gia)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS da_chon_ncc_dot_idx ON da_chon_ncc (du_an, dot);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE tablename='da_chon_ncc') THEN
    RAISE EXCEPTION 'DỪNG — chưa dựng được bảng';
  END IF;
  RAISE NOTICE 'ĐẠT — bảng da_chon_ncc sẵn sàng, khoá ngoại về đúng dòng báo giá';
END $$;

COMMIT;
