# HỒ SƠ TRIỂN KHAI PRODUCTION — ERP MUA SẮM VẬT TƯ IBSHI

Gộp từ 6 nhánh khảo sát đã qua kiểm chéo. Ngày lập: 03/09/2026.
Viết cho người **chưa đọc mã nguồn này bao giờ**.

## LUẬT ĐỌC HỒ SƠ NÀY

1. Hồ sơ này **không chứa một giá trị bí mật nào**. Chỗ nào cần bí mật, chỉ ghi TÊN biến và LỆNH SINH.
2. Mỗi con số đều kèm lệnh đã chạy ra nó. Con số nào chỉ một nhánh nói và chưa ai kiểm lại thì đánh dấu **(một nguồn)**.
3. Chỗ nào ghi **CHƯA CÓ — cần dựng** là hạ tầng đó *không tồn tại* trong kho mã. Đừng làm theo như thể đã có.
4. Mỗi lệnh ghi rõ chạy **[TRÊN MÁY CHỦ]** hay **[TRONG CONTAINER]**.
5. Khi tài liệu và mã nguồn lệch nhau, **mã nguồn là thước đo**.

## SỰ THẬT NỀN — ĐỌC TRƯỚC KHI LÀM BẤT CỨ GÌ

| Điều | Thực tế đo được |
|---|---|
| Hệ hiện đang chạy | **KHÔNG phải Docker.** Chạy bằng launchd trên máy Mac: postgres (PID 802, cổng 54321), backend (PID 14470, cổng 5005), frontend (PID 29188/29173, `npm run dev`, cổng 3000) |
| Docker trên máy anh | CLI 29.4.3 + Compose v5.1.3 đã cài, **daemon KHÔNG chạy** — `docker ps` trả "Cannot connect to the Docker daemon" |
| Hệ quả | **Toàn bộ đường Docker trong hồ sơ này chưa từng chạy thật lần nào.** Mọi kết luận về container là đọc tệp `docker-compose.yml` + `docker compose config` phân giải tĩnh |
| Kho mã | Công khai trên GitHub. Nhánh hiện tại `du-an-090-va-chuan-hoa-giao-dien`, `origin/main` **thiếu 29 commit**. Chỉ **1 nhãn git**: `truoc-hieu-chinh-20260826` |
| Máy chủ production | **Chưa xác định.** Không tệp nào trong kho ghi hệ điều hành, kiến trúc CPU, IP hay tên miền |

---

## PHẦN 1 — KHỞI TẠO CƠ SỞ DỮ LIỆU

### 1.1 Ảnh Postgres và ổ đĩa dữ liệu

| Mục | Giá trị | Nguồn |
|---|---|---|
| Ảnh | `postgres:17-alpine` | `grep -n 'image: postgres' docker-compose.yml` |
| Tên container | `ibshi_postgres`, `restart: unless-stopped` | `docker-compose.yml` |
| Biến | `POSTGRES_USER` (mặc định `ibshi`) · `POSTGRES_PASSWORD` (**BẮT BUỘC**, cú pháp `:?`, dòng 21) · `POSTGRES_DB` (mặc định `ibshi_procurement`) | `docker-compose.yml` |
| Healthcheck | `CMD-SHELL pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}` · interval 10s · timeout 5s · retries 5 | `docker-compose.yml` dòng 28-32 |
| Map cổng 5432 ra host | **KHÔNG** — service postgres không có khối `ports:` (chủ ý bảo mật, có chú thích trong tệp) | `grep -n "ports:" docker-compose.yml` → chỉ 1 kết quả, thuộc nginx |
| Ổ đĩa | `pg_data:/var/lib/postgresql/data`, khai ở khối `volumes:` cuối tệp, driver local | `docker-compose.yml` |

**BẪY TÊN VOLUME.** Compose sinh tên project từ **tên thư mục**. Chạy từ thư mục `VẬT TƯ` hiện nay → project `vtt` → volume `vtt_pg_data`. Clone vào `/opt/ibshi-procurement` → volume `ibshi-procurement_pg_data`. **Đổi tên thư mục sau khi đã có dữ liệu là Postgres khởi động với volume RỖNG** — trông y hệt mất sạch CSDL, trong khi dữ liệu cũ vẫn nằm ở volume tên cũ. Người đang hoảng rất dễ chạy migrate/seed đè lên rồi hỏng thật.

**Cách chặn bẫy — làm TRƯỚC lần `up -d` đầu tiên:** thêm dòng `name: ibshi` ở đầu `docker-compose.yml`, hoặc đặt `COMPOSE_PROJECT_NAME=ibshi` trong `.env`.

### 1.2 Danh sách migration và nội dung từng cái

`ls -1 backend/prisma/migrations/` → **7 thư mục** + `migration_lock.toml`.

| # | Tên | Nội dung | Chạy lại được? |
|---|---|---|---|
| 1 | `20260406114411_add_pr_detail_fields` | **RỖNG** — 2 dòng chú thích "SUPERSEDED … Do not apply" | Vô hại |
| 2 | `20260407000000_init_v3` | 735 dòng SQL, 27 CREATE TABLE, 47 CREATE INDEX (gồm UNIQUE), 30 FOREIGN KEY. 105 câu DDL, chỉ 1 câu có `IF NOT EXISTS` | Chỉ dùng cho CSDL rỗng |
| 3 | `20260525000000_s34_add_fk_indexes` | 3 DDL / 3 `IF NOT EXISTS` | An toàn |
| 4 | `20260526000000_b_cpvt_012_vendor_bank_fields` | 2 DDL (`ADD COLUMN IF NOT EXISTS bank`, `accountNo`) | An toàn — nhưng **vô tác dụng**: init_v3 đã tạo sẵn 2 cột này |
| 5 | `20260526000001_b_cpvt_018_bidcode_v2` | 21 DDL / 11 `IF NOT EXISTS` + 3 `IF EXISTS`; còn 7 câu không chắn | Phần lớn an toàn |
| 6 | `20260526000002_f04_alert_resolution` | 2 DDL / 2 `IF NOT EXISTS` | An toàn |
| 7 | `20260528144323_f_bid_a_add_5_modes_foundation` | 17 DDL / **0 lá chắn**, mở đầu bằng 2 câu `ALTER TABLE "BidAnalysisPrLink" DROP CONSTRAINT` không có `IF EXISTS` | **KHÔNG chạy lại được** |

Tổng 904 dòng SQL. `DROP TABLE` / `DELETE` / `TRUNCATE` trong cả 7 migration: **0 / 0 / 0** — migration không xoá gì.
Tệp `down.sql` hoặc rollback: **0**. Không có đường lùi lược đồ.

### 1.3 BA ĐIỂM ĐỔ ĐÃ BIẾT của `prisma migrate deploy` trên CSDL trống

**Điểm đổ 0 — dòng rác đầu tệp init_v3.** Byte đầu tiên của `backend/prisma/migrations/20260407000000_init_v3/migration.sql` là chuỗi `Loaded Prisma config from prisma.config.ts.` — stdout của Prisma CLI bị lỡ ghi vào tệp SQL. Em **đã xác nhận lại**: `head -c 45 .../migration.sql` in ra đúng chuỗi đó. Bản trong git HEAD giống hệt (đối chiếu `xxd` 64 byte đầu). Đây là migration duy nhất trong 7 cái bị dính. **(một nguồn — chỉ nhánh "lùi lại khi hỏng" phát hiện; các nhánh khác không soi dòng đầu tệp.)**

**Điểm đổ 1 — migration 5, tên chỉ mục bị chiếm.** Nhánh kiểm chéo đã **tái lập thật** trên một CSDL tạm biệt lập (đã DROP sau khi đo): tạo `CREATE UNIQUE INDEX "BidAnalysis_bidCode_key"` như init_v3 dòng 566, rồi chạy 2 dòng của migration 5 → nhận nguyên văn `NOTICE constraint does not exist, skipping` rồi `ERROR: relation "BidAnalysis_bidCode_key" already exists`. Nguyên nhân: init_v3 tạo nó bằng **CREATE UNIQUE INDEX** (là index, không phải constraint), nên `DROP CONSTRAINT IF EXISTS` ở migration 5 không xoá được gì, rồi `ADD CONSTRAINT … UNIQUE` đụng tên index đã có.

**Điểm đổ 2 — migration 7, ba CREATE INDEX không chắn.** Dòng 54, 57, 63: `CREATE INDEX "BidAnalysis_prId_idx"`, `"BidAnalysis_prDetailId_idx"`, `"ContractDetail_purchaseOrderId_idx"` — không có `IF NOT EXISTS`, trong khi init_v3 dòng 575, 578, 548 đã tạo đúng 3 tên đó. Nhánh kiểm cũng tái lập được: `ERROR: relation "BidAnalysis_prId_idx" already exists`.

> **Chỗ nhánh 1 nói sai, đã bị nhánh kiểm bác:** nhánh 1 quy điểm đổ 1 cho `BidAnalysis_prId_idx`. Sai — ba tên đó nằm ở migration 3 và **đều có** `IF NOT EXISTS` nên an toàn. Dùng phiên bản của nhánh kiểm: **2 điểm đổ tách bạch**, cộng dòng rác thành 3.

### 1.4 Migration KHÔNG dựng đủ lược đồ — đây là vấn đề lớn nhất của cả hồ sơ

| Phép đếm | Số | Lệnh |
|---|---|---|
| Bảng migration tạo ra | **29** | `grep -rhoE 'CREATE TABLE (IF NOT EXISTS )?"[A-Za-z_]+"' migrations/ \| sed -E 's/.*"(.*)"/\1/' \| sort -u \| wc -l` |
| Model khai trong `schema.prisma` | **34** | `grep -c '^model ' backend/prisma/schema.prisma` |
| Bảng nghiệp vụ chữ thường (da_*, ma_thong_nhat*, ncc_*, ngoai_le_*, ty_gia_*) | **19** | `psql … information_schema.tables` (nhánh kiểm bác con số 20 của nhánh 1) |
| **Bảng ứng dụng thật sự cần** | **53** = 34 + 19 | |
| **Bảng migration KHÔNG tạo** | **24** = 5 model + 19 chữ thường | |
| Trong đó bị `backend/src` gọi thẳng | **16** | |
| Tổng bảng trong CSDL dev | **97** = 53 + 43 bảng tạm + `_prisma_migrations` | `psql -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"` |

**5 model không có migration nào tạo:** `TechComment`, `MatCode`, `AccountingInbound`, `PrQuoteLink`, `MatCodeMap`. Grep 5 tên này trong toàn bộ `migrations/` ra **0 kết quả**. Cả 5 đều đang tồn tại trong CSDL dev. `MatCode` đang giữ **10.357 dòng**.

**19 bảng chữ thường:** `da_anh_xa_ncc, da_bao_gia, da_bao_gia_chi_tiet, da_cap_ma_de_xuat, da_chon_ncc, da_doi_chieu_lech_tong, da_ho_so_scan, da_lan_du_tru, da_lich_su_du_tru, da_noi_item_matcode, da_phieu_nhap_ke_toan, da_thanh_toan_chi_tiet, ma_thong_nhat, ma_thong_nhat_nguon, ncc_theo_ho_vat_tu, ngoai_le_chon_ung_vien, ngoai_le_cum_vat_tu, ngoai_le_ma_khong_ten, ty_gia_du_an`. Dữ liệu thật: `ma_thong_nhat` 4.657 dòng, `da_bao_gia` 908 dòng. Chúng do **38 tệp `.sql` gõ tay** trong `backend/scripts/` tạo ra, **không có sổ ghi tệp nào đã áp, theo thứ tự nào**.

**Thiếu cột nữa** (dùng số của nhánh kiểm, đã bác con số "~70 cột" của nhánh 1 vì đó là phép đếm trùng):
- 34 bảng model trong CSDL dev có **439 cột**.
- Migration sinh ra **369** định nghĩa cột (358 dòng trong CREATE TABLE + 11 ADD COLUMN), nhưng chỉ **350 cột phân biệt** và chỉ phủ 29 bảng.
- **5 bảng migration không tạo chiếm 63 cột.** Trên 29 bảng migration CÓ tạo, số cột thật sự thiếu là **26 cột / 10 bảng**: BidQuoteItem 2, BidQuoteOffer 3, BidQuoteVendor 2, ContractDetail 3, FabricationCategory 1, Inventory 1, PrDetail 5, PrDetailFabAllocation 1, PurchaseRequisition 2, **Vendor 6**.
- Vendor cụ thể: migration tạo **24** cột, CSDL có **30**. Sáu cột thiếu: `accountingCode, groupCode, mstBoSung, ngayBoSungMst, nguonBoSungMst, thieuMst`. (Nhánh 1 nói "26 vs 30, thiếu 4" — **đã bị bác**, vì nó cộng nhầm `bank`/`accountNo` lần thứ hai.)

**Bằng chứng migration chưa từng chạy thật:** cả 7 dòng trong `_prisma_migrations` có `applied_steps_count = 0`, `rolled_back = false`, `logs` rỗng. init_v3 có 735 dòng SQL mà `applied_steps_count = 0` là bằng chứng nó được `prisma migrate resolve --applied` (đánh dấu baseline), **không phải chạy**. Đường đi `migrate deploy` **chưa bao giờ được kiểm chứng**.

