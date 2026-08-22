-- ═══════════════════════════════════════════════════════════════════════════
-- BƯỚC 3 — DỰNG 7 BẢNG DỮ LIỆU DỰ ÁN                          22/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Bảy bảng mà Bước 3 cần nhưng cơ sở dữ liệu chưa có. Thiết kế theo Bước 5:
--
--  · MỖI bảng mang cột `du_an` → dự án sau (DU-AN-<mã>/) dùng LẠI đúng 7 bảng
--    này, không đẻ thêm bảng mới.
--  · MỖI bảng mang `nguon_tep` + `so_dong` → nạp lại đúng bộ cũ thì ghi đè
--    đúng dòng cũ (KHÔNG nhân đôi); còn sổ nhập kho 2026 và kết quả OCR sẽ vào
--    dưới một `nguon_tep` khác nên chỉ CỘNG THÊM, không đụng dữ liệu đang có.
--  · Khoá chính là khoá tự nhiên ở chỗ nào nguồn thật sự duy nhất (đã đo từng
--    tệp), còn lại dùng (du_an, nguon_tep, so_dong).
--
-- Vì sao 3.5 và 3.6 không dùng khoá tự nhiên: đo thật trên nguồn —
--   3.5 báo giá   : (gói+sheet+item) chỉ có 805 tổ hợp cho 908 dòng, và có
--                   MỘT cặp dòng trùng nhau từng byte (I95-VPK-019 · NUT-3/4"
--                   · sheet "Vật tư phụ VSAN 3"). Băm nội dung sẽ nuốt mất 1
--                   dòng → dùng số dòng nguồn để giữ đủ 908.
--   3.6 phiếu nhập: (ngày+số CT+mã) chỉ có 544 tổ hợp cho 546 dòng; 2 cặp là
--                   hai lần nhập KHÁC số lượng trên cùng một chứng từ, phải
--                   giữ cả hai.
--
-- KHÔNG ghi ngược vào vault. Các bảng này chỉ NHẬN dữ liệu từ tệp chỉ-đọc.
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
BEGIN;

-- 3.2 · Danh mục các lần dự trù ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS da_lan_du_tru (
  du_an             text    NOT NULL,
  lan_du_tru        integer NOT NULL,
  ngay              date,
  so_item_phat_sinh integer,
  tong_kg           double precision,
  nguon_tep         text    NOT NULL,
  so_dong           integer,
  nap_luc           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, lan_du_tru)
);

-- 3.3 · Lịch sử dự trù chi tiết (từng lần × từng item) ─────────────────────
CREATE TABLE IF NOT EXISTS da_lich_su_du_tru (
  du_an      text    NOT NULL,
  item       text    NOT NULL,
  lan_du_tru integer NOT NULL,
  ngay       date,
  qty        double precision,
  kg         double precision,
  dvt        text,
  phan_muc   text,
  mo_ta      text,
  nguon_tep  text    NOT NULL,
  so_dong    integer,
  nap_luc    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, item, lan_du_tru),
  FOREIGN KEY (du_an, lan_du_tru) REFERENCES da_lan_du_tru (du_an, lan_du_tru)
);

-- 3.4 · Nối item ↔ mã vật tư ───────────────────────────────────────────────
-- CHỈ ket_qua='NOI-DUY-NHAT' mới được coi là liên kết chính thức; hai loại kia
-- nằm cùng bảng nhưng mang trang_thai='CHO-DUYET'. Cấm tự chọn ứng viên.
CREATE TABLE IF NOT EXISTS da_noi_item_matcode (
  du_an      text NOT NULL,
  item       text NOT NULL,
  phan_muc   text,
  profile    text,
  grade      text,
  ket_qua    text NOT NULL,
  mat_code   text,
  ung_vien   text,
  ghi_chu    text,
  trang_thai text NOT NULL,
  chinh_thuc boolean GENERATED ALWAYS AS (ket_qua = 'NOI-DUY-NHAT') STORED,
  nguon_tep  text NOT NULL,
  so_dong    integer,
  nap_luc    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, item),
  CONSTRAINT da_noi_ket_qua_hop_le
    CHECK (ket_qua IN ('NOI-DUY-NHAT','DA-UNG-VIEN','CHUA-CO-MA')),
  -- Liên kết chính thức thì BẮT BUỘC có mã; chờ duyệt thì bắt buộc KHÔNG có.
  CONSTRAINT da_noi_chinh_thuc_phai_co_ma
    CHECK ((ket_qua = 'NOI-DUY-NHAT') = (mat_code IS NOT NULL))
);

