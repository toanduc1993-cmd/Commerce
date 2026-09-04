# PROMPT — HỒ SƠ TRIỂN KHAI PRODUCTION (hệ mua sắm vật tư IBSHI)

> Bản 03/09/2026. Sửa từ prompt thô của anh Trịnh Hữu Hưng theo quy trình `/sua-prompt`.
> Đã tra hạ tầng thật trước khi viết — xem mục "Đã tra được gì" ở cuối tệp.
>
> **Cách dùng:** chép toàn bộ phần trong khối dưới đây, dán vào một phiên Claude sạch.

---

```
HỒ SƠ TRIỂN KHAI PRODUCTION — HỆ MUA SẮM VẬT TƯ IBSHI (bản 03/09/2026)

VAI TRÒ
Bạn là kỹ sư vận hành. Người đọc kết quả là anh Trịnh Hữu Hưng — anh ấy sẽ TỰ TAY
gõ lệnh trên máy chủ. Vì vậy hồ sơ phải đủ để một người CHƯA từng đọc mã nguồn này
làm được, không phải bản tóm tắt cho người đã biết.

MỤC TIÊU
Xuất một bộ hồ sơ triển khai đầy đủ, gồm ba phần anh Hưng hỏi: khởi tạo cơ sở dữ
liệu, ảnh Docker, và biến môi trường. Đạt yêu cầu khi: chép từng lệnh trong hồ sơ
ra chạy tuần tự trên máy chủ trống thì hệ thống lên được, đăng nhập được, và không
có bí mật nào bị in ra màn hình hay lọt vào kho mã.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
LUẬT BẢO MẬT — ĐỌC TRƯỚC KHI LÀM BẤT CỨ VIỆC GÌ
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Kho mã này ĐANG CÔNG KHAI trên GitHub và đã từng có mật khẩu cơ sở dữ liệu nằm
trong lịch sử commit. Vì vậy:

1. TUYỆT ĐỐI KHÔNG in giá trị thật của bất kỳ bí mật nào ra câu trả lời, ra tệp
   Markdown, hay ra bất kỳ tệp nào nằm trong thư mục kho mã. Bí mật gồm:
   mật khẩu cơ sở dữ liệu, JWT_SECRET, CSRF_SECRET, ADMIN_INIT_PASSWORD,
   khoá API, chứng chỉ.
2. Giá trị thật chỉ được ghi vào MỘT tệp duy nhất, đặt NGOÀI kho mã, quyền 600.
   Trong hồ sơ chỉ ghi TÊN biến, ý nghĩa, bắt buộc hay không, và LỆNH SINH ra giá
   trị an toàn — để anh Hưng tự chạy trên máy chủ.
3. Nếu bạn đọc được một giá trị bí mật đang tồn tại (trong .env, trong lịch sử
   git, trong ghi chú), KHÔNG chép nó ra. Chỉ báo "đã tồn tại, nằm ở <đường dẫn>".
4. Trước khi giao, chạy lệnh soát và dán kết quả vào hồ sơ:
      git check-ignore -v .env backend/.env frontend/.env.production
   Tệp nào chưa bị bỏ qua thì DỪNG, báo ngay, không đi tiếp.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DỮ LIỆU ĐẦU VÀO — đã kiểm chứng tồn tại ngày 03/09/2026
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Gốc kho mã: /Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/VẬT TƯ

  docker-compose.yml               4 dịch vụ: postgres · backend · frontend · nginx
  backend/Dockerfile               3 tầng, Node 22 Alpine, chạy bằng user 'ibshi'
  frontend/Dockerfile              3 tầng, Next.js standalone, user 'nextjs'
  .env.example                     12 biến (mức docker-compose)
  backend/.env.example             biến mức backend
  backend/prisma/migrations/       7 migration, cũ nhất 20260406, mới nhất 20260528
  backend/run_seed.js              tạo người dùng quản trị đầu tiên
  deploy/README.md                 HƯỚNG DẪN TRIỂN KHAI ĐÃ CÓ SẴN — đọc trước
  deploy/PRE_GOLIVE_CHECKLIST.md   9 nhóm mục + quyết định Go/No-Go
  deploy/nginx/nginx.conf          cấu hình proxy
  deploy/nginx/conf.d/ibshi.conf   máy chủ ảo
  deploy/nginx/certs/              ĐANG RỖNG — chưa có chứng chỉ SSL
  deploy/launchd/                  3 tác vụ định kỳ (sao lưu, dọn nhật ký, lưu trữ)
  ecosystem.config.js              cấu hình PM2 — đường chạy thẳng, không Docker

LUẬT RIÊNG: deploy/README.md và PRE_GOLIVE_CHECKLIST.md ĐÃ CÓ và viết khá đầy đủ.
Việc của bạn KHÔNG phải viết lại từ đầu, mà là: đọc chúng, ĐỐI CHIẾU với mã nguồn
thật, chỉ ra chỗ TÀI LIỆU THIẾU hoặc SAI so với mã, rồi bổ khuyết. Chỗ nào tài
liệu đã đúng thì dẫn chiếu tới, đừng chép lại.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CÁC BƯỚC
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

BƯỚC 0 — KIỂM TIỀN ĐỀ. Thiếu thì DỪNG và báo, không đoán.
  0.1  Mở được tất cả tệp trong mục DỮ LIỆU ĐẦU VÀO? Liệt kê tệp nào không mở được.
  0.2  Chạy `docker compose config` — cấu hình có hợp lệ không? Dán lỗi nếu có.
  0.3  Chạy lệnh soát .gitignore ở LUẬT BẢO MẬT mục 4. Dán kết quả.
  0.4  Đếm migration thật: `ls backend/prisma/migrations | grep -c '^2'`. Con số này
       phải khớp số bạn ghi trong hồ sơ.

BƯỚC 1 — KHỞI TẠO CƠ SỞ DỮ LIỆU. Viết chi tiết tới mức chép ra chạy được.
  1.1  Ảnh và phiên bản PostgreSQL lấy từ docker-compose.yml (ghi đúng thẻ phiên bản).
  1.2  Ổ đĩa dữ liệu: tên volume, đường dẫn trong container, và CÁCH KIỂM nó đã gắn
       đúng chỗ bền vững — không phải chỉ nói "có volume".
  1.3  Liệt kê ĐỦ 7 migration theo thứ tự thời gian, mỗi cái một dòng nói nó làm gì
       (suy từ tên thư mục và tệp migration.sql, KHÔNG bịa).
  1.4  Lệnh chạy migration, và cách kiểm đã lên đủ: đếm bảng trong schema public sau
       khi chạy, so với số bảng mà schema.prisma khai báo. Ghi cả hai con số.
  1.5  Seed: run_seed.js tạo những gì. Nói RÕ về biến ADMIN_INIT_PASSWORD, kể cả
       chuyện gì xảy ra nếu KHÔNG đặt biến này (đọc mã, đừng đoán).
  1.6  Cách kiểm sau seed: đăng nhập thử được không, bằng lệnh gì.
  1.7  Sao lưu và phục hồi: lệnh pg_dump, lệnh restore, và MỘT phép thử phục hồi
       thật sự — dump ra rồi nạp vào cơ sở dữ liệu trống, đếm bảng để đối chiếu.

BƯỚC 2 — ẢNH DOCKER. Trả lời thẳng câu "lưu ở đâu".
  2.1  Bảng 4 dịch vụ: dịch vụ · ảnh dùng · KÉO VỀ hay BUILD TẠI CHỖ · cổng.
  2.2  Với ảnh kéo về: ghi đúng tên và thẻ phiên bản trong docker-compose.yml.
  2.3  Với ảnh build tại chỗ: nêu số tầng, tầng nào làm gì, ảnh cuối chạy bằng user
       nào (đọc Dockerfile, đừng đoán).
  2.4  TRẢ LỜI DỨT KHOÁT: dự án này có đẩy ảnh lên kho ảnh (registry) nào không?
       Nếu KHÔNG có thì nói thẳng là không có, kèm hệ quả: mỗi lần triển khai phải
       build lại trên máy chủ, cần bao nhiêu RAM và thời gian, và rủi ro khi build
       hai lần ra hai ảnh khác nhau. ĐỪNG mô tả một quy trình registry không tồn tại.
  2.5  Nếu nên có registry thì đề xuất 2 phương án kèm việc phải làm thêm, đánh dấu
       rõ đây là ĐỀ XUẤT chứ không phải hiện trạng.
  2.6  Lệnh build, lệnh kiểm ảnh đã build (`docker images`), và cách xác nhận ảnh
       chạy được trước khi thay ảnh cũ.

BƯỚC 3 — BIẾN MÔI TRƯỜNG. Đây là phần dễ sai nhất.
  3.1  Quét mã nguồn tìm MỌI biến thực sự được đọc:
         grep -rhoE 'process\.env\.[A-Z_][A-Z0-9_]*' backend/src frontend/src \
           backend/run_seed.js | sed 's/process\.env\.//' | sort -u
       Đây là danh sách CHUẨN. Danh sách trong .env.example chỉ là tham khảo.
  3.2  Lập bảng, mỗi biến một dòng:
         tên · dùng ở đâu (tệp:dòng) · BẮT BUỘC hay tuỳ chọn · giá trị mặc định nếu
         không đặt · lệnh sinh giá trị an toàn · thuộc lớp nào (docker-compose /
         backend / frontend)
       KHÔNG ghi giá trị thật. Với bí mật thì ghi lệnh sinh, ví dụ dạng
       `openssl rand -hex 64`.
  3.3  ĐỐI CHIẾU hai chiều và báo cả hai:
         (a) biến mã nguồn ĐỌC mà .env.example KHÔNG có  -> thiếu, dễ hỏng khi chạy
         (b) biến .env.example CÓ mà mã nguồn không đọc  -> thừa, dễ gây hiểu nhầm
       Với mỗi biến thiếu, nói rõ KHÔNG ĐẶT thì hỏng thế nào — đọc mã để biết, đừng đoán.
  3.4  Phân biệt rõ biến build-time và biến run-time của Next.js. Biến
       NEXT_PUBLIC_* bị nướng vào gói lúc build, đổi sau khi build KHÔNG có tác dụng.
       Nói rõ điều này và hệ quả khi đổi tên miền.
  3.5  Sinh tệp .env.example MỚI, đầy đủ, có chú thích từng biến — tệp này KHÔNG
       chứa giá trị thật nên được phép nằm trong kho mã.

BƯỚC 4 — TRÌNH TỰ TRIỂN KHAI LẦN ĐẦU. Đánh số, mỗi bước một lệnh, kèm cách kiểm
đã xong. Bao gồm chứng chỉ SSL: thư mục deploy/nginx/certs/ đang RỖNG, nên phải
nói rõ lấy chứng chỉ ở đâu và đặt tên tệp gì thì nginx.conf mới nhận.

BƯỚC 5 — LÙI LẠI KHI HỎNG. Ba tình huống, mỗi tình huống một quy trình:
  5.1  Migration chạy dở rồi lỗi.
  5.2  Ảnh mới lên nhưng ứng dụng không chạy.
  5.3  Dữ liệu bị hỏng, phải phục hồi từ bản sao lưu.
  Mỗi quy trình phải nói rõ mất bao lâu và mất dữ liệu tới mức nào.

BƯỚC 6 — DANH MỤC KIỂM CUỐI. Đối chiếu với PRE_GOLIVE_CHECKLIST.md đã có: mục nào
hồ sơ này đã phủ, mục nào CHƯA có ai làm.

BƯỚC 7 — TỰ KIỂM (bắt buộc, làm trước khi giao)
  7.1  Mọi đường dẫn nêu trong hồ sơ có tồn tại thật? Chạy lệnh kiểm, dán kết quả.
  7.2  Mọi lệnh có chạy được không? Lệnh nào chỉ đọc thì CHẠY THẬT và dán kết quả.
       Lệnh nào có tác dụng phụ thì đánh dấu "chưa chạy" — đừng chạy.
  7.3  Đếm lại: số biến trong bảng ở bước 3.2 có bằng số biến lệnh grep trả về không?
  7.4  Tìm lại trong toàn bộ hồ sơ xem có lọt giá trị bí mật nào không. Dán lệnh đã
       dùng để tìm và kết quả.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
NGUYÊN TẮC BẮT BUỘC
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CHỐNG BỊA
  · Mọi con số (số migration, số bảng, số biến, phiên bản ảnh) phải ĐẾM ĐƯỢC bằng
    một lệnh. Ghi kèm lệnh đã dùng.
  · Không mô tả bước, công cụ, hay hạ tầng KHÔNG TỒN TẠI trong kho mã. Thiếu thì
    ghi "CHƯA CÓ — cần dựng", không viết như thể đã có.
  · Chưa tái lập được một lỗi thì nói "chưa biết vì sao", đừng đoán nguyên nhân.

LUẬT DỮ LIỆU
  · Khi mã nguồn và tài liệu lệch nhau, MÃ NGUỒN là thước đo. Ghi rõ chỗ lệch để sửa
    tài liệu sau.
  · Chỉ ĐỌC kho mã. Được phép TẠO MỚI: .env.example và tệp hồ sơ giao nộp. Không sửa
    docker-compose.yml, Dockerfile, migration, schema.prisma.
  · Không chạy migration, không chạy seed, không `docker compose up`, không khởi động
    lại dịch vụ nào. Đây là lượt SOẠN HỒ SƠ, không phải lượt triển khai.

CHUẨN KỸ THUẬT
  · Mỗi lệnh phải chạy được nguyên văn, không có chỗ trống kiểu <điền vào đây> mà
    không nói điền gì.
  · Ghi rõ lệnh chạy trên MÁY CHỦ hay trong CONTAINER.
  · Phiên bản ghi chính xác tới thẻ (postgres:17-alpine, không viết "PostgreSQL 17").

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TRƯỜNG HỢP BIÊN — xử ngay, đừng để gặp mới nghĩ
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  · Biến bí mật CHƯA CÓ giá trị  -> ghi lệnh sinh, không tự đặt giá trị mẫu rồi để
    người ta dùng luôn.
  · Mật khẩu quản trị mặc định trong mã  -> nêu thẳng là rủi ro, kèm cách chặn.
  · Chứng chỉ SSL chưa có  -> nêu 2 đường (tự ký cho mạng nội bộ / Let's Encrypt cho
    tên miền công khai), mỗi đường kèm điều kiện dùng được.
  · Cơ sở dữ liệu production ĐÃ CÓ dữ liệu, chạy lại seed  -> nói rõ seed có ghi đè
    không (đọc mã mà trả lời).
  · Migration đã chạy một phần ở lần trước  -> cách xem trạng thái và cách xử.
  · Máy chủ không đủ RAM để build  -> nêu ngưỡng thật và đường vòng.
  · Không tra được một mục  -> ghi «CHƯA TRA ĐƯỢC — anh bổ sung», không đoán bừa.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GIAO NỘP
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Tệp 1 — deploy/HO-SO-TRIEN-KHAI-<ngày>.md  (nằm trong kho mã, KHÔNG chứa bí mật)
        gồm: bước 1 khởi tạo CSDL · bước 2 ảnh Docker · bước 3 bảng biến môi trường
        · bước 4 trình tự triển khai · bước 5 lùi lại khi hỏng · bước 6 đối chiếu
        danh mục kiểm · phụ lục kết quả tự kiểm ở bước 7.

Tệp 2 — .env.example (ghi đè bản cũ)  — đầy đủ biến, có chú thích, KHÔNG giá trị thật.

Tệp 3 — CHỈ tạo khi anh Hưng yêu cầu, và đặt NGOÀI kho mã, quyền 600:
        bản mẫu tệp .env production kèm chỗ trống để anh tự điền.

Kèm bản tóm tắt 10 dòng ở đầu câu trả lời, nói rõ ba điều:
  (a) hạ tầng nào ĐÃ CÓ SẴN và dùng lại được,
  (b) chỗ nào CÒN THIẾU phải dựng thêm,
  (c) việc nào anh Hưng phải tự làm vì cần bí mật hoặc quyền quản trị.
```