```bash
# [TRÊN MÁY DEV] Xem sổ migration
psql "$DATABASE_URL" -c "SELECT migration_name, applied_steps_count, (rolled_back_at IS NOT NULL) AS rolled_back, (logs IS NOT NULL) AS co_log FROM _prisma_migrations ORDER BY started_at;"
```

### 1.5 Lệnh migrate — và lý do nó có thể không chạy nổi trong container

`backend/prisma/schema.prisma` dòng 8-10 chỉ có `datasource db { provider = "postgresql" }` — **KHÔNG có `url`**. Nguồn url duy nhất là `backend/prisma.config.ts`. Chạy `prisma validate` in ra dòng đầu "Loaded Prisma config from prisma.config.ts." → CLI thật sự phụ thuộc tệp này.

Nhưng `backend/Dockerfile` stage runtime chỉ COPY: `src`, `prisma/`, `run_seed.js`, `package.json`. `grep -n 'prisma.config' backend/Dockerfile` → **0 kết quả**. Tệp bị **bỏ sót** (không phải bị `.dockerignore` chặn).

Rủi ro thứ hai cùng bước: `prisma` là devDependency, stage `prod-deps` chạy `npm ci --omit=dev` nên `node_modules/.bin/prisma` **không tồn tại** trong image (Dockerfile chỉ chép `node_modules/prisma` và `@prisma/engines`, không chép symlink `.bin`). `npx` có thể quay ra tải prisma từ registry ngay lúc chạy.

```bash
# [TRONG CONTAINER] KIỂM TRƯỚC — chạy cái này trước khi gõ migrate
docker compose exec backend ls -l prisma.config.ts node_modules/.bin/prisma
docker compose exec backend npx prisma migrate status
```
```bash
# [TRONG CONTAINER] Nếu thiếu prisma.config.ts, cách vòng không cần build lại
docker compose cp backend/prisma.config.ts backend:/app/prisma.config.ts
docker compose exec backend node node_modules/prisma/build/index.js migrate deploy
```
Cách sửa gốc (chọn 1, làm trước ngày lên): thêm `COPY --chown=ibshi:ibshi prisma.config.ts ./` vào stage runtime của `backend/Dockerfile`, **hoặc** thêm thẳng `url = env("DATABASE_URL")` vào khối datasource của `schema.prisma`. Cách thứ hai gọn hơn và ít rủi ro hơn.

### 1.6 HAI ĐƯỜNG DỰNG CSDL — phải chốt một, không được để lửng

**ĐƯỜNG A — `prisma migrate deploy`.** Điều kiện: phải sửa xong dòng rác init_v3 + 4 dòng ở migration 5 và 7. Kết quả: **29 bảng**, thiếu 24 bảng và 26 cột. Các màn hình cấp mã vật tư, kiểm mã thống nhất, báo giá dự án, ánh xạ NCC, phiếu nhập kế toán, làm rõ kỹ thuật sẽ **lỗi 500 ngay lần bấm đầu tiên**. Lỗi hiện rải rác theo từng màn hình, không phải một lỗi to lúc khởi động — rất khó truy.

**ĐƯỜNG B — chuyển nguyên trạng CSDL dev sang máy chủ (khuyến nghị của 3 nhánh).**
```bash
# [TRÊN MÁY DEV] Xuất
pg_dump "$DATABASE_URL" --format=plain --no-owner --no-acl --quote-all-identifiers | gzip -9 > /tmp/nen_production.sql.gz
```
```bash
# [TRÊN MÁY CHỦ] Nạp vào CSDL đã có sẵn từ compose
gunzip -c /tmp/nen_production.sql.gz | docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -v ON_ERROR_STOP=1
```
```bash
# [TRONG CONTAINER] Đánh dấu baseline cho cả 7 migration để lần sau migrate deploy không chạy lại
docker compose exec backend npx prisma migrate resolve --applied 20260406114411_add_pr_detail_fields
# … lặp cho đủ 7 tên migration
```

**BA CẢNH BÁO cho đường B, cả ba đều CHƯA ai thử:**
1. CSDL dev là `SQL_ASCII` / collate `C` / ctype `C`; ảnh `postgres:17-alpine` khởi tạo mặc định **UTF8**. Dump từ SQL_ASCII chứa byte thô, nạp vào UTF8 **có thể** báo `invalid byte sequence for encoding UTF8`. Muốn ép khớp phải thêm vào service postgres `POSTGRES_INITDB_ARGS: "--encoding=SQL_ASCII --lc-collate=C --lc-ctype=C"` — **chỉ có tác dụng khi volume pg_data còn TRỐNG**, sau lần khởi tạo đầu là không đổi được nữa.
2. `pg_dump` 18.3 → server 17 là **đi lùi phiên bản**, PostgreSQL không bảo đảm.
3. Bản dump có lệnh meta `\restrict` ở dòng 5 (do pg_dump 18.3 sinh). Client psql trong ảnh 17 có hiểu hay không thì **chưa kiểm được** vì Docker không chạy.

### 1.7 Seed — và cái bẫy mật khẩu

**Có HAI script seed, hành vi trái ngược, tạo hai tài khoản khác nhau:**

| Script | Tài khoản tạo | Khi thiếu `ADMIN_INIT_PASSWORD` |
|---|---|---|
| `backend/run_seed.js` (dòng 21) | `hungth` — Trịnh Hữu Hưng, ADMIN | **Lặng lẽ dùng một mật khẩu mặc định yếu gán cứng trong mã.** Không throw, không cảnh báo. In ra "✅ Admin user created" như bình thường |
| `backend/prisma/seed.ts` (dòng 20-23) | `admin` — System Administrator | **Throw Error, dừng seed** — hành vi ĐÚNG |

`package.json` khai `"prisma": { "seed": "ts-node prisma/seed.ts" }`, nhưng `ts-node` là devDependency nên **không có trong image runtime** → `npx prisma db seed` sẽ hỏng trong container. Chỉ `node run_seed.js` (bản có mật khẩu mặc định) chạy được. `deploy/README.md` mục 5 cũng chỉ hướng dẫn `run_seed.js`.

`docker-compose.yml` **KHÔNG truyền** `ADMIN_INIT_PASSWORD` vào service backend (`grep -n ADMIN_INIT_PASSWORD docker-compose.yml` → **0 kết quả**). Chú thích đầu tệp compose dòng 8 ghi lệnh seed **không kèm `-e`**. Chỉ `deploy/README.md` dòng 109 ghi đúng.

> **Chỗ nhánh 6 nói quá, đã bị bác:** nhánh 6 viết "làm theo chú thích trong docker-compose.yml thì admin sinh ra với mật khẩu yếu". Chính xác hơn: rủi ro nằm ở `run_seed.js` dòng 21, xảy ra khi **quên truyền biến**. Đi theo `deploy/README.md` thì an toàn.

```bash
# [TRÊN MÁY CHỦ] Sinh mật khẩu quản trị — KHÔNG ghi vào .env, chỉ gõ vào lệnh seed
openssl rand -base64 24
```
```bash
# [TRONG CONTAINER] Seed — BẮT BUỘC có cờ -e
docker compose exec -e ADMIN_INIT_PASSWORD='<dán chuỗi vừa sinh>' backend node run_seed.js
```

**Seed tạo 41 bản ghi / 5 bảng:** 1 User + 7 MaterialGroup + 14 MaterialSubGroup + 2 Project + 17 FabricationCategory.

**Chạy lại seed có an toàn không?** User dùng `findUnique` + `if (!exists)` → đã có thì bỏ qua, **không đụng mật khẩu**. Bốn bảng còn lại dùng `upsert({ where: …, update: {}, create: … })` — `update` rỗng nên **không ghi đè** dòng đã có, nhưng **TẠO LẠI dòng đã bị xoá có chủ ý**. Bằng chứng dữ liệu đã lệch: seed khai 14 MaterialSubGroup nhưng dev chỉ còn 4; seed khai 17 FabricationCategory nhưng dev còn 0. Chạy lại sẽ bơm 10 subgroup + 17 fabcat quay về.

**Chạy lại seed KHÔNG đổi được mật khẩu admin.** Đã có `hungth` thì script in "already exists, skipped". Phải vào `/settings` trong phần mềm đổi tay.

### 1.8 Cách kiểm từng bước sau khi dựng CSDL

```bash
# [TRONG CONTAINER] KIỂM 1 — không migration nào lỗi (phải ra 0)
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NULL OR rolled_back_at IS NOT NULL;"
```
```bash
# [TRONG CONTAINER] KIỂM 2 — đếm bảng. Đi đường B phải ra 53 (hoặc 97 nếu mang cả bảng tạm). Đi đường A chỉ ra 29 — đó là dấu hiệu THIẾU
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
```
```bash
# [TRONG CONTAINER] KIỂM 3 — đếm cột của 34 bảng model, phải ra 439
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc "SELECT count(*) FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name) WHERE c.table_schema='public' AND t.table_type='BASE TABLE' AND (c.table_name ~ '^[A-Z]' OR c.table_name='alert_resolution');"
```
```bash
# [TRONG CONTAINER] KIỂM 4 — sau seed, đếm tài khoản và danh mục (KHÔNG in mật khẩu)
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -c 'SELECT username, name, role, "isActive", "createdAt" FROM "User" ORDER BY username;'
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc 'SELECT count(*) FROM "MaterialGroup";'        # phải = 7
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc 'SELECT count(*) FROM "MaterialSubGroup";'     # phải = 14
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc 'SELECT count(*) FROM "FabricationCategory";'  # phải = 17
```
```bash
# [TRONG CONTAINER] KIỂM 5 — bộ mã ký tự, phải khớp nguồn nếu đi đường B
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -c "SELECT pg_encoding_to_char(encoding), datcollate, datctype FROM pg_database WHERE datname=current_database();"
```
```bash
# [TRÊN MÁY CHỦ] KIỂM 6 — volume gắn đúng, làm đủ cả ba lệnh
docker compose config | head -1                       # biết tên project thật
docker volume inspect <ten-project>_pg_data --format '{{.Name}} | {{.Driver}} | {{.Mountpoint}}'
docker inspect ibshi_postgres --format '{{range .Mounts}}{{.Type}} | {{.Name}} | {{.Destination}}{{"\n"}}{{end}}'
```
```bash
# [TRÊN MÁY CHỦ] KIỂM 7 — phép thử BỀN THẬT. Đếm, tắt hẳn, bật lại, đếm lại. Hai số phải bằng nhau
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc 'SELECT count(*) FROM "ContractDetail";'
docker compose down          # TUYỆT ĐỐI KHÔNG thêm -v. Thêm -v là XOÁ VOLUME
docker compose up -d
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc 'SELECT count(*) FROM "ContractDetail";'
```

**Số dòng mốc để đối chiếu** (đo trên CSDL dev lúc 10:35 ngày 03/09/2026): MatCode 10.357 · ma_thong_nhat 4.657 · ContractDetail 2.110 · PrDetail 1.003 · da_bao_gia 908 · BidQuoteItem 857 · Vendor 310 · AuditLog 109 · BidAnalysis 103 · PurchaseRequisition 8 · Project 2 · User 1 · PurchaseOrder 0. Tổng `ContractDetail.totalNoVAT`: **không ghi ở đây** — kho mã này công khai, giá trị hợp đồng không được đưa vào git. Đo tại chỗ bằng `SELECT sum("totalNoVAT") FROM "ContractDetail";` rồi so bằng mắt.

> Lưu ý: `deploy/uat/UAT_CHECKLIST.md` ngày 17/08 ghi Dự án 56 / PR 52 / Chi tiết hợp đồng 3.465 (~219,6 tỷ) — **lệch rất xa hiện trạng**. Chưa ai tra được vì sao số tụt. Đừng dùng số trong UAT làm chuẩn nghiệm thu.

### 1.9 Sao lưu và phục hồi

**Hiện trạng: CHƯA CÓ sao lưu tự động nào chạy.** `deploy/launchd/` có 3 plist (backuppg 02:00 hằng ngày, auditlogcleanup CN 03:00, uploadsarchive mùng 1 lúc 04:00). Em **đã xác nhận lại**: `ls ~/Library/LaunchAgents | grep ibshi` cho backend, frontend, postgres, compactlogs, ocr.vattu-resume, troly-morning, troly-evening — **không có cái nào trong 3 plist đó**. `3/3 CHƯA CÀI` (nhánh kiểm đã bác con số "2/3" của nhánh 5).

11/13 bản sao lưu tạo lúc 16:50, 08:51, 13:36, 14:07, 15:05, 15:22, 14:36, 22:53, 23:49, 09:02, 09:16 — **không có bản nào lúc 02:00**, tức đều chạy tay. Bản mới nhất `truoc_nap_lai_hop_dong_20260827_2341.sql.gz`, mốc 27/08/2026 23:41.

> **MÂU THUẪN CHƯA GIẢI — đưa vào mục phải hỏi anh Hưng:** nhánh "lùi lại khi hỏng" đo `154 giờ = 6 ngày`; nhánh kiểm của "đối chiếu danh mục" nói chênh lịch là `7 ngày`. Cả hai đều đúng theo cách đếm của mình (6 ngày 11 giờ tròn, nhưng cách nhau 7 ngày lịch). Ghi cả hai.

**`scripts/backup_pg.sh` KHÔNG dùng được cho stack Docker.** Ba lý do: (a) dòng 19-24 `source backend/.env` rồi dùng `$DATABASE_URL` trỏ `127.0.0.1:54321` — Postgres trong compose **không mở cổng ra host**; (b) gọi `pg_dump` từ `/opt/homebrew/opt/postgresql@18/bin` — đường dẫn Mac, không có trên Linux; (c) launchd chỉ có trên macOS.

