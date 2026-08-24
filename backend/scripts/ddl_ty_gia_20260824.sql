-- ═══════════════════════════════════════════════════════════════════════════
--  ddl_ty_gia_20260824.sql — SỔ TỶ GIÁ + CỘT VNĐ SUY RA
--
--  Anh Hưng chốt: "đúng là 25-BRA-I-090, làm phương án b".
--  Phương án (b) = tính thêm cột VNĐ bên cạnh, GIỮ NGUYÊN số ngoại tệ gốc.
--  Không có dòng nào ở đây ghi đè số gốc. Cột VNĐ là GENERATED — máy tự tính
--  từ (số gốc × tỷ giá đã chốt), không ai gõ tay vào được, nên không thể lệch.
--
--  HAI TỶ GIÁ KHÁC NHAU, tuyệt đối không trộn:
--    · ty_gia         — tỷ giá NHÀ CUNG CẤP tự quy trong báo giá của họ.
--                       Đang có thật: 4 dòng Gnee, tiêu đề cột ghi nguyên văn
--                       "Đơn giá Tính 26300 VNĐ/USD giá CIF (VNĐ/KG)".
--                       Đây là dữ kiện của NCC, KHÔNG được sửa.
--    · ty_gia_ap_dung — tỷ giá CÔNG TY áp để quy đổi. Thêm mới ở đây.
--
--  Vì sao phải CHỤP tỷ giá xuống từng dòng chứ không tra bảng lúc đọc:
--  hợp đồng ký ở tỷ giá nào thì giá trị quy đổi phải đứng yên ở tỷ giá đó.
--  Mai kia đổi tỷ giá mà số cũ tự nhảy theo là làm sai lệch hồ sơ đã ký.
--
--  Chạy:  psql "$DATABASE_URL" -f backend/scripts/ddl_ty_gia_20260824.sql
--  An toàn: chỉ THÊM, không xoá, không sửa dữ liệu sẵn có. Chạy lại được.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── 1. Sổ tỷ giá ─────────────────────────────────────────────────────────
-- Một dòng = một lần chốt tỷ giá cho (dự án, loại tiền, kể từ ngày).
-- Giữ lịch sử: chốt lại thì THÊM dòng mới, không sửa dòng cũ.
CREATE TABLE IF NOT EXISTS ty_gia_du_an (
  du_an       text          NOT NULL,
  tien_te     text          NOT NULL,
  ty_gia      numeric(18,4) NOT NULL,
  ap_tu_ngay  date          NOT NULL,
  nguon       text          NOT NULL,   -- con số này ở đâu ra
  nguoi_chot  text          NOT NULL,   -- ai chốt
  ghi_chu     text,
  tao_luc     timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (du_an, tien_te, ap_tu_ngay),
  CONSTRAINT ty_gia_duong      CHECK (ty_gia > 0),
  CONSTRAINT ty_gia_khong_vnd  CHECK (tien_te <> 'VND'),   -- VNĐ quy về VNĐ là vô nghĩa
  CONSTRAINT ty_gia_tien_hop_le CHECK (tien_te ~ '^[A-Z]{3}$')
);

COMMENT ON TABLE  ty_gia_du_an IS
  'Sổ tỷ giá do công ty chốt, theo từng dự án. Append-only: chốt lại thì thêm dòng.';
COMMENT ON COLUMN ty_gia_du_an.nguon IS
  'Bắt buộc ghi rõ căn cứ: ngân hàng nào / ngày nào / ai duyệt. Không để trống.';

-- ─── 2. Chú thích lại cột tỷ giá CŨ, để không ai dùng nhầm ────────────────
COMMENT ON COLUMN da_bao_gia_chi_tiet.ty_gia IS
  'Tỷ giá NHÀ CUNG CẤP tự quy trong báo giá của họ (đọc từ nguyên văn tiêu đề cột). '
  'KHÔNG phải tỷ giá công ty áp — cái đó nằm ở ty_gia_ap_dung. Không sửa cột này.';

-- ─── 3. Tỷ giá công ty áp + cột VNĐ suy ra ────────────────────────────────
ALTER TABLE da_bao_gia_chi_tiet
  ADD COLUMN IF NOT EXISTS ty_gia_ap_dung numeric(18,4);

