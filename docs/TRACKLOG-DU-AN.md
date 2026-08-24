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
| **2** | **Bổ sung theo dõi mua hàng** | Báo giá nhà cung cấp theo đợt bóc từ tracker của anh Đức + ánh xạ tên NCC về mã đã khoá | Đã chạy thật trên 095 |
| **3** | **Cấp mã vật tư** | Cấp mã cho item chưa có mã, theo luật sổ DA; máy đề xuất, người duyệt | 095: 331/364 · 090: 128/407 |
| **4** | **Áp tỷ giá** | Chốt tỷ giá theo dự án, tính thêm cột VNĐ, GIỮ NGUYÊN số ngoại tệ gốc | Đã chạy thật trên 090 và 095 (24/08) |
| **5** | **Nối 5 nguồn** | Đẩy mã mới lên bảng tra chéo `ma_thong_nhat_nguon` | **BẮT BUỘC sau mỗi đợt cấp mã** |
| 6+ | *(chưa giao)* | Anh Hưng chốt tới đâu ghi tới đó | — |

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

### Bước 2 · Bổ sung theo dõi mua hàng — **XONG 23/08/2026**

Nguồn: tracker anh Đức, `00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật 07-08-2026/2026 08 07 Theo dõi dự án 095_Rev D1.xlsx`
— 140 sheet, 134 ẩn, 130 đợt chào giá.

**Phát hiện quyết định (23/08/2026):** bộ bóc tách E4B lấy `don_gia` từ **cột dự toán**
(luôn `N/A`) nên 908 dòng đã nạp đều trắng giá. Giá chào thật nằm ở **khối riêng của
từng nhà cung cấp** — mỗi NCC chiếm 3 cột (Phạm vi · Đơn giá · Thành tiền), cuối bảng
có dòng *Xếp hạng*. Đo lại: **1.071 ô giá cấp item · 129/130 đợt có xếp hạng sẵn**.

| Việc | Trạng thái |
|---|---|
| Khảo sát tracker, đo lại số liệu | xong 22/08 |
| Anh Hưng chốt: **giữ 908 dòng cũ**, thêm bảng giá chi tiết | chốt 23/08 |
| Dựng bảng `da_anh_xa_ncc` + màn hình `/anh-xa-ncc` để anh bấm duyệt | xong 23/08 |
| Nạp 57 tên NCC của 095 vào bảng chờ duyệt | xong 23/08 — 57 dòng `CHO-DUYET` |
| Anh Hưng duyệt ánh xạ NCC | xong 23/08 — 48 duyệt / 9 ngoài sổ |
| Bóc lại 130 đợt theo khối NCC → `da_bao_gia_chi_tiet` | xong 23/08 — **1.067 dòng** |
| Màn hình `/bao-gia-du-an` hiện giá + dải các bước | xong 23/08 |

**Kết quả bước 2:** 1.067 dòng giá · 88 đợt có giá cấp item · 382 item có giá ·
**194 item so sánh được từ 2 NCC trở lên** · 1.061/1.067 (99,4%) nối được mã NCC ·
912 dòng mang xếp hạng phòng TM tự chấm · 0 item mồ côi · 0 mã NCC lạ.
`da_bao_gia` giữ nguyên 908 dòng theo lệnh anh Hưng.

**Đính chính con số đã nêu 22/08:** em báo "1.231 ô đơn giá" là thổi phồng — đếm lẫn cả
dòng *Xếp hạng*. Phân rã đúng: 1.231 = **1.071 ô giá item thật** + 154 ô dòng Xếp hạng
(số 1/2/3, không phải giá) + 2 dòng Tổng + 2 "Phục Vụ SX" + 2 ô gộp. Nạp 1.067,
cố ý bỏ 4 ô còn lại (xem dưới).

**Không dùng:** cột tiền trong `E4-BID-TONG` — 84/245 dòng mang cùng một con số
57.151.444.016 đ ở ô `J11`/`K11` của các sheet khác nhau, là tham chiếu chéo tới ô
tổng dùng chung. Nạp thẳng sẽ cộng trùng.

**Không phải làm:** `E4B-PR-DONG` (1.009 dòng) chỉ có 554 item khác nhau và nằm trọn
trong 558 item REV40 đã nạp — không bổ sung gì.

---

