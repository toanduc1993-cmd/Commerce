-- ═══════════════════════════════════════════════════════════════════════════
--  gop_ma_trung_20260824.sql — GỘP MÃ TRÙNG DO ĐỢT CẤP MÃ 24/08 SINH RA
--
--  Anh Hưng: "gộp 80 mã trùng đi".
--
--  Kế hoạch nằm ở bảng _ke_hoach_gop (dựng trước bằng truy vấn, đã soi tay).
--  Con số cuối là 73 chứ không phải 80: 7 mã được THA vì hoá ra là hàng khác
--  thật — vân tay không mang chiều TIÊU CHUẨN REN, mà ISO4014 (ren một phần)
--  và DIN933 / ISO4017 (ren suốt) là hai sản phẩm khác nhau. Đã thêm họ ren
--  vào khoá gộp nên chúng đứng riêng.
--
--  HAI NGUYÊN TẮC CỨNG
--    1. Chỉ bỏ mã do CHÍNH đợt này cấp (source = CAP_MA_DA_20260823).
--       Không bao giờ khai tử mã cũ để giữ mã mới — sổ mã là sổ đã khoá.
--    2. Không xoá trắng: chụp sang bảng _backup_ trước, y như các đợt trước.
--
--  Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/scripts/gop_ma_trung_20260824.sql
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
BEGIN;

-- ─── Chốt trước khi động ──────────────────────────────────────────────────
DO $$
DECLARE n_cu int; n_lech int; n_vong int;
BEGIN
  -- Không được bỏ mã cũ.
  SELECT count(*) INTO n_cu FROM _ke_hoach_gop g JOIN "MatCode" m ON m."matCode" = g.ma_bo
   WHERE m.source <> 'CAP_MA_DA_20260823';
  IF n_cu > 0 THEN RAISE EXCEPTION 'HUỶ: kế hoạch định bỏ % mã CŨ', n_cu; END IF;

  -- Không được gộp hai họ ren khác nhau.
  SELECT count(*) INTO n_lech FROM _ke_hoach_gop g
    JOIN "MatCode" a ON a."matCode" = g.ma_giu
    JOIN "MatCode" b ON b."matCode" = g.ma_bo
   WHERE _ho_ren(a.name) IS DISTINCT FROM _ho_ren(b.name);
  IF n_lech > 0 THEN RAISE EXCEPTION 'HUỶ: % cặp lệch họ ren', n_lech; END IF;

  -- Mã giữ lại không được đồng thời nằm trong danh sách bỏ (gộp vòng).
  SELECT count(*) INTO n_vong FROM _ke_hoach_gop
   WHERE ma_giu IN (SELECT ma_bo FROM _ke_hoach_gop);
  IF n_vong > 0 THEN RAISE EXCEPTION 'HUỶ: % mã vừa giữ vừa bỏ (gộp vòng)', n_vong; END IF;
END $$;

-- ─── 0. Gỡ ràng buộc mã hoá một giả định đã biết là SAI ───────────────────
-- da_cap_ma_chot_duy_nhat bắt "một mã chỉ là mã chốt của ĐÚNG MỘT dòng". Giả
-- định đó đúng khi mỗi item được cấp một mã mới tinh, nhưng gộp mã nghĩa là
-- HAI DÒNG PR CÙNG MỘT MÓN phải dùng chung một mã — đó là điều mong muốn, không
-- phải lỗi. Giữ nó thì không gộp được.
--
-- Nguy hiểm thật mà nó định chặn — hai vật tư KHÁC NHAU giành một mã — vẫn được
-- chặn, ở đúng chỗ nên chặn: chốt 2 của duyet_cap_ma_20260824.sql kiểm trước khi
-- duyệt. Ràng buộc ở tầng bảng không phân biệt được "cùng món" hay "khác món".
DROP INDEX IF EXISTS da_cap_ma_chot_duy_nhat;
COMMENT ON COLUMN da_cap_ma_de_xuat.ma_chot IS
  'Mã đã chốt. CÓ THỂ trùng giữa nhiều dòng — hai item cùng một vật tư thì dùng '
  'chung mã (gộp 24/08/2026). Chặn hai vật tư KHÁC nhau giành một mã ở bước duyệt.';

-- ─── 1. Chụp lại trước khi bỏ ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS _backup_matcode_gop_20260824 AS
SELECT m.*, g.ma_giu, now() AS gop_luc FROM "MatCode" m
  JOIN _ke_hoach_gop g ON g.ma_bo = m."matCode" WITH NO DATA;
