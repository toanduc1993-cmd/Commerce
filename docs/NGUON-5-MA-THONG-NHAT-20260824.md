# NGUỒN 5 — MÃ THỐNG NHẤT

*Lệnh anh Hưng 24/08/2026: bốn nguồn logic cấp mã đang chạy song song — anh Huyến,
kế toán, PR kỹ thuật, sổ upload. Dựng nguồn thứ 5 sửa lỗi của cả bốn, phát huy thế mạnh
từng nguồn, phủ 100% vật tư, tra ngược được về bất kỳ nguồn nào đã có mã.*

## Bốn nguồn — đo trên dữ liệu thật

| # | Nguồn | Khuôn mã | Số mã | Thế mạnh | Điểm yếu |
|---|---|---|---:|---|---|
| 1 | anh Huyến | `VLC.P008.001` | 9.653 | ngắn, ổn định, có sổ đăng ký | mờ nghĩa · 74% không có tên · cụm trùng nghĩa |
| 2 | Kế toán | dùng mã Huyến + `BT.SP005131` | 410 | **tên chuẩn hoá đọc được** · có đơn vị tính | 139 mã `BT.<tài sản>` chỉ 2 đoạn, lệch hệ |
| 3 | PR kỹ thuật | `VLC-PL10x2000x12000-SS400` | 221 | **tự mô tả — tính được không cần sổ** | 1–5 đoạn · lẫn tiếng Việt và khoảng trắng |
| 4 | Sổ cấp mã DA | như Huyến + căn cứ | 6 | **có vết kiểm toán** — ai cấp, khi nào, vì sao | thủ công |

Điểm chung chí mạng: **không nguồn nào tự thấy được mình trùng với nguồn khác.**

## Nguồn 5 lấy gì của ai

| Lấy từ | Cái gì |
|---|---|
| Nguồn 3 | **Vân tay vật tư** — ý tưởng mã tự mô tả, suy tất định từ quy cách nên không cần sổ |
| Nguồn 1 | **Khuôn mã ngắn** `PREFIX.CỤM.SỐ` — không đẻ khuôn thứ ba |
| Nguồn 2 | **Tên chuẩn hoá** làm tên hiển thị |
| Nguồn 4 | **Vết kiểm toán** — mỗi mã ghi rõ đến từ nguồn nào |

## Vân tay vật tư

```
<LOẠI> | <CỠ> | <MÁC> | <VẬT LIỆU>
```

Ví dụ `L|100x100x10x12000|SS400|THEP`. Suy tất định từ mô tả hoặc quy cách:

- **LOẠI** — 21 loại, nhận theo danh từ chỉ loại
- **CỠ** — tới bốn số đầu, sau khi bỏ ký hiệu tiêu chuẩn và đổi hệ inch về thập phân
- **MÁC** — SS400, A572-GR50, TP304…
- **VẬT LIỆU** — THÉP / INOX / MẠ KẼM

**Cùng vân tay ⇒ cùng vật tư.** Đó là cách nối bốn nguồn lại, và cũng là cách phát hiện
mã trùng nghĩa mà không nguồn nào tự thấy.

## Kết quả

| | |
|---|---:|
| Vật tư nhận diện được | **1.552** |
| Mã tra chéo được trên cả 5 nguồn | **1.919** |
| Vật tư nối được từ ≥2 nguồn | **196** |
| Vật tư đang mang nhiều mã trong cùng một hệ | **118** |

Ví dụ thật — gõ mã kỹ thuật PR ra được đủ cả ba nguồn:

```
VLC-L100X100X10x12000-SS400
  → vân tay  L|100x100x10x12000|SS400|THEP
  → 1 anh Huyến   VLC.L100.006
  → 2 Kế toán     VLC.L100.006
  → 3 PR kỹ thuật VLC-L100X100X10x12000-SS400
```

## Năm lỗi tự tìm ra khi dựng

1. **Thiếu chiều vật liệu** → long đen inox `BL.VDIN` và long đen thường `BL.VDPH` bị gộp
   làm một. Thêm chiều THÉP/INOX/MẠ KẼM.
2. **Hệ inch đọc sai** → `NUT-3/4"` ra cỡ `3x4`. Đổi phân số về thập phân trước khi đo.
3. **Ký hiệu tiêu chuẩn lọt vào kích thước** → `A194-A479-TP309S` ra cỡ `3x4x194`.
   Bỏ ký hiệu tiêu chuẩn trước khi đếm số. Sót `SA53`, `A-312` (có gạch nối) — vá tiếp.
4. **Chỉ lấy 3 số** → thép L dài 6000 và dài 12000 gộp làm một. Nâng lên 4 số.
5. **Chữ số của chính MÃ lọt vào cỡ** → `VLC.P008.001` đẻ ra vân tay
   `PL|8x1500x12000x008.001|…`. Chỉ nguồn PR được dùng mã làm quy cách, vì chỉ mã PR
   tự mô tả. **Lỗi này đang CHE GIẤU trùng lặp** — sửa xong số vật tư trùng mã nhảy
   từ 57 lên 118, đó mới là số thật.

Và một báo động giả: mã dấu chấm `VLC.L100.006` với mã PR `VLC-L100X100X10x12000-SS400`
là **hai hệ khác nhau**, không phải cấp trùng. Cảnh báo nay chỉ kêu khi trùng trong
CÙNG một hệ.

## Giới hạn — nói thẳng

Phủ **100% vật tư CÓ MÔ TẢ**. Còn **7.159 mã lịch sử không có tên ở bất kỳ đâu**
(`HISTORICAL_PRE_2026`, `LEGACY_REFERENCE_ONLY`) — nguồn chỉ có mã, tiền tố và cờ hiện diện,
không một chữ mô tả. Không logic nào tính được vân tay từ hư không. Muốn phủ nốt thì phải
bổ sung tên cho chúng, đó là việc dọn danh mục.

## Màn hình

`/check-ma` — gõ mã của bất kỳ nguồn nào, hoặc gõ thẳng quy cách/tên vật tư. Trả về vân tay,
mã hệ thống, và đủ mã ở mọi nguồn. Có bảng toàn cảnh 5 nguồn và danh sách vật tư đang mang
nhiều mã.

*Dựng 24/08/2026 · `lib_van_tay.py` · `nap_ma_thong_nhat_20260824.py` ·
`ddl_ma_thong_nhat_20260824.sql` · `checkMaController.js` · `/check-ma`*