### Bước 3 · Cấp mã vật tư — **213/364 XONG 24/08/2026**

364 item `CHUA-CO-MA` của 095 đề xuất trong `da_cap_ma_de_xuat`, màn hình `/cap-ma`.

| Nhóm | Số dòng | Trạng thái |
|---|---:|---|
| Cụm rõ, tiền lệ rõ — máy đề xuất được mã | **213** | **anh Hưng duyệt 24/08** |
| Nhiều cụm cạnh tranh | 92 | anh xử lý tiếp — chọn cụm rồi máy cấp số |
| Chưa có cụm nào hợp | 59 | anh xử lý tiếp — cần đặt cụm mới |

**Đã nối vào dữ liệu dự án** (`noi_ma_da_cap_20260824.sql`, 4 chốt an toàn):

| | Trước | Sau |
|---|---:|---:|
| Liên kết chính thức | 107 / 558 | **320 / 558** |
| `PrDetail` có mã (cả hai hệ) | 107 | **320** |
| `MatCode` · `MatCodeMap` | 9.658 | **9.871** |
| Mã mồ côi | — | **0** |

Cân đối: 107 `NOI-DUY-NHAT` + 213 `CAP-MOI` + 151 `CHUA-CO-MA` + 87 `DA-UNG-VIEN` = 558 ✓

**Thêm trạng thái `CAP-MOI`** vào bảng nối. Ràng buộc cũ chỉ cho gắn mã khi
`ket_qua='NOI-DUY-NHAT'` (máy nối trùng) — gán nhãn đó cho mã cấp mới là khai man
lai lịch. `CAP-MOI` cũng tính là liên kết chính thức nhưng giữ đúng nguồn gốc.

**213 dòng cho sổ DA** đã xuất ra `docs/tra-ve-DA-20260823/ma-cap-moi-095-dan-vao-so-DA.tsv`,
đánh số tiếp từ **7** (sổ đang có 6 dòng). DA dán vào cuối — phần mềm không ghi vào vault.

**87 item `DA-UNG-VIEN` KHÔNG nằm trong đây** — mã đã tồn tại, chỉ cần người chọn giữa
các ứng viên. Cấp mã mới cho nhóm đó là đẻ mã trùng vật tư đã có.

---

## Dự án 25-BRA-I-090 · BRADEN EUROPE B.V — GHAZLAN HAJR/SA

Danh tính chốt bằng ô D5 của PR: `Project Code/ Mã dự án: 25-BRA-I-090`.
Vault có thư mục `INTERNAL/25-VPI-I-090` và chị Ngần có `01. DỰ ÁN 25-VPI-I-090` —
**cả hai là lỗi đánh máy**, ruột đều ghi BRA. Quét REV42+REV43: 0 ô chứa "VPI".

### Bước 1 · Nhập PR — **XONG 24/08/2026**

Nguồn: `05. PR-CAC-DU-AN/90. 25-BRA-I090-13105 &13164 NE.../I-090-ENG-001-REV43(PR).xlsx`
Thư mục có 44 bản REV00→REV43. Lấy REV43 (mới nhất theo cả số REV lẫn ngày sửa).

| | |
|---|---:|
| Dòng vật tư | **437** (A 137 · B 134 · C 166) |
| Kiểm chéo nhóm A | 1.411.176 kg = đúng ô tổng phụ dòng 12 |
| Kiểm chéo nhóm C | 230.189 kg = đúng ô tổng phụ dòng 285 |
| Nhóm B | 0 kg — bu lông tính theo pcs, ô tổng phụ trong tệp cũng trống |

**Bẫy REV43**: bản này bị xoá sheet ẩn `DATA` nên sinh **972 ô `#REF!`**. Toàn bộ nằm
ở cột BH–BR (khối "KHỐI LƯỢNG ĐÃ PHA CẮT"); cột A–O sạch nên nạp được.
**Cần bảng pha cắt thì phải lấy REV42** (16.127 dòng, còn nguyên).

### Bước 2 · Báo giá — **XONG 24/08/2026**

Nguồn: `00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật 07-08-2026/...090_Rev D1.xlsx`

