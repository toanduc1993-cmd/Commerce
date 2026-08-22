# Module 3 — ba vấn đề anh Hưng nêu 20/08/2026

> Nguyên văn: **1.** "Bảng phụ cần chia ô, phân loại" · **2.** "Khi xem 1 bảng phê duyệt, cần biết
> nó nằm ở phần nào" · **3.** "Duyệt PO xong làm gì tiếp??????"
>
> Điều tra ba hướng độc lập + một vòng phản biện. Phản biện **bác 10 đề xuất** của vòng điều tra,
> trong đó có đề xuất sẽ tạo lỗi im lặng gán 0 dòng mà vẫn báo thành công.

## Vấn đề 1 — hai chuyện khác nhau, chỉ một chuyện giải được

### (a) Dòng cao 205px KHÔNG phải do thiếu phân nhóm — ĐÃ SỬA

Ô `Profile / Grade` là ô **duy nhất** trong bảng không có `max-w`, `truncate`, `nowrap`,
lại bọc `grade` trong thẻ `<div>` (thẻ khối, luôn xuống dòng riêng). Nó hứng trọn phần bị bóp:

| Cửa sổ | Ô Profile/Grade | Dòng cao | Bảng cao |
|---|---:|---:|---:|
| 1434px | 239px | 55px | 5.098px |
| 1280px | 111px | 106px | 9.828px |
| 1152px | 61px | **205px** | **19.062px** = 48 màn hình |

Riêng thẻ `<div>` bọc `grade` chiếm 120px trong ô 205px đó. Ở đợt này `grade` là **cùng một câu
61 ký tự lặp lại đủ 93 dòng** ("bạt da 2 lớp chống nước, khuyên cách nhau 500-mua theo bản vẽ").

**Đã sửa** ở ba chỗ trong `frontend/src/app/duyet/page.tsx` (bảng duyệt, tab so sánh, bảng 2):
chốt `max-w` + `truncate`, đưa nội dung đầy đủ vào `title`. Đo lại trên trình duyệt ở cửa sổ
**986px** — hẹp hơn cả lúc đo lỗi:

| | Trước | Sau |
|---|---:|---:|
| Bảng "1. Chọn NCC" | 205px/dòng · 19.062px | **62px/dòng · 5.796px** |
| Bảng 2 tổng hợp | 135px/dòng · 12.114px | **58px/dòng · 5.418px** |

### (b) "Chia ô, phân loại" — dữ liệu KHÔNG đủ cho gần nửa số đợt lớn

Với đúng đợt `BID-VPI095-2604-VDK-001` (93 dòng), **mọi cột đều vô dụng**: `itemCode`, `grade`,
`uom`, `notes`, `selectedVendorName`, `groupCode` đều chỉ có **1 giá trị** trên cả 93 dòng;
`itemName` và `profile` thì **93 giá trị** — mỗi dòng một nhóm.

Tiêu chí duy nhất chia được đợt này nằm **bên trong chuỗi Mô tả** — tiền tố chữ của mã con
`I95-BAT-**IFR**25` → 7 nhóm cân đối: IFR 25 · RFR 19 · SC 12 · CC 12 · BFR 10 · DW 9 · BC 6.
Nhưng quy ước đó chỉ có ở **26,5%** số dòng toàn hệ và chỉ cứu được **1/63** đợt lớn.

`groupCode` hiện tại gần như vô dụng: **201/251 đợt chỉ có 1 nhóm**; trên 9 đợt ≥40 dòng thì
5 đợt chỉ 1 nhóm. Vậy mà `page.tsx:685` vẫn mời người dùng chọn chế độ PER_GROUP.

Quy tắc tốt nhất đo được (`grade` → `groupCode`) đạt **28/63** đợt ≥8 dòng. Thêm ba bậc nữa
chỉ mua thêm 6 đợt. **35/63 đợt lớn không có nhóm thật** — phần đó phải sắp xếp cứng và kẻ vạch,
không được bịa nhóm.