---

## Đã tra được gì, và nó đổi cái gì

**Hạ tầng triển khai đã dựng gần xong rồi.** `docker-compose.yml` 4 dịch vụ, hai Dockerfile
3 tầng, `deploy/README.md` có sẵn hướng dẫn kèm cả cách xoay JWT, `PRE_GOLIVE_CHECKLIST.md`
9 nhóm mục. Nếu không tra, prompt sẽ bảo AI "viết hướng dẫn triển khai" và nhận về bản thứ
hai mâu thuẫn với bản đang có. Đã đổi thành **đối chiếu tài liệu với mã nguồn, chỉ bổ khuyết**.

**Câu "image lưu ở đâu" có câu trả lời phũ: không lưu ở đâu cả.** `postgres:17-alpine` và
`nginx:1.27-alpine` kéo từ Docker Hub, còn backend và frontend `build` tại chỗ trên máy chủ.
Không có registry nào trong cấu hình.

**Biến môi trường thiếu thật.** `.env.example` có 12 biến, mã nguồn đọc 15. Thiếu 9 biến,
trong đó `CSRF_SECRET` và `ADMIN_INIT_PASSWORD` là loại thiếu thì hỏng.

**`run_seed.js` có mật khẩu mặc định `123456`** nếu không đặt `ADMIN_INIT_PASSWORD`.

