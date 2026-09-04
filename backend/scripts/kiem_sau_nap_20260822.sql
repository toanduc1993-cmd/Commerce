-- ═══════════════════════════════════════════════════════════════════════════
-- BƯỚC 4 — KIỂM TRA SAU NẠP                                    22/08/2026
-- Chỉ ĐỌC. Không sửa gì. Lệch thì báo, không tự cân đối lại.
-- ═══════════════════════════════════════════════════════════════════════════
\pset border 2
\pset format aligned

\echo ''
\echo '━━━ 4.1 · SỐ DÒNG TỪNG BẢNG ━━━'
SELECT bang, nguon, so_dong, dich,
       CASE WHEN so_dong = dich THEN 'ĐẠT' ELSE 'LỆCH ' || (so_dong - dich) END AS ket_qua
FROM (
  SELECT '2.1 Vendor'                  AS bang, 'SO-MA-NCC.tsv'              AS nguon, (SELECT count(*) FROM "Vendor")                AS so_dong,  310 AS dich, 1 AS tt
  UNION ALL SELECT '2.2 Vendor.thieuMst','NCC-THIEU-MST…tsv',                 (SELECT count(*) FROM "Vendor" WHERE "thieuMst"),          97, 2
  UNION ALL SELECT '2.3 MatCode',       'mat_code_xref_FINAL.csv',            (SELECT count(*) FROM "MatCode" WHERE source='XREF_FINAL_20260822'), 9653, 3
  UNION ALL SELECT '2.4 MatCode DE-XUAT','SO-CAP-MA-VAT-TU-DA.tsv',           (SELECT count(*) FROM "MatCode" WHERE "mappingStatus"='DE-XUAT'), 5, 4
  UNION ALL SELECT '3.1 PrDetail',      '095-PR-ITEMS.tsv',                   (SELECT count(*) FROM "PrDetail"),                       558, 5
  UNION ALL SELECT '3.2 da_lan_du_tru', '095-PR-CAC-LAN-DU-TRU.tsv',          (SELECT count(*) FROM da_lan_du_tru),                     41, 6
  UNION ALL SELECT '3.3 da_lich_su_du_tru','095-PR-LICH-SU-DU-TRU.tsv',       (SELECT count(*) FROM da_lich_su_du_tru),                973, 7
  UNION ALL SELECT '3.4 da_noi_item_matcode','095-BANG-NOI-ITEM-MATCODE.tsv', (SELECT count(*) FROM da_noi_item_matcode),              558, 8
  UNION ALL SELECT '3.5 da_bao_gia',    '095-BAO-GIA-BID.tsv',                (SELECT count(*) FROM da_bao_gia),                       908, 9
  UNION ALL SELECT '3.6 da_phieu_nhap_ke_toan','095-PHIEU-NHAP-KE-TOAN.tsv',  (SELECT count(*) FROM da_phieu_nhap_ke_toan),            546,10
  UNION ALL SELECT '3.7 da_ho_so_scan', '095-HO-SO-SCAN-INDEX.tsv',           (SELECT count(*) FROM da_ho_so_scan),                   1039,11
  UNION ALL SELECT '3.8 da_doi_chieu_lech_tong','095-DOI-CHIEU-LECH-TONG.tsv',(SELECT count(*) FROM da_doi_chieu_lech_tong),            80,12
) t ORDER BY tt;

\echo ''
\echo '━━━ 4.2 · PHÉP NỐI XUYÊN SUỐT — I95-VTC01-004 ━━━'
\echo '· dòng nhu cầu PR'
SELECT "itemCode", "itemName", profile, grade, uom, "reqQty", "reqWeight", "matCode",
       COALESCE("matCode",'(chưa có mã)') AS ma_vat_tu
FROM "PrDetail" WHERE "itemCode"='I95-VTC01-004';
\echo '· lịch sử dự trù từng lần'
SELECT h.lan_du_tru, h.ngay, h.qty, h.kg, l.ngay AS ngay_cua_lan
FROM da_lich_su_du_tru h JOIN da_lan_du_tru l USING (du_an, lan_du_tru)
WHERE h.du_an='095' AND h.item='I95-VTC01-004' ORDER BY h.lan_du_tru;
\echo '· cộng các lần có khớp Total Ordered không'
SELECT sum(h.qty) AS tong_qty_cac_lan, max(p."reqQty") AS total_ordered,
       CASE WHEN sum(h.qty)=max(p."reqQty") THEN 'KHỚP' ELSE 'LỆCH' END AS ket_qua
FROM da_lich_su_du_tru h JOIN "PrDetail" p ON p."itemCode"=h.item
WHERE h.du_an='095' AND h.item='I95-VTC01-004';
\echo '· bảng nối'
SELECT item, ket_qua, COALESCE(mat_code,'—') AS mat_code, trang_thai, chinh_thuc
FROM da_noi_item_matcode WHERE du_an='095' AND item='I95-VTC01-004';
\echo '· báo giá các đợt'
SELECT goi, sheet, COALESCE(vendor_code,'—') AS ncc, ncc_khop,
       COALESCE(don_gia::text,'(không có giá)') AS don_gia
FROM da_bao_gia WHERE du_an='095' AND item='I95-VTC01-004' ORDER BY so_dong;

\echo ''
\echo '━━━ 4.3 · TỔNG TIỀN PHIẾU NHẬP ━━━'
SELECT to_char(sum(tien),'FM999,999,999,999') AS tong_tien,
       '46,631,399,977' AS phai_bang,
       CASE WHEN sum(tien)=46631399977 THEN 'ĐẠT' ELSE 'LỆCH' END AS ket_qua