| | |
|---|---:|
| Ánh xạ NCC | 19 tên · **18 anh Hưng duyệt** · 1 còn treo (`HANOIS/VINAS`, cột chào chung) |
| Dòng giá nạp | **220** · 15 đợt · 135 item |
| Nối được mã NCC | 210 · ngoài sổ 0 · chưa duyệt 10 |
| Tiền tệ | VND 220 · USD 0 |

**80 ô giá KHÔNG nạp được**, có lý do rõ: 78 ô ở sheet `Sàn nhựa Đại Việt` tổ chức
theo **MÃ BẢN VẼ** (`13105R-R001-Z301-000`) chứ không theo mã PR — một bản vẽ có thể
ăn nhiều dòng PR, ghép là việc của người. 2 ô còn lại ở `Vật tư ` và `Vật tư sơn 090`.

### Bước 3 · Cấp mã — **XONG PHẦN MÁY 24/08/2026**

Kho mã chung không giúp được nhiều: 437 vật tư chỉ nối được **12** (đúng 1 mã cùng vân
tay) + **18** ứng viên. Lý do đo được: **sổ chung ghi tên KHÔNG kèm mác**
("Thép tấm 10x2000x6000"), còn PR 090 có mác EN ("1.0577/A36") → vân tay đầy đủ không
bao giờ khớp. Đã thêm lớp khớp nới bỏ chiều mác, nhưng chỉ **đề xuất**, không tự nối.

| | |
|---|---:|
| Đã cấp (nhóm tin cao) | **128** |
| Còn chờ người quyết | **279** (127 nhiều cụm cạnh tranh · 152 chưa có cụm) |

### Bước 4 · Tỷ giá — **XONG 24/08/2026**
1 USD = 26.500 VNĐ, anh Hưng chốt. Xem mục 095 — làm chung một lần cho cả hai.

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
[ ] Kiểm: số dòng giá nạp được = số ô đơn giá đếm trên tracker (nhớ TRỪ dòng Xếp hạng)
[ ] Mở /bao-gia-du-an xem tận mắt — dải các bước phải khớp số trong CSDL

BƯỚC 3 — CẤP MÃ VẬT TƯ
[ ] python3 backend/scripts/de_xuat_cap_ma_20260823.py --du-an <mã> --ghi
[ ] Kiểm 0 va chạm với danh mục đang có, 0 trùng nhau, 0 sai khuôn
[ ] Anh Hưng duyệt ở màn hình /cap-ma
[ ] python3 backend/scripts/xuat_ma_cho_so_DA_20260823.py --du-an <mã> → DA dán vào sổ

BƯỚC 4+ — chưa giao, chờ anh Hưng chốt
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
8. **Đếm "ô có số" trong cột Đơn giá KHÔNG bằng số dòng giá.** Dòng *Xếp hạng* cũng chứa
   số (1/2/3) và nằm ngay trong cột đó. Ở 095: 1.231 ô có số = 1.071 giá item + 154 xếp
   hạng + 6 dòng khác. Luôn phân rã trước khi hứa con số với anh Hưng.
9. **Mã item có thể có đuôi chữ** — `I95-VTC02-022A` là item riêng có thật. Biểu thức
   lọc kết thúc bằng `\d+$` sẽ loại nhầm nó.
10. **"Đơn giá Tính 26300 VNĐ/USD" KHÔNG phải giá USD** — đó là giá đã quy ra VNĐ, phần
   "VNĐ/USD" là tỷ giá. Phải bắt mẫu tỷ giá TRƯỚC khi xét chữ 'usd', nếu không sẽ gán
   sai đơn vị rồi kéo theo cảnh báo giả ở khâu đối chiếu.
11. **Có sheet dán nguyên bảng báo giá gốc của NCC sang bên phải** (vd "WINWIN grating"
   cột Z–AG) và nó **lệch dòng** so với khối chuẩn bên trái. Ghép giá đó vào mã item cột
   A sẽ gán sai giá cho từng item. Cột không dò được tên NCC thì BỎ, đừng đoán.
13. **Đừng lấy `max(số)+1` khi cấp mã tiếp theo.** 7.159 mã lịch sử không tên mang số
   lạc khổ (BL.BULO có 4 mã 5 chữ số bên cạnh dải sống 3 chữ số) sẽ đẻ ra mã như
   BL.BULO.27131. Chỉ nối tiếp dải có BỀ RỘNG PHỔ BIẾN NHẤT, rồi đối chứng với mã
   sổ DA cấp gần nhất.