**CHƯA CÓ — cần dựng: script sao lưu cho stack Docker.**
```bash
# [TRÊN MÁY CHỦ] Lệnh sao lưu đúng cho Docker
docker compose exec -T postgres pg_dump -U ibshi --no-owner --no-acl --quote-all-identifiers ibshi_procurement | gzip -9 > /opt/backups/$(date +%Y%m%d_%H%M).sql.gz
gzip -t /opt/backups/$(date +%Y%m%d_%H%M).sql.gz && echo "TEP SACH"
```
```bash
# [TRÊN MÁY CHỦ] Đặt lịch bằng cron của Linux — KHÔNG dùng launchd
0 2 * * *  /opt/ibshi-procurement/scripts/backup_docker.sh        >> /var/log/vattu-backup-pg.log 2>&1
0 3 * * 0  /opt/ibshi-procurement/scripts/audit_cleanup_docker.sh >> /var/log/vattu-audit-cleanup.log 2>&1
0 4 1 * *  /opt/ibshi-procurement/scripts/uploads_archive_docker.sh >> /var/log/vattu-uploads.log 2>&1
```
> Chú thích trong plist uploads-archive ghi "Monthly 1st Sunday" nhưng lịch thật chỉ có `Day=1` → chạy **mùng 1 bất kể thứ mấy**. Khi chuyển sang cron viết `0 4 1 * *`, đừng viết theo chú thích.

**PHÉP THỬ PHỤC HỒI — mục DB5, CHƯA AI LÀM LẦN NÀO. Bắt buộc chạy trước ngày lên.**
```bash
# [TRÊN MÁY CHỦ] 1. Dump
docker compose exec -T postgres pg_dump -U ibshi --no-owner --no-acl --quote-all-identifiers ibshi_procurement | gzip -9 > /tmp/thu_phuc_hoi.sql.gz
# 2. Tạo CSDL trống
docker compose exec -T postgres createdb -U ibshi thu_phuc_hoi
# 3. Nạp vào
gunzip -c /tmp/thu_phuc_hoi.sql.gz | docker compose exec -T postgres psql -U ibshi -d thu_phuc_hoi -v ON_ERROR_STOP=1
# 4. Đếm bảng hai bên — PHẢI BẰNG NHAU
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
docker compose exec -T postgres psql -U ibshi -d thu_phuc_hoi     -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
# 5. Đếm dòng vài bảng lớn — PHẢI BẰNG NHAU
for db in ibshi_procurement thu_phuc_hoi; do docker compose exec -T postgres psql -U ibshi -d $db -tAc "SELECT '$db', (SELECT count(*) FROM \"ContractDetail\"), (SELECT count(*) FROM \"MatCode\"), (SELECT count(*) FROM \"Vendor\");"; done
# 6. Dọn
docker compose exec -T postgres dropdb -U ibshi thu_phuc_hoi
```
**Chỉ khi bước 4 và 5 khớp mới được tick DB4 + DB5.**

**Điểm chết người:** `backend/uploads` (tệp đính kèm) **KHÔNG nằm trong bản dump**. Phải sao chép riêng. Và `backups/` bị `.gitignore` dòng 41 chặn, chỉ có một bản trên chính máy chạy CSDL — biến `REMOTE_BACKUP_DIR` (nhánh rsync sang NAS trong `backup_pg.sh`) **chưa được đặt**, nên chưa có bản sao ngoài máy nào.

---

## PHẦN 2 — ẢNH DOCKER

### 2.1 Bảng 4 dịch vụ

| Dịch vụ | Ảnh / nguồn | Cổng trong container | Map ra host | Phụ thuộc | Healthcheck | Volume |
|---|---|---|---|---|---|---|
| **postgres** | `postgres:17-alpine` — **KÉO VỀ** | 5432 | **KHÔNG** | — | Có (khai trong compose) | `pg_data:/var/lib/postgresql/data` |
| **backend** | **BUILD TẠI CHỖ** từ `./backend/Dockerfile` | 5005 | **KHÔNG** | postgres — `condition: service_healthy` | Có (khai trong Dockerfile) | `uploads:/app/uploads` |
| **frontend** | **BUILD TẠI CHỖ** từ `./frontend/Dockerfile`, build arg `NEXT_PUBLIC_API_URL=''` | 3000 | **KHÔNG** | backend — chỉ `service_started` | Có (khai trong Dockerfile) | — |
| **nginx** | `nginx:1.27-alpine` — **KÉO VỀ** | 80, 443 | **CÓ**: `${HTTP_PORT:-80}:80`, `${HTTPS_PORT:-443}:443` | backend, frontend (`service_started`) | **KHÔNG CÓ** | 3 bind read-only + `nginx_logs` |

Mạng: 1 bridge `ibshi_net`. Volume: 3 cái (`pg_data`, `uploads`, `nginx_logs`), đều driver local.

### 2.2 Tầng của mỗi Dockerfile

**`backend/Dockerfile` — 3 tầng, nền `node:22-alpine` cả 3:**
- **deps** (dòng 6-13): cài `libc6-compat` + `openssl`, copy `package.json`/`package-lock.json` + `prisma/`, chạy `npm ci --no-audit --no-fund && npx prisma generate`. Nhiệm vụ: lấy đầy đủ deps **kể cả devDependencies** để có Prisma CLI.
- **prod-deps** (16-23): `npm ci --omit=dev` + `prisma generate`. Nhiệm vụ: node_modules gọn chỉ production.
- **runtime** (26-56): cài `openssl` + `tini` + `wget`, tạo user hệ thống `ibshi` (`addgroup -S && adduser -S`). `ENV NODE_ENV=production, PORT=5005`. Copy node_modules từ prod-deps, rồi copy **thêm** `node_modules/prisma` và `node_modules/@prisma/engines` từ tầng deps (để chạy được migrate trong container). Copy `src`, `prisma`, `run_seed.js`, `package.json`. `mkdir /app/uploads`. **`USER ibshi` (dòng 49) — không chạy root.** `EXPOSE 5005`.
- HEALTHCHECK (52-53): `--interval=30s --timeout=5s --start-period=20s --retries=3`, lệnh `wget -qO- http://127.0.0.1:5005/health || exit 1`. Endpoint có thật ở `backend/src/app.js:117`.
- `ENTRYPOINT ["/sbin/tini","--"]` + `CMD ["node","src/app.js"]`.

**`frontend/Dockerfile` — 3 tầng, nền `node:22-alpine` cả 3:**
- **deps** (6-11): `libc6-compat`, `npm ci --no-audit --no-fund`.
- **builder** (14-27): copy node_modules từ deps, **`COPY . .`**, `ARG NEXT_PUBLIC_API_URL=""` → ENV, `NEXT_TELEMETRY_DISABLED=1`, chạy `npm run build`. **Đây là tầng ngốn RAM/CPU nhất.**
- **runtime** (30-53): cài `tini`, tạo user `nextjs`. `ENV NODE_ENV=production, PORT=3000, HOSTNAME=0.0.0.0`. Chỉ copy 3 thứ từ builder: `/app/public`, `/app/.next/standalone` (vào gốc `./`), `/app/.next/static`. **`USER nextjs` (dòng 46) — không chạy root.** `EXPOSE 3000`.
- HEALTHCHECK (49-50): `--interval=30s --timeout=5s --start-period=15s --retries=3`, `wget -qO- http://127.0.0.1:3000/`. Lưu ý: tầng runtime chỉ `apk add tini`, **không cài wget** — chạy được vì `node:22-alpine` nền BusyBox có sẵn wget.
- `ENTRYPOINT ["/sbin/tini","--"]` + `CMD ["node","server.js"]` — chạy được vì `next.config.ts` có `output: 'standalone'`. Phiên bản: **next 16.2.2, react 19.2.4**.

### 2.3 TRẢ LỜI DỨT KHOÁT: "ẢNH LƯU Ở ĐÂU?"

> **Ảnh Docker của dự án này KHÔNG được lưu ở đâu cả ngoài kho ảnh cục bộ (local image store) của chính chiếc máy chạy lệnh build. KHÔNG có bản thứ hai ở bất kỳ nơi nào khác.**

Bằng chứng: grep toàn kho (loại `node_modules`, `.git`, `.next`, `backups`, `exports`) cho `ghcr.io|docker.io|harbor|.dkr.ecr.|gcr.io|quay.io|registry.|docker push|docker login|buildx|docker/build-push-action` ra **5 hit, không hit nào là registry thật**: 2 hit là chuỗi `https://registry.npmjs.org/...` trong package-lock (kho gói npm, không phải kho ảnh); 3 hit là cụm văn xuôi "Safe Harbor" trong tệp skill thiết kế — trùng chữ "harbor". `grep -rniE "docker (push|build|tag)"` chỉ ra 2 hit, cả hai là **văn bản** chứ không phải lệnh. Tệp CI duy nhất `.github/workflows/ci.yml` có 3 job (backend / frontend / security), **không job nào build hay đẩy ảnh**. Không có `.gitlab-ci.yml`, `Jenkinsfile`, `.drone.yml`, `azure-pipelines.yml`.

**BỐN HỆ QUẢ, phải chấp nhận hoặc phải sửa:**

1. **Mỗi lần triển khai BẮT BUỘC build lại NGAY TRÊN MÁY CHỦ production.** Không có cách nào chỉ "kéo ảnh về". `deploy/README.md` xác nhận ở 3 chỗ: dòng 93-96 (triển khai), 166-167 (cập nhật: `git pull` rồi `docker compose build`), 176 (quay lui: `git checkout <tag>` rồi `docker compose build`).
2. **ROLLBACK không phải "đổi tag ảnh" mà là BUILD LẠI TỪ ĐẦU** — `npm ci` 481 gói (backend) + 449 gói (frontend) + `prisma generate` 2 lần + `next build` 26 trang. Mất hàng chục phút, **đúng lúc đang sự cố**.
3. **Máy chủ phải có mạng ra `registry.npmjs.org`.** Mất mạng là không deploy được **và cũng không rollback được**.
4. **Build hỏng nửa chừng là hỏng trực tiếp trên production**, vì mọi thứ diễn ra ngay trên đó.

**Cộng thêm bẫy tái lập:** package-lock ghim chặt (cả 2 đều lockfileVersion 3, được git theo dõi, cả 2 Dockerfile dùng `npm ci`), **nhưng ảnh nền `node:22-alpine` là THẺ TRÔI ở cả 6 lệnh `FROM`, không ghim digest**. `apk add` cũng kéo bản mới nhất tại thời điểm build. Build hôm nay và build lại sau 3 tháng để rollback sẽ ra **ảnh khác nhau** về Node runtime và thư viện hệ thống, dù mã nguồn giống hệt. Rollback lẽ ra phải quay về đúng thứ đang chạy tốt, nhưng lại ra một ảnh **chưa ai từng chạy**.

**Kiến trúc CPU:** máy anh là `arm64` (Apple Silicon, 24 GB RAM). Nếu định `docker save` trên Mac rồi `docker load` trên máy chủ để né việc build trên server, **phải chạy `uname -m` TRÊN MÁY CHỦ trước** — nếu ra `x86_64` thì ảnh arm64 sẽ báo `exec format error`, bắt buộc dùng `--platform linux/amd64`.

**CHƯA CÓ — cần dựng.** Hai phương án, anh chọn:
- **A — dựng registry (ghcr.io).** Việc phải làm thêm: thêm job docker vào CI dùng `docker/login-action` + `docker/build-push-action`; cấp `packages:write`; **ĐẶC BIỆT: kho đang CÔNG KHAI nên package mặc định cũng công khai — phải vào Package settings đặt Private**; tạo PAT `read:packages` cho máy chủ; thêm khoá `image:` vào compose; sửa README từ `build` sang `pull`. Đổi lại: rollback tính bằng giây.
- **B — chỉ thêm kỷ luật gắn nhãn (làm được ngay hôm nay).** Trước mỗi `up -d`, `docker tag <ảnh>:latest <ảnh>:$(date +%Y%m%d-%H%M)` để ảnh cũ không rơi thành `<none>`. Viết `deploy/build_and_tag.sh`. Đặt lịch `docker image prune` giữ N bản. Nhược điểm còn nguyên: ảnh vẫn chỉ 1 bản trên 1 máy.
- **Điều kiện tiên quyết cho cả hai:** `docker-compose.yml` hiện **không có khoá `image:`** cho backend/frontend, nên tên ảnh do compose tự sinh và không ổn định — phải thêm `image: ibshi-backend` / `image: ibshi-frontend` trước đã.

### 2.4 Cách xác nhận ảnh chạy được TRƯỚC KHI thay ảnh cũ

