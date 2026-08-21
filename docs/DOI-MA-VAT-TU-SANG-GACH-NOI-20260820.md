# Đổi mã vật tư sang gạch nối — bảng ánh xạ

> Lệnh anh Hưng 20/08/2026: *"đổi hẳn sang gạch nối và dựng bảng ánh xạ cho 21.345 dòng"*, rồi *"chạy tiếp B3-B7"*.
> **Đã áp B1 → B7. Hai hệ mã đang chạy song song.** Cột dấu chấm còn nguyên và vẫn là khoá nhận dữ liệu.

## Hiện trạng

| | |
|---|---|
| Từ điển | `"MatCodeMap"` — 11.266 dòng, 11.263 mã mới phân biệt, 2.217 dòng có cờ |
| Cột mã mới | `MatCode.matCodeMoi` 2.494 · `Inventory.itemCodeMoi` 2.147 · `PrDetail.matCodeMoi` 128 · `AccountingInbound.matCodeMoi` 16.576 |
| Cột mã cũ | **nguyên vẹn** — 2.494/2.494 mã `MatCode` vẫn dạng chấm; tiền kế toán 432.838.269.875đ, tồn kho 66.821.997.149đ không đổi |
| Ràng buộc | 4 `CHECK ^[A-Z0-9]+(-[A-Z0-9]*)*$` đã `VALIDATE`, đã tự thử — chốt từ chối ghi mã dạng chấm |
| Sao lưu | `_backup_{MatCode,Inventory,PrDetail,AccountingInbound}_doima_20260820` |
| Bản xuất | `exports/bang_anh_xa_ma_20260820.csv` |
| Bộ sinh | `backend/scripts/sinh_bang_anh_xa_ma_20260820.py` (mặc định chạy thử, `--ghi` mới ghi) |
| Script áp | `backend/scripts/doi_ma_b1_b4_20260820.sql` (mặc định `ROLLBACK`; `sed 's/^ROLLBACK;/COMMIT;/'` mới ghi) |

Vũ trụ mã **11.266** (không phải 9.653): hợp của sổ anh Huyến 9.653 + kế toán 8.701
+ MatCode 2.494 + Inventory 2.147 + PrDetail 52. Riêng có: sổ 1.910 mã, kế toán 1.613 mã.

## Luật chuyển đổi

1. NFC + bỏ khoảng trắng đầu/cuối + viết hoa
2. `Ð` (U+00D0) và `Đ` (U+0110) → `D` — 39 mã
3. bỏ khoảng trắng bên trong — 22 mã
4. `*` → `X` — 4 mã rác
5. `,` → bỏ — 2 mã
6. `/` → bỏ (`3/4` → `34`) — 68 mã
7. `-` → bỏ (`3/4-01` → `3401`) — 35 mã
8. **mỗi dấu chấm đổi thành đúng một gạch nối** — không gộp đoạn, không bỏ đoạn rỗng,
   không tách chữ/số, **không đệm số 0**
9. chỉ **đánh cờ**, không gộp: đồng âm nhìn-giống (O/0, I/1, L/1) và trùng tên hàng

`VLC.P010.202` → `VLC-P010-202` · `BL.BULO.364` → `BL-BULO-364` · `COC.T050..022` → `COC-T050--022`

### Bốn luật đã thử rồi bỏ — mỗi luật đều gộp nhầm hàng khác nhau

