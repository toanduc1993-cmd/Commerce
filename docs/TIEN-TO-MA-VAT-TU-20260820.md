# Tiền tố mã vật tư — trả lời câu 2 & 3, ghi nhận câu 1

> Đo ngày 20/08/2026. Nguồn: `mat_code_xref_FINAL.csv` (9.653 mã, SHA-256 `0b667a45…f746e`),
> bảng `AccountingInbound` (16.576 dòng nhập kho kế toán 2022–2025),
> `IBS_HI_Material_Master_v1.0.xlsx` sheet `2_prefix_classification` (VERIFIED 17/04, Chairman duyệt),
> chép lại ở `IBSHI/wiki/material-taxonomy-chuan-doc-ky-20260625.md`.
> Bản trình bày: artifact `Mười sáu tiền tố`.

## Phát hiện gốc — có sẵn bộ 16 tiền tố chính thức

Quyết định `9_decisions_required #2` của Master v1.0: **"Chốt 16 prefix, không mở rộng, đủ phủ 100%"**.
Đo lại trên sổ: **9.639/9.653 mã (99,86%)** nằm trong 16 tiền tố đó. 14 mã còn lại đều là lỗi gõ.

| Mã | Nhãn v1.0 | Mã trong sổ | Có trong KT | Sống 2026 | Nội dung đo được |
|---|---|---:|---:|---:|---|
| VLC | Vật liệu chính | 2.351 | 2.332 | 672 | ✅ thép 90% |
| VLP | Vật liệu phụ | 2.186 | 1.127 | 318 | ✅ sơn, gioăng, van |
| BL | Bu lông & phụ kiện | 1.733 | 1.138 | 471 | ✅ ốc vít 97% |
| VTS | Vật tư **sơn** | 1.033 | 549 | 52 | ❌ 0% sơn — van, cáp, điện |
| COC | Công cụ dụng cụ | 712 | 486 | 247 | ✅ dụng cụ 68% |
| VTT | Vật tư tiêu hao | 650 | 471 | 250 | ⚠️ tiêu hao 19% |
| DG | Dụng cụ (tools) | 421 | 392 | 233 | ⚠️ 45%, giẫm COC |
| TBV | Thiết bị văn phòng | 134 | 89 | 1 | ✅ nhưng gần chết |
| VLH | Vật liệu hàn | 101 | 87 | 56 | ✅ que/dây hàn 88% |
| NLG | Nhiên liệu / Gas | 91 | 54 | 14 | ❌ gỗ 100% |
| BAH | Bảo hộ lao động | 79 | 62 | 41 | ✅ bảo hộ 98,8% |
| MTB | Máy TB (linh kiện) | 64 | 39 | 6 | ❌ chứa máy nguyên cái |
| MAY | Máy nguyên cái | 35 | 24 | 3 | ✅ 100% |
| VTP | Vật tư phụ chung | 20 | 0 | 0 | — không mã nào có tên |
| HH | Hàng hoá | 17 | 5 | 0 | — |
| KHA | Khác | 12 | 12 | 0 | — |
| | **TỔNG** | **9.639** | **6.867** | **2.364** | 99,86% sổ mã |

14 mã ngoài 16 tiền tố: `BLTADO` 3 · `DH`/`VLT`/`VTB` 2 mỗi loại · `TBVP` 1 (gõ nhầm của TBV —
mã duy nhất "Loa BINB 2586") · `CONVGB`/`VLSC`/`VOC` 1 mỗi loại · `THEPU160*65*7.5` 1.

## Câu 2 — BL hay BAH: giữ CẢ HAI

`BL` = Bu lông & Phụ kiện. `BAH` = Bảo hộ lao động. Hai ô khác nhau, không tranh nhau.

Tra ngược từ tên hàng (trên 2.494 mã có tên):

| Tên hàng chứa | Số mã | BL | BAH | Nơi khác |
|---|---:|---:|---:|---|
| bu lông / bolt | 281 | **248** | 0 | VLP 31 · DG 2 |
| ê cu / đai ốc | 55 | **54** | 0 | DG 1 |
| vòng đệm / washer | 83 | **70** | 0 | VLP 13 |
| thanh ren | 75 | **75** | 0 | — |
| bích / flange | 15 | 0 | 0 | VLP 15 |
| bảo hộ / BHLĐ | 17 | 0 | **15** | DG 2 |
| găng tay | 7 | 0 | **5** | DG 2 |
| khẩu trang | 3 | 0 | **3** | — |

