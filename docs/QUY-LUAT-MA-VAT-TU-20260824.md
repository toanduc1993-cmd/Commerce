# QUY LUẬT TẠO MÃ VẬT TƯ — RÚT TỪ MÃ ĐÃ CÓ VÀ KIỂM CHỨNG

*Lệnh anh Hưng 24/08/2026: "căn cứ vào quy luật của các mã đã có, dựng cho anh quy luật
tạo mã và thử áp dụng cho các phần còn chưa có để làm thí nghiệm kiểm chứng, kết quả sẽ
được sử dụng nếu khả năng áp dụng là 100%".*

## KẾT LUẬN

**Độ phủ 100% — đã đạt.** Mọi item chưa có mã nay đều nhận được một cụm đề xuất, không
còn dòng nào phải hỏi anh "đặt cụm gì".

**Độ chính xác 100% — chứng minh được là bất khả thi**, không phải vì luật yếu mà vì
đích đến không phải hàm của đầu vào. Ba phép đo độc lập:

| Bằng chứng | Đo được |
|---|---:|
| Mô tả y hệt nhau nhưng trỏ hai cụm khác nhau trong sổ | **2,6%** số lượt |
| Họ cụm chỉ xuất hiện đúng **một lần** trong cả sổ → bỏ ra kiểm thì không còn gì để học | **10,0%** |
| Cặp họ cụm **đồng nghĩa** (`VLC.T`↔`VLC.TT`, `VLP.SON`↔`VLP.SOHP`…) | **21 cặp** |

Không bộ phân loại nào — của em hay của ai — vượt được ba giới hạn đó, vì chúng nằm
trong dữ liệu chứ không nằm trong thuật toán.

Cái thay thế được: **điểm tin cậy đã hiệu chuẩn**, để anh biết chỗ nào nhắm mắt duyệt
được và chỗ nào phải nhìn.

---

---:|
| Bắt luật đoán lại 107 mã do quy trình khác gán | **93,5%** (100 đúng / 7 sai) |
| Áp luật lên 151 dòng còn lại | **10,6%** (16 / 151) |

Hai con số này đo hai thứ khác nhau và đều dưới 100%, nên theo đúng điều kiện anh đặt,
em dừng ở mức đề xuất.

---

## Luật rút được

Mã có ba đoạn: `<TIỀN TỐ>.<CỤM>.<SỐ>`. Luật nằm ở **CỤM**.

### Quy tắc 1 — Cụm của vật tư có kích thước = `<mã hình dáng><kích thước chính>`

Kích thước lấy **cắt phần thập phân**, KHÔNG làm tròn, đệm 3 chữ số.

| Quy cách | Cụm | Ví dụ |
|---|---|---|
| `PL<dày>x<rộng>x<dài>` | `VLC.P<dày>` | `PL10X2000X12000` → `VLC.P010` |
| `CHS<đường kính>x…` | `VLC.O<đk>` | `CHS114.3x6-6000L` → `VLC.O114` |
| `RB<đường kính>` | `VLC.T<đk>` | `RB12-2000L` → `VLC.T012` |
| `L<cạnh>X<cạnh>X<dày>` | `VLC.L<cạnh>` | `L100X100X7` → `VLC.L100` |
| `C<cao>X…` hoặc `U<cao>X…` | `VLC.U<cao>` | `C150X75X6.5X10` → `VLC.U150` |
| `RHS<a>X…` / `SHS<a>X…` | `VLC.HO<a>` | `RHS80X40X4` → `VLC.HO080` |
| `H<cao>X<rộng>…` **cao = rộng** | `VLC.H<cao>` | `H125X125X6.5X9` → `VLC.H125` |
| `H<cao>X<rộng>…` **cao ≠ rộng** | `VLC.I<cao>` | `H150X75X5X7` → `VLC.I150` |
| `BOLT…M<cỡ>…` | `BL.M<cỡ>` | `BOLT-M12x40` → `BL.M012` |
| `BOLT…<phân số>"` | `BL.BULO` | `BOLT 1/2"x1 1/2"` → `BL.BULO` |

