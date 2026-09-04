# Nạp lại dữ liệu ERP Vật Tư — 22/08/2026

Lệnh anh Hưng: xoá dữ liệu cũ, nạp bộ `04.DATA-CHUAN-SCMS/` + `DU-AN-095/`.
Thực hiện đủ 5 bước, không bỏ bước.

## Bước 0 — Sao lưu

`backups/20260822_1436.sql.gz` · 5,6 MB · thư mục nằm trong `.gitignore`.

Không chỉ tạo dump mà **đối chiếu ngược**: đếm số dòng từng khối `COPY` trong file nén
rồi so với cơ sở dữ liệu sống — khớp tuyệt đối **70/70 bảng · 128.042 dòng**.

Hiện trạng trước khi xoá: 23 bảng nghiệp vụ (56.927 dòng) · 10 bảng trống ·
35 bảng sao lưu (71.107 dòng) · 2 bảng hệ thống.

> Ước lượng `n_live_tup` của PostgreSQL sai nặng — báo `Project` 11 và `User` 0
> trong khi thực tế là 63 và 1. Mọi số trong tài liệu này là `COUNT(*)` thật.

## Bước 1 — Xoá

`backend/scripts/xoa_du_lieu_cu_20260822.sql` — `TRUNCATE … RESTART IDENTITY CASCADE`
trên đúng 23 bảng nghiệp vụ, 5 chốt an toàn trong cùng một giao dịch:

1. số dòng 23 bảng phải khớp bản sao lưu (chống phiên khác vừa ghi)
2. `User` phải có đúng 1 dòng
3. 9 bảng sẽ bị `CASCADE` kéo theo phải đang rỗng (chống xoá âm thầm)
4. sau khi xoá cả 23 bảng phải = 0
5. `User` · 4 trigger · 70 bảng · 35 bảng sao lưu phải còn nguyên

Chạy thử (`ROLLBACK`) đạt cả 5 chốt trước, rồi mới `COMMIT`.

**Giữ nguyên:** cấu trúc bảng · chỉ mục · 4 trigger điền mã hệ thống · `User` ·
`_prisma_migrations` · toàn bộ 35 bảng `_backup_*` / `_bk_*` / `_nap_*` / `_review_*`.

### Cảnh báo đã nêu trước khi xoá

Dữ liệu bị xoá **không phải dữ liệu thử**: 63 dự án · 509.668.381.619 đ hợp đồng
(7.273/7.309 dòng có số hợp đồng thật) · 432.838.269.875 đ nhập kho kế toán ·
251 đợt báo giá. Bộ tệp nguồn chỉ phục hồi được **một** dự án (095) + nền dùng chung;
62 dự án còn lại không có tệp nguồn nào dựng lại được.

Anh Hưng được báo trước, xác nhận xoá sạch. Đường lùi duy nhất là bản dump Bước 0.

## Bước 2 — Nền dùng chung

`backend/scripts/nap_nen_20260822.py` · `backend/scripts/ddl_nen_20260822.sql`

| # | Nguồn | Bảng | Nạp | Đích | |
|---|---|---|---:|---:|---|
| 2.1 | `SO-MA-NCC.tsv` | `Vendor` | 310 | 310 | ĐẠT |
| 2.2 | `NCC-THIEU-MST-KE-HOACH-BO-SUNG.tsv` | `Vendor.thieuMst` | 97 | 97 | ĐẠT |
| 2.3 | `mat_code_xref_FINAL.csv` | `MatCode` | 9.653 | 9.653 | ĐẠT |
| 2.4 | `SO-CAP-MA-VAT-TU-DA.tsv` | `MatCode` cờ `DE-XUAT` | 5 | 5 | ĐẠT |

`MatCodeMap` dựng lại 9.658 mã, 100% có mã gạch nối, **0 va chạm**.
Hai hệ mã vẫn chạy song song: cột dấu chấm nhận dữ liệu, cột gạch nối để hiển thị/xuất.

**Đối chứng chéo 2.2:** số NCC mang cờ thiếu MST (97) đúng bằng số NCC có `taxCode` rỗng (97).

### Hai điểm phải quyết trong lúc nạp

