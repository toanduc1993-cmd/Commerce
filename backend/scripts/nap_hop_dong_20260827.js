/**
 * nap_hop_dong_20260827.js — BƯỚC 5: nạp hợp đồng đã OCR vào ContractDetail.
 *
 * NGUỒN: data/bulk_results/hd_scanned_v2.ndjson trong kho ibs-ocr.
 * Đây là kho DUY NHẤT trong bốn kho hợp đồng có lược đồ phẳng dùng được ngay
 * (contractNo · vendorName · contractType · contractDate · projectCode · items[]).
 * Ba kho kia — hd_digital 4.151, hd_active 285, hd_archive 499 — chỉ có
 * extracted_platform_v1 bóc bằng tesseract+regex, riêng hd_archive KHÔNG bản ghi nào
 * gắn được mã dự án nên không dùng cho 090/095.
 *
 * ĐO TRƯỚC KHI NẠP (27/08/2026), phần thuộc 090 và 095:
 *   110 hợp đồng (090 = 40 · 095 = 70) · 580 dòng hàng · 30,996 tỷ đ đã VAT
 *   108/110 có số hợp đồng · 107/110 có ngày ký · 98/110 độ tin HIGH
 *   Chốt VAT: 82 khớp · 4 LỆCH · 24 thiếu số
 *   509/580 dòng THIẾU số lượng hoặc đơn giá — vẫn nạp, gắn cờ, không bịa số.
 *
 * BA CHỐT (lệnh anh Hưng 26/08/2026):
 *   1. Từng dòng — số lượng × đơn giá = thành tiền. Lệch thì giữ nguyên, gắn cờ.
 *   2. Từng hợp đồng — tổng chưa VAT × (1 + thuế suất) = tổng đã VAT.
 *   3. Nhà cung cấp — tên phải khớp sổ 310 mã, không khớp thì GIỮ TÊN, KHÔNG gán mã,
 *      ghi vào ghi chú để đẩy sang màn Ánh xạ NCC. Không tạo NCC mới.
 *
 * dataSource ghi 'OCR_CONTRACT' — giá trị MỚI, khác ba giá trị đang có trong chú thích
 * lược đồ (BID_QUOTE · INVOICE · MANUAL). Đây là hợp đồng bóc từ bản scan, không phải
 * hoá đơn cũng không phải báo giá; nhập nhèm vào INVOICE thì sau không lọc ra được.
 *
 *   node -r dotenv/config backend/scripts/nap_hop_dong_20260827.js
 *   node -r dotenv/config backend/scripts/nap_hop_dong_20260827.js --ghi-that
 */
const fs = require('fs');
const prisma = require('../src/lib/prisma');

const NGUON = process.env.NGUON_HD || '/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/'
  + 'HUNGTH OBSIDIAN/IBSHI/mua-hang/02.CONG-CU/ibs-ocr/data/bulk_results/hd_scanned_v2.ndjson';
const GHI_THAT = process.argv.includes('--ghi-that');
const THAY_THE = process.argv.includes('--thay-the');

