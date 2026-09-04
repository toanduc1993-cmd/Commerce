# Soạn sẵn: sửa sổ cấp mã DA cho hai hệ mã

> **Em KHÔNG tự sửa.** Sổ `IBSHI/01-XU-LY/mua-hang/so-cap-ma/SO-CAP-MA-VAT-TU-DA.tsv`
> nằm trong vault, có luật cứng của anh — *"CHỈ GHI THÊM, KHÔNG SỬA DÒNG CŨ (lệnh anh Hưng 17/08/2026)"* —
> và luật SCMS: *"các sổ .tsv là chỉ-ghi-thêm; phần mềm chỉ ĐỌC, không sửa/ghi ngược vào vault"*.
> Việc này sửa **dòng luật ở đầu sổ** và **thêm một cột**, tức là sửa dòng cũ. Anh hoặc DA dán vào.
>
> Căn cứ: anh Hưng chốt 20/08/2026 — *"để song song 2 mã, kế toán và hệ thống"* và
> *"cấp cả hai cùng lúc, ghi cả hai vào sổ"*.

## 1. Thay dòng luật thứ hai ở đầu sổ

**Đang là:**

```
#  - dùng lại CỤM có sẵn nếu hợp; SỐ = số tiếp theo của dải số-thuần trong cụm (kiểm không trùng);
```

**Đổi thành:**

```
#  - dùng lại CỤM có sẵn nếu hợp; SỐ = số tiếp theo của dải số-thuần trong cụm (kiểm không trùng);
#  - từ 20/08/2026 CẤP CẢ HAI MÃ CÙNG LÚC (lệnh anh Hưng): cột ma_moi giữ dạng dấu chấm
#    <PREFIX>.<CỤM>.<SỐ> cho kế toán, cột ma_he_thong giữ dạng gạch nối cho phần mềm.
#    Luật đổi: mỗi dấu chấm thành ĐÚNG MỘT gạch nối; Ð/Đ->D; bỏ khoảng trắng, dấu / và dấu -;
#    dấu * thành X; dấu , bỏ. KHÔNG gộp đoạn, KHÔNG tách chữ/số, KHÔNG đệm số 0.
#    Ví dụ: BL.BULO.364 -> BL-BULO-364 · VLC.GRTN.031 -> VLC-GRTN-031 · BL.M012.131 -> BL-M012-131
```

## 2. Thêm một cột vào dòng tiêu đề

**Đang là:**

```
stt	ngay	ma_moi	ten_chuan	prefix	cum	can_cu	ma_gan_nhat_hien_co	nguoi_tao	trang_thai
```

**Đổi thành** (chèn `ma_he_thong` ngay sau `ma_moi`):

```
stt	ngay	ma_moi	ma_he_thong	ten_chuan	prefix	cum	can_cu	ma_gan_nhat_hien_co	nguoi_tao	trang_thai
```

## 3. Điền cột mới cho 5 dòng đã cấp

Chỉ thêm một ô vào mỗi dòng, không sửa gì khác:

| stt | ma_moi (giữ nguyên) | ma_he_thong (điền mới) |
|---|---|---|
| 1 | `VLC.O355.052` | `VLC-O355-052` |
| 2 | `VLC.P010.313` | `VLC-P010-313` |
| 3 | `BL.BULO.364` | `BL-BULO-364` |
| 4 | `BL.M012.131` | `BL-M012-131` |
| 5 | `VLC.GRTN.031` | `VLC-GRTN-031` |
| 6 | *(không cấp — dùng `VLC.BODA.80`)* | `VLC-BODA-80` |

## 4. Sau khi anh dán xong

Báo em một tiếng, em sẽ:

- nạp 5 mã đó vào từ điển `"MatCodeMap"` (hiện chưa có, vì chúng ở trạng thái `DE-XUAT`);
- chạy kiểm va chạm — mã mới nào đụng mã đã có thì em chặn và báo, không tự đổi;
- ghi lại mã băm SHA-256 mới của sổ vào tracklog phòng TM.

## Lưu ý cho DA khi cấp mã mới

Đoạn cuối **không đệm số 0**. `BL.ECIN.1/2` là ren 1/2 inch, `BL.ECIN.012` là số thứ tự 12 —
hai mặt hàng khác nhau. Đệm số sẽ nhập chúng làm một; đã đo được 236 va chạm kiểu này.

Cũng **đừng gõ hai dấu chấm liền** (`COC.T050..022`). Trong sổ hiện có 139 mã như vậy và chúng
sinh ra mã hệ thống có gạch nối đôi (`COC-T050--022`) — xấu nhưng buộc phải giữ, vì
`COC.T050..022` là mũi khoan 22.0 còn `COC.T050.022` là 22.5, hai mặt hàng thật.
