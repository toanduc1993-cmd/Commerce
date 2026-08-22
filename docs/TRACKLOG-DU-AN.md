# TRACKLOG NẠP DỮ LIỆU TỪNG DỰ ÁN

> Sổ theo dõi: mỗi dự án đi qua những bước nào, đang đứng ở đâu, còn nợ gì.
> Dùng làm **todo list cho các dự án tiếp theo** — dự án sau chép bảng checklist
> ở cuối trang rồi tick dần.
>
> **Danh sách bước là bảng MỞ.** Anh Hưng chốt tới đâu thì ghi thêm tới đó
> (lệnh 23/08/2026: *"đến đâu anh bảo đến đó"*). Không tự bịa bước chưa được giao.
>
> Quy tắc ghi sổ: chỉ ghi việc **đã làm xong và đã đo**, kèm con số thật.
> Việc đang làm ghi rõ là đang làm. Không ghi dự kiến thời gian.

---

## Bảng bước (chốt tới đâu ghi tới đó)

| Bước | Tên | Nội dung | Trạng thái chung |
|---|---|---|---|
| **1** | **Nhập PR** | Dòng nhu cầu PR + lịch sử dự trù + danh mục lần dự trù + cờ lệch tổng + bảng nối item↔mã vật tư | Đã chạy thật trên 095 |
| **2** | **Bổ sung theo dõi mua hàng** | Báo giá nhà cung cấp theo đợt bóc từ tracker của anh Đức + ánh xạ tên NCC về mã đã khoá | Đang làm trên 095 |
| 3+ | *(chưa giao)* | Anh Hưng chốt tới đâu ghi tới đó | — |

---

## Dự án 25-VPI-I-095 · BISON (VOGT POWER) — SCR System

### Bước 1 · Nhập PR — **XONG 22/08/2026**

Nguồn: `04.DATA-CHUAN-SCMS/DU-AN-095/` (bản REV40 phòng Kỹ thuật, lưu 22/08/2026).

| Nạp vào | Số dòng | Ghi chú |
|---|---:|---|
| `PrDetail` | 558 | dòng nhu cầu, REV40 là bản chuẩn |
| `da_lan_du_tru` | 41 | lần 0 = 11/08/2025 → lần 40 = 11/08/2026 |
| `da_lich_su_du_tru` | 973 | từng lần × từng item, 0 dòng mồ côi |
| `da_noi_item_matcode` | 558 | 107 nối chính thức · 451 chờ duyệt |
| `da_doi_chieu_lech_tong` | 80 | cờ `CHO-XAC-MINH-KY-THUAT`, không tự cân đối |
| `da_phieu_nhap_ke_toan` | 546 | tổng **46.631.399.977 đ**, khớp tới đồng |
| `da_ho_so_scan` | 1.039 | hàng đợi OCR |
| `da_bao_gia` | 908 | *bóc lần đầu — không có đơn giá, xem Bước 2* |

Nền dùng chung nạp cùng đợt: `Vendor` 310 · cờ thiếu MST 97 · `MatCode` 9.653
(+5 mã `DE-XUAT` từ sổ cấp mã DA) · `MatCodeMap` 9.658, 0 va chạm.

Hồ sơ: `docs/NAP-LAI-DU-LIEU-20260822.md` · script `nap_du_an_20260822.py`.

**Còn nợ của bước 1:**
- 87 item đa ứng viên + 364 item chưa có mã → chờ người duyệt / DA cấp mã
- 80 item lệch tổng → chờ kỹ thuật xác nhận
- 140 dòng phiếu nhập mang mã vật tư ngoài sổ (1.467.047.685 đ) → đã trả DA
- 48 dòng phiếu nhập có mã kế toán NCC không có trong sổ → đã trả DA

### Bước 2 · Bổ sung theo dõi mua hàng — **ĐANG LÀM**

Nguồn: tracker anh Đức, `00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật 07-08-2026/2026 08 07 Theo dõi dự án 095_Rev D1.xlsx`
— 140 sheet, 134 ẩn, 130 đợt chào giá.

**Phát hiện quyết định (23/08/2026):** bộ bóc tách E4B lấy `don_gia` từ **cột dự toán**
(luôn `N/A`) nên 908 dòng đã nạp đều trắng giá. Giá chào thật nằm ở **khối riêng của
từng nhà cung cấp** — mỗi NCC chiếm 3 cột (Phạm vi · Đơn giá · Thành tiền), cuối bảng
có dòng *Xếp hạng*. Đo lại: **1.231 ô đơn giá thật · 129/130 đợt có xếp hạng sẵn**.

| Việc | Trạng thái |
|---|---|
| Khảo sát tracker, đo lại số liệu | xong 22/08 |
| Anh Hưng chốt: **giữ 908 dòng cũ**, thêm bảng giá chi tiết | chốt 23/08 |
| Dựng bảng `da_anh_xa_ncc` + màn hình `/anh-xa-ncc` để anh bấm duyệt | xong 23/08 |
| Nạp 57 tên NCC của 095 vào bảng chờ duyệt | xong 23/08 — 57 dòng `CHO-DUYET` |
| **Anh Hưng duyệt ánh xạ NCC** | **đang chờ anh** |
| Bóc lại 130 đợt theo khối NCC → bảng giá chi tiết (~1.231 dòng) | chờ duyệt xong ánh xạ |

