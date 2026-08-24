-- ═══════════════════════════════════════════════════════════════════════════
--  duyet_cap_ma_20260824.sql — DUYỆT HÀNG LOẠT NHÓM "TIN CAO"
--
--  Anh Hưng: "Mã vật tư có kho chung rồi, em cấp mã cho 090 đi.
--             Cấp luôn mã cho phần còn lại của 095."
--
--  Chỉ duyệt dòng CHO-DUYET có do_chac='CHAC' và đã có mã đề xuất — nhóm này đo
--  thực tế đúng 90%, luật kích thước đúng 100%. Hai nhóm còn lại (CUM-MO-HO,
--  CHUA-CO-QUY-UOC) KHÔNG đụng: chúng cần người chọn cụm, máy không tự quyết.
--
--  THỨ TỰ GHI QUAN TRỌNG: MatCodeMap TRƯỚC, MatCode SAU.
--  Trigger MatCode_dien_ma_moi đọc từ điển để điền cột mã gạch nối; ghi ngược
--  thứ tự thì mã mới không có bản gạch nối, đúng lỗi đã gặp hôm 23/08.
--
--  TÊN MÃ = tên + quy cách + mác. Ghi mỗi tên trơn ("Bu lông") là đẻ ra
--  đúng bệnh của 7.159 mã cũ: không có quy cách thì không tính được vân tay,
--  mã mới không lên được bảng nối 5 nguồn.
--
--  Gọi với :duan  →  psql -v duan=095 -f backend/scripts/duyet_cap_ma_20260824.sql
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
BEGIN;

-- Biến của psql không lọt vào thân khối DO $$ (thân là chuỗi gửi cho máy chủ),
-- nên chuyển mã dự án qua bảng tạm để cả hai nơi cùng đọc được.
CREATE TEMP TABLE _da(ma text) ON COMMIT DROP;
INSERT INTO _da VALUES (:'duan');

-- ─── Chốt 1: mã gạch nối không được cấp chồng lên chủ khác ────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM da_cap_ma_de_xuat d
    JOIN "MatCodeMap" m ON m."maMoi" = replace(d.ma_de_xuat, '.', '-')
                       AND m."maCu" <> d.ma_de_xuat
   WHERE d.du_an = (SELECT ma FROM _da) AND d.trang_thai = 'CHO-DUYET'
     AND d.do_chac = 'CHAC' AND d.ma_de_xuat IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'HUỶ: % mã gạch nối đã thuộc về mã khác', n;
  END IF;
END $$;

-- ─── Chốt 2: không hai item cùng xin một mã ───────────────────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (
    SELECT ma_de_xuat FROM da_cap_ma_de_xuat
     WHERE du_an = (SELECT ma FROM _da) AND trang_thai = 'CHO-DUYET'
       AND do_chac = 'CHAC' AND ma_de_xuat IS NOT NULL
     GROUP BY 1 HAVING count(*) > 1) t;
  IF n > 0 THEN
    RAISE EXCEPTION 'HUỶ: % mã bị hai item cùng xin', n;
  END IF;
END $$;

-- ─── 1. Từ điển mã (trước) ────────────────────────────────────────────────
INSERT INTO "MatCodeMap" ("maCu","maMoi",prefix,doan,"soDoan","maMoiGop",ten,nguon)
SELECT d.ma_de_xuat,
       replace(d.ma_de_xuat,'.','-'),
       split_part(d.ma_de_xuat,'.',1),
       to_jsonb(string_to_array(d.ma_de_xuat,'.')),
       array_length(string_to_array(d.ma_de_xuat,'.'),1),
       replace(d.ma_de_xuat,'.',''),
       btrim(regexp_replace(concat_ws(' ', d.ten_vat_tu, d.profile, d.grade), '\s+', ' ', 'g')),
       'CAP_MA_DA_20260823'
  FROM da_cap_ma_de_xuat d
 WHERE d.du_an = :'duan' AND d.trang_thai = 'CHO-DUYET'
   AND d.do_chac = 'CHAC' AND d.ma_de_xuat IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = d.ma_de_xuat)
ON CONFLICT ("maCu") DO NOTHING;

-- ─── 2. Danh mục mã (sau) ─────────────────────────────────────────────────
INSERT INTO "MatCode" ("matCode",prefix,name,"mappingStatus",source,"updatedAt")
SELECT d.ma_de_xuat, split_part(d.ma_de_xuat,'.',1), btrim(regexp_replace(concat_ws(' ', d.ten_vat_tu, d.profile, d.grade), '\s+', ' ', 'g')),
       'DE-XUAT', 'CAP_MA_DA_20260823', now()
  FROM da_cap_ma_de_xuat d
 WHERE d.du_an = :'duan' AND d.trang_thai = 'CHO-DUYET'
   AND d.do_chac = 'CHAC' AND d.ma_de_xuat IS NOT NULL
ON CONFLICT ("matCode") DO NOTHING;

-- ─── 3. Đóng dấu đã duyệt ─────────────────────────────────────────────────
UPDATE da_cap_ma_de_xuat d
   SET ma_chot = d.ma_de_xuat, trang_thai = 'DA-DUYET',
       nguoi_duyet = 'hungth', duyet_luc = now()
 WHERE d.du_an = :'duan' AND d.trang_thai = 'CHO-DUYET'
   AND d.do_chac = 'CHAC' AND d.ma_de_xuat IS NOT NULL
   AND EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = d.ma_de_xuat);

-- ─── 4. Nối ngược vào bảng item↔matcode ───────────────────────────────────
UPDATE da_noi_item_matcode n
   SET ket_qua = 'CAP-MOI', mat_code = d.ma_chot, trang_thai = 'DA-CAP-MA'
  FROM da_cap_ma_de_xuat d
 WHERE d.du_an = :'duan' AND n.du_an = :'duan' AND n.item = d.item
   AND d.trang_thai = 'DA-DUYET' AND d.ma_chot IS NOT NULL;

-- ─── 5. Kiểm trong giao dịch ──────────────────────────────────────────────
DO $$
DECLARE n_duyet int; n_thieu_map int; n_con int;
BEGIN
  SELECT count(*) INTO n_duyet FROM da_cap_ma_de_xuat
   WHERE du_an = (SELECT ma FROM _da) AND trang_thai = 'DA-DUYET';

  -- Mọi mã vừa cấp phải có bản gạch nối trong từ điển.
  SELECT count(*) INTO n_thieu_map
    FROM da_cap_ma_de_xuat d
   WHERE d.du_an = (SELECT ma FROM _da) AND d.trang_thai = 'DA-DUYET' AND d.ma_chot IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "MatCodeMap" m WHERE m."maCu" = d.ma_chot);
  IF n_thieu_map > 0 THEN
    RAISE EXCEPTION 'HUỶ: % mã thiếu bản gạch nối trong từ điển', n_thieu_map;
  END IF;

  SELECT count(*) INTO n_con FROM da_cap_ma_de_xuat
   WHERE du_an = (SELECT ma FROM _da) AND trang_thai = 'CHO-DUYET';
  RAISE NOTICE 'Dự án %: đã duyệt % · còn % dòng chờ người quyết',
               (SELECT ma FROM _da), n_duyet, n_con;
END $$;

COMMIT;
