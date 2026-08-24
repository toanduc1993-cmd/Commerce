-- ═══════════════════════════════════════════════════════════════════════════
-- ĐỀ XUẤT CẤP MÃ VẬT TƯ CHO ITEM CHƯA CÓ MÃ                   23/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Lệnh anh Hưng: "danh mục vật tư chưa có mã thì em tạo đi."
--
-- Ràng buộc phải giữ:
--  · Mã vật tư là mã ĐÃ KHOÁ. Máy chỉ ĐỀ XUẤT, người duyệt mới thành mã chính thức.
--  · Sổ cấp mã DA trong vault là CHỈ-GHI-THÊM và phần mềm KHÔNG ghi ngược vào vault
--    → mã duyệt xong xuất ra tệp để DA dán vào sổ, không tự ghi.
--  · Luật cấp mã (chép từ đầu sổ DA): <TIỀN TỐ>.<CỤM>.<SỐ>; dùng lại CỤM có sẵn nếu
--    hợp; SỐ = số tiếp theo của dải số-thuần trong cụm; đã có mã khớp spec thì KHÔNG cấp.
--
-- CHỈ đề xuất vào CỤM ĐÃ TỒN TẠI. Máy không đẻ cụm mới, vì cụm là phân loại nghiệp vụ.
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS da_cap_ma_de_xuat (
  du_an       text NOT NULL,
  item        text NOT NULL,
  ten_vat_tu  text NOT NULL,
  profile     text,
  grade       text,
  uom         text,
  phan_muc    text,
  cum         text,                -- <TIỀN TỐ>.<CỤM> máy chọn, NULL nếu chưa suy được
  ma_de_xuat  text,                -- mã đầy đủ máy đề xuất, NULL nếu chưa suy được
  ly_do       text NOT NULL,       -- vì sao chọn cụm đó, hoặc vì sao chưa suy được
  do_chac     text NOT NULL,       -- CHAC | CUM-MO-HO | CHUA-CO-QUY-UOC | THIEU-CUM
  ung_vien    jsonb NOT NULL DEFAULT '[]',   -- các cụm đang cạnh tranh, để người chọn
  trang_thai  text NOT NULL DEFAULT 'CHO-DUYET',  -- CHO-DUYET | DA-DUYET | TU-CHOI
  ma_chot     text,                -- mã người chốt (thường = ma_de_xuat)
  nguoi_duyet text,
  duyet_luc   timestamptz,
  ghi_chu     text,
  nap_luc     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, item),
  CONSTRAINT da_cap_ma_do_chac_ok
    CHECK (do_chac IN ('CHAC','CUM-MO-HO','CHUA-CO-QUY-UOC','THIEU-CUM')),
  CONSTRAINT da_cap_ma_trang_thai_ok
    CHECK (trang_thai IN ('CHO-DUYET','DA-DUYET','TU-CHOI')),
  -- Duyệt thì bắt buộc có mã chốt; chưa duyệt thì bắt buộc chưa có.
  CONSTRAINT da_cap_ma_duyet_phai_co_ma
    CHECK ((trang_thai = 'DA-DUYET') = (ma_chot IS NOT NULL)),
  -- Mã chốt phải đúng khuôn <TIỀN TỐ>.<CỤM>.<SỐ> — chặn gõ bậy.
  CONSTRAINT da_cap_ma_dung_khuon
    CHECK (ma_chot IS NULL OR ma_chot ~ '^[A-Z]{2,4}\.[A-Z0-9]{2,6}\.[0-9]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS da_cap_ma_chot_duy_nhat
  ON da_cap_ma_de_xuat (ma_chot) WHERE ma_chot IS NOT NULL;
CREATE INDEX IF NOT EXISTS da_cap_ma_trang_thai_idx
  ON da_cap_ma_de_xuat (du_an, trang_thai, do_chac);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE tablename='da_cap_ma_de_xuat') THEN
    RAISE EXCEPTION 'DỪNG — chưa dựng được bảng';
  END IF;
  RAISE NOTICE 'ĐẠT — bảng da_cap_ma_de_xuat sẵn sàng';
END $$;

COMMIT;