**(a) Bỏ ràng buộc trùng tên NCC.** Sổ mã có 310 mã nhưng chỉ **308 tên gọi** và
**307 tên pháp lý** khác nhau. Ba pháp nhân riêng biệt cùng tên gọi
"Công ty TNHH Thương mại & Dịch vụ" — MINH HẢO `0201799671`, TBV `0201084835`,
VÂN NGỌC `0201963346` — và hai cặp NCC nước ngoài không MST
(`GNEESTEEL.002`/`GNEE.070`, `GLOBALASIA.043`/`044`/`GLOBAL.045`) trùng tên pháp lý.
Sổ cố tình giữ riêng vì **mã NCC là mã đã khoá**. Vậy ràng buộc duy nhất trên tên
mâu thuẫn với sổ, không phải sổ sai → đã bỏ `Vendor_name_key`.
Chỉ số tra cứu `Vendor_name_idx` vẫn còn. Lùi lại được bằng một lệnh
`CREATE UNIQUE INDEX`.

**(b) Nạp đủ 9.653 mã, kể cả mã không có tên.** Script 18/08 loại 7.159 mã không có
tên ở cả `name_kho` lẫn `name_ketoan`, chỉ nạp 2.494. Bước 2.3 lần này yêu cầu
"phần còn lại nạp kèm trạng thái" nên 7.159 mã đó **vẫn vào**, mang tên đánh dấu
`(chưa có tên)` và giữ nguyên `mapping_status` để lọc được — không bịa tên, không bỏ dòng.
Toàn bộ 7.159 mã thuộc hai trạng thái `HISTORICAL_PRE_2026` (4.467) và
`LEGACY_REFERENCE_ONLY` (2.692); nguồn chỉ có mã + tiền tố + cờ hiện diện, không có tên ở đâu cả.

## Bước 3 — Dự án 095

`backend/scripts/nap_du_an_20260822.py` · `backend/scripts/ddl_du_an_20260822.sql`

Bảy trong tám bảng đích chưa tồn tại → đã dựng bằng `psql` (không đụng `prisma migrate`).

| # | Nguồn | Bảng | Nạp | Đích | |
|---|---|---|---:|---:|---|
| 3.1 | `095-PR-ITEMS.tsv` | `PrDetail` | 558 | 558 | ĐẠT |
| 3.2 | `095-PR-CAC-LAN-DU-TRU.tsv` | `da_lan_du_tru` | 41 | 41 | ĐẠT |
| 3.3 | `095-PR-LICH-SU-DU-TRU.tsv` | `da_lich_su_du_tru` | 973 | 973 | ĐẠT |
| 3.4 | `095-BANG-NOI-ITEM-MATCODE.tsv` | `da_noi_item_matcode` | 558 | 558 | ĐẠT |
| 3.5 | `095-BAO-GIA-BID.tsv` | `da_bao_gia` | 908 | 908 | ĐẠT |
| 3.6 | `095-PHIEU-NHAP-KE-TOAN.tsv` | `da_phieu_nhap_ke_toan` | 546 | 546 | ĐẠT |
| 3.7 | `095-HO-SO-SCAN-INDEX.tsv` | `da_ho_so_scan` | 1.039 | 1.039 | ĐẠT |
| 3.8 | `095-DOI-CHIEU-LECH-TONG.tsv` | `da_doi_chieu_lech_tong` | 80 | 80 | ĐẠT |

Bảy bảng mới đều mang cột `du_an` → **dự án sau dùng lại đúng bảy bảng này**, không đẻ thêm bảng.

**Ràng buộc chống tự ý quyết thay người**, đặt ngay ở tầng cơ sở dữ liệu:

- `da_noi_item_matcode`: cột sinh `chinh_thuc = (ket_qua = 'NOI-DUY-NHAT')`, cùng
  `CHECK` buộc *liên kết chính thức thì bắt buộc có mã, chờ duyệt thì bắt buộc không có mã*.
  Không ai — kể cả script — gán được mã cho dòng `DA-UNG-VIEN` mà không đổi `ket_qua`.
