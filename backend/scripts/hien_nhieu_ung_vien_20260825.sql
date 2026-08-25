-- ═══════════════════════════════════════════════════════════════════════════
--  hien_nhieu_ung_vien_20260825.sql — ĐƯA 105 DÒNG BỊ TREO LÊN MÀN DUYỆT
--
--  Anh Hưng: "anh thấy ở page Mã kho/Anh Huyến vẫn còn hàng trống chưa có mã,
--  cũng chưa hiển thị hết đủ các mã."
--
--  LỖI: 105 dòng PR vừa TRỐNG MÃ vừa KHÔNG HIỆN trên /cap-ma. Anh Hưng không có
--  cách nào chữa chúng vì chúng không xuất hiện ở đâu để mà bấm.
--
--  Vì sao treo — và lý do treo là ĐÚNG: bộ nối vân tay gặp trường hợp PR ghi mác
--  nhưng sổ kho KHÔNG ghi mác, nhiều mã cùng cỡ cùng vật liệu. Cùng cỡ khác mác
--  là hai vật tư khác nhau về mua sắm, nên máy không dám tự nối. Nó ghi
--  ket_qua='DA-UNG-VIEN' vào da_noi_item_matcode rồi dừng.
--
--  Vì sao thành lỗi: /cap-ma đọc da_cap_ma_de_xuat, KHÔNG đọc da_noi_item_matcode.
--  Treo ở bảng này, màn hình đọc bảng kia ⇒ rơi vào khoảng không.
--
--  Cách chữa: chép sang bảng đề xuất với do_chac mới 'NHIEU-UNG-VIEN', mang theo
--  danh sách ứng viên và nguyên văn lý do treo, để anh Hưng chọn một trong số đó.
--  KHÔNG tự chốt mã nào — đúng lý do máy đã treo ngay từ đầu.
--
--  Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/scripts/hien_nhieu_ung_vien_20260825.sql
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

-- Nới ràng buộc để nhận loại mới. Bốn loại cũ giữ nguyên.
ALTER TABLE da_cap_ma_de_xuat DROP CONSTRAINT IF EXISTS da_cap_ma_do_chac_ok;
ALTER TABLE da_cap_ma_de_xuat ADD CONSTRAINT da_cap_ma_do_chac_ok
  CHECK (do_chac IN ('CHAC','CUM-MO-HO','CHUA-CO-QUY-UOC','THIEU-CUM','NHIEU-UNG-VIEN'));

-- ─── Chép sang bảng đề xuất ───────────────────────────────────────────────
-- HAI ĐỊNH DẠNG ỨNG VIÊN, phải chuẩn hoá cả hai trước khi chép:
--   bộ nạp 090 ghi JSON  : ["BL.ECKT.016", "BL.ECU.015"]      18 dòng
--   bộ nạp 095 ghi thô   : BL.DEVU.017 | BL.DEVU.032          87 dòng
-- Đây cũng là một bẫy đáng ghi: cùng một cột, hai bộ nạp, hai kiểu dữ liệu.
WITH chuan AS (
  SELECT n.*,
         CASE WHEN n.ung_vien LIKE '[%' THEN n.ung_vien::jsonb
              ELSE (SELECT jsonb_agg(btrim(x))
                      FROM unnest(string_to_array(n.ung_vien,'|')) AS x
                     WHERE btrim(x) <> '') END AS uv
    FROM da_noi_item_matcode n
   WHERE n.ket_qua = 'DA-UNG-VIEN' AND n.ung_vien IS NOT NULL AND n.ung_vien <> '')
INSERT INTO da_cap_ma_de_xuat
       (du_an, item, ten_vat_tu, profile, grade, uom, phan_muc, cum,
        ma_de_xuat, ly_do, do_chac, ung_vien, trang_thai, nap_luc)
SELECT c.du_an, c.item, d."itemName", c.profile, c.grade, d.uom, c.phan_muc,
       -- cụm suy từ ứng viên đầu, chỉ dùng để nhóm trên màn hình
       split_part(c.uv->>0,'.',1) || '.' || split_part(c.uv->>0,'.',2) AS cum,
       NULL,                                    -- KHÔNG đề xuất sẵn mã nào
       'máy nối được theo cỡ nhưng KHÔNG tự chốt: ' || COALESCE(c.ghi_chu,'(không ghi lý do)'),
       'NHIEU-UNG-VIEN',
       c.uv,
       'CHO-DUYET', now()
  FROM chuan c
  LEFT JOIN LATERAL (
      SELECT d2."itemName", d2.uom FROM "PrDetail" d2
        JOIN "PurchaseRequisition" q ON q.id = d2."prId"
        JOIN "Project" p ON p.id = q."projectId" AND p.code LIKE '%-' || c.du_an
       WHERE d2."itemCode" = c.item LIMIT 1) d ON true
 WHERE jsonb_array_length(c.uv) > 0
   AND NOT EXISTS (SELECT 1 FROM da_cap_ma_de_xuat x
                    WHERE x.du_an = c.du_an AND x.item = c.item)
ON CONFLICT DO NOTHING;

-- ─── Kiểm trong giao dịch ─────────────────────────────────────────────────
DO $$
DECLARE r RECORD; sot int;
BEGIN
  -- Mọi dòng PR trống mã phải có mặt trên bảng đề xuất, nếu không lại rơi vào
  -- khoảng không đúng như lỗi vừa chữa.
  SELECT count(*) INTO sot
    FROM "PrDetail" d
    JOIN "PurchaseRequisition" q ON q.id = d."prId"
    JOIN "Project" p ON p.id = q."projectId"
   WHERE d."matCode" IS NULL
     AND NOT EXISTS (SELECT 1 FROM da_cap_ma_de_xuat x
                      WHERE x.du_an = substring(p.code from '(\d+)$') AND x.item = d."itemCode");
  IF sot > 0 THEN
    RAISE EXCEPTION 'HUỶ: còn % dòng PR trống mã mà KHÔNG hiện trên /cap-ma', sot;
  END IF;

  FOR r IN SELECT du_an, do_chac, count(*) n FROM da_cap_ma_de_xuat
            WHERE trang_thai='CHO-DUYET' GROUP BY 1,2 ORDER BY 1,2
  LOOP RAISE NOTICE '  % · % : % dòng chờ duyệt', r.du_an, r.do_chac, r.n; END LOOP;
END $$;

COMMIT;