Cả 2 ảnh đều tự khai HEALTHCHECK nên Docker tự chấm điểm, chỉ cần đọc trạng thái. **Đây là ĐỀ XUẤT vận hành — kho mã KHÔNG có script nào làm sẵn việc này.**
```bash
# [TRÊN MÁY CHỦ]
# B1 — build có gắn nhãn ngày (làm TRƯỚC up -d)
docker compose build backend frontend
docker tag ibshi-backend:latest  ibshi-backend:$(date +%Y%m%d-%H%M)
docker tag ibshi-frontend:latest ibshi-frontend:$(date +%Y%m%d-%H%M)
# B2 — xem kích thước ảnh (chấm mục D4: backend <500MB, frontend <300MB)
docker image ls --format "{{.Repository}}:{{.Tag}}  {{.Size}}" | grep ibshi
# B3 — chạy container TẠM, không đụng stack đang chạy
docker run --rm -d --name thu_backend --network <ten-project>_ibshi_net -e DATABASE_URL=... -e JWT_SECRET=... ibshi-backend:<nhãn ngày>
# B4 — đọc kết quả healthcheck do chính Docker chấm (backend start-period 20s, frontend 15s)
docker inspect --format "{{.State.Health.Status}}" thu_backend
docker inspect --format "{{json .State.Health}}" thu_backend
# B5 — gọi tay đúng endpoint healthcheck gọi
docker exec thu_backend wget -qO- http://127.0.0.1:5005/health
# B6 — dọn. Chỉ khi B4+B5 xanh mới up -d
docker rm -f thu_backend
```

### 2.5 Hai điểm nhỏ nhưng có thật

- **`frontend/.dockerignore` không chặn `.env.production`.** Chỉ có 3 mẫu `.env`, `.env.local`, `.env.*.local` (dòng 5-7). Tên `.env.production` không khớp mẫu nào, mà `Dockerfile` dòng 19 là `COPY . .`. **Hiện chưa rò rỉ gì** — tệp đó chỉ chứa đúng 1 biến `NEXT_PUBLIC_API_URL` vốn công khai theo thiết kế Next.js. Nhưng ngày nào có người thêm một bí mật vào đó, nó nằm **vĩnh viễn trong tầng ảnh** và `docker history` đọc ra được. Sửa: đổi 3 dòng thành `.env*` + `!.env.example` ở **cả hai** `.dockerignore`.
- **Ảnh `postgres:17-alpine` và `nginx:1.27-alpine` có còn trên Docker Hub không — CHƯA KIỂM ĐƯỢC** (daemon không chạy). Kiểm trước ngày lên: `docker manifest inspect postgres:17-alpine` và `docker manifest inspect nginx:1.27-alpine`. Nếu thẻ đã bị gỡ thì `up` chết ngay bước kéo ảnh.

---

## PHẦN 3 — BIẾN MÔI TRƯỜNG

### 3.1 Bảng đầy đủ

Lớp: **[C]** = docker-compose tiêu thụ · **[B]** = backend đọc lúc chạy · **[S]** = chỉ dùng lúc seed · **[F]** = frontend, **build-time**.

| Tên | Lớp | Dùng ở đâu | Bắt buộc? | Mặc định | Lệnh sinh |
|---|---|---|---|---|---|
| `POSTGRES_USER` | C | compose → service postgres | Không | `ibshi` | — |
| `POSTGRES_PASSWORD` | C | compose dòng 21, cú pháp `:?` | **BẮT BUỘC** — thiếu là `docker compose up` **dừng ngay** | không có | `openssl rand -base64 36 \| tr -d '/+=' \| cut -c1-40` |
| `POSTGRES_DB` | C | compose → service postgres | Không | `ibshi_procurement` | — |
| `JWT_SECRET` | C+B | compose dòng 49 `:?`; `app.js:15-19` → `process.exit(1)`; ký JWT, ký cookie, **và dự phòng cho CSRF** | **BẮT BUỘC — chặn ở HAI nơi** | không có | `openssl rand -hex 64` |
| `JWT_EXPIRES_IN` | C+B | `authController.js:70`, compose dòng 50 | Không | `8h` | — |
| `ALLOWED_ORIGINS` | C+B | CORS, `app.js:81` | Không (nhưng **PHẢI điền**) | compose dòng 51 = **`http://localhost` — SAI cho production** | — |
| `HTTP_PORT` | C | compose dòng 87 | Không | `80` | — |
| `HTTPS_PORT` | C | compose dòng 88 | Không | `443` | — |
| `DATABASE_URL` | B | `app.js:15-19` + `lib/prisma.js:12-16` → cả hai `process.exit(1)` | **BẮT BUỘC** | compose dòng 48 **tự ghép** từ `POSTGRES_*` | — |
| `NODE_ENV` | B | logger, CSRF, cookie | — | compose dòng 46 **đặt cứng `production`** | — |
| `PORT` | B | `app.js:296` | Không | compose dòng 47 đặt cứng `5005` | — |
| `TRUST_PROXY` | B | `app.js:51-52`, cho express-rate-limit đọc đúng IP | Không | compose dòng 52 **đặt cứng `'1'`** | — |
| `CSRF_SECRET` | B | `csrfProtection.js:10` | Không | **lặng lẽ dùng lại `JWT_SECRET`** | `openssl rand -hex 64` |
| `LOG_LEVEL` | B | `logger.js:23` | Không | `info` khi production, `debug` khi khác | — |
| `LOG_FILE` | B | `logger.js:25` | Không | trống (log ra stdout) | — |
| `LOG_PRETTY` | B | `logger.js:24` | Không | trống | — |
| `RECON_ALERTS_JSON_PATH` | B | `alertsController.js:23`, trang `/alerts` | Không | đường dẫn mặc định **giải ra NGOÀI container** → `/alerts` trả **HTTP 503** | — |
| `API_BASE_URL` | B | `bidQuoteUploadController.js:24` | Không | **BIẾN CHẾT** — được gán rồi bỏ đó, không dòng nào dùng | — |
| `ADMIN_INIT_PASSWORD` | S | `run_seed.js:21` · `prisma/seed.ts:20` | Không truyền qua compose | **`run_seed.js` lặng lẽ dùng mật khẩu yếu gán cứng** · `seed.ts` thì throw | `openssl rand -base64 24` |
| `NEXT_PUBLIC_API_URL` | F | 10 tệp `frontend/src` + `next.config.ts:12-14` | **BUILD-TIME** | compose dòng 66 truyền **chuỗi rỗng** | — |
| `MAX_FILE_SIZE_MB` | — | **KHÔNG NƠI NÀO ĐỌC** | — | có trong `backend/.env.example` — đặt cũng vô tác dụng | — |

**Chỉ có ĐÚNG HAI biến làm backend chết ngay lúc khởi động: `JWT_SECRET` và `DATABASE_URL`** (`app.js:15-19`: `REQUIRED_ENV = ['JWT_SECRET','DATABASE_URL']` → `logger.fatal` + `process.exit(1)`). Mọi biến còn lại đều có mặc định và **hỏng âm thầm**.

**`ALLOWED_ORIGINS` là bẫy im lặng nguy hiểm nhất.** Quên điền thì stack VẪN LÊN BÌNH THƯỜNG (không như `JWT_SECRET` có `:?` chặn lại), nhưng trình duyệt nhân viên truy cập bằng domain thật sẽ bị CORS chặn ở mọi lời gọi API. Triệu chứng ban đầu trông giống lỗi đăng nhập. Kiểm sau khi up:
```bash
# [TRÊN MÁY CHỦ] Dòng log app.js:301 in ra { port, origins } — đối chiếu bằng mắt
docker compose logs backend | grep 'backend started'
```

### 3.2 Đối chiếu hai chiều với `.env.example`

Em **đã xác nhận lại**: `.env.example` ở gốc có **đúng 8 biến** — `POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, JWT_SECRET, JWT_EXPIRES_IN, ALLOWED_ORIGINS, HTTP_PORT, HTTPS_PORT`. Khớp 100% với 8 biến `docker-compose.yml` cần.

**Chiều (a) — mã ĐỌC mà `.env.example` gốc THIẾU.** Nhánh 3 nói 8, **nhánh kiểm bác: con số đúng là 10** khi so với 13 biến mà `backend/src` đọc: `API_BASE_URL, CSRF_SECRET, DATABASE_URL, LOG_FILE, LOG_LEVEL, LOG_PRETTY, NODE_ENV, PORT, RECON_ALERTS_JSON_PATH, TRUST_PROXY`. Nhánh 3 nhét thêm 2 biến không thuộc phép so sánh (`ADMIN_INIT_PASSWORD` là của seed, `NEXT_PUBLIC_API_URL` là của frontend) và **bỏ sót 4 biến thật sự thiếu**, trong đó có `DATABASE_URL` — 1 trong 2 biến bắt buộc.

> **GIẢM NHẸ QUAN TRỌNG:** nếu chạy bằng **Docker**, compose tự cấp `DATABASE_URL` (dòng 48), `NODE_ENV` (46), `PORT` (47), `TRUST_PROXY` (52). Vậy lỗ hổng **thực tế ở đường Docker là 6 biến**: `API_BASE_URL, CSRF_SECRET, LOG_FILE, LOG_LEVEL, LOG_PRETTY, RECON_ALERTS_JSON_PATH`. Chạy trần không Docker thì thiếu cả 10.

**Chiều (b) — `.env.example` CÓ mà mã không đọc:** đúng **1 biến** — `MAX_FILE_SIZE_MB` trong `backend/.env.example`. Grep toàn `backend/src`, `backend/prisma`, `frontend/src`, `docker-compose.yml`, `ecosystem.config.js` → 0 kết quả. Đặt vào tưởng chỉnh được giới hạn upload, thực tế **giới hạn nằm cứng trong mã**.

**Ba tệp `.env.example` mâu thuẫn nhau và không tệp nào đủ:** `.env.example` (8 biến, lớp compose) · `backend/.env.example` (7 biến, thiếu `TRUST_PROXY`, thừa `MAX_FILE_SIZE_MB=10`) · `backend/.env.production.example` (8 biến, phần chú thích lại ghi giới hạn upload là **30MB**). Người triển khai không biết chép tệp nào.

**Soát rò rỉ ở lớp tệp `.env`: SẠCH.** 10 tệp `.env*` trong kho: 7 bị ignore, 3 tracked đều là `.example` (đúng chủ ý), **0 tệp `.env` thật bị commit**. `git check-ignore -v` xác nhận `.gitignore:31` chặn `.env`, `backend/.gitignore:3` chặn `backend/.env`, `frontend/.gitignore:34` chặn `frontend/.env*`.

> **NHƯNG ĐỪNG YÊN TÂM VỘI.** Nhánh kiểm bác cách nói "không có cảnh báo đỏ": **bí mật đã lọt ra ngoài qua ĐƯỜNG KHÁC — 4 tệp KHÔNG PHẢI `.env` đang được git theo dõi trong kho công khai có mật khẩu chữ rõ** (chi tiết ở mục Rủi ro). Nhánh 3 chỉ đếm 2 tệp, **đã bị bác: con số đúng là 4**.

### 3.3 Mục `NEXT_PUBLIC_*` — LỖI CHẶN GO-LIVE

**Đây là lỗi nghiêm trọng nhất về biến môi trường, 3 nhánh cùng phát hiện độc lập.**

`docker-compose.yml` dòng 64-66 truyền build arg `NEXT_PUBLIC_API_URL: ''` (chuỗi rỗng — **ý đồ đúng**: dùng đường dẫn tương đối `/api` vì nginx đã proxy). `frontend/next.config.ts:13` dùng toán tử `??` nên **giữ nguyên chuỗi rỗng**.

Nhưng **9 tệp** trong `frontend/src` dùng toán tử `||`:
`app/alerts/page.tsx:20` · `app/alerts/_components/MarkResolvedButton.tsx:7` · `app/duyet/page.tsx:325` · `components/CreateRfqModal.tsx:19` · `components/ImportRfqBatchModal.tsx:18` · `components/EnterVendorQuoteModal.tsx:14` · `components/ErrorBoundary.tsx:36` · `components/bid/BidRowActions.tsx:9` · `components/mua-hang/TrangVatTu.tsx:33`.

Chuỗi rỗng là **falsy** trong JavaScript. Chứng minh bằng node: `'' || 'http://localhost:5005'` → `"http://localhost:5005"`; `'' ?? 'http://localhost:5005"` → `""`. Chỉ `frontend/src/lib/api.ts:10` dùng `??` nên đúng.

**Hậu quả:** trình duyệt của nhân viên sẽ gọi `http://localhost:5005` — tức gọi vào **CHÍNH MÁY NHÂN VIÊN**, không phải máy chủ. Lại còn bị chặn vì nội dung hỗn hợp khi trang phục vụ qua HTTPS. Các trang `/alerts`, `/duyet`, TrangVatTu, mọi modal tạo RFQ và nhập báo giá sẽ chết. **Lỗi hiện lốm đốm — chỗ được chỗ không** (vì `lib/api.ts` vẫn chạy đúng) — rất dễ chẩn đoán nhầm là lỗi mạng công ty.

**BIẾN NEXT_PUBLIC_* BỊ NƯỚNG VÀO GÓI JS LÚC BUILD.** Nó bị nướng ở **hai tầng**: (1) `next.config.ts` dòng 11-14 khai khối `env:`; (2) mọi tiền tố `NEXT_PUBLIC_` của Next.js vốn đã bị thay bằng hằng chuỗi lúc biên dịch. Stage runtime **không** có biến này; compose dòng 71-74 cũng chỉ truyền `NODE_ENV`, `PORT`, `HOSTNAME` cho frontend.
> **Đổi địa chỉ API sau khi build KHÔNG có tác dụng. Phải `docker compose build frontend` lại. Thêm `NEXT_PUBLIC_API_URL` vào khối `environment:` của service frontend là VÔ ÍCH.**