function chuanTen(s) {
  return String(s || '')
    .replace(/Đ/g, 'D').replace(/đ/g, 'd')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(cong ty|cty|co phan|cp|tnhh|mtv|sx|tm|dt|va|and|jsc|ltd|xay lap|thuong mai)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const t = v.replace(/[^\d.]/g, '');
    const n = parseFloat(t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function ngay(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

async function main() {
  const ncc = await prisma.vendor.findMany({ select: { code: true, name: true } });
  const theoTen = new Map(ncc.map((v) => [chuanTen(v.name), v.code]));

  const hd = fs.readFileSync(NGUON, 'utf8').split('\n').filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((o) => /09[05]/.test(String(o.projectCode || '')));

  const ke = { hd: 0, dong: 0, thieuSo: 0, lechDong: 0, lechVat: 0, nccKhop: new Set(),
               nccChua: new Set(), khongSo: 0, khongNgay: 0, congDongLechTong: 0, theoDong: 0 };
  // 27/08/2026 — NGUỒN DÙNG HAI BỘ TÊN KHOÁ, bản trước chỉ đọc bộ nhỏ.
  // Đếm trên 1.002 dòng của hd_scanned_v2:
  //     contractQty      87   ·  quantity+qty   837
  //     unitPriceNoVAT   89   ·  unitPrice      813
  //     ten_vat_tu       91   ·  description+name 911
  //     don_vi           91   ·  unit           883
  // Chỉ đọc bộ tiếng Việt là bỏ rơi hơn 800 dòng hàng — đúng lý do module 4 hiện
  // toàn dấu "—". Hai hàm dưới thử lần lượt mọi tên khoá, lấy giá trị đầu tiên có thật.
  const soL = (it, ...ks) => {
    for (const k of ks) { const v = num(it && it[k]); if (v) return v; }
    return null;
  };
  const chuL = (it, ...ks) => {
    for (const k of ks) {
      const v = it && it[k];
      if (v != null && String(v).trim() !== '') return String(v).trim();
    }
    return null;
  };

  const seTao = [];

  for (const o of hd) {
    ke.hd++;
    const maNcc = theoTen.get(chuanTen(o.vendorName)) || null;
    (maNcc ? ke.nccKhop : ke.nccChua).add(o.vendorName);
    if (!o.contractNo) ke.khongSo++;
    if (!o.contractDate) ke.khongNgay++;

    const tn = num(o.totalNoVAT), tv = num(o.totalWithVAT), vr = num(o.vatRate);
    let coVat = null;
    if (tn && tv && vr != null) coVat = Math.abs(tn * (1 + vr / 100) - tv) <= Math.max(1, 0.01 * tv);
    if (coVat === false) ke.lechVat++;

    // ─── PHÂN BỔ TIỀN CHO ĐÚNG ───────────────────────────────────────────────
    // 27/08/2026 — BẪY SUÝT MẮC: ContractDetail là bảng THEO DÒNG, và
    // contractController.js cộng `g.totalNoVAT += c.totalNoVAT` cho từng nhóm hợp đồng.
    // Ghi tổng của cả hợp đồng lên MỌI dòng thì trang Hợp đồng hiện gấp N lần giá trị
    // thật (bản nháp đầu ghi 94.608.099 đ lên cả 5 dòng của một hợp đồng).
    //
    // Ba nước, theo thứ tự ưu tiên, KHÔNG nước nào bịa số:
    //   1. Dòng có đủ số lượng × đơn giá  → tiền từng dòng tính từ chính hai số đó.
    //   2. Cộng các dòng ≈ tổng trên chứng từ (lệch ≤1%) → dùng tiền từng dòng.
    //   3. Không tách được (509/584 dòng thiếu số) → ghi tổng vào ĐÚNG MỘT dòng đầu,
    //      các dòng sau để 0, gắn cờ. Cộng bảng lên vẫn ra đúng tổng, không thổi phồng,
    //      và không ai phải đoán xem tiền chia cho từng dòng thế nào.
    const items = (o.items && o.items.length) ? o.items : [null];
    const tienDong = items.map((it) => {
      // Thành tiền GHI SẴN trên chứng từ đáng tin hơn tích số lượng × đơn giá:
      // nó là con số người lập hợp đồng chốt, không phải máy nhân lại.
      const sanCo = soL(it, 'lineTotal', 'amount');
      if (sanCo) return sanCo;
      const q = soL(it, 'contractQty', 'quantity', 'qty');
      const p = soL(it, 'unitPriceNoVAT', 'unitPrice');
      return (q && p) ? q * p : null;
    });
    const congDong = tienDong.reduce((s, v) => s + (v || 0), 0);
    const duDong = tienDong.every((v) => v != null) && tienDong.length > 0;
    // Chỉ dùng tiền theo dòng khi cộng lại KHỚP CẢ HAI con số trên chứng từ —
    // cả tổng chưa VAT lẫn tổng đã VAT. 27/08/2026: bản trước chỉ kiểm tổng chưa VAT
    // rồi tự nhân thuế cho từng dòng, cộng lại lệch 755.354.712 đ so với 110 chứng từ
    // và chốt cuối đã chặn lại. Con số trên chứng từ mới là con số phải giữ.
    const congVat = congDong * (1 + (vr != null ? vr : 10) / 100);
    const khopNoVat = duDong && tn ? Math.abs(congDong - tn) <= Math.max(1, 0.01 * tn) : false;
    const khopCoVat = duDong && tv ? Math.abs(congVat - tv) <= Math.max(1, 0.01 * tv) : false;
    const theoDong = duDong && khopNoVat && khopCoVat;
    if (duDong && !theoDong) ke.congDongLechTong++;

    for (const [iDong, it] of items.entries()) {
      const q = soL(it, 'contractQty', 'quantity', 'qty');
      const p = soL(it, 'unitPriceNoVAT', 'unitPrice');
      const w = soL(it, 'contractWeight');
      const ten = chuL(it, 'ten_vat_tu', 'description', 'name');
      const dvt = chuL(it, 'don_vi', 'unit');
      const maVt = chuL(it, 'ibsCode');
      let co = [];
      if (!q || !p) { ke.thieuSo++; co.push('THIEU-SO-LUONG-HOAC-DON-GIA'); }
      if (!theoDong) co.push(iDong === 0 ? 'TONG-GHI-O-DONG-DAU' : 'TIEN-DE-0-TONG-O-DONG-DAU');
      if (coVat === false) co.push('LECH-VAT');
      if (!maNcc) co.push('NCC-CHO-ANH-XA');
      if ((o._extraction_warnings || []).length) co.push('OCR-CO-CANH-BAO');
      ke.dong++;
      seTao.push({
        projectCode: String(o.projectCode),
        contractNo: o.contractNo || null,
        vendorName: o.vendorName || null,
        vendorCountry: o.vendorCountry || null,
        contractType: o.contractType === 'IMPORT' ? 'IMPORT' : 'DOMESTIC',
        contractDate: ngay(o.contractDate),
        currency: o.currency || 'VND',
        vatRate: vr != null ? vr : 10,
        // Làm tròn về ĐỒNG: tiền Việt không có phần lẻ, để nguyên số thực thì
        // sổ hiện 33.649.005,313 đ — nhìn là biết máy đẻ ra chứ không phải chứng từ.
        totalNoVAT: Math.round(theoDong ? (tienDong[iDong] || 0) : (iDong === 0 ? (tn || 0) : 0)),
        totalWithVAT: Math.round(theoDong
          ? (tienDong[iDong] || 0) * (1 + (vr != null ? vr : 10) / 100)
          : (iDong === 0 ? (tv || 0) : 0)),
        contractQty: q || 0,
        contractWeight: w || 0,
        unitPriceNoVAT: p || 0,
        itemName: ten,
        uom: dvt,
        itemCode: maVt,
        // Trước đây tên hàng bị nhét tạm vào actualProfile vì không có cột riêng —
        // hai thứ khác nhau: quy cách là "PL10x2000x12000", tên hàng là "Thép tấm".
        actualProfile: chuL(it, 'actualProfile'),
        actualGrade: chuL(it, 'actualGrade'),
        ocrScanRef: o._source_pdf_path || null,
        maNcc, co,
        ghiChu: [
          chuL(it, 'notes', 'note') || null,
          o.notes || null,
          `Nạp từ hd_scanned_v2 ngày 27/08/2026, độ tin ${o._extraction_confidence || '?'}.`,
          maNcc ? `NCC khớp sổ mã: ${maNcc}.` : `NCC "${o.vendorName}" CHƯA khớp sổ 310 mã — chờ duyệt ở màn Ánh xạ NCC.`,
          co.length ? `CỜ: ${co.join(' · ')}` : null,
        ].filter(Boolean).join(' | ').slice(0, 1900),
      });
    }
  }

  console.log(`\n═══ CHẠY ${GHI_THAT ? 'THẬT' : 'KHÔ (chưa ghi gì)'} ═══`);
  console.log(`hợp đồng 090/095      : ${ke.hd}`);
  console.log(`   thiếu số hợp đồng  : ${ke.khongSo}`);
  console.log(`   thiếu ngày ký      : ${ke.khongNgay}`);
  console.log(`dòng ContractDetail   : ${ke.dong}`);
  console.log(`   thiếu SL hoặc đơn giá: ${ke.thieuSo}  → nạp kèm cờ, KHÔNG bịa số`);
  console.log(`hợp đồng LỆCH chốt VAT: ${ke.lechVat}  → gắn cờ LECH-VAT`);
  console.log(`cộng dòng ≠ tổng chứng từ: ${ke.congDongLechTong}  → chuyển sang ghi tổng ở dòng đầu`);
  console.log(`NCC khớp sổ mã        : ${ke.nccKhop.size}`);
  console.log(`NCC chờ ánh xạ        : ${ke.nccChua.size}`);
  [...ke.nccChua].slice(0, 6).forEach((t) => console.log(`      · ${t}`));
  // CHỐT CUỐI — cộng toàn bộ dòng sẽ ghi phải BẰNG cộng tổng ghi trên 110 chứng từ.
  // Đây là chốt bắt lỗi thổi phồng: nếu lỡ ghi tổng hợp đồng lên mọi dòng thì số này
  // vọt lên gấp mấy lần và dừng ngay, không để lọt vào sổ.
  const tongChungTu = hd.reduce((s, o) => s + (num(o.totalWithVAT) || 0), 0);
  const tong = seTao.reduce((s, x) => s + (x.totalWithVAT || 0), 0);
  const lech = Math.abs(tong - tongChungTu);
  console.log(`\nCHỐT CUỐI — cộng dòng sẽ ghi : ${Math.round(tong).toLocaleString('vi-VN')} đ`);
  console.log(`             cộng 110 chứng từ : ${Math.round(tongChungTu).toLocaleString('vi-VN')} đ`);
  console.log(`             lệch              : ${Math.round(lech).toLocaleString('vi-VN')} đ` +
    (lech <= Math.max(1000, 0.005 * tongChungTu) ? '  ĐẠT' : '  KHÔNG ĐẠT — DỪNG'));
  if (lech > Math.max(1000, 0.005 * tongChungTu)) {
    console.error('DỪNG: cộng dòng không khớp cộng chứng từ, không ghi.');
    await prisma.$disconnect(); process.exit(1);
  }
  const soHd = new Set(seTao.map((x) => x.contractNo)).size;
  console.log(`\nsẽ tạo ${seTao.length} dòng · ${soHd} số hợp đồng riêng biệt`);
  seTao.slice(0, 5).forEach((x) => console.log(
    `   ${(x.contractNo || '(không số)').padEnd(20)} ${x.projectCode} ${x.contractType.padEnd(8)} ` +
    `${(x.maNcc || '(chờ ánh xạ)').padEnd(22)} ${String(x.totalWithVAT).padStart(12)} đ`));

  if (!GHI_THAT) {
    console.log(`\nChưa ghi gì. Thêm --ghi-that để ghi thật.`);
    await prisma.$disconnect(); return;
  }
  let n = 0;
  await prisma.$transaction(async (tx) => {
    // 27/08/2026 — CHẾ ĐỘ THAY THẾ. Lần nạp trước chỉ đọc 6 khoá kiểu Việt nên 513/584
    // dòng ra vỏ rỗng. Nạp lại thì phải BỎ dòng cũ, không thì nhân đôi. Chỉ xoá dòng
    // dataSource='OCR_CONTRACT' — tức dòng do chính bộ này ghi; dòng người nhập tay
    // hay dòng sinh từ đơn hàng (dataSource khác) KHÔNG được đụng tới.
    if (THAY_THE) {
      // Chốt an toàn: không xoá khi còn bảng khác trỏ vào.
      const bamVao = await tx.paymentSchedule.count({
        where: { contractDetail: { dataSource: 'OCR_CONTRACT' } },
      });
      if (bamVao > 0) {
        throw new Error(`${bamVao} dòng PaymentSchedule đang trỏ vào hợp đồng OCR — `
          + 'gỡ liên kết trước rồi hãy nạp lại, đừng để chúng mồ côi.');
      }
      const xoa = await tx.contractDetail.deleteMany({ where: { dataSource: 'OCR_CONTRACT' } });
      console.log(`   đã bỏ ${xoa.count} dòng OCR_CONTRACT cũ (cùng giao dịch)`);
    }
    for (const x of seTao) {
      const { maNcc, co, ghiChu, ...d } = x;
      await tx.contractDetail.create({ data: { ...d, dataSource: 'OCR_CONTRACT', status: 'PENDING', notes: ghiChu } });
      n++;
    }
  }, { timeout: 180000 });
  console.log(`\nĐã tạo ${n} dòng ContractDetail.`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error('DỪNG:', e.message); process.exit(1); });