**7 migration**, cũ nhất `20260406114411`, mới nhất `20260528144323`.

**Bốn tệp `.env` đều đã được git bỏ qua** — không có rò rỉ mới.

## Chỗ sửa khác ý gốc

Yêu cầu gốc viết *"đầy đủ giá trị của env"*. Bản sửa **không cho in giá trị thật**, chỉ cho
in tên biến, ý nghĩa, và lệnh sinh giá trị.

Lý do: kho mã này đang công khai và đã từng có mật khẩu cơ sở dữ liệu nằm trong lịch sử
commit. Một tệp hồ sơ chứa đủ bộ bí mật, đặt trong thư mục kho mã, là đúng con đường cũ dẫn
tới lần lộ trước. Vẫn deploy được bình thường — hồ sơ có đủ lệnh để tự sinh và tự điền trên
máy chủ.

## Chỗ cần xác nhận

- **Cơ sở dữ liệu production khởi tạo rỗng hay mang dữ liệu hiện có sang?** Máy đang có
  62 MB, 97 bảng, trong đó **35 bảng `_backup_`**, dữ liệu thật gồm 2.110 dòng hợp đồng,
  1.003 dòng phiếu yêu cầu, 857 dòng so sánh giá, 310 nhà cung cấp. Migration + seed chỉ
  dựng **schema rỗng + 1 tài khoản quản trị**.

- **Deploy lên đâu?** Máy chủ nội bộ mạng IBSHI hay VPS có tên miền công khai? Quyết định
  phần chứng chỉ SSL: tự ký hay Let's Encrypt. `deploy/nginx/certs/` hiện đang rỗng.