- `da_bao_gia`: `CHECK` buộc `ncc_khop='KHOP'` khi và chỉ khi có `vendor_code`.
  Đối chiếu tên NCC chỉ nhận khi khớp **đúng một** NCC; mơ hồ hoặc không thấy thì
  để trống + gắn cờ, không đoán.
- `da_doi_chieu_lech_tong`: chỉ gắn cờ `CHO-XAC-MINH-KY-THUAT`, **không cân đối lại số**.

**Một phiếu yêu cầu đại diện.** Nguồn PR REV40 là bản tổng hợp, không có số PR riêng
từng dòng, mà `PrDetail.prId` là khoá ngoại bắt buộc → tạo đúng một phiếu
`PR-095-REV40` (`revNo=40`) làm vỏ chứa. Đặt tên nói rõ nó là bản REV40, không bịa số PR.

**Vì sao 3.5 và 3.6 khoá theo số dòng nguồn chứ không băm nội dung:**
`095-BAO-GIA-BID.tsv` có **một cặp dòng trùng nhau từng byte** (`I95-VPK-019` ·
`NUT-3/4"-A563-BLACK` · sheet *Vật tư phụ VSAN 3*) — băm nội dung sẽ nuốt mất 1 dòng,
còn 907. `095-PHIEU-NHAP-KE-TOAN.tsv` có 2 cặp trùng khoá (ngày+số CT+mã) nhưng là
hai lần nhập khác số lượng trên cùng chứng từ, phải giữ cả hai.

## Bước 4 — Kiểm tra sau nạp

`backend/scripts/kiem_sau_nap_20260822.sql` — chỉ đọc, không sửa gì.

**12/12 bảng đúng số dòng.** Không lệch dòng nào.

**Tổng tiền phiếu nhập = 46.631.399.977 đ** — khớp chính xác tới đồng.

**Liên kết chính thức 107 · chờ duyệt 451** (87 đa ứng viên + 364 chưa có mã) — đạt.

**41 lần dự trù**, lần 0 = 11/08/2025, lần 40 = 11/08/2026 — đạt.
**80 item** mang cờ `CHO-XAC-MINH-KY-THUAT` — đạt, giữ nguyên trạng thái.

### Phép nối xuyên suốt — `I95-VTC01-004`

Tôn tấm `PL25x2000x12000` `A572-GR50`, 1.896 m² / 372.090 kg.

→ **Lịch sử dự trù** 4 lần: lần 1 (27/08/2025) 24 · lần 2 (29/08/2025) 1.752 ·
lần 8 (25/11/2025) 78 · lần 15 (06/02/2026) 42.
Cộng lại **1.896 = Total Ordered · KHỚP**.

→ **Bảng nối**: `DA-UNG-VIEN` → `CHO-DUYET`, chưa có mã chính thức.

→ **Báo giá**: 3 đợt (Đạt Phát · Hùng Nguyên · Đợt mới Hùng Nguyên), 1 đợt đối chiếu
được về `THEP.HUNGNGUYEN.001`. **Cả 3 đợt đều không có đơn giá.**

Chuỗi nối chạy thông từ đầu đến cuối.

### Toàn vẹn tham chiếu

| Phép kiểm | Số dòng |
|---|---:|
| lịch sử → lần dự trù (mồ côi) | 0 |
| lịch sử → PrDetail (mồ côi) | 0 |
| bảng nối → PrDetail (mồ côi) | 0 |
| mã chính thức → MatCode (thiếu) | 0 |
| báo giá → PrDetail (không nối được) | **34** |
| phiếu nhập → MatCode (mã lạ) | **140** |
| phiếu nhập → Vendor qua `ma_ke_toan` | **48** |

## Cảnh báo

**1. `095-BAO-GIA-BID.tsv` không có một đơn giá nào.** Cả 908 dòng đều là `N/A` (864)
hoặc `None` (44). Tệp này cho biết item nào nằm trong đợt nào — **không phải bảng giá**.
Module 3 sẽ không so sánh được gì từ nó cho tới khi có nguồn giá thật.

