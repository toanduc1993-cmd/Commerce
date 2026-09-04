-- ═══════════════════════════════════════════════════════════════════════════
-- BƯỚC 1 — XOÁ DỮ LIỆU NGHIỆP VỤ CŨ                          22/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Lệnh anh Hưng 22/08/2026: xoá sạch 23 bảng nghiệp vụ để nạp lại bộ
-- 04.DATA-CHUAN-SCMS + DU-AN-095.
--
-- Anh Hưng đã được cảnh báo trước và xác nhận: thao tác này xoá 63 dự án
-- (509.668.381.619 đ hợp đồng · 432.838.269.875 đ nhập kho), trong khi bộ
-- tệp nguồn chỉ phục hồi được dự án 095 + nền dùng chung.
--
-- ĐƯỜNG LÙI DUY NHẤT: backups/20260822_1436.sql.gz
--   (đã kiểm khớp tuyệt đối 70/70 bảng · 128.042 dòng trước khi chạy script này)
--
-- CHỈ xoá DỮ LIỆU. KHÔNG đụng: cấu trúc bảng · chỉ mục · trigger · hàm ·
--   bảng User · _prisma_migrations · toàn bộ bảng _backup_* / _bk_* / _nap_* / _review_*
--
-- Chạy thử  : psql ... -f xoa_du_lieu_cu_20260822.sql          (kết thúc ROLLBACK)
-- Chạy thật : sed 's/^ROLLBACK;/COMMIT;/' xoa_du_lieu_cu_20260822.sql | psql ...
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
BEGIN;

-- ── CHỐT 1: số dòng trước khi xoá phải đúng như lúc chụp bản sao lưu ────────
-- Lệch ⇒ có phiên khác vừa ghi vào ⇒ dừng, không xoá.
DO $$
DECLARE
  mong_doi CONSTANT jsonb := '{
    "AccountingInbound":16576, "MatCodeMap":11266, "ContractDetail":7309,
    "PrDetail":6052, "Material":4440, "MatCode":2494, "Inventory":2147,
    "BidQuoteItem":1778, "BidQuoteOffer":1559, "PrQuoteLink":1539,
    "BidQuoteVendor":450, "Vendor":420, "AuditLog":349, "BidAnalysis":251,
    "PurchaseRequisition":104, "Project":63, "InspectionRecord":55,
    "PaymentSchedule":31, "FabricationCategory":17, "MaterialSubGroup":14,
    "MaterialGroup":7, "BidAnalysisPrLink":5, "PurchaseOrder":1
  }'::jsonb;
  k text; that bigint; n bigint; lech text := '';
BEGIN
  FOR k IN SELECT jsonb_object_keys(mong_doi) LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', k) INTO n;
    that := (mong_doi ->> k)::bigint;
    IF n <> that THEN
      lech := lech || format('  %s: thực tế %s ≠ mong đợi %s%s', k, n, that, chr(10));
    END IF;
  END LOOP;
  IF lech <> '' THEN
    RAISE EXCEPTION E'DỪNG — số dòng đã đổi so với lúc chụp sao lưu:\n%', lech;
  END IF;
  RAISE NOTICE 'CHỐT 1 ĐẠT — 23 bảng đúng số dòng như bản sao lưu 20260822_1436';
END $$;

-- ── CHỐT 2: bảng User phải có đúng 1 dòng và phải còn nguyên sau khi xoá ────
DO $$
DECLARE n bigint;
BEGIN
  SELECT count(*) INTO n FROM "User";
  IF n <> 1 THEN RAISE EXCEPTION 'DỪNG — User có % dòng, mong đợi 1', n; END IF;
  RAISE NOTICE 'CHỐT 2 ĐẠT — User 1 dòng, sẽ được giữ nguyên';
END $$;

-- ── CHỐT 3: mọi bảng sẽ bị CASCADE kéo theo phải đang rỗng ─────────────────
-- Nếu một bảng ngoài danh sách 23 bỗng có dữ liệu, CASCADE sẽ xoá âm thầm.
DO $$
DECLARE r record; lech text := '';
BEGIN
  FOR r IN
    SELECT t.tablename, (xpath('/row/c/text()',
      query_to_xml(format('SELECT count(*) c FROM public.%I', t.tablename),
                   false, true, '')))[1]::text::bigint AS n
    FROM pg_tables t
    WHERE t.schemaname='public'
      AND t.tablename IN ('BidGroupSelection','BidVendorScore','Quotation',
                          'PrDetailFabAllocation','TechComment','GoodsReceivedNote',
                          'GRNLineItem','HardPegging','ProjectBudget')
  LOOP
    IF r.n <> 0 THEN
      lech := lech || format('  %s có %s dòng%s', r.tablename, r.n, chr(10));
    END IF;
  END LOOP;
  IF lech <> '' THEN
    RAISE EXCEPTION E'DỪNG — bảng phụ thuộc không rỗng, CASCADE sẽ xoá mất:\n%', lech;
  END IF;
  RAISE NOTICE 'CHỐT 3 ĐẠT — 9 bảng phụ thuộc đều rỗng, CASCADE vô hại';