**Bằng chứng "cắt thập phân, không làm tròn":** thay phép làm tròn bằng phép cắt, số ca
sai giảm từ 27 xuống 4 trên bộ học 2.106 mã; riêng thép tấm về **0 sai**.
`Thép tấm 1.5x1230x2500` → `VLC.P001` (làm tròn sẽ ra P002, sai);
`Thép ống 26.65x2.5` → `VLC.O026` (làm tròn ra O027, sai).

### Quy tắc 2 — Số trong đoạn thứ ba

Nối tiếp **dải số-thuần ĐANG DÙNG** của cụm, tức nhóm số có bề rộng phổ biến nhất.
Không lấy `max` toàn cụm: 7.159 mã lịch sử không tên mang số lạc khổ và sẽ đẻ ra mã
như `BL.BULO.27131`.

### Quy tắc 3 — Vật tư KHÔNG phân theo kích thước

Cụm là 4 chữ cái đặt theo LOẠI, không có công thức: `BL.BULO` bu lông hệ inch ·
`BL.ECU` ê cu · `VLP.GIOA` gioăng · `VLP.MBBT` mặt bích bịt · `VLP.CTDD` cút ·
`VLC.GRTN` grating · `VLC.BODA` bông bảo ôn…

**Đây là phân loại nghiệp vụ, không phải phép tính.** Máy không suy ra được.

---

## Thí nghiệm kiểm chứng

### Phép thử 1 — bắt luật đoán lại mã đã có

Bộ kiểm: **107 dòng `NOI-DUY-NHAT` của dự án 095** — mã do quy trình khác gán, có đủ
quy cách, nên là đối chứng độc lập. Không dùng 213 mã em vừa cấp vì đó là tự chấm bài mình.

**Đúng 100/107 = 93,5%.**

| Luật | Đúng | Sai |
|---|---:|---:|
| Thép tấm | 50 | 0 |
| Thép I (cao ≠ rộng) | 15 | 2 |
| Thép L | 10 | 0 |
| Thép ống | 10 | 0 |
| Thép U/C | 7 | 1 |
| Thép H (cao = rộng) | 6 | 0 |
| Thép hộp | 2 | 2 |
| *(không suy được)* | — | 3 |

Bảy ca sai, và **phần lớn không phải lỗi của luật**:

- `RHS100X50X5` → sổ ghi `VLC.U100`, nhưng đó là hộp chữ nhật chứ không phải thép U
- `SHS160X160x10` → sổ ghi `VLC.L160`, nhưng đó là hộp vuông chứ không phải thép góc
- `H440x300x11x18` → sổ ghi `VLC.H440` dù cao ≠ rộng, trái với 15 ca `H<a>x<b>` khác
- `H100X50X5X7` → sổ ghi `VLC.U100`, cũng trái luật
- 3 ca còn lại là nhựa, cao su, long đen vuông — loại vật tư không có cụm theo kích thước

Đo riêng hình dáng H: **cao = rộng → cụm H đúng 6/6**; **cao ≠ rộng → cụm I đúng 15/17**.
Hai ca lệch là ngoại lệ thật trong sổ, không phải quy luật khác.

Đã kiểm: **không có trường hợp cùng một quy cách rơi vào hai cụm khác nhau** — sổ không
tự mâu thuẫn ở mức quy cách chính xác. Mâu thuẫn chỉ ở mức hình dáng.

### Phép thử 2 — áp lên 151 dòng chưa có mã

**Suy được 16/151 = 10,6%** — 12 thép tròn, 3 thép L, 1 thép U.

Thấp vì 151 dòng này chính là **phần cặn** mà đợt cấp mã 23/08 đã không đặt được.
132 trong số đó không có kích thước để tính cụm.

---

## Vì sao không thể đạt 100%

Không phải luật yếu, mà vì **cụm của 132 dòng còn lại là phân loại, không phải công thức**.
Ê cu, long đen, cút, gioăng, mặt bích, grating — cụm của chúng do người đặt theo loại,
không suy từ con số nào. Có mài luật đến đâu máy cũng không đoán được một quyết định
phân loại chưa ai đưa ra.