**2. 34 dòng báo giá không nối được item.** 33 dòng là rác bóc từ bảng tính
(`NGƯỜI ĐỀ NGHỊ/…` 16 · `III` 7 · `1` 7 · `Tổng` 1 · 2 ô trống) và **1 ô gộp thật
cần DA tách**: `I95-VTC01-001+I95-VDK-014`.

**3. 140 dòng phiếu nhập mang mã vật tư ngoài sổ** — 139 mã khác nhau,
**1.467.047.685 đ**. Theo luật "gặp thực thể ngoài sổ → trả về DA/phòng TM, không tự cấp",
đã xuất danh sách, **không tự tạo mã**.

**4. 48 dòng phiếu nhập có `ma_ncc_kt` không tìm thấy trong sổ NCC** — 5 mã kế toán.

**5. 273/908 dòng báo giá chưa đối chiếu được tên NCC** (52 sheet). Đã để trống
`vendor_code` + gắn cờ `KHONG-KHOP`, không đoán bừa.

**6. 7.159/9.658 mã vật tư (74,1%) không có tên trong nguồn** — mang dấu `(chưa có tên)`.

**7. 451/558 item của 095 (80,8%) chưa có mã vật tư chính thức.**

### Danh sách trả về DA / phòng TM

`docs/tra-ve-DA-20260822/`

| Tệp | Dòng |
|---|---:|
| `1-ma-vat-tu-ngoai-so.tsv` | 139 |
| `2-ncc-ngoai-so.tsv` | 5 |
| `3-bao-gia-khong-noi-duoc-item.tsv` | 7 |
| `4-ten-ncc-trong-bao-gia-chua-doi-chieu-duoc.tsv` | 52 |
| `5-87-item-da-ung-vien-cho-nguoi-duyet.tsv` | 87 |
| `6-364-item-chua-co-ma.tsv` | 364 |

## Bước 5 — Sẵn sàng cho dự án sau

**Nạp lại không nhân đôi — đã thử thật.** Chạy lại cả hai script lần thứ hai, số dòng
mọi bảng **y hệt**. Mọi lệnh ghi đều `ON CONFLICT … DO UPDATE` trên khoá đã thiết kế.

**Dự án sau chỉ cần một lệnh:**

```bash
python3 backend/scripts/nap_du_an_20260822.py --du-an 097 --ghi
```

Điều kiện: thư mục `DU-AN-097/` có đúng bộ tệp đặt tên theo cùng khuôn `097-<TÊN>.tsv`.

**Nạp bổ sung theo đợt.** Mỗi bảng mang `nguon_tep` + `so_dong`. Sổ nhập kho 2026 và
kết quả OCR 1.039 chứng từ sẽ vào dưới một `nguon_tep` khác nên chỉ **cộng thêm**,
không đụng dữ liệu đang có. `da_ho_so_scan` đã có sẵn `ocr_xong` + `ocr_luc` cho vòng OCR.

**Không ghi ngược vào vault.** Toàn bộ tệp nguồn chỉ được đọc. Mọi danh sách ngoại lệ
xuất ra `docs/tra-ve-DA-20260822/` trong kho mã, không phải vào vault.

## Hiện trạng cuối

| Bảng | Dòng |
|---|---:|
| `MatCode` · `MatCodeMap` | 9.658 · 9.658 |
| `da_ho_so_scan` | 1.039 |
| `da_lich_su_du_tru` | 973 |
| `da_bao_gia` | 908 |
| `da_noi_item_matcode` · `PrDetail` | 558 · 558 |
| `da_phieu_nhap_ke_toan` | 546 |
| `Vendor` | 310 |
| `da_doi_chieu_lech_tong` | 80 |
| `da_lan_du_tru` | 41 |
| `Project` · `PurchaseRequisition` · `User` | 1 · 1 · 1 |

77 bảng (70 cũ + 7 mới). 35 bảng sao lưu giữ nguyên 71.107 dòng.

`schema.prisma` đã cập nhật khớp cơ sở dữ liệu (`prisma validate` sạch, client đã sinh lại).
Bảy bảng `da_*` chưa đưa vào Prisma — hiện chỉ truy cập bằng SQL.

Máy chủ vẫn sống: `/health` 200 · `/duyet` · `/don-hang` · `/kiem-tra-ton-kho` đều 200.