| Luật | Hậu quả đo được |
|---|---|
| đệm số 0 cho đoạn cuối | 236 va chạm. `BL.ECIN.1/2` (ren 1/2") nhập vào `BL.ECIN.012` (số thứ tự 12) |
| bỏ đoạn rỗng khi gõ `..` | 5 va chạm, **đều là hàng khác nhau, cả hai vế đều có tồn kho riêng**: `COC.T050..022` = mũi khoan 22.0 (tồn 6) vs `COC.T050.022` = 22.5 (tồn 7); `COC.MKIN..014` = D14.5 vs `COC.MKIN.014` = D14 |
| tách chữ/số ở mã 2 đoạn | `VTT.KEO001` (**kéo cắt tôn**) nhập vào `VTT.KEO.001` (**keo dán gioăng**) |
| xuất bộ ba `(prefix, cum, so)` làm khoá | không đơn ánh — 43 nhóm / 115 mã mới / 211 dòng bị gộp, 5 nhóm tái lập đúng luật thứ hai. Nay thay bằng cột `doan` (jsonb, giữ đủ mọi đoạn) + `soDoan` |

## Kết quả

- **11.266 → 11.263 mã mới.** Đúng **3 nhóm đụng**, cả ba đã kiểm chứng là mã trùng thật
  (cùng tên hàng, cùng ĐVT): `COC.DDSQ.005`/`COC.ÐÐSQ.005` "Đèn đội đầu siêu sáng Q5" ·
  `VTT.DCAT.100`/`VTT.ÐCAT.100` "Đá cắt Hải Dương D100" · `VTT.DCAT.180`/`VTT.ÐCAT.180`.
  **16 dòng kế toán / 54.071.240đ** (`COC-DDSQ-005` 3 dòng · `VTT-DCAT-100` 10 · `VTT-DCAT-180` 3),
  cộng 3 dòng `MatCode` và 3 dòng `Inventory` = 22 dòng CSDL. Cả 3 vế `Ð` **chỉ có trong sổ kế toán** —
  0 dòng MatCode, 0 dòng Inventory — nên gộp chỉ xảy ra ở `AccountingInbound`, không đụng tồn kho.
- **9.049/11.266 mã (80,3%) sạch hoàn toàn** — đổi chấm thành gạch, không cờ nào.
- Mã mới: 0 ký tự ngoài `[A-Z0-9-]`, dài 6–16 ký tự, 0 mã cần percent-encode
  (mã cũ có 134 mã cần: `/` 68 · `Ð` 39 · khoảng trắng 22 · `*` 4 · `,` 2).

### Cờ

| Cờ | Mã | Nghĩa |
|---|---:|---|
| `NGHI_TRUNG_TEN` | 956 | tên hàng trùng khít một mã khác — cần anh Huyến duyệt tay |
| `CHI_2_DOAN` | 832 | mã chỉ có 2 đoạn |
| `TIEN_TO_NGOAI_16` | 377 | `BT` 280 · `MRO` 74 · còn lại 23 mã rải rác |
| `TREN_3_DOAN` | 348 | 4–5 đoạn, chở hai chiều kích thước (`BL.BINOX.024.150`) |
| `CO_DOAN_RONG` | 139 | gõ `..` → mã mới có `--` |
| `MAT_PHAN_SO` | 68 | mất dấu `/` của phân số inch |
| `DOI_D` | 39 | có chữ Ð/Đ |
| `CO_GACH_NOI_CU` | 35 | vốn đã có gạch nối |
| `NGHI_DONG_AM` | 28 | O/0, I/1, L/1 — **chỉ đánh cờ, không gộp** |
| `CO_KHOANG_TRANG` | 22 | |
| `KHONG_CO_CAU_TRUC` | 8 | không có dấu chấm nào |
| `DUNG_MA` | 6 | 3 cặp trùng thật |
| `RAC_GO_TEN_HANG` | 4 | gõ tên hàng vào ô mã |
| `CO_DAU_PHAY` | 2 | |

## Kiểm chứng độc lập — đều ĐẠT

| | Kết quả |
|---|---|
| Tính lại luật 1–8 **bằng SQL thuần** (động cơ khác Python) | **0 lệch** / 11.266 |
| Độ phủ ngược trên cả 4 cột / 21.345 dòng | **0 thiếu** |
| Tổng tiền kế toán không đổi | **432.838.269.875đ**, 8.698 nhóm (= 8.701 − 3) |
| Mã mới rò sang `PrDetail.itemCode` / `BidQuoteItem.itemCode` / `Vendor.code` | **0 / 0 / 0** |
| Tự kiểm: các đoạn ghép lại phải ra đúng `maMoi` | **0 lỗi** |

> ⚠️ Kiểm chứng SQL **bắt buộc dùng `replace()`, TUYỆT ĐỐI không dùng `translate()`** —
> `server_encoding` là SQL_ASCII nên `translate()` cắt theo BYTE và sẽ băm nát chữ `Ð` (2 byte UTF-8).

## CẤM

**`maMoi` là chuỗi mờ. Cấm parse bằng `split('-')`** — 1.188/11.266 mã (10,5%) không đúng 3 đoạn,
139 mã chứa `--`. Mọi tra cứu đi qua `"MatCodeMap"`.

**Cấm chuẩn hoá dấu phân tách.** Hai hằng số canh gác, phải luôn đúng:

| Phép | Số nhóm đụng | Nếu ai lỡ tay |
|---|---:|---|
| gộp `--` → `-` | **5** | trộn 5 cặp mũi khoan khác cỡ, 20 dòng |
| bỏ hết gạch nối | **19** | `BL.ECU.01.2` (Ê cu 1/2") nhập vào `BL.ECU.012` (Ê cu M12, tồn 8.038, 86,03 tr) |

Con số giảm đi = có nơi đã chuẩn hoá và trộn mất hàng.

**Cấm đụng bốn cột dùng chung hình dạng nhưng là vũ trụ mã khác:**

| Cột | Dòng dạng chấm | Ghi chú |
|---|---:|---|
| `Vendor.code` | **302** | 302/302 đúng dạng `PREFIX.CUM.SO`, **9 mã tiền tố `VLH`** |
| `PrDetail.itemCode` | 49 | mã dòng dự án; chỉ **5** giá trị là mã vật tư thật |
| `BidQuoteItem.itemCode` | 7 | 0 giao với vũ trụ này |
| `Material.itemCodeExamples` | — | 0 giao |

Một migration kiểu *"tìm mọi chuỗi có dấu chấm rồi đổi"* sẽ **phá 302 mã nhà cung cấp**.

## Chặn trước khi áp

| Mức | Chỗ | Hậu quả đo được |
|---|---|---|
| **CHẶN** | `backend/src/services/prValidator.js:34` | regex tách mã khỏi tên bằng dấu gạch. Mã cũ sai 0/11.266 → **mã mới sai 11.258/11.266 (99,93%)**: `VTT-CSON-050` → itemCode `VTT-CSON`, itemName `050` |
| NẶNG | `backend/src/lib/materialGroup.js:22` | `code.split('-')[1]` — mã cũ 0 nhóm giả → mã mới **33 nhóm giả**; `VLC-VBP-001` "Văng biện pháp" rơi trúng mã nhóm thật `VBP` rồi đi thẳng vào chọn thầu PER_GROUP |
| NẶNG | `inventoryCheckController.js:54,64` | nhánh lui `matCode ‖ itemCode`. Đổi `Inventory.itemCode` mà để `PrDetail.itemCode` nguyên chấm → **7 dòng đang HAS_STOCK lật thành NO_STOCK**, hệ thống bảo đi mua hàng đang có trong kho |
| VỪA | `backend/scripts/backfill_legacy_bidcodes.js:47` | thiếu chốt `MAT_LABELS`, cụm vật tư lọt vào mã gói thầu |
| VỪA | ngoài CSDL | ~37.750 dòng trong 5 tệp + 1.973 dòng trong các bảng `_backup_*` giữ mã cũ |

Ba chỗ từng nghi ngờ nhưng **kiểm chứng là KHÔNG vỡ**: `prValidator.js:72-92` (0/11.266 bị loại),
`procurementUpdater.js:456-459` (0/11.266), `materialDetector.js:51,64` (gạch nối vô hại vì regex
đã có sẵn lớp `[._-]`; module sai sẵn từ trước, không sai thêm).

## Đường áp đề xuất — thêm cột, chạy song song

**Không đổi thẳng.** Lý do bằng số: 16.576/21.345 dòng (77,7%) là `AccountingInbound`, nguồn của nó
là sổ kế toán **bên ngoài** vẫn giữ mã dấu chấm; và kế toán còn đang tự đẻ mã ngoài sổ ở mức
1.613 mã / 2.356 dòng / 39.046.996.542đ = **9,02%** tổng giá trị. Xoá cột chấm là cắt khoá về nguồn.

1. Sao lưu 4 bảng vào `_backup_*_doima_20260820` (~21 MB)
2. `ALTER TABLE ADD COLUMN` cột mã mới (NULL mặc định → tức thời, không viết lại bảng)
3. Đổ mã mới theo thứ tự **MatCode → Inventory → PrDetail → AccountingInbound**
   (hai bảng đầu là hai bảng duy nhất có ràng buộc duy nhất trên cột mã — va chạm phải nổ ở đó,
   trên 4.641 dòng rẻ tiền, chứ không nổ sau khi đã đụng 16.576 dòng kế toán)
4. `CHECK (... ~ '^[A-Z0-9]+(-[A-Z0-9]*)*$')` dạng `NOT VALID` rồi `VALIDATE` riêng
5. Ba phép kiểm chứng độc lập, guard đếm dòng trong giao dịch
6. Cột chấm = khoá **nhận** dữ liệu; cột gạch nối = khoá **hiển thị/xuất**

Đường lui rẻ nhất: `DROP COLUMN` — tức thời, dữ liệu gốc chưa hề bị chạm.

## Nghiệm thu B1 → B7 (20/08/2026)

Chạy thử bằng `ROLLBACK` trước, mọi guard đạt, rồi mới lật sang `COMMIT`.

| Bước | Việc | Kết quả |
|---|---|---|
| B1 | Sao lưu 4 bảng | 4 bảng `_backup_*_doima_20260820` |
| B3 | `ADD COLUMN` ×4, để NULL | tức thời, không viết lại bảng |
| B4 | Đổ mã mới, thứ tự MatCode → Inventory → PrDetail → AccountingInbound | 2.494 / 2.147 / 128 / 16.576 dòng, đúng số kỳ vọng |
| B5 | `CHECK` hình dạng, `NOT VALID` rồi `VALIDATE` riêng + 4 index | `convalidated=true` cả 4; **tự thử chốt: từ chối ghi `VLC.P010.202`** |
| B6 | Ba phép kiểm chứng độc lập | dưới đây |
| B7 | Chạy song song | 0 chỗ trong mã nguồn đọc cột mới · backend `/health` 200, `/api/v1/projects` 401 · `npm test` **20/20** · `tsc` **0 lỗi** |

Sáu guard trong giao dịch: không có phiên khác đang ghi · mốc đầu vào đúng · từ điển phủ đủ ·
`ROW_COUNT` từng bảng khớp · không dòng nào rỗng/sai hình dạng · số mã phân biệt đúng
2494/2147/52/**8698** · tiền, lượng, tồn không đổi so với bản sao lưu · không rò sang vũ trụ mã khác.

### Ba phép kiểm chứng độc lập — đều ĐẠT

| | Kết quả |
|---|---|
| **K1** tính lại luật 1–8 bằng **SQL thuần** trên cả 4 bảng, không nhìn `"MatCodeMap"` | **0 lệch** (0/0/0/0) |
| **K2** tiền quy về mã mới vs quy về mã cũ, đối chiếu qua **bản sao lưu** | **0 nhóm lệch**, 8.698 nhóm |
| **K3** phục hồi ở **mức dòng** + không rò sang vũ trụ mã khác | **0** dòng không tự khai được vế · 0/0/0 rò sang `PrDetail.itemCode`/`BidQuoteItem`/`Vendor.code` |
| **Động cơ thứ ba** — SHA-256 tập cặp (mã cũ, mã mới) trong CSDL so với CSV, tính bằng Python | `92c5d103586c70d7` **khớp tuyệt đối** |

`schema.prisma` đã đồng bộ: 4 trường mới + model `MatCodeMap`, `prisma validate` sạch.
**Không** chạy `prisma migrate dev`, **không** `prisma generate`.

### Đường lui

```
ALTER TABLE "MatCode"           DROP COLUMN "matCodeMoi";
ALTER TABLE "Inventory"         DROP COLUMN "itemCodeMoi";
ALTER TABLE "PrDetail"          DROP COLUMN "matCodeMoi";
ALTER TABLE "AccountingInbound" DROP COLUMN "matCodeMoi";
```

Tức thời, không viết lại bảng. Dữ liệu gốc chưa hề bị chạm nên không cần phục hồi từ sao lưu.

## Giữ hai hệ mã không lệch nhau

Hai lớp, mỗi lớp bịt một loại rò.

### Lớp 1 — chốt CSDL tự điền (bịt mọi đường ghi)

`backend/scripts/chot_dien_ma_he_thong_20260820.sql` — bốn trigger `BEFORE INSERT OR UPDATE OF`
trên `MatCode`, `Inventory`, `PrDetail`, `AccountingInbound`, tra thẳng `"MatCodeMap"`.

**Vì sao phải là trigger chứ không phải sửa từng nơi ghi:** ngoài 3 script nạp còn có
**hai đường ghi sống** tạo dòng `Inventory` mà không script nào đi qua —
`inventoryCheckController.js:116 importStock` và `poController.js:186 tx.inventory.create`.
Cài luật vào mã nguồn JS thì sinh ra bản sao thứ hai của luật, dễ trôi lệch.
Để CSDL tra từ điển là cách duy nhất giữ **một** nguồn sự thật.

Mã chưa có trong từ điển → cột mới để **NULL**. NULL là trạng thái *thấy được*
(đếm được, lọc được), không phải sai âm thầm.

Bốn phép tự thử chạy trong chính script, đều đạt:

| | Kết quả |
|---|---|
| chèn mã có sẵn trong từ điển | `VLC.P010.202` → `VLC-P010-202` ✓ |
| chèn mã lạ | `NULL` ✓ — không đoán |
| đổi mã cũ | mã mới đổi theo ✓ |
| chèn dòng kế toán | `BL.BULO.008` → `BL-BULO-008` ✓ |

Đường lui: `DROP TRIGGER` ×4 + `DROP FUNCTION` ×2.

### Lớp 2 — mô-đun chung cho 3 script nạp

`backend/scripts/lib_ma_vat_tu.py` là **nơi duy nhất** giữ luật chuyển đổi. Ba script nạp
gọi `dong_bo(...)` từ đây, không script nào chép lại luật:

| Script | Bảng |
|---|---|
| `nap_matcode_20260818.py` | `MatCode.matCode` |
| `nap_nhap_kho_ke_toan_20260818.py` | `AccountingInbound.matCode` |
| `noi_prdetail_matcode_20260818.py` | `PrDetail.matCode` |

Ba script khác có ghi vào `PrDetail` nhưng **không** đụng cột mã, đã kiểm:
`import_pr_mto_from_packages.py`, `phan_ho_vat_tu_20260818.py`, `consume_p6_pr_maps.py`.

`dong_bo()` làm ba việc: tìm mã chưa có trong từ điển → **tự thêm** theo luật →
cập nhật cột mới. Mã nào đổi ra **đụng một mã cũ khác thì CHẶN và báo**, không bao giờ
tự sửa để né va chạm. Đã thử cả hai nhánh trên từ điển thật (chỉ đọc):

```
✓ nhận  VLC.P010.999   -> VLC-P010-999     mã mới hoàn toàn
✓ nhận  BL.BULO.365    -> BL-BULO-365      mã mới kiểu sổ cấp mã DA
⛔ CHẶN  COC.DDSQ.00 5  -> (không cấp)      đụng COC.DDSQ.005, COC.ÐÐSQ.005
⛔ CHẶN  COC.ÐDSQ.005   -> (không cấp)      đụng COC.DDSQ.005, COC.ÐÐSQ.005
⛔ CHẶN  VTT.D/CAT.180  -> (không cấp)      đụng VTT.DCAT.180, VTT.ÐCAT.180
```

Bộ sinh `sinh_bang_anh_xa_ma_20260820.py` cũng đã chuyển sang dùng mô-đun chung.
Kiểm chứng tách mô-đun không làm trôi luật: bảng ánh xạ sinh lại **giống hệt từng byte**
bản trước khi tách (`cmp` sạch).

Chạy thật đường đồng bộ trên cả 4 bảng: tự thêm **0** · chặn **0** · cập nhật **0** dòng —
mọi thứ đã khớp sẵn. Mốc không đổi, `npm test` 20/20.

## Việc tiếp theo — CHƯA làm, đang chờ

Mã gạch nối hiện **chỉ nằm trong CSDL**, chưa hiển thị và chưa đi vào luồng nhập.
Trước khi bật ra giao diện phải sửa xong chỗ **CHẶN** ở `prValidator.js:34` (sai 99,93% mã mới)
và hai lỗi nặng ở `materialGroup.js:22` và nhánh lui tồn kho.

## Cần anh Hưng ký trước khi bật mã mới ra giao diện

1. **3 cặp mã trùng thật** — gộp hay giữ tách? 22 dòng / 54.071.240đ. Cả 3 vế `Ð` chỉ tồn tại
   trong kế toán (0 MatCode, 0 Inventory) — đúng dạng mã chết vì bộ gõ cũ.
2. **Cặp đồng âm `VLC.P030.316` / `VLC.PO30.316`** — cùng tên "Thép tấm 30x2000x6000",
   cùng ĐVT Kg, **256.909.117đ** bị chẻ đôi lịch sử. Chiều đối chứng `VLC.P010.067` / `VLC.PO10.067`
   lại là hàng khác thật (khác mác thép) → **không được gộp tự động**.
3. **`BT` (280 mã) và `MRO` (74 mã)** — kết nạp thành tiền tố chính thức thứ 17, 18 hay không?
   Tuyệt đối không ép về 16 tiền tố cũ trong bước này.
4. **6 mã hàng Tết** (`RUOUPL`, `RUOUVODKAG`, `KEOSCL200G`, `DUONGKTR1`, `DAUHD1L`, `CONVGB`) —
   khai tử khỏi hệ mã vật tư chứ đừng cấp mã mới?
5. **956 mã nghi trùng tên** (439 tên hàng bị ≥2 mã mang) — anh Huyến duyệt tay một lần.
6. **Câu quyết định toàn bộ**: sổ kế toán bên ngoài có bao giờ đổi sang gạch nối không?
   Nếu **không** thì hai hệ song song là **trạng thái cuối**, không phải giai đoạn quá độ.