**Số biến `NEXT_PUBLIC_*`:** trong `frontend/src` (mã chạy thật) là **1**. Nhánh 3 nói "toàn kho = 1" — **nhánh kiểm bác: toàn kho là 4** (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_USE_MOCK`), 3 cái thừa nằm trong `LONG_TERM_ROADMAP.md` và 2 tệp `TEMPLATE.md` của skill app-builder. **Anh cần biết `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` chỉ là ví dụ trong tệp mẫu — hệ này KHÔNG dùng Clerk.** Kết luận triển khai của nhánh 3 vẫn đúng, chỉ sai phạm vi.

**Hai cách sửa, chọn một, không làm nửa vời:**
- **Cách A (an toàn hơn, không đụng mã):** đặt `NEXT_PUBLIC_API_URL=https://<domain-thật>` trong `.env`, sửa `docker-compose.yml:66` thành `NEXT_PUBLIC_API_URL: ${NEXT_PUBLIC_API_URL}`, rồi build lại frontend.
- **Cách B (đúng ý đồ gốc):** đổi 9 tệp từ `||` sang `??`, giữ nguyên chuỗi rỗng. Hoặc mẹo một ký tự: đặt `NEXT_PUBLIC_API_URL: '/'` — là giá trị thật nên `||` cũng không rơi.

```bash
# [TRÊN MÁY CHỦ] Kiểm sau khi build — PHẢI ra 0 kết quả
docker compose run --rm --entrypoint sh frontend -c "grep -rl 'localhost:5005' .next/static | head"
```
Kiểm bằng mắt: mở trình duyệt vào domain thật, mở tab Network, bấm `/duyet`, xem lời gọi API đi tới đâu — **không được thấy `localhost:5005`**.

### 3.4 Hai biến mã dùng nhưng compose không truyền

- **`CSRF_SECRET`** — `csrfProtection.js:10` là chuỗi dự phòng ba tầng: `process.env.CSRF_SECRET || process.env.JWT_SECRET || 'CHANGE_ME_LOCAL_DEV_ONLY'`. Vì `JWT_SECRET` **luôn có** (bắt buộc `:?`), CSRF sẽ dùng `JWT_SECRET` chứ **KHÔNG rơi xuống giá trị dev**. Cảnh báo ở dòng 12-14 chỉ bật ở nấc thứ ba nên **anh sẽ không biết mình đang dùng chung một khoá cho hai việc**.
  > Nhánh 6 xếp đây là "biến thiếu gây hậu quả" — **nhánh kiểm bác: đây là điểm cần siết chứ không phải lỗi chặn triển khai**. Hậu quả thật: khi xoay `JWT_SECRET` theo mục "Rotate JWT secret" trong README, khoá CSRF đổi theo, **mọi phiên đang mở nhận 403 ở mọi POST/PATCH/DELETE cùng lúc** — trông giống hệ thống chết chứ không giống việc xoay khoá. Sửa: thêm `CSRF_SECRET: ${CSRF_SECRET:-}` vào khối environment của backend.
- **`ADMIN_INIT_PASSWORD`** — đây mới là biến thiếu gây hậu quả thật. Xem mục 1.7.

### 3.5 `RECON_ALERTS_JSON_PATH` — trang `/alerts` sẽ 503

`alertsController.js` dòng 16-19: `DEFAULT_JSON_PATH = path.resolve(__dirname, '../../../../IBSHI/mua-hang/_index/project_reconciliation.json')`. Trong image, mã nằm ở `/app/src` nên `path.resolve` ra `/IBSHI/mua-hang/_index/project_reconciliation.json` — **không tồn tại trong image**. Dòng 35-39 ném lỗi `statusCode: 503`. Compose cũng không mount tệp đó (service backend chỉ có `uploads:/app/uploads`).

**Muốn dùng `/alerts` phải làm HAI việc:** (1) thêm bind mount `./đường/dẫn/project_reconciliation.json:/app/data/project_reconciliation.json:ro`; (2) đặt `RECON_ALERTS_JSON_PATH=/app/data/project_reconciliation.json`. Nếu chưa cần, **ghi rõ vào tài liệu bàn giao là tính năng này CHƯA chạy được**, để không ai tưởng hệ thống hỏng.

---

## PHẦN 4 — TRÌNH TỰ TRIỂN KHAI LẦN ĐẦU

> `deploy/README.md` có 6 bước đánh số (dòng 38, 46, 63, 93, 102, 112). Chú thích đầu `docker-compose.yml` chỉ có 5 bước, **BỎ HẲN bước SSL và bỏ cờ `-e ADMIN_INIT_PASSWORD`**. **Chỉ dùng `deploy/README.md` làm trình tự chính thức**, đừng làm theo chú thích compose.

### BƯỚC 0 — Kiểm điều kiện tiên quyết trên máy chủ (CHƯA AI KIỂM ĐƯỢC)
```bash
# [TRÊN MÁY CHỦ]
uname -m                                   # arm64 hay x86_64
docker compose version                     # phải có Compose v2
df -h /                                    # dung lượng trống
curl -sI https://registry.npmjs.org        # phải ra được, nếu không thì không build được
free -m                                    # dưới 4 GB RAM phải bật swap trước — next build ngốn nhất
docker manifest inspect postgres:17-alpine >/dev/null && echo "anh postgres OK"
docker manifest inspect nginx:1.27-alpine  >/dev/null && echo "anh nginx OK"
```
**Kiểm đã xong:** cả 6 lệnh trả kết quả, không lệnh nào báo lỗi.
> **Không có Docker Engine trên máy chủ thì mọi bước sau đều vô nghĩa.** Đây là điều kiện tiên quyết cho toàn bộ hồ sơ.

### BƯỚC 1 — Clone mã nguồn
```bash
# [TRÊN MÁY CHỦ]
cd /opt
git clone -b du-an-090-va-chuan-hoa-giao-dien <repo-url> ibshi-procurement
cd ibshi-procurement
git log -1 --format='%H %ad %s' --date=iso
```
**Kiểm đã xong:** commit in ra đúng bản anh muốn triển khai.
> **CẢNH BÁO:** `deploy/README.md` dòng 42 ghi `git clone <repo-url>` trơn — clone mặc định lấy **`main`, đang thiếu 29 commit**, commit cuối của main là `2c611de` ngày 18/08. Phải có cờ `-b`, hoặc gộp nhánh vào main trước.
> **Trước khi clone, ở máy dev:** xử lý 14 mục chưa commit (6 sửa + 8 mới, trong đó `backend/src/controllers/bidAnalysisController.js` là **mã sản phẩm đang sửa dở**) và **tạo một nhãn git** kiểu `production-20260903` tại commit sẽ triển khai — nếu không, mục R3 "lùi về nhãn trước" không có đích để trỏ. Theo luật của dự án, **chỉ push khi anh ra lệnh**.

### BƯỚC 2 — Chặn rò rỉ chứng chỉ (LÀM TRƯỚC BƯỚC 3, KHÔNG ĐƯỢC ĐẢO)
```bash
# [TRÊN MÁY CHỦ]
printf 'deploy/nginx/certs/*\n!deploy/nginx/certs/.gitkeep\n' >> .gitignore
git check-ignore -v deploy/nginx/certs/privkey.pem
```
**Kiểm đã xong:** lệnh thứ hai in ra dòng quy tắc khớp.
> **VÌ SAO PHẢI LÀM TRƯỚC:** `git check-ignore` xác nhận `.gitignore` hiện **KHÔNG có luật nào** chặn `pem|crt|.key|certs`. Một lệnh `git add -A` sau khi tạo chứng chỉ là **đẩy khoá riêng của máy chủ lên GitHub công khai**. Với Let's Encrypt còn tệ hơn: khoá gắn với tên miền thật, phải thu hồi chứng chỉ và cấp lại. Hiện chưa có thiệt hại: `git ls-files | grep -iE "\.pem$|\.key$|\.crt$"` ra 0 tệp.

### BƯỚC 3 — Tạo tệp `.env`
```bash
# [TRÊN MÁY CHỦ]
cp .env.example .env
# Sinh giá trị NGAY TRÊN MÁY CHỦ — TUYỆT ĐỐI không tái dùng của dev
openssl rand -hex 64                                    # → JWT_SECRET (128 ký tự hex)
openssl rand -hex 64                                    # → CSRF_SECRET (sinh riêng, KHÁC cái trên)
openssl rand -base64 36 | tr -d '/+=' | cut -c1-40      # → POSTGRES_PASSWORD
```
> **VÌ SAO phải lọc `/ + =` khỏi mật khẩu CSDL:** compose dòng 48 nhét mật khẩu **thẳng vào chuỗi `DATABASE_URL`**. Ký tự `@ : / ? #` sẽ làm hỏng URL.

Điền tối thiểu: `POSTGRES_PASSWORD`, `JWT_SECRET`, và **`ALLOWED_ORIGINS` = domain thật, bỏ localhost** (mục S4). Xem tệp `.env.example` mới ở phần cuối hồ sơ này.
```bash
# [TRÊN MÁY CHỦ] Kiểm đã xong
docker compose config --quiet && echo "D1 PASS"
git ls-files .env        # PHẢI RỖNG
git status --short deploy/nginx/certs/   # PHẢI RỖNG
```
> Hiện trạng hôm nay: `ls .env` → **No such file or directory** (em đã xác nhận lại), nên `docker compose config` đang báo `required variable POSTGRES_PASSWORD is missing a value` — **mục D1 hôm nay FAIL**. Đây là lỗi *nội suy biến*, không phải lỗi cú pháp YAML: nạp biến giả vào thì config in đủ 4 dịch vụ và mã thoát 0.

### BƯỚC 4 — CHỨNG CHỈ SSL

**HIỆN TRẠNG: `deploy/nginx/certs/` chỉ có `.gitkeep` (126 byte). Em đã xác nhận lại — 0 tệp chứng chỉ.**

`nginx` bắt buộc **đúng 2 tên tệp**, khai ở **`deploy/nginx/conf.d/ibshi.conf` dòng 37-38** (em đã xác nhận lại đường dẫn — tệp nằm trong thư mục con `conf.d/`, **không phải** `deploy/nginx/ibshi.conf` như một nhánh viết nhầm):
```
ssl_certificate     /etc/nginx/certs/fullchain.pem;
ssl_certificate_key /etc/nginx/certs/privkey.pem;
```
Compose mount `./deploy/nginx/certs:/etc/nginx/certs:ro` (chỉ đọc). Vậy anh phải đặt **đúng 2 tệp, đúng tên**, vào thư mục **HOST** `deploy/nginx/certs/`:
- `deploy/nginx/certs/fullchain.pem` (certificate + chuỗi CA)
- `deploy/nginx/certs/privkey.pem` (khoá riêng)

**Thiếu 2 tệp này thì container nginx CHẾT NGAY khi khởi động** và lặp restart vì `restart: unless-stopped`. Compose chỉ map cổng 80/443 qua nginx, nên **nginx chết là toàn hệ thống không truy cập được từ ngoài**, dù backend và frontend vẫn khoẻ. Đây là **mục chặn go-live số một**.

#### ĐƯỜNG 1 — Tự ký (mạng nội bộ, không có tên miền công khai)
```bash
# [TRÊN MÁY CHỦ]
openssl req -x509 -nodes -days 825 -newkey rsa:2048 \
  -keyout deploy/nginx/certs/privkey.pem \
  -out deploy/nginx/certs/fullchain.pem \
  -subj "/CN=procurement.ibshi.local" \
  -addext "subjectAltName=DNS:procurement.ibshi.local,IP:<IP-máy-chủ>"
chmod 600 deploy/nginx/certs/privkey.pem
openssl x509 -in deploy/nginx/certs/fullchain.pem -noout -text | grep -A1 "Subject Alternative Name"
```
> **LỆNH TRONG README (dòng 71-77) THIẾU `subjectAltName`** — chỉ có `-subj "/CN=..."` và `-days 365`. Chrome, Edge, Firefox đời mới **bỏ hẳn trường CN, chỉ đọc SAN** → chứng chỉ đó bị từ chối với `ERR_CERT_COMMON_NAME_INVALID`, không có nút bỏ qua ổn định. **Dùng bản có `-addext` ở trên.**

#### ĐƯỜNG 2 — Let's Encrypt (BẮT BUỘC có tên miền THẬT trên Internet)
Điều kiện README **không ghi**: phải có tên miền công khai (vd `procurement.ibshi.com.vn`), bản ghi A trỏ về IP công khai của máy chủ, và cổng 80 mở từ Internet vào.
> **`procurement.ibshi.local` KHÔNG THOẢ.** Đuôi `.local` không phải TLD công khai, **Let's Encrypt từ chối cấp**. Lệnh `certbot certonly --standalone -d procurement.ibshi.local` trong README **sẽ hỏng** — và hỏng lúc nginx đang bị `docker compose stop`, tức hệ đang tắt mà chứng chỉ vẫn không có.
```bash
# [TRÊN MÁY CHỦ] Xác nhận trước
dig +short <tên-miền>          # phải ra đúng IP máy chủ
sudo ss -lntp | grep :80       # cổng 80 phải trống
# Cấp chứng chỉ
docker compose stop nginx
sudo certbot certonly --standalone -d <tên-miền-thật>
sudo cp /etc/letsencrypt/live/<tên-miền-thật>/fullchain.pem deploy/nginx/certs/
sudo cp /etc/letsencrypt/live/<tên-miền-thật>/privkey.pem   deploy/nginx/certs/
docker compose up -d nginx
```
Nếu máy chủ trong LAN không ra Internet nhưng vẫn có tên miền thật: phải dùng thử thách DNS-01 (`certbot certonly --manual --preferred-challenges dns -d ...`).

**GIA HẠN — CHƯA CÓ, cần dựng.** Chứng chỉ Let's Encrypt hết hạn sau **90 ngày**. Trong kho **không có hook/cron/systemd timer nào cho `certbot renew`**. Đúng ngày thứ 90 toàn bộ người dùng bị chặn ở màn hình cảnh báo bảo mật, không ai biết vì sao.
```bash
# [TRÊN MÁY CHỦ] Thêm vào cron hàng tháng
certbot renew \
  --pre-hook  "docker compose -f /opt/ibshi-procurement/docker-compose.yml stop nginx" \
  --post-hook "cp /etc/letsencrypt/live/<tên-miền>/{fullchain,privkey}.pem /opt/ibshi-procurement/deploy/nginx/certs/ && docker compose -f /opt/ibshi-procurement/docker-compose.yml up -d nginx"
```
**Ghi ngày hết hạn vào lịch.**

**Kiểm đã xong bước 4:** `ls -la deploy/nginx/certs/` thấy đủ **2 tệp `.pem`**; `git status --short deploy/nginx/certs/` **rỗng**.
> Mount là `:ro` nên phải tạo tệp **TRƯỚC** `docker compose up -d`. Sửa tệp trên host xong phải `docker compose restart nginx` — mount ro không tự nạp lại.

### BƯỚC 5 — Build và khởi động
```bash
# [TRÊN MÁY CHỦ]
docker compose build
docker tag ibshi-backend:latest  ibshi-backend:$(date +%Y%m%d-%H%M)   # cần thêm khoá image: vào compose trước
docker tag ibshi-frontend:latest ibshi-frontend:$(date +%Y%m%d-%H%M)
docker compose up -d
docker compose ps
docker compose logs -f
```
**Kiểm đã xong:** `docker compose ps` cho **3 container hiện `(healthy)`** — postgres, backend, frontend — **và nginx hiện `Up`**.
> **README và checklist mục D5 đều ghi "4 service đều healthy" — SAI.** `nginx:1.27-alpine` là ảnh kéo về và compose **không khai healthcheck** cho nó, nên nginx **không bao giờ hiện `healthy`**. Chờ đủ 4 healthy là **chờ vô hạn**. Kiểm nginx bằng cách khác:
```bash
# [TRONG CONTAINER]
docker compose exec nginx nginx -t     # kiểm cú pháp + đọc được chứng chỉ
```
> Thêm: chỉ backend có `depends_on: postgres: condition: service_healthy`. frontend và nginx dùng `depends_on` trần → **nginx có thể lên trước backend và trả 502 vài giây đầu — đây là bình thường, không phải hỏng**.
> Cảnh báo thứ hai: healthcheck backend gọi `/health`, mà `app.js:126-127` trả **HTTP 200 cả khi CSDL đứt** (chỉ đổi trường `status` thành `"degraded"`). Vậy **backend có thể báo healthy trong khi mất kết nối CSDL**.

### BƯỚC 6 — Migration hoặc nạp dữ liệu
Theo quyết định ở mục 1.6. Kiểm trước bằng lệnh ở mục 1.5, rồi kiểm sau bằng 7 lệnh ở mục 1.8.

### BƯỚC 7 — Seed tài khoản quản trị
Lệnh ở mục 1.7. **Bắt buộc có cờ `-e`.**
> Lưu ý: cách truyền của README (`docker compose exec -e ADMIN_INIT_PASSWORD="..."`) **ghi mật khẩu vào lịch sử shell của máy chủ**. Xoá dòng đó khỏi history sau khi xong.

**Ngay sau seed:** đăng nhập `/settings`, **ĐỔI MẬT KHẨU** (mục S9), rồi **tạo tài khoản ADMIN thứ hai** (mục S10). Chạy lại seed **không** đổi được mật khẩu.

### BƯỚC 8 — Nghiệm thu
```bash
# [TRÊN MÁY CHỦ]
curl -k https://<tên-miền>/health
# Kỳ vọng: {"status":"ok","db":"connected","env":"production",...}
docker compose exec backend printenv NODE_ENV TRUST_PROXY JWT_EXPIRES_IN ALLOWED_ORIGINS
# (ĐỪNG in JWT_SECRET hay DATABASE_URL ra màn hình chung)
BASE_URL=https://<tên-miền> USERNAME=hungth PASSWORD='<mật khẩu thật>' ./deploy/uat/smoke_test.sh
```
**Kiểm đã xong:** `/health` trả `status: ok` **và `env: production`**; smoke_test in PASS cho cả 19 phép kiểm.
> **BA TRỞ NGẠI của `smoke_test.sh`, phải sửa trước khi chạy:** (a) **0/6 lệnh curl có cờ `-k`** — với chứng chỉ tự ký, curl trả lỗi chứng chỉ; script có `set -e` ở dòng 8 nên **thoát im lặng, không in một dòng nào** — rất dễ tưởng hệ hỏng. Thêm `-k` vào 6 lệnh curl (dòng 23, 47, 55, 68, 111, 120). (b) Mặc định `BASE_URL=http://localhost:5005`, nhưng compose **cố ý không map cổng backend ra host** → địa chỉ đó không tồn tại. (c) Script **không nằm trong image nào** (build context của backend là `./backend`), phải chạy từ host, và máy chạy cần có **python3**. An toàn: mọi phép kiểm đều là GET hoặc login, mà `/auth/login` nằm trong `CSRF_SKIP_PATHS` nên không vướng CSRF.

### 4.9 Bản đồ định tuyến nginx — và 3 điểm cần biết

`ibshi.conf` có **7 khối `location`** (dòng 15, 54, 61, 67, 78, 85, 92) — **6 trong khối HTTPS:443, 1 trong khối HTTP:80**. (Nhánh 2 nói 6, **nhánh kiểm bác: tổng cả tệp là 7**.)

| Dòng | Location | Đích | Ghi chú |
|---|---|---|---|
| 15 | `= /health` (cổng 80) | trả chuỗi `ok` | **NGHI LÀ MÃ CHẾT** — xem dưới |
| 54 | `= /health` | backend | không rate limit, `access_log off` |
| 61 | `= /api/v1/auth/login` | backend | `limit_req zone=login_limit burst=5 nodelay` |
| 67 | `/api/` | backend | `limit_req zone=api_limit burst=50 nodelay`, `proxy_request_buffering off`, timeout 300s |
| 78 | `/uploads/` | backend | không rate limit, có `proxy_cache_valid 200 1h` |
| 85 | `/_next/static/` | frontend | `Cache-Control immutable` 1 năm |
| 92 | `/` | frontend | |

**Ba điểm cần biết (chưa chạy nginx thật để xác nhận vì Docker không chạy):**
1. **`location = /health` ở cổng 80 nghi là mã chết.** `return 301 https://$host$request_uri;` đặt ở **cấp server** chạy ở pha *server rewrite*, xảy ra **TRƯỚC** pha chọn location → mọi yêu cầu HTTP kể cả `/health` đều nhận 301. Kiểm sau khi lên: `curl -sI http://<tên-miền>/health`. Nếu cần `/health` trên cổng 80 cho bộ cân bằng tải thì chuyển redirect vào trong `location / { return 301 ...; }`.
2. **Header bảo mật bị mất ở `/_next/static/`.** Theo luật kế thừa `add_header` của nginx, khai `add_header` trong location **HUỶ toàn bộ** `add_header` cấp server → 5 header (HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy) biến mất trên đường dẫn đó.
3. **`proxy_cache_valid 200 1h` ở `/uploads/` vô tác dụng** — `grep -rn 'proxy_cache_path' deploy/nginx/` ra **rỗng**, không có vùng cache nào được khai.

**Giới hạn tải lên có BỐN con số khác nhau:** nginx **35M** (`nginx.conf:29`, khối http, áp toàn bộ) · multer **30MB** (`uploadQuoteMiddleware.js:38`, `procurementRoutes.js:101`) · multer **15MB** (`uploadMiddleware.js:26`, đường upload PR) · tài liệu ghi **10MB** qua biến không ai đọc. **Hệ quả thật:** tệp 16-30 MB đi qua đường upload PR **không** bị 413 của nginx mà bị multer từ chối — thông báo lỗi khác hẳn bảng Troubleshooting của README, người hỗ trợ sẽ chỉnh `client_max_body_size` mãi không ăn thua. Mục N4 chỉ thử tệp 5MB nên không phát hiện ra.

**Rate limit hai tầng:** nginx (login 1r/s burst 5 = ~900 lần/15 phút; api 20r/s burst 50) — **backend mới là hàng rào chặt hơn** (login 5 lần sai/15 phút, api 200/60s, upload 20/10 phút, đều lưu **trong bộ nhớ**). Compose đặt `TRUST_PROXY: '1'` và `_proxy_params.conf` có `X-Forwarded-For` nên backend đếm đúng IP người dùng.
> **Nếu chạy backend NGOÀI Docker** (lối launchd/PM2) thì `backend/.env` **KHÔNG có `TRUST_PROXY`** → express-rate-limit đếm IP của nginx, **cả 20 người dùng chung MỘT rổ**, một người gõ sai là cả phòng bị khoá.

### 4.10 CẢNH BÁO — Chế độ "staging HTTP" trong README sẽ hỏng câm

`deploy/README.md` dòng 123-135 mời gọi chạy staging bằng HTTP (đổi tên `ibshi.conf` ↔ `ibshi-staging.conf.disabled` rồi `docker compose restart nginx`). **Lệnh đó hợp lệ về mặt tệp, nhưng hệ sẽ hỏng vì lý do khác.**

Compose dòng 46 đặt **cứng** `NODE_ENV: production`. `csrfProtection.js` dòng 25 và 36: `cookieName: isProd ? '__Host-ibshi_csrf' : 'ibshi_csrf'`, `secure: isProd ? true : false`. **Tiền tố `__Host-` theo chuẩn BẮT BUỘC đi kèm `Secure`, mà `Secure` chỉ gửi qua HTTPS** → chạy staging trên `http://<ip>` thì trình duyệt **vứt thẳng** cookie CSRF.

**Triệu chứng:** trang vẫn LOAD BÌNH THƯỜNG, danh sách vẫn hiện (GET được miễn CSRF), đăng nhập vẫn được (backend còn nhận thẻ Bearer). Nhưng **mọi POST/PATCH/DELETE trả 403** "CSRF token không hợp lệ hoặc thiếu". **Nghiệm thu bằng mắt rất dễ tưởng "chạy tốt" rồi go-live mới vỡ.**

Đây đúng lớp lỗi **R-18** đã ghi trong `DEVOPS_NOTES.md` — lần trước là `SameSite=None` thiếu `Secure`, ẩn **2,5 tháng** vì anh dùng Safari còn người dùng dùng Chrome.
> **Khuyến nghị: KHÔNG dùng staging HTTP để nghiệm thu luồng ghi.** Dựng chứng chỉ tự ký (30 giây) rồi chạy thẳng HTTPS. Và **nghiệm thu phải thử ít nhất Chrome**, đừng chỉ tin curl.

### 4.11 CẢNH BÁO BẢO MẬT — thẻ đăng nhập rò vào nhật ký nginx

`authMiddleware.js:17-19` nhận JWT từ `req.query.token` (chú thích "download links only — backward compat"). `nginx.conf:16-20` khai `log_format main` có `"$request"` — tức **đường dẫn kèm toàn bộ chuỗi truy vấn**, và `access_log` bật cho mọi vị trí trừ `/health`.

**Kết quả:** mỗi lần người dùng bấm tải tệp, một JWT **còn hiệu lực 8 tiếng** nằm nguyên văn trong `/var/log/nginx/access.log`, đổ vào volume `nginx_logs`. **Ai đọc được log là mạo danh được người dùng đó suốt 8 tiếng, không cần mật khẩu.**

Hướng xử: thêm `access_log off;` cho khối `location /uploads/` và tuyến tải tệp, **hoặc** bỏ nhánh `?token=` trong `authMiddleware.js`, **hoặc** lọc chuỗi truy vấn khỏi `log_format`. Nếu chưa kịp sửa mã, chí ít đặt chu kỳ xoay và xoá nhật ký nginx ngắn.

---

## PHẦN 5 — LÙI LẠI KHI HỎNG

> **Ba tình huống dưới đây viết cho stack Docker trên máy chủ.** Hệ đang chạy ở máy anh là launchd, nên phần trong ngoặc là cách làm tương ứng nếu máy chủ hoá ra cũng là máy Mac chạy launchd.

### TÌNH HUỐNG 1 — Migration chạy dở rồi lỗi

**Thời gian: dưới 1 phút nếu chỉ sửa sổ sách. Nếu phải phục hồi → xem tình huống 3.**
**Mất dữ liệu: 0 nếu chỉ sửa sổ sách.**

```bash
# [TRÊN MÁY CHỦ] B1 — chặn ghi mới (dưới 5 giây)
docker compose stop backend frontend
# (launchd: launchctl unload ~/Library/LaunchAgents/com.ibshi.vattu.backend.plist)
```
```bash
# [TRONG CONTAINER] B2 — xem trạng thái
docker compose exec backend npx prisma migrate status
```
```bash
# [TRONG CONTAINER] B3 — soi dòng kẹt. Dòng có finished_at NULL và rolled_back_at NULL là migration kẹt nửa chừng
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -c "SELECT migration_name, started_at, finished_at, rolled_back_at, applied_steps_count, left(logs,300) FROM _prisma_migrations ORDER BY started_at;"
```
```bash
# [TRONG CONTAINER] B4 — sửa sổ sách. CHỈ sửa SỔ SÁCH, KHÔNG hoàn tác SQL đã chạy
docker compose exec backend npx prisma migrate resolve --rolled-back <ten_migration>
```

**Migration nào chạy lại được:** xem bảng ở mục 1.2. Ba cái an toàn hoàn toàn (3, 4, 6), cái số 5 phần lớn an toàn, **cái số 7 KHÔNG chạy lại được** (17 DDL / 0 lá chắn, mở đầu bằng 2 câu `DROP CONSTRAINT` không `IF EXISTS` — chạy lần hai gãy ngay câu đầu), cái số 2 chỉ dùng cho CSDL rỗng.

**ĐIỂM CHẾT:** `--rolled-back` chỉ sửa sổ sách. **KHÔNG có tệp `down.sql` hay rollback nào — đếm được 0.** Nếu migration kẹt đã kịp bỏ ràng buộc hoặc đổi cột thì **bắt buộc phải phục hồi từ bản sao lưu**. `--applied` thì ngược lại: đánh dấu đã xong để bỏ qua, chỉ dùng khi **tự tay đã áp đủ SQL bằng psql**.

**Nguy hiểm kèm theo:** Prisma ghi migration lỗi vào `_prisma_migrations` và **KHOÁ mọi lần deploy sau**. Máy chủ đứng ở trạng thái nửa vời: một số bảng đã tạo, một số chưa, seed không chạy được.

### TÌNH HUỐNG 2 — Bản mới lên nhưng ứng dụng không chạy

**Thời gian: dưới 1 phút nếu chỉ khởi động lại. Nếu phải build lại từ git: CHƯA ĐO ĐƯỢC (không dựng được stack), nhưng là `npm ci` 481+449 gói + `prisma generate` 2 lần + `next build` 26 trang.**
**Mất dữ liệu: 0, miễn là bản mới CHƯA kịp chạy migration. Nếu đã chạy thì rơi sang tình huống 1.**

```bash
# [TRÊN MÁY CHỦ] B1 — xem nhật ký
docker compose logs --tail=200 backend
docker compose logs --tail=200 frontend
docker compose logs --tail=200 nginx
# (launchd: tail -f ~/Library/Logs/ibshi-vattu/{backend,frontend,postgres}.log)
```
```bash
# [TRÊN MÁY CHỦ] B2 — khởi động lại (cũng là cách xoá bộ đếm rate-limit trong bộ nhớ, mục R4)
docker compose restart backend frontend
# (launchd: launchctl kickstart -k gui/$(id -u)/com.ibshi.vattu.backend)
```
```bash
# [TRÊN MÁY CHỦ] B3 — LÙI VỀ ẢNH CŨ (chỉ được nếu đã gắn nhãn ở bước 5)
docker tag ibshi-backend:<nhãn ngày cũ> ibshi-backend:latest
docker compose up -d backend
```
```bash
# [TRÊN MÁY CHỦ] B4 — nếu không có ảnh cũ: build lại từ git. CHẬM
git stash -u                    # cây làm việc đang bẩn 14 tệp, không stash thì checkout bị chặn
git checkout <nhãn cũ>
docker compose build
docker compose up -d
```

> **NÓI THẲNG: đường lùi của tình huống 2 hiện nay gần như bằng không.** Không registry, không thẻ ảnh, không ảnh nào tồn tại, Docker daemon còn chưa bật. **Một lệnh `docker compose build` đè lên là bản cũ biến mất vĩnh viễn** (rơi thành `<none>`), muốn quay lại chỉ còn cách build lại từ git — mà git đúng **1 nhãn** và cây làm việc đang bẩn **14 tệp**.
> **Việc phải làm để có đường lùi:** thêm khoá `image:` vào compose, gắn nhãn ngày trước mỗi lần build, và với bản lên production thì `docker save ibshi-backend:latest | gzip > ~/anh-cu/backend-$(date +%Y%m%d).tar.gz` để có **tệp rời**. Gắn git tag cho **mọi** bản lên production.

### TÌNH HUỐNG 3 — Phục hồi từ bản sao lưu

**Thời gian: pg_dump đo thật 0,62 giây cho CSDL 62 MB (bản nén 4,94 MB, 135.050 dòng SQL). Thời gian NẠP LẠI CHƯA ĐO ĐƯỢC — anh phải tự đo một lần.**
**Mất dữ liệu: đúng bằng khoảng cách tới bản sao lưu gần nhất. Hiện là 154 giờ (6 ngày) hoặc 7 ngày lịch — hai nhánh đo lệch nhau, xem mục phải hỏi. CỘNG THÊM toàn bộ tệp trong `backend/uploads` vì bản dump KHÔNG chứa tệp đính kèm.**

> **BẢN DUMP KHÔNG CÓ `DROP` VÀ KHÔNG CÓ `CREATE DATABASE`.** Đo trên bản dump thật do `backup_pg.sh` sinh: **0 câu DROP, 0 câu CREATE DATABASE, 97 CREATE TABLE, 97 COPY**. Vì script chỉ dùng `--format=plain --no-owner --no-acl --quote-all-identifiers`, không có `--clean --if-exists`, không có `--create`.
> **Nghĩa là lệnh restore ghi trong `deploy/README.md` dòng 156-160 chạy nguyên văn SẼ HỎNG** — đổ vào CSDL đang có dữ liệu là **lỗi trùng khoá hàng loạt**, để lại CSDL nửa cũ nửa mới, **tệ hơn cả trước khi restore**. **Bắt buộc phải tạo CSDL rỗng rồi mới đổ vào.**

```bash
# [TRÊN MÁY CHỦ] B1 — dừng thứ ghi vào CSDL, GIỮ postgres chạy
docker compose stop backend frontend
```
```bash
# [TRONG CONTAINER] B2 — kiểm hết kết nối, PHẢI ra 0
docker compose exec -T postgres psql -U ibshi -d ibshi_procurement -tAc "SELECT count(*) FROM pg_stat_activity WHERE datname='ibshi_procurement' AND pid<>pg_backend_pid();"
```
```bash
# [TRÊN MÁY CHỦ] B3 — PHỤC HỒI VÀO CSDL MỚI, giữ nguyên bản hỏng để còn soi
docker compose exec -T postgres createdb -U ibshi ibshi_phuchoi
gunzip -c /opt/backups/<tên bản dump>.sql.gz | docker compose exec -T postgres psql -U ibshi -d ibshi_phuchoi -v ON_ERROR_STOP=1
```
```bash
# [TRONG CONTAINER] B4 — KIỂM trước khi đổi tên
docker compose exec -T postgres psql -U ibshi -d ibshi_phuchoi -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
docker compose exec -T postgres psql -U ibshi -d ibshi_phuchoi -c "SELECT 'MatCode',count(*) FROM \"MatCode\" UNION ALL SELECT 'ContractDetail',count(*) FROM \"ContractDetail\" UNION ALL SELECT 'Vendor',count(*) FROM \"Vendor\" UNION ALL SELECT 'ma_thong_nhat',count(*) FROM ma_thong_nhat;"
```
Đối chiếu với bảng số dòng mốc ở mục 1.8. Bản sao lưu cũ sẽ **thấp hơn** — đó chính là phần mất.
```bash
# [TRONG CONTAINER] B5 — ĐỔI TÊN khi đã ưng (không còn kết nối nào)
docker compose exec -T postgres psql -U ibshi -d postgres -c 'ALTER DATABASE "ibshi_procurement" RENAME TO "ibshi_hong_20260903";'
docker compose exec -T postgres psql -U ibshi -d postgres -c 'ALTER DATABASE "ibshi_phuchoi" RENAME TO "ibshi_procurement";'
```
```bash
# [TRÊN MÁY CHỦ] B6 — bật lại và xác nhận
docker compose start backend frontend
curl -k https://<tên-miền>/health     # phải ra {"status":"ok","db":"connected",...}
```
```bash
# [TRÊN MÁY CHỦ] B7 — ĐỪNG QUÊN tệp đính kèm, bản dump KHÔNG chứa chúng
docker compose cp <thư mục sao lưu uploads> backend:/app/uploads
```

**Cảnh báo phiên bản psql:** luôn restore bằng psql **cùng đời** với `pg_dump` đã sinh bản dump. Bản dump từ pg_dump 18.3 có lệnh meta `\restrict` ở dòng 5; client psql trong ảnh 17 có hiểu hay không thì **CHƯA KIỂM ĐƯỢC**.

**Cảnh báo lớn nhất về sao lưu:** hiện chỉ có **MỘT bản duy nhất**, nằm trên **chính cái máy chứa CSDL**, và bị gitignore. **Máy hỏng là mất sạch cả CSDL lẫn 13 bản sao lưu cùng lúc.** Biến `REMOTE_BACKUP_DIR` (nhánh rsync sang NAS) chưa đặt. Thêm nữa, thư mục dữ liệu Postgres dev (`backend/pg_data`, 169 MB) **nằm ngay bên trong kho Obsidian** — nếu Obsidian hoặc iCloud đồng bộ thư mục đó trong lúc Postgres đang ghi thì tệp dữ liệu hỏng ở mức không sửa được.

---

## PHẦN 6 — ĐỐI CHIẾU DANH MỤC KIỂM

`deploy/PRE_GOLIVE_CHECKLIST.md`: **58 mục / 9 nhóm** (S12, C7, D6, DB6, N6, V5, U6, R5, DOC5). Điều kiện Go/No-Go đòi: **Section 3-5 OK, và R1, R2, R5, U3, U4, U6 phải pass**.

**Tổng kết: 16/58 đã có hạ tầng hoặc đạt · 15/58 CHƯA CÓ (đo được bằng lệnh) · 27/58 không tự kiểm được trong phiên này.**

### Nhóm 1 — Security (12 mục)

| Mã | Nội dung | Trạng thái |
|---|---|---|
| S1 | JWT_SECRET 64 byte hex | **Không tự kiểm được** — chưa có `.env` gốc. Hạ tầng có: compose:49 `:?` + lệnh sinh trong `.env.example` |
| S2 | JWT_SECRET khác dev | **Không tự kiểm được** — luật cấm chép giá trị để so |
| S3 | POSTGRES_PASSWORD 32+ ký tự | **CHƯA CÓ** |
| S4 | ALLOWED_ORIGINS chỉ domain thật | **CHƯA CÓ, VÀ CÓ BẪY** — mặc định compose là `http://localhost`, quên khai thì hệ lên êm rồi CORS chặn |
| S5 | NODE_ENV=production | **ĐÃ CÓ** — compose:46 đặt cứng. *(Lưu ý: checklist bảo kiểm `backend/.env` — SAI đối tượng khi triển khai Docker)* |
| S6 | TRUST_PROXY=1 | **ĐÃ CÓ** cho lối Docker (compose:52). **CHƯA CÓ** nếu chạy ngoài Docker |
| S7 | SSL cert hợp lệ | **CHƯA CÓ** — 0 tệp trong `deploy/nginx/certs/` |
| S8 | .env không bị commit | **ĐẠT** — 0 tệp `.env` thật bị commit |
| S9 | Đổi mật khẩu admin khỏi mặc định | **CHƯA CÓ BẢO ĐẢM** |
| S10 | Tài khoản admin dự phòng | **CHƯA CÓ** — CSDL đúng 1 tài khoản |
| S11 | Firewall chỉ mở 80/443/22 | **Không tự kiểm được** — chưa có máy chủ |
| S12 | Postgres không lộ cổng 5432 | **ĐẠT** — chỉ 1 khối `ports:` trong compose, thuộc nginx |

> Cảnh báo S12: `docker-compose.dev.yml` **CÓ** map `54321:5432` và `5005` — tệp đó chỉ cho dev, **tuyệt đối không mang lên máy chủ**.

### Nhóm 2 — Code quality (7 mục)
C1 (`npm run build`), C2 (`lint`), C3 (`tsc --noEmit`), C4 (backend nạp routes) — **không tự kiểm được** trong phiên chỉ-đọc; **anh phải tự chạy trước T-1**. C5 (smoke test) — **ĐÃ CÓ hạ tầng** (133 dòng, 19 phép kiểm) nhưng phải sửa 3 chỗ ở mục 4.8. C6 (không còn `console.log` trong frontend) — **ĐẠT, 0 kết quả**. C7 (không có tệp `.test`/scratch trong src) — **ĐẠT, 0 kết quả**.
> Rủi ro C2 trong sổ rủi ro ("Zero test coverage") vẫn mở: `backend/package.json` có `test: vitest run` nhưng **không tìm thấy tệp kiểm thử nào**.

### Nhóm 3 — Docker build (6 mục)
D1 — **FAIL HÔM NAY** (thiếu `.env`), nhưng chỉ là lỗi nội suy biến; sẽ PASS ngay khi tạo `.env`. D2, D3, D4, D6 — **không tự kiểm được**, Docker daemon không chạy. **D5 — theo chữ nghĩa là KHÔNG BAO GIỜ tick được** (nginx không có healthcheck). Sửa câu chữ thành *"3 container healthy (postgres/backend/frontend) + nginx running"*, hoặc thêm healthcheck cho nginx (`ibshi.conf:56` đã có `location /health` proxy sang backend nên endpoint sẵn rồi).

### Nhóm 4 — Database (6 mục)
DB1 — **SAI/CHƯA CÓ**: thiếu 24 bảng. DB2 — **ĐÃ CÓ hạ tầng** nhưng mặc định mật khẩu yếu. DB3 — **CÓ MỘT PHẦN**: 13 bản, mới nhất cách 6-7 ngày; phải chụp bản mới trước khi bấm triển khai. DB4 — **ĐÃ CÓ hạ tầng** (`scripts/backup_pg.sh` + lệnh trong README), 13/13 tệp qua `gzip -t`. **DB5 — CHƯA AI LÀM LẦN NÀO. Đây là mục quan trọng nhất chưa làm**, vì R2 nằm trong điều kiện GO. DB6 — **ĐÃ CÓ hạ tầng** nhưng checklist **không nói cách kiểm**; dùng 3 lệnh ở mục 1.8 (KIỂM 6 + KIỂM 7).

**Đề nghị sửa nhóm này cho có con số kiểm được:** thay DB1 bằng lệnh đếm migration lỗi (phải = 0), thêm **DB7** đếm bảng (phải = 53, KHÔNG phải 29), **DB8** đếm cột (phải = 439), **DB9** đếm tài khoản và danh mục sau seed. Toàn bộ lệnh đã có ở mục 1.8.
> Lý do: DB1 hiện ghi "schema lên đủ" mà **không định nghĩa 'đủ' là bao nhiêu**, nên có thể tick nhầm trong khi CSDL thiếu 24 bảng — đúng cái bẫy hồ sơ này vừa phát hiện.

### Nhóm 5 — Nginx & DNS (6 mục)
N1 (DNS) — **không tự kiểm được**, và kho **không ghi tên miền hay IP production nào** ngoài ví dụ `procurement.ibshi.local`. N2 — **CHƯA CÓ** (thiếu chứng chỉ); endpoint có thật. N3 — **ĐÃ CÓ hạ tầng** (`ibshi.conf:23`), nhưng kèm lỗi `/health` cổng 80 là mã chết. N4 — **ĐÃ CÓ hạ tầng**, 5MB lọt thoải mái (nhưng xem 4 con số giới hạn ở mục 4.9). N5, N6 — **không tự kiểm được**; cấu hình đã sẵn tinh thần hạng A (TLS 1.2/1.3, ECDHE, HSTS 1 năm).
> Điểm nhỏ: `_proxy_params.conf` nằm ngay trong `conf.d/` nên bị `include /etc/nginx/conf.d/*.conf` nạp luôn ở **cấp http** — các chỉ thị đều hợp lệ ở cấp đó nên nginx vẫn khởi động, nhưng chúng có hiệu lực **toàn cục ngoài ý định**. Nên đổi tên thành `_proxy_params.inc`.

### Nhóm 6 — Data validation (5 mục)
Không mục nào tự kiểm được bằng lệnh (phải mở giao diện và mở tệp gốc phòng nghiệp vụ). **Số nền để anh đối chiếu** đã đo ở mục 1.8. **Lưu ý: con số đúng bây giờ là Dự án 2 / PR 8 / ContractDetail 2.110, KHÔNG phải số trong UAT_CHECKLIST ngày 17/08 (56 / 52 / 3.465).**
**Quyết định chưa chốt ở bất cứ tài liệu nào:** máy chủ production khởi đầu bằng CSDL trống, hay nạp bản dump nào?

### Nhóm 7 — User & Training (6 mục)
U1 — **CHƯA** (1 tài khoản / 20 người). U2, U3, U4, U6 — **việc của người**, không tự kiểm được. Bằng chứng gián tiếp cho U3/U4: `UAT_CHECKLIST.md` còn **119 ô ☐ chưa tick**, chỉ 1 dấu tick trên 324 dòng, ba dòng "Ngày test / Tester / Build" còn để trống. **U5 — CHƯA CÓ**: `find` toàn kho với `HDSD`/`huong-dan`/`huong_dan` ra **0 kết quả**; `docs/` có 31 mục nhưng đều là tài liệu kỹ thuật nội bộ.
> **U3, U4, U6 nằm trong điều kiện GO. Hiện chưa mục nào đạt.**

### Nhóm 8 — Rollback plan (5 mục)
**Cả R1-R5 đều còn ô ☐, cột "Verified by" trống cả 5.** `grep -ciE '\[x\]'` toàn tệp → 0.
- R1 "dừng stack: `docker compose down`" — **ĐÃ CÓ trên giấy**. Cảnh báo đã ghi sẵn ở README:201: **tuyệt đối không dùng `docker compose down -v`**, thêm `-v` là xoá volume `pg_data`.
- R2 "restore DB từ backup" — **ĐÃ CÓ hạ tầng nhưng LỆNH TRONG README SAI** (thiếu bước tạo CSDL rỗng). **Chưa diễn tập bao giờ. Nằm trong điều kiện GO.**
- R3 "rollback git về tag trước" — **THIẾU ĐÍCH**: chỉ 1 nhãn `truoc-hieu-chinh-20260826`, tạo cho mục đích khác.
- R4 "clear rate-limit (restart backend)" — **ĐÃ CÓ**, đúng nguyên lý (express-rate-limit lưu trong bộ nhớ, không khai store ngoài).
- R5 "contact của dev hỗ trợ emergency" — **CHƯA CÓ TÊN AI. Nằm trong điều kiện GO. R5 trống nghĩa là lúc 3 giờ sáng hỏng việc thì không biết gọi ai.**

> Nhánh 5 nói "4/5 mục viết theo Docker" — **nhánh kiểm bác: chỉ 1/5 (R1)**. R2, R4, R5 không nhắc Docker; R3 là git. (R2 gián tiếp hỏng vì lệnh restore trong README dùng Docker, nhưng bản thân dòng R2 thì không.)

**Một rủi ro rollback chưa ai ghi vào checklist:** nếu đã chạy migration rồi mới lùi mã nguồn, **lược đồ CSDL KHÔNG tự lùi theo**. Lùi mã mà không lùi được lược đồ thì bản cũ có thể gặp cột lạ.

### Nhóm 9 — Documentation (5 mục)
DOC1 — **ĐÃ CÓ** (`deploy/README.md`, 212 dòng, tài liệu tốt nhất trong kho cho việc này), nhưng **2 chỗ phải sửa**: lệnh clone lấy main cũ, và chế độ staging HTTP sẽ hỏng. DOC2 — **CHƯA** (119 ô trống; chính tệp tự ghi rằng phần A→I là nội dung cũ từ 29/05 chưa sửa lần nào, **8 màn hình chưa hề có trong bộ kiểm**, và còn trỏ tới đường dẫn `/so-sanh-bao-gia` đã bị xoá). DOC3 — **CHƯA** (231 dòng, không có khối ký duyệt). DOC4 — **CHƯA** (`HANDOVER_REPORT.md` dừng ở 06/04/2026, **lạc hậu gần 5 tháng**). DOC5 — **không tự kiểm được**, và chưa có URL vì chưa có tên miền/máy chủ.

> **`DATABASE_SCHEMA.md` (05/04/2026) NGUY HIỂM — đừng dùng nó để dựng CSDL.** Nó mô tả lược đồ theo tên chữ thường gạch dưới (`projects`, `material_categories`, `purchase_requisitions`…), **không khớp MỘT TÊN NÀO** với 34 model viết hoa kiểu lạc đà trong `schema.prisma`. Đây là bản thiết kế ban đầu. **Nguồn chuẩn là `backend/prisma/schema.prisma`.** Nên ghi một dòng cảnh báo lên đầu tệp đó.

### Ngoài checklist — 3 chỗ TÀI LIỆU NÓI ĐÃ XONG mà HẠ TẦNG NÓI CHƯA
1. `STABILITY_RISK_REGISTER.md:72` ghi **H7 (sao lưu tự động) = CLOSED** — nhưng **3/3 plist chưa cài**. Phải sửa lại trạng thái, nếu không sẽ tin nhầm là có lưới an toàn.
2. Sổ ghi **C3/H10 (JWT localStorage, CSRF) = MỞ** — nhưng mã nguồn **đã có** cookie httpOnly (`authController.js:10-20`) và tầng CSRF đã gắn thật (`app.js:90-91, 221`). Sổ rủi ro **cũ hơn mã nguồn**.
3. Sổ ghi **C5 (embedded-postgres BETA) = MỞ** — nhưng thực tế **đã thay xong** bằng Homebrew PostgreSQL 18 chạy qua launchd.

### Ngoài checklist — CI KHÔNG CHỨNG MINH ĐƯỢC GÌ
`.github/workflows/ci.yml:57` chạy vòng lặp `for f in prisma/migrations/*.sql` — nhưng tệp SQL thật nằm ở `prisma/migrations/<tên>/migration.sql`, **không có tệp `.sql` nào nằm trực tiếp** trong thư mục đó. Vòng lặp chạy **0 vòng**, lại còn có `|| true` nên không bao giờ báo lỗi. Bước kiểm thử là `npm test --if-present || echo "No tests yet"` — **luôn xanh**. Và CI chỉ kích hoạt trên PR vào `main` / push vào `main`, nên **chưa hề chạy cho 29 commit của nhánh này**. CI dùng `postgres:18-alpine` còn production khai `17-alpine` — lại một chỗ lệch nữa.
> **Đừng coi CI xanh là bằng chứng.** Chạy tay `npm run build`, `npm run lint`, `npx tsc --noEmit` rồi điền C1-C3.

### Ngoài checklist — 1 tác vụ launchd đang hỏng im lặng
`launchctl list` cho `com.ibshi.vattu.compactlogs` với PID là `-` và **mã thoát 126** (tệp lệnh không có quyền thực thi). `com.ibshi.ocr.vattu-resume` cũng vậy. Nhánh 6 đếm nhầm compactlogs là "đang chạy" nên bỏ sót chỗ hỏng này. **Chưa ai mở nhật ký hai job đó nên chưa biết vì sao — không đoán.**

---

## PHỤ LỤC — HAI RÀNG BUỘC TỪ `CLAUDE.md` CHẠM TỚI VIỆC TRIỂN KHAI

- **RULE CỨNG #0:** CẤM `git push` tự động; chỉ push khi anh Hưng nói rõ. 14 thay đổi chưa commit và 29 commit vượt `main` **nằm yên cho tới khi anh ra lệnh**.
- **RULE CỨNG #6:** CẤM `prisma migrate dev` vì sẽ **xoá dữ liệu** (nêu rõ mất 1.578 BID_QUOTE + 1.416 INVOICE + 4.440 Materials). Quy ước của dự án là `prisma migrate diff` rồi `psql -f`. Checklist ghi `migrate deploy` — **lệnh khác, an toàn hơn**, nhưng vẫn thiếu 24 bảng.
- **RULE CỨNG #5:** gốc kho cần liên kết mềm `tailwindcss` và `@tailwindcss` trỏ vào `frontend/node_modules`, mất là Next biên dịch treo. **Trong Docker không dính** (Dockerfile tự `npm ci` trong ngữ cảnh `./frontend`), nhưng nếu dựng ngoài Docker thì phải nhớ.

## PHỤ LỤC — BÀI HỌC VẬN HÀNH ĐÁNG MANG THEO (từ `DEVOPS_NOTES.md`)

- **R-19 bẫy 2:** PostgreSQL 18 **chết ngay khi khởi động nếu thiếu `LC_ALL`/`LANG`**. CSDL dev dùng bảng đối chiếu `C`. Nếu tạo CSDL mới trên máy chủ mà để bảng đối chiếu khác `C` thì **thứ tự sắp xếp tiếng Việt sẽ khác** bản đang chạy.
- **R-18:** nghiệm thu **phải thử ít nhất Chrome**, và phải kiểm cả cặp *"thiếu thẻ thì 403"* VÀ *"đủ thẻ thì 200 từ trình duyệt thật"*. **Không tin curl.**
- **R-04:** `prisma migrate diff` **trộn stderr vào tệp SQL** — phải chuyển hướng `2>/dev/null`. Đây chính là nguyên nhân của dòng rác trong `init_v3`.
- **R-16:** đừng bao giờ áp nguyên bản `migrate diff` để "cho khớp" — nó sẽ sinh **62 câu `DROP TABLE`** xoá luôn cả bảng nghiệp vụ lẫn mọi bảng sao lưu tay.
- **R-13:** địa chỉ API viết cứng — lần này nấp sau toán tử `||` chứ không phải viết cứng.

## PHỤ LỤC — CẢNH BÁO VỆ SINH KHI ANH TỰ CHẠY LỆNH

Nhánh kiểm phát hiện: nếu nạp biến bằng `export $(grep DATABASE_URL backend/.env)` rồi gọi psql, **dấu nháy kép làm lệnh hỏng và psql IN NGUYÊN CHUỖI KẾT NỐI KÈM MẬT KHẨU ra thông báo lỗi**. Cách an toàn:
```bash
# [TRÊN MÁY DEV]
DBU=$(grep -E '^DATABASE_URL=' backend/.env | head -1 | cut -d= -f2- | sed 's/^"//; s/"$//')
```
Và: **đừng đo độ dài / bộ ký tự của giá trị trong các tệp `.env` thật** — kỹ thuật `echo "${#v}"` + `tr -cd 'A-Z' | wc -c` làm lộ siêu dữ liệu của mật khẩu thật.