14. **Cụm không phải lúc nào cũng đúng như tên viết tắt.** `VLC.GRGA` nghe như grating
   nhưng đang chứa "Thép ống 406.4×9.53". Phải đọc TÊN VẬT TƯ trong cụm, không suy từ
   chữ viết tắt.
15. **Một loại vật tư có thể có nhiều cụm song song** — thép tròn có cả T###, TT##;
   ê cu có ECU lẫn NUT. Không có luật chọn thì để người chọn, đừng bốc đại.
12. **Nguồn có thể ghi sai nhãn đơn vị.** Sheet "Giải tình MCL" ghi VNĐ/KG cho giá 0,667
   trong khi hai NCC khác cùng đợt ghi USD/KG với giá 0,625 và 0,674. Gắn cờ, KHÔNG sửa
   số của nhà cung cấp.

---

*Lập 23/08/2026 theo lệnh anh Hưng: "em nhớ lưu vào tracklog để làm todo list cho các
dự án tiếp theo". Cập nhật mỗi khi một bước xong hoặc anh chốt thêm bước mới.*

### Bẫy bổ sung — đợt 24/08/2026 (dự án 090)

1. **Tên thư mục nói dối.** Vault và dữ liệu chị Ngần đều có thư mục ghi "25-VPI-I-090"
   trong khi ruột là "25-BRA-I-090". Luôn mở ô mã dự án trong PR mà đọc, đừng tin tên thư mục.

2. **Bản REV cuối chưa chắc dùng được nguyên.** REV43 của 090 mới nhất nhưng đã bị xoá
   sheet ẩn DATA → 972 ô `#REF!`. Phải đếm ô lỗi và xem chúng nằm ở cột nào trước khi nạp.

3. **Mỗi dự án một khuôn mã item.** 095 dùng ba đoạn `I95-VTC01-004`, 090 dùng hai đoạn
   `I90-A1`. Nới chung một khuôn thì nhãn NHÓM `I95-VTC01` lọt vào như một món hàng.
   Phải tách khuôn theo dự án.

4. **Cột `remarks` mang hai thứ khác nhau.** 095 để mã kỹ thuật ở đó, 090 để ghi chú.
   Lấy nguyên cột là đổ 437 câu ghi chú vào nguồn 3. Phải lọc theo hình dạng mã.

5. **Số vật liệu châu Âu bị đọc thành kích thước.** Mác `1.4122/C45` biến `RB90-L4500`
   thành cỡ `1.4122x45x90x4500`. Đã thêm `[12].xxxx`, `Sxxx J.`, `Cxx`, `8.8/10.9` vào
   danh sách "có chữ số nhưng không phải kích thước" của `lib_van_tay.py`.

6. **Nhãn tiền tệ trong tracker nói dối.** Tiêu đề ghi `Đơn giá (USD/KG)` nhưng cột chứa
   lẫn giá VNĐ — cột L đợt "Giải tình EYANG" có dòng 21-25 là USD (1,65-6,40) và dòng
   31-38 là VNĐ (33.636-51.545). Nhân tỷ giá mù thì 2,71 tỷ thành 71.861 tỷ.
   **Kiểm theo CỘT trước khi quy đổi**, cột nào lẫn thì treo lại.

7. **Cấp mã hai dự án cùng lúc thì đụng số.** Đề xuất của 090 và 095 sinh độc lập nên
   có **8 mã trùng nhau**. Chốt an toàn chỉ bỏ qua chúng — tức là 8 vật tư âm thầm không
   có mã. **Phải duyệt xong dự án này rồi SINH LẠI đề xuất dự án kia.**

8. **Mã mới phải có tên ĐỦ QUY CÁCH.** Lần đầu ghi tên trơn ("Bu lông", "Thép tấm") nên
   446/459 mã mới không tính được vân tay và không lên được bảng 5 nguồn — đúng bệnh của
   7.159 mã cũ. Tên phải là `tên + quy cách + mác`. Đã vá cả script lẫn controller.

9. **Sổ mã chung không ghi mác.** "Thép tấm 10x2000x6000" không có mác, nên món có mác
   không bao giờ khớp. Đó là lý do 090 chỉ nối được 12/437, không phải lỗi vân tay.
