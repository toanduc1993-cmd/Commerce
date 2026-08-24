-- ═══════════════════════════════════════════════════════════════════════════
-- NỐI MÃ VỪA CẤP VÀO DỮ LIỆU DỰ ÁN                            24/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Anh Hưng duyệt 213 mã ở màn hình /cap-ma. Mã đã vào danh mục + từ điển, nhưng
-- bảng nối và dòng PR vẫn chưa biết — script này nối nốt.
--
-- Vì sao phải nới ràng buộc: `da_noi_item_matcode` đang buộc
--   (ket_qua = 'NOI-DUY-NHAT') = (mat_code IS NOT NULL)
-- tức chỉ dòng MÁY NỐI TRÙNG mới được mang mã. 213 dòng này là MÃ CẤP MỚI —
-- gán 'NOI-DUY-NHAT' cho chúng là khai man nguồn gốc. Thêm trạng thái 'CAP-MOI',
-- cũng tính là liên kết chính thức nhưng giữ đúng lai lịch.
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

-- ── Chốt trước: đúng 213 mã đã duyệt và đã nằm trong danh mục ──────────────
DO $$
DECLARE n_duyet int; n_trong_dm int;
BEGIN
  SELECT count(*) INTO n_duyet FROM da_cap_ma_de_xuat
   WHERE du_an='095' AND trang_thai='DA-DUYET' AND ma_chot IS NOT NULL;
  SELECT count(*) INTO n_trong_dm FROM da_cap_ma_de_xuat d
    JOIN "MatCode" m ON m."matCode" = d.ma_chot
   WHERE d.du_an='095' AND d.trang_thai='DA-DUYET';
  IF n_duyet <> n_trong_dm THEN
    RAISE EXCEPTION 'DỪNG — % mã duyệt nhưng chỉ % có trong danh mục', n_duyet, n_trong_dm;
  END IF;
  RAISE NOTICE 'CHỐT 1 ĐẠT — % mã đã duyệt, tất cả đều có trong danh mục', n_duyet;
END $$;

-- ── Nới trạng thái: thêm CAP-MOI ───────────────────────────────────────────
ALTER TABLE da_noi_item_matcode DROP COLUMN chinh_thuc;
ALTER TABLE da_noi_item_matcode DROP CONSTRAINT da_noi_ket_qua_hop_le;
ALTER TABLE da_noi_item_matcode DROP CONSTRAINT da_noi_chinh_thuc_phai_co_ma;

ALTER TABLE da_noi_item_matcode
  ADD CONSTRAINT da_noi_ket_qua_hop_le
  CHECK (ket_qua IN ('NOI-DUY-NHAT','DA-UNG-VIEN','CHUA-CO-MA','CAP-MOI'));

ALTER TABLE da_noi_item_matcode
  ADD COLUMN chinh_thuc boolean
  GENERATED ALWAYS AS (ket_qua IN ('NOI-DUY-NHAT','CAP-MOI')) STORED;

ALTER TABLE da_noi_item_matcode
  ADD CONSTRAINT da_noi_chinh_thuc_phai_co_ma
  CHECK ((ket_qua IN ('NOI-DUY-NHAT','CAP-MOI')) = (mat_code IS NOT NULL));

-- ── Nối mã vào bảng nối ────────────────────────────────────────────────────
UPDATE da_noi_item_matcode n
   SET mat_code   = d.ma_chot,
       ket_qua    = 'CAP-MOI',
       trang_thai = 'DA-CAP-MA',
       ghi_chu    = COALESCE(n.ghi_chu || ' · ', '') ||
                    'mã cấp mới 24/08/2026, duyệt bởi ' || d.nguoi_duyet
  FROM da_cap_ma_de_xuat d
 WHERE d.du_an = n.du_an AND d.item = n.item
   AND d.trang_thai = 'DA-DUYET' AND d.ma_chot IS NOT NULL
   AND n.ket_qua = 'CHUA-CO-MA';

-- ── Đổ mã xuống dòng nhu cầu PR ────────────────────────────────────────────
-- matCodeMoi để trigger PrDetail_dien_ma_moi tự điền từ từ điển.
UPDATE "PrDetail" p
   SET "matCode" = d.ma_chot, "matCodeSource" = 'CAP-MA-DA-20260824', "updatedAt" = now()
  FROM da_cap_ma_de_xuat d
 WHERE p."itemCode" = d.item AND d.du_an = '095'
   AND d.trang_thai = 'DA-DUYET' AND d.ma_chot IS NOT NULL
   AND p."matCode" IS NULL;

-- ── Chốt sau ───────────────────────────────────────────────────────────────
DO $$
DECLARE n_capmoi int; n_pr int; n_thieu int; n_chua int;
BEGIN
  SELECT count(*) INTO n_capmoi FROM da_noi_item_matcode
   WHERE du_an='095' AND ket_qua='CAP-MOI';
  SELECT count(*) INTO n_pr FROM da_cap_ma_de_xuat d JOIN "PrDetail" p ON p."itemCode"=d.item
   WHERE d.du_an='095' AND d.trang_thai='DA-DUYET' AND p."matCode" = d.ma_chot;
  SELECT count(*) INTO n_thieu FROM da_cap_ma_de_xuat d JOIN "PrDetail" p ON p."itemCode"=d.item
   WHERE d.du_an='095' AND d.trang_thai='DA-DUYET' AND p."matCodeMoi" IS NULL;
  SELECT count(*) INTO n_chua FROM da_noi_item_matcode
   WHERE du_an='095' AND ket_qua='CHUA-CO-MA';

  IF n_capmoi <> 213 THEN RAISE EXCEPTION 'DỪNG — nối được % dòng, mong đợi 213', n_capmoi; END IF;
  IF n_pr    <> 213 THEN RAISE EXCEPTION 'DỪNG — PrDetail mới nhận % mã, mong đợi 213', n_pr; END IF;
  IF n_chua  <> 151 THEN RAISE EXCEPTION 'DỪNG — còn % dòng CHUA-CO-MA, mong đợi 151', n_chua; END IF;
  IF n_thieu <> 0   THEN RAISE EXCEPTION 'DỪNG — % dòng PR thiếu mã gạch nối', n_thieu; END IF;

  RAISE NOTICE 'ĐẠT — 213 dòng nối CAP-MOI · 213 dòng PR nhận mã · còn 151 chờ anh Hưng · 0 dòng thiếu mã gạch nối';
END $$;

COMMIT;