**Không dùng:** cột tiền trong `E4-BID-TONG` — 84/245 dòng mang cùng một con số
57.151.444.016 đ ở ô `J11`/`K11` của các sheet khác nhau, là tham chiếu chéo tới ô
tổng dùng chung. Nạp thẳng sẽ cộng trùng.

**Không phải làm:** `E4B-PR-DONG` (1.009 dòng) chỉ có 554 item khác nhau và nằm trọn
trong 558 item REV40 đã nạp — không bổ sung gì.

---

## Checklist chép cho dự án sau

Chép nguyên khối này, thay `<mã>`, tick dần.

```
DỰ ÁN <mã>

BƯỚC 1 — NHẬP PR
[ ] Có đủ bộ tệp trong 04.DATA-CHUAN-SCMS/DU-AN-<mã>/ theo khuôn 095
[ ] Đọc README dự án, ghi lại các con số "phải nạp"
[ ] Sao lưu cơ sở dữ liệu trước khi nạp, ĐỐI CHIẾU NGƯỢC số dòng dump vs CSDL sống
[ ] Chạy thử: python3 backend/scripts/nap_du_an_20260822.py --du-an <mã>
[ ] Đối chiếu số dòng từng bảng với README — lệch 1 dòng cũng phải báo
[ ] Chạy thật: thêm --ghi
[ ] Chạy lại lần 2, xác nhận số dòng y hệt (không nhân đôi)
[ ] Kiểm sau nạp: tổng tiền phiếu nhập · số liên kết chính thức/chờ duyệt · phép nối
      xuyên suốt một item bất kỳ (PR → lịch sử dự trù → bảng nối → báo giá)
[ ] Xuất danh sách ngoại lệ trả DA/phòng TM: mã vật tư ngoài sổ · NCC ngoài sổ ·
      item chưa có mã · item lệch tổng

BƯỚC 2 — BỔ SUNG THEO DÕI MUA HÀNG
[ ] Xác định tracker của gói trong 00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật <ngày>/
[ ] Đếm sheet BID ANALYSIS, số cột NCC, số ô đơn giá — nếu ô đơn giá gần bằng 0
      thì tracker dùng bố cục khác, PHẢI mở kiểm tay trước khi bóc
[ ] Nạp tên NCC vào bảng ánh xạ:
      python3 backend/scripts/nap_anh_xa_ncc_20260823.py --du-an <mã> --ghi
[ ] Anh Hưng duyệt ánh xạ ở màn hình /anh-xa-ncc
[ ] Bóc lại báo giá theo khối NCC, nạp bảng giá chi tiết
[ ] Kiểm: số dòng giá nạp được = số ô đơn giá đếm trên tracker

BƯỚC 3+ — chưa giao, chờ anh Hưng chốt
```

---

## Bẫy đã vấp — dự án sau tránh

1. **Đừng tin cột `don_gia` của E4B.** Nó lấy cột dự toán. Giá chào thật ở khối riêng
   từng NCC từ cột L trở đi. Đơn vị tiền nằm ngay trong tiêu đề cột
   (`Đơn giá (VND)` · `(USD/KG)` · `trước VAT` · `Giá CIF`) — đọc từ đó, không đoán.
2. **Đừng tin `n_live_tup`** của PostgreSQL khi đếm dòng. Nó báo `Project` 11 trong khi
   thực tế 63, `User` 0 trong khi thực tế 1. Luôn dùng `COUNT(*)`.
3. **Tên NCC trong tracker là chữ gõ tay** — "hOÀNG HÀ" / "HOÀNG HÀ" / "Hoàng Hà" là một
   người; lại có cột chào CHUNG của 2-3 NCC. Phải qua bảng ánh xạ có người duyệt,
   máy tự khớp sẽ sai.
4. **`comm` cần hai bên cùng thứ tự sắp xếp.** `ORDER BY` của psql và `sort` của shell
   khác collation → kết quả so sánh sai âm thầm. Đặt `LC_ALL=C` cả hai bên.
5. **Đếm dòng tệp TSV phải trừ dòng chú thích `#`**, không chỉ trừ dòng tiêu đề.
   `SO-MA-NCC.tsv` có 4 dòng `#`, `NCC-THIEU-MST` có 2.
6. **Khoá tự nhiên không phải lúc nào cũng duy nhất.** Trước khi chọn khoá chính, đo
   thật: báo giá 095 có 1 cặp dòng trùng nhau từng byte, phiếu nhập có 2 cặp trùng
   (ngày+số CT+mã) nhưng là hai lần nhập khác số lượng. Băm nội dung sẽ nuốt mất dòng.
7. **Sổ mã NCC có tên trùng nhau thật** — 310 mã nhưng chỉ 308 tên gọi, 307 tên pháp lý.
   Đừng đặt ràng buộc duy nhất trên tên.

---

*Lập 23/08/2026 theo lệnh anh Hưng: "em nhớ lưu vào tracklog để làm todo list cho các
dự án tiếp theo". Cập nhật mỗi khi một bước xong hoặc anh chốt thêm bước mới.*