INSERT INTO _backup_matcode_gop_20260824
SELECT m.*, g.ma_giu, now() FROM "MatCode" m JOIN _ke_hoach_gop g ON g.ma_bo = m."matCode";

CREATE TABLE IF NOT EXISTS _backup_matcodemap_gop_20260824 AS
SELECT mm.*, now() AS gop_luc FROM "MatCodeMap" mm
  JOIN _ke_hoach_gop g ON g.ma_bo = mm."maCu" WITH NO DATA;
INSERT INTO _backup_matcodemap_gop_20260824
SELECT mm.*, now() FROM "MatCodeMap" mm JOIN _ke_hoach_gop g ON g.ma_bo = mm."maCu";

-- ─── 2. Trỏ mọi tham chiếu sang mã giữ lại ────────────────────────────────
UPDATE "PrDetail" d SET "matCode" = g.ma_giu,
       "matCodeMoi" = replace(g.ma_giu, '.', '-')
  FROM _ke_hoach_gop g WHERE d."matCode" = g.ma_bo;

UPDATE da_noi_item_matcode n SET mat_code = g.ma_giu,
       ghi_chu = coalesce(n.ghi_chu, '') || ' · gộp từ ' || g.ma_bo || ' (24/08)'
  FROM _ke_hoach_gop g WHERE n.mat_code = g.ma_bo;

UPDATE da_cap_ma_de_xuat d SET ma_chot = g.ma_giu,
       ly_do = d.ly_do || ' · mã ' || g.ma_bo || ' gộp về ' || g.ma_giu || ' (24/08)'
  FROM _ke_hoach_gop g WHERE d.ma_chot = g.ma_bo;

UPDATE "AccountingInbound" a SET "matCode" = g.ma_giu,
       "matCodeMoi" = replace(g.ma_giu, '.', '-')
  FROM _ke_hoach_gop g WHERE a."matCode" = g.ma_bo;

UPDATE "Inventory" i SET "itemCode" = g.ma_giu
  FROM _ke_hoach_gop g WHERE i."itemCode" = g.ma_bo;

UPDATE da_phieu_nhap_ke_toan p SET mat_code = g.ma_giu
  FROM _ke_hoach_gop g WHERE p.mat_code = g.ma_bo;

-- ─── 3. Bỏ mã khỏi sổ ─────────────────────────────────────────────────────
DELETE FROM ma_thong_nhat_nguon n USING _ke_hoach_gop g WHERE n.ma = g.ma_bo;
DELETE FROM "MatCodeMap"  mm USING _ke_hoach_gop g WHERE mm."maCu"    = g.ma_bo;
DELETE FROM "MatCode"     m  USING _ke_hoach_gop g WHERE m."matCode"  = g.ma_bo;

-- ─── 4. Kiểm trong giao dịch ──────────────────────────────────────────────
DO $$
DECLARE n_con int; n_mo_coi int; n_chup int;
BEGIN
  SELECT count(*) INTO n_con FROM "MatCode" m JOIN _ke_hoach_gop g ON g.ma_bo = m."matCode";
  IF n_con > 0 THEN RAISE EXCEPTION 'HUỶ: còn % mã lẽ ra đã bỏ', n_con; END IF;

  -- Không dòng nào được trỏ vào mã đã bỏ.
  SELECT (SELECT count(*) FROM "PrDetail" d JOIN _ke_hoach_gop g ON g.ma_bo = d."matCode")
       + (SELECT count(*) FROM da_noi_item_matcode n JOIN _ke_hoach_gop g ON g.ma_bo = n.mat_code)
       + (SELECT count(*) FROM da_cap_ma_de_xuat c JOIN _ke_hoach_gop g ON g.ma_bo = c.ma_chot)
       + (SELECT count(*) FROM "Inventory" i JOIN _ke_hoach_gop g ON g.ma_bo = i."itemCode")
    INTO n_mo_coi;
  IF n_mo_coi > 0 THEN RAISE EXCEPTION 'HUỶ: còn % dòng trỏ vào mã đã bỏ', n_mo_coi; END IF;

  -- Mọi mã giữ lại phải còn sống.
  IF EXISTS (SELECT 1 FROM _ke_hoach_gop g
              WHERE NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = g.ma_giu)) THEN
    RAISE EXCEPTION 'HUỶ: có mã giữ lại không còn trong sổ';
  END IF;

  SELECT count(*) INTO n_chup FROM _backup_matcode_gop_20260824;
  RAISE NOTICE 'Đã gộp. Chụp lại % mã vào _backup_matcode_gop_20260824.', n_chup;
END $$;

COMMIT;