COMMENT ON COLUMN da_bao_gia_chi_tiet.ty_gia_ap_dung IS
  'Tỷ giá CÔNG TY áp, chụp xuống dòng lúc chốt. Lấy từ ty_gia_du_an. '
  'Chụp xuống chứ không tra lúc đọc, để số đã chốt không nhảy khi đổi tỷ giá sau này.';

-- Cột VNĐ là GENERATED: máy tự tính, không ai ghi tay được.
--   · dòng vốn đã là VNĐ  → lấy nguyên, KHÔNG nhân gì cả
--   · dòng ngoại tệ có tỷ giá → nhân
--   · dòng ngoại tệ chưa chốt tỷ giá → NULL, tức là "chưa quy đổi được",
--     KHÔNG phải 0. Để 0 là mời người ta cộng nhầm thành thiếu tiền.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name = 'da_bao_gia_chi_tiet' AND column_name = 'don_gia_vnd') THEN
    ALTER TABLE da_bao_gia_chi_tiet
      ADD COLUMN don_gia_vnd numeric GENERATED ALWAYS AS (
        CASE
          WHEN tien_te = 'VND'          THEN don_gia::numeric
          WHEN ty_gia_ap_dung IS NULL   THEN NULL
          ELSE don_gia::numeric * ty_gia_ap_dung
        END
      ) STORED;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name = 'da_bao_gia_chi_tiet' AND column_name = 'thanh_tien_vnd') THEN
    ALTER TABLE da_bao_gia_chi_tiet
      ADD COLUMN thanh_tien_vnd numeric GENERATED ALWAYS AS (
        CASE
          WHEN thanh_tien IS NULL       THEN NULL
          WHEN tien_te = 'VND'          THEN thanh_tien::numeric
          WHEN ty_gia_ap_dung IS NULL   THEN NULL
          ELSE thanh_tien::numeric * ty_gia_ap_dung
        END
      ) STORED;
  END IF;
END $$;

-- ─── 4. Chốt: dòng ngoại tệ thì tỷ giá áp phải khác dòng VNĐ ──────────────
-- Dòng đã là VNĐ mà lại gắn tỷ giá áp là dấu hiệu quy đổi hai lần.
ALTER TABLE da_bao_gia_chi_tiet
  DROP CONSTRAINT IF EXISTS da_bgct_khong_quy_doi_hai_lan;
ALTER TABLE da_bao_gia_chi_tiet
  ADD CONSTRAINT da_bgct_khong_quy_doi_hai_lan
  CHECK (NOT (tien_te = 'VND' AND ty_gia_ap_dung IS NOT NULL));

-- ─── 5. Kiểm ngay trong giao dịch, sai thì tự huỷ ─────────────────────────
DO $$
DECLARE
  n_cot int;
  n_gia_goc_doi int;
BEGIN
  SELECT count(*) INTO n_cot FROM information_schema.columns
   WHERE table_name = 'da_bao_gia_chi_tiet'
     AND column_name IN ('ty_gia', 'ty_gia_ap_dung', 'don_gia_vnd', 'thanh_tien_vnd');
  IF n_cot <> 4 THEN
    RAISE EXCEPTION 'Chốt 1 hỏng: cần đủ 4 cột tỷ giá, đang có %', n_cot;
  END IF;

  -- Số gốc KHÔNG được đổi: dòng VNĐ phải có don_gia_vnd = don_gia.
  SELECT count(*) INTO n_gia_goc_doi FROM da_bao_gia_chi_tiet
   WHERE tien_te = 'VND' AND don_gia_vnd IS DISTINCT FROM don_gia::numeric;
  IF n_gia_goc_doi > 0 THEN
    RAISE EXCEPTION 'Chốt 2 hỏng: % dòng VNĐ bị đổi giá gốc', n_gia_goc_doi;
  END IF;

  RAISE NOTICE 'Đã dựng sổ tỷ giá và 3 cột suy ra. Chưa chốt tỷ giá nào — bước đó ở script nạp.';
END $$;

COMMIT;