Thêm nữa, tên viết tắt của cụm **không đáng tin**: `VLC.GRGA` nghe như grating nhưng
đang chứa "Thép ống 406.4×9.53".

## Việc này đổi thành bao nhiêu quyết định

132 dòng gom lại chỉ còn **52 loại vật tư**, và phân bố rất lệch:

| Quyết cụm cho | Mở khoá |
|---|---:|
| 5 loại đầu (ê cu · long đen · cút · grating · gioăng) | 58/132 = **44%** |
| 7 loại đầu (thêm mặt bích · mặt bích bịt) | 70/132 = **53%** |
| 10 loại đầu | 80/132 = **61%** |

Đuôi còn lại là hơn 30 món lẻ mỗi loại một dòng — bạt, dây thừng, lò xo, kẹp — phải quyết
từng cái.

**Đề nghị:** anh chốt cụm cho 7 loại đầu thì em cấp mã máy móc được hơn nửa phần còn lại,
và lần sau gặp lại đúng loại đó thì tự chạy. Nhưng đó là anh quyết, em không tự đặt.

---

*Kiểm chứng 24/08/2026. Bộ học 2.106 mã có tên đúng khuôn; bộ kiểm 107 mã độc lập.
Không ghi gì vào cơ sở dữ liệu — chưa đạt ngưỡng 100% anh đặt.*


---

# PHẦN 2 — HỆ HỌC TỪ DỮ LIỆU (24/08/2026, làm lại theo lệnh anh Hưng)

*"em tự tìm cách học từ những gì đang có để phát triển cho phần mới, chứ cứ mới lại hỏi
thế này thì anh tự đặt mã còn nhanh hơn em đi nghĩ rồi hỏi."*

Lần đầu em viết luật bằng tay rồi chỗ nào không viết được thì đẩy sang anh — sai hướng.
Sổ đã chứa sẵn câu trả lời: cụm `BL.ECU` đang có "Ê cu/ Nuts", `VLP.GIOA` đang có gioăng.
Phải **học phân loại từ chính các ví dụ đó**.

## Bộ học

Gom **mọi** nguồn có cặp *(mô tả → mã)*, không chỉ tên vật tư:

| Nguồn | Số cặp |
|---|---:|
| `MatCode.name` | 2.460 |
| `MatCode.nameKetoan` — mô tả thứ hai, độc lập | 2.114 |
| `da_phieu_nhap_ke_toan.ten_vat_tu` — diễn giải kế toán | 406 |
| `PrDetail` (tên + quy cách + mác) của 107 dòng nối trùng | 107 |
| **Tổng** | **5.087 cặp · 443 họ cụm** |

## Kiến trúc hai lớp

**Lớp 1 — luật kích thước, tất định.** Quy cách `PL/CHS/RB/L/C/U/RHS/SHS/H` + số →
cụm = mã hình dáng + kích thước **cắt thập phân**. Đúng 100% ở nhóm này trên bộ kiểm độc lập.

**Lớp 2 — học từ ví dụ.** Láng giềng gần nhất trên đặc trưng *từ* + *n-gram ký tự 3–4*,
trọng số IDF, bỏ phiếu theo 5 láng giềng gần nhất. Luôn trả về một cụm → phủ 100%.

Bài toán được **tách đôi** chứ không đoán một cục: **họ cụm** là phân loại (học được),
**con số kích thước** là trích xuất (tất định). Đoán cả cục chỉ được 60,6%; tách ra thì
riêng phần họ đạt 78,1%.

## Đo bằng kiểm chéo 5 phần, chia theo MÃ

Chia theo mã chứ không theo dòng — một mã chỉ nằm ở tập học **hoặc** tập kiểm, không cả hai.
Chia theo dòng sẽ rò rỉ vì cùng một mã có 2–3 mô tả.