> ⚠️ **Chia nhóm phải sửa ở `backend/src/lib/materialGroup.js`, TUYỆT ĐỐI không sửa riêng
> `frontend/src/lib/bid-compare.ts`.** Backend tự suy lại thành viên nhóm bằng
> `groupCodeOf(it) === groupCode` (`bidSelectionModeController.js:157`); gửi mã nhóm mới lên thì
> khớp **0 dòng** nhưng giao dịch vẫn thành công và giao diện vẫn hiện dấu tích xanh.

## Vấn đề 2 — bộ lọc dự án không tác dụng lên module 3

**Đã sửa phần rẻ:**
- `BidListSidebar.tsx:47` chỉ in `b.bidCode`, mà **154/251 đợt có `bidCode` NULL** → nút hiện
  dòng trống. Cả 154 đợt đó đều có `legacyBidCode`. Nay hiện `bidCode || legacyBidCode`.
- Thêm **mã dự án** cạnh mã đợt — dữ liệu đã có sẵn cả hai đầu, chỉ chưa in ra.

**Chưa sửa, cần anh quyết:** bộ lọc dự án ở thanh bên (`WorkspaceSelector`) chỉ được **đúng một
trang** tiêu thụ là `/lam-ro-ky-thuat`. Module 3 không đọc nó — `duyet/page.tsx:83` gọi
`fetchBidAnalyses()` rỗng, dù `api.ts:643` đã nhận `projectCode` và backend đã hiện thực.
Nên thanh bên ghi 25-SED-I-102 (4 đợt) trong khi màn hình mở đợt của 25-VPI-I-095 (96 đợt).

Không phải sửa 1 dòng như tưởng: **15/251 đợt có `projectId` NULL** (bật lọc là chúng biến mất
khỏi mọi màn hình); bảng `Project` có 63 dự án nhưng chỉ **12 mã có đợt báo giá**; và backend
**âm thầm bỏ qua** mã dự án không khớp (`if (p) where.projectId = p.id`) — trả đủ 251 đợt
trong khi người dùng tin là đã lọc.

**Bất khả thi:** truy ngược đợt → phiếu mua hàng. `prId` **0/251**, `prDetailId` **0/251**,
`BidAnalysisPrLink` chỉ 5 dòng phủ 1 đợt (0,4%).

**Đính chính:** khối nhận dạng đợt **không** trôi khi cuộn (`page.tsx:253` có `shrink-0`, nằm
ngoài vùng cuộn). Cái trôi mất là **hàng tiêu đề cột** (`page.tsx:723` thiếu sticky).

## Vấn đề 3 — không đi đâu được cả

**Chuỗi `poCode` xuất hiện đúng MỘT lần trong toàn bộ giao diện**: một dòng thông báo nổi ở
`duyet/page.tsx:200`. Tạo PO xong, mã đơn nhấp nháy một cái rồi biến mất vĩnh viễn.

Phần mềm còn tự bảo người dùng đi sai đường: sau khi tạo PO nó hiện nút
**"Đã có PO — Xem /hop-dong"** (`page.tsx:310-318`). Sang đó tìm đúng mã PO thì
**"Chưa có hợp đồng nào"** — đã thử tận tay, `PO-260817` cho 0/2.010 kết quả.

### Mạch đứt ở đâu

`createPoFromBid` ghi `ContractDetail` mà **không ghi `contractNo`**, trong khi cả ba màn hạ nguồn
(`/hop-dong`, `/warehouse`, `/thanh-toan`) nhận diện đơn hàng **bằng `contractNo`**.
`contractController.js:19` lọc `contractNo: { not: null }` → loại sạch.
Đo: 1/1 dòng sinh từ PO có `contractNo` NULL; module 4 hiện 1.760 hợp đồng, **0 đến từ PO**.

### Backend đã xây xong, chỉ thiếu nút bấm

