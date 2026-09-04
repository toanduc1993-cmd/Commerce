-- ═══════════════════════════════════════════════════════════════════════════
-- BẢNG ÁNH XẠ TÊN NCC TRONG TRACKER → MÃ NCC ĐÃ KHOÁ        23/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Tên NCC trong tracker của anh Đức là chữ người gõ tay: "hOÀNG HÀ", "HÙNG
-- NGUYÊN" và "Hùng Nguyên" là cùng một nhà cung cấp; lại có cột chào CHUNG của
-- 2-3 NCC ("NGỌC HIẾU/APEC"). Sổ mã NCC thì đã khoá, không được tạo mã mới.
-- Bảng này là chỗ người chốt: máy chỉ ĐỀ XUẤT ứng viên, anh Hưng bấm duyệt.
--
-- vendor_codes là MẢNG: cột chào chung của 2-3 NCC giữ được đủ, không phải ép
-- về một mã rồi mất thông tin.
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS da_anh_xa_ncc (
  du_an           text NOT NULL,
  ten_trong_sheet text NOT NULL,
  loai            text NOT NULL,                       -- DON | GHEP
  so_dot          integer NOT NULL DEFAULT 0,
  so_dong_gia     integer NOT NULL DEFAULT 0,
  ung_vien        jsonb   NOT NULL DEFAULT '[]',       -- máy đề xuất, chỉ tham khảo
  vendor_codes    jsonb   NOT NULL DEFAULT '[]',       -- người chốt
  trang_thai      text    NOT NULL DEFAULT 'CHO-DUYET',
  nguoi_duyet     text,
  duyet_luc       timestamptz,
  ghi_chu         text,
  nap_luc         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, ten_trong_sheet),
  CONSTRAINT da_anh_xa_loai_hop_le   CHECK (loai IN ('DON','GHEP')),
  CONSTRAINT da_anh_xa_trang_thai_ok CHECK (trang_thai IN ('CHO-DUYET','DA-DUYET','NGOAI-SO')),
  -- Đã duyệt thì bắt buộc có ít nhất một mã; chưa duyệt thì bắt buộc chưa có mã nào.
  CONSTRAINT da_anh_xa_duyet_phai_co_ma
    CHECK ((trang_thai = 'DA-DUYET') = (jsonb_array_length(vendor_codes) > 0))
);

CREATE INDEX IF NOT EXISTS da_anh_xa_ncc_trang_thai_idx ON da_anh_xa_ncc (du_an, trang_thai);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE tablename='da_anh_xa_ncc') THEN
    RAISE EXCEPTION 'DỪNG — chưa dựng được bảng';
  END IF;
  RAISE NOTICE 'ĐẠT — bảng da_anh_xa_ncc sẵn sàng';
END $$;

COMMIT;