Nhập kho kế toán: BL 1.384 mã / 2.725 dòng / **18,11 tỷ**; BAH 76 mã / 201 dòng / **2,06 tỷ**.

Sổ cấp mã DA 17/08 đã tự cấp `BL.BULO.364` và `BL.M012.131` cho bu lông — đúng BL.

### Lỗi nằm ở `logic.md` mục 7, và tài liệu đó nói về hệ khác

`logic.md` mô tả mã tạm sinh mới trong một codebase Prisma (`Material`, `MaterialCodeAlias`,
`MaterialCodeCounter`, `src/lib/material-code.ts`) — **không tồn tại trên máy này, không có trong CSDL**.
Nhưng nó mượn đúng bộ chữ VLC/VLP/VLH/BAH của sổ gốc rồi chú giải lại nghĩa.

Chấm 13 dòng bảng ánh xạ: **5 đúng · 6 sai · 2 không xác định**.

| logic.md | thực tế | đúng phải là |
|---|---|---|
| grating → GRT/GRTN | GRT: 0 mã | `VLC.GRTG` (47) / `VLC.GRTN` (30) |
| bu lông → BAH/BULO | 248/252 ở BL | `BL.BULO` (89 mã) |
| ê cu → BAH/ECUA | 54/55 ở BL; cụm ECUA 0 mã | `BL.ECU` (34 mã) |
| bích → BAH/BICH | 15/15 ở VLP | `VLP` (hoặc `BL.BICH`) |
| inox → VLI/INOX | VLI: 0 mã; inox rải 7 tiền tố | không có — inox là **mác** |
| tôn/plate/tấm → VLC | 333/358 ✅ | giữ |
| ống/pipe → VLC | 155/159 ✅ | giữ |
| flat bar/dẹt → VLC | 21/23 ✅ | giữ |
| sơn → VLP | 71/102 ✅ | giữ |
| que hàn → VLH | 51/53 ✅ | giữ |
| hình/beam → VLC | 0 tên khớp từ khoá; dò theo quy cách 111/111 ở VLC | tiền tố đúng, **từ khoá** hỏng |

Quy mô nếu chạy nguyên trạng: **1.467 dòng PrDetail** có `materialFamily='bulong'` (24% của 6.052)
sẽ được đóng mã `BAH-BULO-*`. Số dòng PR thực sự là đồ bảo hộ: **0**.

Ghi chú: BAH từng bị đoán sai một lần khác (bản nháp 10/04 ghi "Bình argon/heli", đã SUPERSEDED).
Cách đọc "Bu lông ốc vít" **không xuất hiện ở nguồn nào ngoài `logic.md`**.

## Câu 3 — cả 10 tiền tố đều trong ERP, và vốn là tiền tố chính thức

Câu hỏi gốc ("10 tiền tố **ngoài hệ**") đặt sai đề: cả 10 nằm trong bộ 16.

Độ tin của bằng chứng:
- **Cờ 2026 chắc nhất** — `in_ketoan_2026='Y'` trùng khít "có `name_ketoan`" ở mức **2.365/2.365**.
  Cả 10 tiền tố đều có ít nhất 1 mã đạt điều kiện đó.
- **Cờ 2023 không tin được** — riêng DG có 155 mã mang cờ 2023 mà không tên, không số dư, không giao dịch.
- **Nguồn độc lập xác nhận 8/10** ở mức 84,1–100% (`AccountingInbound`). Hai cái lệch là do phạm vi đo
  khác nhau (kho VTDG chỉ có 1/16.576 dòng trong file nhập mua theo NCC), không phải dữ liệu sai.
- **"Có trong kế toán" ≠ "còn dùng"**: TBV 1/134 sống tới 2026, VTS 52/1.033, MAY 3/35, MTB 6/64.

## Câu 1 — ghi nhận `VLC-TAM-001`, kèm số đo