| Đã có | Nơi gọi |
|---|---|
| `fetchPOs` (`api.ts:550`) | **0** |
| `fetchGRNs` (`api.ts:552`) | **0** |
| `POST /api/v1/receipts/receive` (`procurementRoutes.js:110`, `poController.js` hiện thực đủ, có tạo GRN + cập nhật tồn kho trong giao dịch) | **0** |

Đó là lý do `GoodsReceivedNote` = 0 dòng — **không phải chưa làm backend, mà là làm xong rồi
không có nút bấm**.

### Ba cái bẫy khác

1. **Bấm nhầm là kẹt vĩnh viễn.** Không có route huỷ PO nào tồn tại, trong khi thông báo lỗi 409
   lại bảo người dùng *"Huỷ đơn cũ trước nếu muốn tạo lại"* — hướng dẫn một việc không có thật.
2. **Module 5 có bẫy con gà quả trứng.** Nó chỉ liệt kê dòng đã có `arrivedDate`, mà nút đặt
   `arrivedDate` lại nằm trong chính dòng đó → hàng vừa đặt không bao giờ tự vào được.
   (Đính chính: module 5 **không** rỗng — đang hiện 656 dòng từ `ContractDetail` có `arrivedDate`.
   Nhánh `GoodsReceivedNote` là một luồng chết song song, không màn nào gọi tới.)
3. **PO không lọc được theo dự án.** `PurchaseOrder` không có `projectId`, mà đường vòng qua
   `bid.pr.project.code` (`listController.js:208-210`) cũng hỏng vì `prId` NULL 251/251 →
   lọc dự án trả 0 dòng cho mọi PO. Đổi sang `bid.projectId` thì 236/251 đợt lọc được ngay.

### contractNo tự sinh có an toàn không — đo chứ không đoán

Gán `contractNo = poCode` **hôm nay là an toàn**: 0 mã hiện có khớp dạng `PO-%` (có 168 mã bắt đầu
bằng "PO" nhưng đều dạng `PO/2025-04-08-001`), `ContractDetail` **không có chỉ mục duy nhất** trên
`contractNo`, module 4 sẽ đi từ 1.760 → 1.761 và không bản ghi cũ nào đổi.

**Rủi ro không nằm ở trùng mã — nằm ở nghiệp vụ:** đơn đặt hàng nội bộ (PO) và hợp đồng đã ký với
NCC (HĐ) là hai vật khác nhau, mà hệ thống đang trộn chúng vào cùng bảng `ContractDetail`.

## Phát hiện ngoài ba câu hỏi

- **Lỗi im lặng — ĐÃ SỬA.** Nút gán NCC cho cả nhóm báo thành công kể cả khi gán **0 dòng**
  (`page.tsx:139` không kiểm `applied === 0`). Nay báo đỏ khi không gán được dòng nào.
- **Chỉ 28/251 đợt (11,2%) thật sự có dòng được duyệt.** 159 đợt mang nhãn SELECTED mà 0 dòng duyệt.
- **51/63 dự án không có đợt báo giá nào** — nếu đấu bộ lọc dự án vào module 3 mà không lọc danh
  sách, người dùng sẽ chọn trúng 51 dự án cho ra màn hình rỗng.

## Đã sửa trong đợt này

| Việc | Tệp | Kết quả đo |
|---|---|---|
| Chốt bề rộng ô Profile/Grade ở 3 bảng | `duyet/page.tsx` | dòng 205→62px, hai bảng 31.176→11.214px |
| Thanh bên hiện mã thật + mã dự án | `BidListSidebar.tsx`, `api.ts` | cứu 154/251 nút đang trống |
| Vá lỗi im lặng gán nhóm 0 dòng | `duyet/page.tsx` | báo đỏ thay vì dấu tích xanh |

`tsc` 0 lỗi. Kiểm bằng mắt trên đợt 93 dòng ở cửa sổ 986px.

## Anh Hưng chốt 20/08