END $$;

-- ── XOÁ ────────────────────────────────────────────────────────────────────
-- TRUNCATE thay vì DELETE: nhanh hơn, thu hồi chỗ ngay, và KHÔNG kích hoạt
-- trigger dòng (4 trigger điền mã hệ thống vẫn còn nguyên cho lúc nạp lại).
TRUNCATE TABLE
  "AccountingInbound", "MatCodeMap", "ContractDetail", "PrDetail",
  "Material", "MatCode", "Inventory", "BidQuoteItem", "BidQuoteOffer",
  "PrQuoteLink", "BidQuoteVendor", "Vendor", "AuditLog", "BidAnalysis",
  "PurchaseRequisition", "Project", "InspectionRecord", "PaymentSchedule",
  "FabricationCategory", "MaterialSubGroup", "MaterialGroup",
  "BidAnalysisPrLink", "PurchaseOrder"
RESTART IDENTITY CASCADE;

-- ── CHỐT 4: sau khi xoá, cả 23 bảng phải bằng 0 ────────────────────────────
DO $$
DECLARE r record; con text := '';
BEGIN
  FOR r IN
    SELECT t.tablename, (xpath('/row/c/text()',
      query_to_xml(format('SELECT count(*) c FROM public.%I', t.tablename),
                   false, true, '')))[1]::text::bigint AS n
    FROM pg_tables t
    WHERE t.schemaname='public'
      AND t.tablename IN ('AccountingInbound','MatCodeMap','ContractDetail','PrDetail',
        'Material','MatCode','Inventory','BidQuoteItem','BidQuoteOffer','PrQuoteLink',
        'BidQuoteVendor','Vendor','AuditLog','BidAnalysis','PurchaseRequisition',
        'Project','InspectionRecord','PaymentSchedule','FabricationCategory',
        'MaterialSubGroup','MaterialGroup','BidAnalysisPrLink','PurchaseOrder')
  LOOP
    IF r.n <> 0 THEN con := con || format('  %s còn %s dòng%s', r.tablename, r.n, chr(10)); END IF;
  END LOOP;
  IF con <> '' THEN RAISE EXCEPTION E'DỪNG — xoá chưa sạch:\n%', con; END IF;
  RAISE NOTICE 'CHỐT 4 ĐẠT — cả 23 bảng = 0 dòng';
END $$;

-- ── CHỐT 5: những thứ PHẢI còn nguyên ──────────────────────────────────────
DO $$
DECLARE n_user bigint; n_trig bigint; n_bang bigint; n_backup bigint;
BEGIN
  SELECT count(*) INTO n_user FROM "User";
  SELECT count(*) INTO n_trig FROM pg_trigger t
    JOIN pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal;
  SELECT count(*) INTO n_bang FROM pg_tables WHERE schemaname='public';
  SELECT count(*) INTO n_backup FROM pg_tables
    WHERE schemaname='public' AND tablename ~ '^(_backup|_bk_|_nap_|_review_)';

  IF n_user <> 1 THEN RAISE EXCEPTION 'DỪNG — mất bảng User (còn % dòng)', n_user; END IF;
  IF n_trig <> 4 THEN RAISE EXCEPTION 'DỪNG — còn % trigger, mong đợi 4', n_trig; END IF;
  IF n_bang <> 70 THEN RAISE EXCEPTION 'DỪNG — còn % bảng, mong đợi 70', n_bang; END IF;
  IF n_backup <> 35 THEN RAISE EXCEPTION 'DỪNG — còn % bảng sao lưu, mong đợi 35', n_backup; END IF;

  RAISE NOTICE 'CHỐT 5 ĐẠT — User 1 dòng · 4 trigger · 70 bảng · 35 bảng sao lưu: nguyên vẹn';
END $$;

ROLLBACK;