**Vướng cứng**: nhóm `VLC-TAM` sẽ chứa **992 mã** trên trần **999** của 3 chữ số — còn 7 chỗ.
Phải đi 4 chữ số hoặc tách TAM thành TAM-CT / TAM-INOX / TAM-HARDOX.

Đoạn giữa mã hiện tại chở **kích thước**, không phải nhóm con — 77,1% mã VLC theo khuôn 1 chữ + 3 số:

| Chữ | Mã | Nghĩa phần số | Ví dụ |
|---|---:|---|---|
| P | 984 | độ dày tấm (mm) | `VLC.P010` = tấm dày 10 |
| O | 414 | đường kính ngoài ống | `VLC.O168` = ống Ø168,3 |
| L | 87 | cỡ thép góc | `VLC.L100` = L100×100×10 |
| U | 68 | cỡ thép U | `VLC.U100` = U100×46×4,5 |
| H | 66 | cỡ thép H | `VLC.H200` = H200×200×8×12 |

Chuyển sang TAM/HINH/ONG nén **264 tổ hợp hình dạng × kích thước** xuống ~5 nhãn chữ.

Quy mô chuyển đổi: **21.345 dòng** CSDL giữ chuỗi mã trên 4 cột (`MatCode` 2.494 · `AccountingInbound`
16.576 · `Inventory` 2.147 · `PrDetail.matCode` 128); **0 khoá ngoại** bảo vệ — đổi lệch sẽ đứt liên kết
mà CSDL không báo lỗi; **74,2%** mã (7.159/9.653) không có tên hàng nào nên không tự phân nhóm con được;
**2,1%** dòng PR đã gắn mã — chi phí đổi bây giờ là nhỏ nhất.

### Xung đột cần anh Hưng chốt (không tự chọn bên)

Sổ cấp mã DA lập 17/08 theo lệnh anh ghi luật: *"DA cấp theo ĐÚNG logic mat_code
`<PREFIX>.<CỤM>.<SỐ>`"* — dấu chấm; 5 mã đã cấp đều dấu chấm; sổ kế toán bên ngoài cũng dấu chấm
và không đổi theo. Quyết định 20/08 đè lên luật 17/08 ở đúng một điểm: **ký tự phân tách**.

Về *hình dạng* thì hai bên đã trùng sẵn: `BL.BULO.364` và `VLC.GRTN.031` chính là
`VLC-TAM-001` viết bằng dấu chấm.

→ **Cần chốt**: đổi hẳn sang gạch nối + dựng bảng ánh xạ cũ→mới cho 21.345 dòng,
hay giữ dấu chấm và chỉ chuẩn hoá phần cụm cho có nghĩa?

## Việc còn lại cho anh Huyến

1. **Nhãn lệch nội dung ở 3 tiền tố** — `NLG` (nhãn Nhiên liệu/Gas, 16/16 mã có tên là gỗ) ·
   `VTS` (nhãn Vật tư sơn, 0% sơn — van bi, cáp thép, aptomat) · `MTB` (nhãn linh kiện, chứa máy
   nguyên cái, giẫm `MAY`). Sửa nhãn hay chuyển mã?
2. **1.613 mã kế toán ngoài sổ** — 18,5% của 8.701 mã, **39,05 tỷ đồng**; phần lớn là thế hệ mã cũ
   chạy song song (`BAH.GBH1` và `BAH.GIAY.001` cùng là "Giầy BHLĐ Dragon 2B"). Sổ xref chưa gộp bí danh.
3. **Hai mã gán nhầm chỗ** — `BAH.VOGT.001` "Globe Valve" (mọi van khác ở VTS → nên là `VTS.VOGT.001`);
   `BAH.KHTR.01` mang tên "Kính hàn màu trắng" trong khi cụm KHTR ở mọi mã khác là khẩu trang.

## Hai câu hỏi cũ đã gạch

- ~~"BL hay BAH?"~~ — bảng 16 tiền tố trả lời rồi, cả hai đều đúng chỗ.
- ~~"10 tiền tố có trong ERP không?"~~ — có, và chúng vốn là tiền tố chính thức.