1. **PO là BƯỚC RIÊNG**, không phải hợp đồng → làm màn hình đơn hàng. **KHÔNG** tự sinh
   `contractNo`; số hợp đồng chỉ điền sau khi ký giấy với NCC, lúc đó đơn mới lên module 4.
2. **Chia nhóm**: chia được thì chia, không thì sắp xếp cứng + kẻ vạch. Không bịa nhóm.

### Đã làm theo quyết định 1 — bước 3b "Đơn hàng (PO)"

| Việc | Tệp |
|---|---|
| Trang mới `/don-hang` — danh sách PO, bung ra xem từng dòng hàng, liên kết ngược về đợt báo giá | `frontend/src/app/don-hang/page.tsx` |
| Mục `3b Đơn hàng (PO)` chèn giữa bước 3 và 4 | `Sidebar.tsx` |
| Nút sau khi tạo PO trỏ `/don-hang` thay vì `/hop-dong` — **đây chính là cái biển chỉ sai đường** | `duyet/page.tsx` |
| Thông báo sau khi tạo PO nói rõ xem ở đâu | `duyet/page.tsx` |
| API trả thêm `actualProfile`, `actualGrade`, `notes`, `projectCode`, `currency`, `arrivedDate` — thiếu mấy cột này thì màn đơn hàng không nói được nó mua **cái gì** | `listController.js` |
| **Vá bộ lọc dự án của PO**: đi qua `bid.pr.project.code` mà `prId` NULL 251/251 → lọc trả 0 dòng cho mọi PO. Nay ưu tiên `bid.project` (có ở 236/251 đợt) | `listController.js` |

Cột **Số HĐ** trong bảng chi tiết hiện chữ "chưa có" màu hổ phách khi `contractNo` trống, kèm chú
giải vì sao đơn chưa lên module 4 — thay vì để người dùng tự đoán như trước.

`tsc` 0 lỗi · `GET /don-hang` trả 200, render đúng.

### Còn lại

- Chia nhóm bảng phụ theo quyết định 2 — sửa ở `backend/src/lib/materialGroup.js`, **không** sửa
  riêng frontend (xem cảnh báo ở vấn đề 1).
- Tiêu đề bảng dính khi cuộn — phải kèm `min-w-max` cho thẻ `table`, nếu quên thì cuộn ngang chết.
- Không có route huỷ PO, trong khi lỗi 409 bảo "huỷ đơn cũ trước".
- Bẫy con gà quả trứng ở module 5.
- Lọc dự án cho module 3 (15 đợt không có dự án).
- Nhánh `GoodsReceivedNote` chết: xoá hẳn hay hợp nhất.


---

# Bổ sung 22/08 — chia lại danh mục duyệt (làm bước 1→9)

Anh Hưng: *"danh mục này quá dài, cần được phân chia lại theo nhóm vật tư, theo nhà cung cấp,
có đổi mầu khi select mỗi cell"* + *"bổ sung: chia theo dự án, lọc theo dự án, lọc theo nhóm"*.

## Đề xuất đã trình và cái đo được

Trục chia **theo việc cần làm**, vì hai ý gốc dữ liệu không đỡ nổi:

| Ý | Đo được |
|---|---|
| chia theo **nhóm vật tư** | `groupCode` cho đúng 1 nhóm ở **201/251 đợt**, chia được 24/63 đợt lớn |
| chia theo **nhà cung cấp** | có nghĩa ở **1/63** đợt lớn (53/63 chưa gán ai); theo NCC rẻ nhất từng dòng: 15/251 |
| **nguyên nhân thật** | **154/251 đợt (61%) không có một dòng nào có đơn giá**; 153 trong số đó có đúng 0 bản ghi báo giá |

Sáu rổ theo việc, cộng đủ 251: cần so sánh 34 · chỉ cần xác nhận 33 · đang gán dở 4 ·
đã gán chờ tạo PO 25 · đã tạo PO 1 · chưa có báo giá 154.