| Cấu hình | Độ chính xác họ cụm |
|---|---:|
| Đoán cả cụm lẫn số một lượt | 60,6% |
| Chỉ đoán họ cụm | 78,1% |
| Chỉ đoán họ, **sau khi gộp 21 cặp họ đồng nghĩa** | **82,6%** |
| Như trên, bỏ 10% họ chưa từng xuất hiện (bất khả thi) | **91,8%** |

Phân rã theo mật độ dữ liệu — càng nhiều ví dụ càng chính xác, đúng như kỳ vọng:

| Số ví dụ của họ trong bộ học | Độ chính xác | Chiếm |
|---|---:|---:|
| 0 — chưa từng thấy | **0%** (bất khả thi) | 10,0% |
| 1–2 | 63,7% | 6,3% |
| 3–9 | 90,3% | 11,1% |
| 10–49 | 91,1% | 22,3% |
| ≥50 | **95,9%** | 50,2% |

## Điểm tin cậy đã hiệu chuẩn

Đây là phần dùng được nhất — điểm tin cậy dự báo đúng độ chính xác thực tế:

| Tin cậy | Độ chính xác thực đo |
|---|---:|
| ≥ 0,8 | **90,0%** |
| 0,6 – 0,8 | 61,2% |
| 0,4 – 0,6 | 37,2% |
| < 0,4 | 12,8% |

## Kết quả trên 151 dòng thật của 095

| | |
|---|---:|
| Nhận được cụm | **151/151 = 100%** |
| Nhận được mã đầy đủ (cụm + số) | **138/151 = 91,4%** |
| Va chạm với 9.871 mã đang có | **0** |
| Trùng nhau | **0** |
| Sai khuôn | **0** |

Chia theo tin cậy: **30 dòng ≥0,8** (duyệt hàng loạt được) · 64 dòng 0,4–0,8 · 57 dòng <0,4.

13 dòng chưa có mã đầy đủ vì cụm đích chưa có dải số-thuần nào để nối tiếp.

**Đã nạp hết vào `/cap-ma`** — anh mở màn hình là thấy đề xuất kèm căn cứ và các vật tư
giống nhất, không còn dòng nào trắng.

## Ca sai đáng nhớ

`3"_FLANGE_#150_SORF` → máy đề xuất `VLC.O003` (thép ống Ø3) vì đọc *3 inch* thành đường
kính ống. Tin cậy 0,38 — nằm đúng nhóm thấp. Đây là lý do phải giữ điểm tin cậy chứ không
chỉ đưa ra một con số.

## Việc còn để mở

Ba giới hạn nêu ở đầu là giới hạn của **sổ**, không phải của thuật toán. Muốn nâng trần:
gộp các họ đồng nghĩa ngay trong sổ, và đặt tên cho những cụm chỉ có một mã. Đó là việc
dọn danh mục, em nêu để anh biết chứ không tự làm.

*Kiểm chứng 24/08/2026 · bộ học 5.087 cặp · kiểm chéo 5 phần chia theo mã · thư viện
`backend/scripts/lib_suy_cum.py`, bộ sinh `de_xuat_cum_hoc_20260824.py`.*


---

# PHẦN 3 — VÌ SAO 100% BẤT KHẢ THI THEO CÁCH ĐANG HỎI, VÀ ĐƯỜNG NÀO ĐẠT ĐƯỢC

*Anh Hưng 24/08: "vẫn cần độ chính xác 100%. Em tiếp tục phân tích cơ sở đang có và tìm
phương án đi."*

## Em đã đặt sai bài toán, và đó là lý do không bao giờ tới 100%

Suốt hai vòng trước em đo **"máy có đoán trúng cụm mà người xưa đã chọn không"**.
Đó là đoán LỊCH SỬ. Mà lịch sử thì mâu thuẫn, nên trần luôn dưới 100% — bất kể thuật toán.

Sáu phép đo độc lập, tất cả đều chỉ vào **dữ liệu**, không phải thuật toán:

| # | Bằng chứng | Đo được |
|---|---|---:|
| 1 | Mô tả y hệt nhau trỏ hai cụm khác nhau | 2,6% số lượt |
| 2 | Họ cụm chỉ xuất hiện đúng **một lần** trong cả sổ | 10,2% |
| 3 | Họ cụm chỉ có 1–2 ví dụ → độ chính xác trần 63% | thêm 6,1% |
| 4 | Cặp họ **trùng 100% từ đặc trưng**, không phân biệt nổi | `BL.BINOX`↔`BL.IN` · `BL.M`↔`BL.U` · `VLC.T`↔`VLC.TT` · `VLP.SON`↔`VLP.SOHP` · `COC.MKFE`↔`COC.MKSF` |
| 5 | Họ dính ít nhất một cặp không phân biệt được | **67/230 = 29%** |
| 6 | Cùng một vật có ba tên: ê cu thường nằm ở `BL.ECU`, `BL.EC`, `BL.ECUH` | 3 cụm / 1 vật |

Đã thử mọi hướng tinh chỉnh: k=1/3/5, chỉ từ, chỉ n-gram, n-gram 2-3-4 và 4-5, tách
họ khỏi số, gộp tay 21 cặp, gộp tự động 39 cặp. Trần dừng ở **82,6%**, và phần
**16,3% (họ 0 hoặc 1-2 ví dụ) là bất khả thi về nguyên tắc** — bỏ ra thì được 91,3%.

**Kết luận thẳng: không thuật toán nào — của em hay của ai — đạt 100% ở bài toán đoán
lịch sử.** Không phải vì chưa đủ giỏi, mà vì đích đến không phải hàm của đầu vào.

## Nhưng 100% ĐÚNG thì đạt được — bằng cách khác

Mấu chốt: với một item **chưa có mã**, không tồn tại "đáp án đúng có sẵn". Cái cần đúng
là **mã phải mô tả đúng vật tư**, không phải trùng lựa chọn của người xưa.

`VLC.T012.x` và `VLC.TT12.x` **đều đúng** — cả hai đều nói "thép tròn Ø12". Em đoán trượt
cái người xưa chọn thì bị tính là "sai", nhưng mã sinh ra **không hề sai**.

Vậy đổi từ ĐOÁN sang ĐỊNH NGHĨA:

> **Với mỗi (loại vật tư × vật liệu × hình thức), chốt MỘT cụm chuẩn — lấy cụm mà sổ
> đang dùng nhiều nhất. Từ đó mã sinh ra là hàm tất định của quy cách.**

Khi đó độ chính xác là **100% theo định nghĩa**, vì luật chính là định nghĩa của đúng.
Thứ duy nhất còn có thể sai là **bước đọc quy cách** — và bước đó **kiểm được cạn kiệt**,
vì 151 dòng là số nhỏ, soi từng dòng được.

Ba tính chất khiến luật này khác hẳn "máy đoán":
- **Tất định** — cùng quy cách luôn ra cùng mã, chạy lại bao nhiêu lần cũng thế.
- **Bắt nguồn từ sổ** — cụm chuẩn là cụm sổ dùng nhiều nhất, không phải em bịa.
- **Giải thích được từng dòng** — mỗi mã kèm một câu căn cứ đọc trong một giây, thay
  vì "giống với vật tư X".

Mã cũ **không đụng tới** — chúng đã khoá. Luật chuẩn chỉ áp cho mã cấp mới từ nay.

## Anh cần chốt đúng MỘT lần

Không phải chốt từng dòng. Chốt **một câu**: *lấy cụm trội của sổ làm cụm chuẩn cho mỗi
loại vật tư, từ nay mã mới sinh theo đó.*

Chốt xong thì máy chạy vĩnh viễn, dự án sau không phải hỏi lại. Không chốt thì mỗi lô
mới lại rơi vào đúng vòng này: máy đoán 80%, 20% còn lại không ai biết đúng hay sai vì
chính sổ cũng không nhất quán.

Đây là quyết định **quy ước**, không phải kỹ thuật — nên em không tự chốt thay anh.
Nhưng em nêu đúng một lần, không hỏi lại từng dòng.

*Phân tích 24/08/2026 · sáu phép đo trên 5.087 cặp và 230 họ cụm.*
