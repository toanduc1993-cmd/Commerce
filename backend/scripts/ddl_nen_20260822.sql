-- ═══════════════════════════════════════════════════════════════════════════
-- BƯỚC 2 — CHUẨN BỊ CẤU TRÚC CHO DỮ LIỆU NỀN                  22/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Hai thay đổi, cả hai đều BẮT BUỘC mới nạp nổi 310 dòng sổ mã NCC.
--
-- (1) BỎ ràng buộc duy nhất trên "Vendor".name
--     Sổ mã NCC chính thức có 310 mã nhưng chỉ 308 tên gọi và 307 tên pháp lý
--     khác nhau. Ba pháp nhân KHÁC NHAU cùng tên gọi "Công ty TNHH Thương mại
--     & Dịch vụ" (MINH HẢO 0201799671 · TBV 0201084835 · VÂN NGỌC 0201963346)
--     và hai cặp NCC nước ngoài không MST (GNEESTEEL.002/GNEE.070 ·
--     GLOBALASIA.043/044/GLOBAL.045) cũng trùng tên pháp lý.
--     Sổ cố tình giữ chúng RIÊNG vì mã NCC là mã đã khoá. Vậy tên KHÔNG thể
--     duy nhất — ràng buộc cũ mâu thuẫn với sổ, không phải sổ sai.
--     Chỉ số tra cứu "Vendor_name_idx" (không duy nhất) vẫn còn, không mất tốc độ.
--     Muốn lùi: CREATE UNIQUE INDEX "Vendor_name_key" ON "Vendor"(name);
--
-- (2) THÊM cột cờ "thiếu MST" cho mục 2.2 (97 NCC).
--     Bảng Vendor chưa có chỗ nào ghi việc này. Ba cột bổ sung đi kèm để khi
--     phòng TM lấy được MST thì điền vào, KHÔNG đổi mã (đúng luật của sổ).
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
BEGIN;

DROP INDEX IF EXISTS "Vendor_name_key";

ALTER TABLE "Vendor"
  ADD COLUMN IF NOT EXISTS "thieuMst"       BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "mstBoSung"      TEXT,
  ADD COLUMN IF NOT EXISTS "ngayBoSungMst"  DATE,
  ADD COLUMN IF NOT EXISTS "nguonBoSungMst" TEXT;

CREATE INDEX IF NOT EXISTS "Vendor_thieuMst_idx" ON "Vendor" ("thieuMst");

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_indexes
   WHERE tablename='Vendor' AND indexname='Vendor_name_key';
  IF n <> 0 THEN RAISE EXCEPTION 'DỪNG — chưa bỏ được Vendor_name_key'; END IF;

  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name='Vendor'
     AND column_name IN ('thieuMst','mstBoSung','ngayBoSungMst','nguonBoSungMst');
  IF n <> 4 THEN RAISE EXCEPTION 'DỪNG — thiếu cột cờ MST (mới có %/4)', n; END IF;

  SELECT count(*) INTO n FROM pg_indexes
   WHERE tablename='Vendor' AND indexname='Vendor_code_key';
  IF n <> 1 THEN RAISE EXCEPTION 'DỪNG — mất ràng buộc duy nhất trên mã NCC'; END IF;

  RAISE NOTICE 'ĐẠT — bỏ ràng buộc trùng tên · thêm 4 cột MST · mã NCC vẫn duy nhất';
END $$;

COMMIT;