## Đã làm — chín bước

| # | Việc | Tệp | Đo được |
|---|---|---|---|
| 1 | Tiêu đề bảng duyệt **dính khi cuộn** | `duyet/page.tsx` | thead `sticky top:0` trong khung cuộn thật (`max-h-[70vh]`, cuộn dọc = true) |
| 2 | Sửa thứ tự sắp xếp | `bidAnalysisController.js` | `nulls:'last'` + tiêu chí phụ; đợt đầu giờ **có ngày thật** (trước: NULL, đợt có ngày đầu tiên nằm ở hàng 212/251) |
| 3 | Gập 154 đợt chưa có báo giá | `BidListSidebar.tsx` | rổ gập sẵn, danh sách mặc định còn 97 hàng |
| 4 | Huy hiệu NCC hết nói dối | `BidListSidebar.tsx` | đếm `soNccCoGia`; bằng 0 thì ghi "chưa có báo giá" (153 đợt) |
| 5 | Chặn bảng rỗng | `duyet/page.tsx` | thẻ cảnh báo + nút "vẫn hiện bảng trống" |
| 6 | Ô tìm kiếm | `BidListSidebar.tsx` | lọc mã đợt / tên gói / dự án |
| 7 | Chia rổ + **3 trục** + **2 bộ lọc** | `BidListSidebar.tsx`, `bidAnalysisController.js`, `api.ts` | Chia theo **Việc / Dự án / Nhóm VT**; lọc **13 dự án**, **26 nhóm vật tư**, đều kèm số đếm |
| 8 | Sửa ba lỗi màu + **bấm thẳng ô giá** | `duyet/page.tsx` | 26 ô bấm được/đợt · ô vàng chỉ khi ≥2 báo giá · ✕ đỏ cho `scope='X'` · vạch đỏ cho dòng đã gán mà đơn giá 0 · thêm trạng thái rê chuột |
| 9 | Chặn PER_GROUP khi chỉ 1 nhóm | `SelectionModeChooser.tsx` | nhãn "chỉ 1 nhóm" + khoá thẻ; áp cho 201/251 đợt |

### Ba con số mới ở API danh sách

`soNccCoGia` · `soDongDaGan` · `nhomVatTuTroi` — gộp trong 2 truy vấn, không N+1.
`nhomVatTuTroi` suy bằng `groupCodeOf` — **cùng một nguồn** với chế độ PER_GROUP, không tự
định nghĩa khoá riêng (nếu định nghĩa riêng thì nút "gán cả nhóm" sẽ khớp 0 dòng mà vẫn báo thành công).

## Kiểm chứng bằng mắt

Đăng nhập thật, đo trên trình duyệt:
- ba trục chia đều đổi đúng: rổ "CẦN SO SÁNH 34" → "25-VPI-I-095 96" → "VTC01 93"
- hai bộ lọc: 14 lựa chọn dự án, 27 lựa chọn nhóm, đều có số đếm
- bảng duyệt: thead dính, 26 ô bấm được, 10 ô rẻ nhất, 5 ô ✕, hover có
- **thử bấm một ô giá**: dòng lên vạch xanh, ô tô xanh, ô thả xuống tự nhảy sang "Ngọc Hiếu";
  bấm lại để bỏ gán → **trả đúng nguyên trạng 0/11 dòng, status OPEN**, mốc toàn hệ 362 dòng không đổi

`npm test` 20/20 · `tsc` 0 lỗi · `/duyet`, `/don-hang`, `/hop-dong` đều trả 200.

## Ghi chú về bộ lọc dự án

Vòng phản biện từng đề nghị **cắt** nó: 25/34 đợt rổ "cần so sánh" cùng thuộc 25-VPI-I-095 nên
lọc dự án gần như không cắt thêm gì. Anh Hưng yêu cầu nên vẫn làm — chỉ ghi lại để biết nó
ít tác dụng hơn bộ lọc theo việc.