FROM da_phieu_nhap_ke_toan WHERE du_an='095';

\echo ''
\echo '━━━ 4.4 · LIÊN KẾT CHÍNH THỨC / CHỜ DUYỆT ━━━'
SELECT ket_qua, count(*) AS so_dong,
       CASE WHEN chinh_thuc THEN 'liên kết chính thức' ELSE 'CHỜ DUYỆT' END AS loai
FROM da_noi_item_matcode WHERE du_an='095'
GROUP BY ket_qua, chinh_thuc ORDER BY chinh_thuc DESC, count(*) DESC;
SELECT count(*) FILTER (WHERE chinh_thuc)     AS chinh_thuc,
       count(*) FILTER (WHERE NOT chinh_thuc) AS cho_duyet,
       CASE WHEN count(*) FILTER (WHERE chinh_thuc)=107
             AND count(*) FILTER (WHERE NOT chinh_thuc)=451
            THEN 'ĐẠT (107 / 451)' ELSE 'LỆCH' END AS ket_qua
FROM da_noi_item_matcode WHERE du_an='095';

\echo ''
\echo '━━━ 4.5 · LẦN DỰ TRÙ & CỜ LỆCH TỔNG ━━━'
SELECT count(*) AS so_lan,
       min(ngay) FILTER (WHERE lan_du_tru=0)  AS lan_0,
       max(ngay) FILTER (WHERE lan_du_tru=40) AS lan_40,
       CASE WHEN count(*)=41
             AND min(ngay) FILTER (WHERE lan_du_tru=0)='2025-08-11'
             AND max(ngay) FILTER (WHERE lan_du_tru=40)='2026-08-11'
            THEN 'ĐẠT' ELSE 'LỆCH' END AS ket_qua
FROM da_lan_du_tru WHERE du_an='095';
SELECT count(*) AS item_mang_co, trang_thai,
       CASE WHEN count(*)=80 THEN 'ĐẠT' ELSE 'LỆCH' END AS ket_qua
FROM da_doi_chieu_lech_tong WHERE du_an='095' GROUP BY trang_thai;

\echo ''
\echo '━━━ 4.6 · TOÀN VẸN THAM CHIẾU ━━━'
SELECT 'lịch sử → lần dự trù (mồ côi)'  AS phep_kiem,
       (SELECT count(*) FROM da_lich_su_du_tru h WHERE NOT EXISTS
          (SELECT 1 FROM da_lan_du_tru l WHERE l.du_an=h.du_an AND l.lan_du_tru=h.lan_du_tru)) AS so_dong
UNION ALL SELECT 'lịch sử → PrDetail (mồ côi)',
       (SELECT count(*) FROM da_lich_su_du_tru h WHERE NOT EXISTS
          (SELECT 1 FROM "PrDetail" p WHERE p."itemCode"=h.item))
UNION ALL SELECT 'bảng nối → PrDetail (mồ côi)',
       (SELECT count(*) FROM da_noi_item_matcode n WHERE NOT EXISTS
          (SELECT 1 FROM "PrDetail" p WHERE p."itemCode"=n.item))
UNION ALL SELECT 'mã chính thức → MatCode (thiếu)',
       (SELECT count(*) FROM da_noi_item_matcode n WHERE n.chinh_thuc AND NOT EXISTS
          (SELECT 1 FROM "MatCode" m WHERE m."matCode"=n.mat_code))
UNION ALL SELECT 'báo giá → PrDetail (KHÔNG nối được)',
       (SELECT count(*) FROM da_bao_gia b WHERE NOT EXISTS
          (SELECT 1 FROM "PrDetail" p WHERE p."itemCode"=b.item))
UNION ALL SELECT 'phiếu nhập → MatCode (mã lạ)',
       (SELECT count(*) FROM da_phieu_nhap_ke_toan f WHERE f.mat_code IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode"=f.mat_code))
UNION ALL SELECT 'phiếu nhập → Vendor qua ma_ke_toan (không thấy)',
       (SELECT count(*) FROM da_phieu_nhap_ke_toan f WHERE f.ma_ncc_kt IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM "Vendor" v WHERE v."accountingCode"=f.ma_ncc_kt));

\echo ''
\echo '━━━ 4.7 · ĐỐI CHIẾU TÊN NCC TRONG BÁO GIÁ ━━━'
SELECT ncc_khop, count(*) AS so_dong, count(DISTINCT sheet) AS so_sheet
FROM da_bao_gia WHERE du_an='095' GROUP BY ncc_khop ORDER BY count(*) DESC;

\echo ''
\echo '━━━ 4.8 · CẢNH BÁO ━━━'
SELECT 'báo giá KHÔNG có đơn giá' AS canh_bao, count(*) AS so_dong,
       round(100.0*count(*)/(SELECT count(*) FROM da_bao_gia WHERE du_an='095'),1) AS phan_tram
FROM da_bao_gia WHERE du_an='095' AND don_gia IS NULL
UNION ALL
SELECT 'MatCode không có tên trong nguồn', count(*),
       round(100.0*count(*)/(SELECT count(*) FROM "MatCode"),1)
FROM "MatCode" WHERE name='(chưa có tên)'
UNION ALL
SELECT 'item chưa có mã vật tư chính thức', count(*),
       round(100.0*count(*)/558,1)
FROM da_noi_item_matcode WHERE du_an='095' AND NOT chinh_thuc;
