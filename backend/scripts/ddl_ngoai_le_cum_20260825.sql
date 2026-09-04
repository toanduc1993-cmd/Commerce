-- ═══════════════════════════════════════════════════════════════════════════
--  ddl_ngoai_le_cum_20260825.sql — SỔ NGOẠI LỆ GÁN CỤM VẬT TƯ
--
--  Anh Hưng: "những mục chưa phân theo luật được thì tạo 1 ngoại lệ áp dụng cho
--  chúng. sau khi tạo các ngoại lệ xong thì lưu lại, nếu có thể bổ sung thành
--  luật thì làm luôn."
--
--  RANH GIỚI GIỮA LUẬT VÀ NGOẠI LỆ — quan trọng, đừng lẫn:
--    LUẬT    suy được từ CON SỐ trong quy cách, đúng cho mọi cỡ chưa gặp.
--            "L100x100x8" → VLC.L100 · "SHS120x60" → VLC.HO120 · "M20" → BL.RE20
--            Luật thì viết vào de_xuat_cap_ma, KHÔNG viết vào bảng này.
--    NGOẠI LỆ  chỉ nhận ra được bằng TỪ KHOÁ, không có con số nào để suy.
--            "cóc cáp" → VTS.COCC · "tăng đơ" → COC.TANGD
--
--  Đợt 25/08 đã chuyển được 5 nhóm từ ngoại lệ THÀNH LUẬT (thép L, thép hộp,
--  thanh ren, và nới hai luật tấm/ống). Chỉ những gì thật sự không có số mới
--  nằm lại đây.
--
--  Bảng này là SỔ SỐNG: gặp vật tư lạ thì thêm dòng, không sửa mã nguồn.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TABLE IF NOT EXISTS ngoai_le_cum_vat_tu (
  mau        text        NOT NULL,   -- từ khoá, chữ THƯỜNG, KHÔNG dấu
  khop_o     text        NOT NULL,   -- tìm trong TEN | QUY_CACH | CA_HAI
  cum        text        NOT NULL,   -- cụm đích, phải có thật trong MatCode
  do_chac    text        NOT NULL DEFAULT 'CHAC',
  ly_do      text        NOT NULL,
  nguoi_dat  text        NOT NULL,
  tao_luc    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mau, khop_o),
  CONSTRAINT nl_khop_o_ok  CHECK (khop_o IN ('TEN', 'QUY_CACH', 'CA_HAI')),
  CONSTRAINT nl_do_chac_ok CHECK (do_chac IN ('CHAC', 'CUM-MO-HO')),
  CONSTRAINT nl_mau_thuong CHECK (mau = lower(mau)),
  CONSTRAINT nl_cum_khuon  CHECK (cum ~ '^[A-Z]{2,4}\.[A-Z0-9]{2,6}$')
);

COMMENT ON TABLE ngoai_le_cum_vat_tu IS
  'Ngoại lệ gán cụm cho vật tư KHÔNG suy được bằng luật kích thước. '
  'Suy được bằng số thì viết thành LUẬT trong de_xuat_cap_ma, đừng nhét vào đây.';
COMMENT ON COLUMN ngoai_le_cum_vat_tu.do_chac IS
  'CHAC = từ khoá đủ đặc trưng, máy gán thẳng. CUM-MO-HO = gán nhưng người liếc lại.';

-- Dài trước ngắn sau: "thanh ren inox" phải thắng "thanh ren".
CREATE INDEX IF NOT EXISTS ngoai_le_cum_dai_idx
  ON ngoai_le_cum_vat_tu (length(mau) DESC);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.tables
   WHERE table_name = 'ngoai_le_cum_vat_tu';
  IF n <> 1 THEN RAISE EXCEPTION 'DỪNG — chưa dựng được bảng ngoại lệ'; END IF;
  RAISE NOTICE 'Đã dựng sổ ngoại lệ. Nạp dòng bằng nap_ngoai_le_cum_20260825.sql';
END $$;

COMMIT;