-- 3.5 · Báo giá NCC theo đợt ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS da_bao_gia (
  du_an       text NOT NULL,
  nguon_tep   text NOT NULL,
  so_dong     integer NOT NULL,
  goi         text,
  sheet       text,
  an          text,
  subject     text,
  item        text,
  mo_ta       text,
  profile     text,
  grade       text,
  sl_pr       double precision,
  sl_mua      double precision,
  don_gia     double precision,
  thanh_tien  double precision,
  -- Tên NCC ở cột `sheet` đối chiếu về "Vendor". Khớp không chắc ⇒ để trống + cờ.
  vendor_code text,
  ncc_khop    text NOT NULL DEFAULT 'CHUA-DOI-CHIEU',
  PRIMARY KEY (du_an, nguon_tep, so_dong),
  CONSTRAINT da_bao_gia_ncc_khop_hop_le
    CHECK (ncc_khop IN ('KHOP','KHONG-CHAC','KHONG-KHOP','CHUA-DOI-CHIEU')),
  CONSTRAINT da_bao_gia_khop_phai_co_ma
    CHECK ((ncc_khop = 'KHOP') = (vendor_code IS NOT NULL))
);

-- 3.6 · Phiếu nhập kho kế toán ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS da_phieu_nhap_ke_toan (
  du_an      text NOT NULL,
  nguon_tep  text NOT NULL,
  so_dong    integer NOT NULL,
  ngay       date,
  so_ct      text,
  ma_ncc_kt  text,
  ten_ncc    text,
  mat_code   text,
  ten_vat_tu text,
  dvt        text,
  so_luong   double precision,
  tien       numeric(20,2),
  dien_giai  text,
  PRIMARY KEY (du_an, nguon_tep, so_dong)
);

-- 3.7 · Danh mục chứng từ scan chờ OCR ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS da_ho_so_scan (
  du_an      text NOT NULL,
  khu        text NOT NULL,
  ten_tep    text NOT NULL,
  bytes      bigint,
  ocr_xong   boolean NOT NULL DEFAULT false,
  ocr_luc    timestamptz,
  nguon_tep  text NOT NULL,
  so_dong    integer,
  nap_luc    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, khu, ten_tep)
);

-- 3.8 · Cờ lệch tổng, chờ kỹ thuật xác minh ────────────────────────────────
CREATE TABLE IF NOT EXISTS da_doi_chieu_lech_tong (
  du_an            text NOT NULL,
  item             text NOT NULL,
  phan_muc         text,
  mo_ta            text,
  dvt              text,
  total_qty_rev40  double precision,
  tong_qty_cac_lan double precision,
  chenh_qty        double precision,
  total_kg_rev40   double precision,
  tong_kg_cac_lan  double precision,
  remarks_1        text,
  remarks_2        text,
  trang_thai       text NOT NULL,
  nguon_tep        text NOT NULL,
  so_dong          integer,
  nap_luc          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, item)
);

CREATE INDEX IF NOT EXISTS da_lich_su_item_idx   ON da_lich_su_du_tru (du_an, item);
CREATE INDEX IF NOT EXISTS da_noi_mat_code_idx   ON da_noi_item_matcode (mat_code);
CREATE INDEX IF NOT EXISTS da_bao_gia_item_idx   ON da_bao_gia (du_an, item);
CREATE INDEX IF NOT EXISTS da_phieu_nhap_mat_idx ON da_phieu_nhap_ke_toan (mat_code);
CREATE INDEX IF NOT EXISTS da_phieu_nhap_ncc_idx ON da_phieu_nhap_ke_toan (ma_ncc_kt);
CREATE INDEX IF NOT EXISTS da_ho_so_scan_khu_idx ON da_ho_so_scan (du_an, khu);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_tables
   WHERE schemaname='public' AND tablename IN
    ('da_lan_du_tru','da_lich_su_du_tru','da_noi_item_matcode','da_bao_gia',
     'da_phieu_nhap_ke_toan','da_ho_so_scan','da_doi_chieu_lech_tong');
  IF n <> 7 THEN RAISE EXCEPTION 'DỪNG — mới dựng %/7 bảng', n; END IF;
  RAISE NOTICE 'ĐẠT — 7 bảng dự án đã sẵn sàng (dùng chung cho mọi dự án sau)';
END $$;

COMMIT;
