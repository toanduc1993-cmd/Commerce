/**
 * nap_hop_dong_2025_20260827.js — nạp PHẦN ĐẦU của hợp đồng 2025, và nối thanh toán.
 *
 * VÌ SAO CHỈ NẠP PHẦN ĐẦU
 * Hợp đồng 2025 nằm trong hồ sơ ghép cùng giấy đề nghị thanh toán. Bảng hàng hoá trong
 * bản scan đó OCR ra KHÔNG ĐỌC NỔI — quy cách thép nát thành "ThepV63s69gdJa j",
 * "Thép vior70%7%6000". 239 dòng bóc được thì chỉ 78 dòng có đủ hai con số, tên hàng
 * thì hỏng. Nạp vào là đưa rác vào danh mục hàng hoá.
 *
 * Phần ĐẦU thì chắc chắn, vì lấy từ chính giấy đề nghị thanh toán trong cùng hồ sơ:
 *   · số hợp đồng và ngày ký — trường có nhãn rõ trên biểu mẫu BM QT19-TC-01
 *   · tổng tiền — ĐÃ kiểm chéo giữa số và chữ, chỉ nhận hồ sơ hai đường khớp nhau
 *
 * Mỗi hợp đồng ghi MỘT dòng ContractDetail mang tổng, gắn cờ CHUA-CO-DANH-MUC-HANG.
 * Không ai nhầm đó là danh mục đầy đủ, và khi nào bóc lại được bảng hàng thì thay vào.
 *
 * dataSource = 'TU-HO-SO-THANH-TOAN' — KHÔNG dùng 'OCR_CONTRACT', để bộ nạp hợp đồng
 * kia chạy --thay-the không xoá nhầm các dòng này.
 *
 *   node backend/scripts/nap_hop_dong_2025_20260827.js            # chạy khô
 *   node backend/scripts/nap_hop_dong_2025_20260827.js --ghi-that
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/lib/prisma');

const GHI_THAT = process.argv.includes('--ghi-that');
const NGUON = path.join(__dirname, '..', 'data', 'ocr-lam-viec', 'hop_dong_2025_boc.json');
// Khoá so số hợp đồng. OCR lẫn I↔1 và O↔0 rất thường: cùng một hợp đồng ra
// "I95-1709/HN-IBS" ở tệp này và "195-1709./HN-IBS" ở tệp kia. Quy cả hai về một
// dạng để khỏi đẻ ra hai hợp đồng từ một tờ giấy. Chuỗi HIỂN THỊ vẫn giữ bản gốc.
const chuanHd = (s) => String(s || '').toUpperCase()
  .replace(/[^A-Z0-9]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');

async function main() {
  const ds = JSON.parse(fs.readFileSync(NGUON, 'utf8'));

  // Gộp theo SỐ HỢP ĐỒNG. Một hợp đồng xuất hiện ở nhiều hồ sơ vì được thanh toán
  // làm nhiều đợt: I95-1709/HN-IBS có một đợt 6.457.169.034 đ và một đợt 415.780.021 đ,
  // cả hai đều kiểm chéo số–chữ KHỚP nên đều là số thật.
  //
  // 27/08/2026 — SỬA LÝ LẼ SAI: bản trước lấy đợt lớn nhất làm GIÁ TRỊ HỢP ĐỒNG.
  // Sai, vì cả hai chỉ là những lần TRẢ TIỀN; giá trị hợp đồng có thể lớn hơn tổng
  // các đợt đã trả, và không tờ giấy nào ở đây nói ra con số đó. Nay chỉ dựng DANH
  // TÍNH hợp đồng (số · ngày · nhà cung cấp) và để giá trị = 0 kèm cờ. Biết thì ghi,
  // không biết thì để trống — đừng lấy số của thứ khác điền vào.
  const theoSo = new Map();
  for (const r of ds) {
    if (!r.so_hop_dong || !r.tong || r.doi_chieu_tong !== 'KHỚP') continue;
    const k = chuanHd(r.so_hop_dong);
    const cu = theoSo.get(k);
    if (!cu) { theoSo.set(k, { ...r, dot: [r.tong] }); }
    else { cu.dot.push(r.tong); if (!cu.ngay && r.ngay) cu.ngay = r.ngay; }
  }

  const daCo = await prisma.contractDetail.findMany({
    where: { contractNo: { not: null } }, select: { contractNo: true },
  });
  const coSan = new Set(daCo.map((c) => chuanHd(c.contractNo)));
  const moi = [...theoSo.values()].filter((r) => !coSan.has(chuanHd(r.so_hop_dong)));

  const duAn = await prisma.project.findMany({ select: { id: true, code: true } });
  const idDuAn = new Map(duAn.map((p) => [p.code, p.id]));
  const ncc = await prisma.vendor.findMany({ select: { code: true, name: true } });
  const kdTen = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const maNcc = (t) => {
    const k = kdTen(t);
    if (!k) return null;
    const v = ncc.find((x) => kdTen(x.name) === k) || ncc.find((x) => k.includes(kdTen(x.name)) && kdTen(x.name).length > 12);
    return v ? v.code : null;
  };

  const tong = moi.reduce((s, r) => s + r.dot.reduce((a, b) => a + b, 0), 0);
  console.log(`\n═══ ${GHI_THAT ? 'GHI THẬT' : 'CHẠY KHÔ (chưa ghi gì)'} ═══`);
  console.log(`  hồ sơ có hợp đồng          : ${ds.length}`);
  console.log(`  có số HĐ + tổng đã kiểm chéo: ${theoSo.size}`);
  console.log(`  đã có sẵn trong sổ         : ${theoSo.size - moi.length}`);
  console.log(`  SẼ TẠO MỚI                 : ${moi.length} hợp đồng`);
  console.log(`  (giá trị hợp đồng ĐỂ TRỐNG — chứng từ chỉ nói số tiền TỪNG ĐỢT trả)`);
  console.log(`  tổng các đợt đã trả        : ${tong.toLocaleString('vi-VN')} đ`);
  for (const r of moi) {
    console.log(`     ${(r.so_hop_dong || '').padEnd(22)} ${(r.ngay || '—').padEnd(11)} ` +
      `${r.dot.length} đợt: ${r.dot.map((x) => x.toLocaleString('vi-VN')).join(' + ')} đ  ` +
      `${maNcc(r.ncc) || '(chờ ánh xạ)'}`);
  }

  if (!GHI_THAT) { console.log('\nChưa ghi gì. Thêm --ghi-that để ghi thật.\n'); await prisma.$disconnect(); return; }

  let n = 0, noi = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of moi) {
      const ma = (r.du_an || []).find((x) => idDuAn.has(x)) || null;
      const c = await tx.contractDetail.create({
        data: {
          projectCode: (r.du_an || []).join(',') || null,
          contractNo: r.so_hop_dong,
          vendorName: r.ncc || null,
          contractType: 'DOMESTIC',
          contractDate: r.ngay ? new Date(r.ngay) : null,
          currency: 'VND',
          // ĐỂ TRỐNG có chủ ý — xem chú thích ở khối gộp phía trên.
          totalNoVAT: 0,
          totalWithVAT: 0,
          dataSource: 'TU-HO-SO-THANH-TOAN',
          status: 'PENDING',
          notes: `Phần đầu hợp đồng bóc từ hồ sơ thanh toán "${r.ten}" ngày 27/08/2026. `
               + `Đã trả ${r.dot.length} đợt: ${r.dot.map((x) => x.toLocaleString('vi-VN')).join(' + ')} đ `
               + `(mỗi đợt đã kiểm chéo số với chữ). `
               + `CỜ: CHUA-BIET-GIA-TRI-HOP-DONG — chứng từ chỉ nói tiền TỪNG ĐỢT trả, `
               + `không nói giá trị hợp đồng; không suy ra từ tổng các đợt. `
               + `CỜ: CHUA-CO-DANH-MUC-HANG — bảng hàng hoá trong bản scan OCR không đọc nổi, `
               + `chưa nạp dòng nào. Cần bóc lại bằng máy đọc bảng trước khi tin danh mục.`,
        },
      });
      n += 1;
      // Nối ngay các dòng thanh toán trỏ vào đúng số hợp đồng này.
      // Nối bằng khoá chịu được I↔1, không so chuỗi thô — chính OCR đẻ ra hai cách
      // viết cho một số hợp đồng, so thô thì bỏ sót đúng những dòng cần nối.
      const cho = await tx.paymentSchedule.findMany({
        where: { contractDetailId: null }, select: { id: true, saleContract: true },
      });
      const k = chuanHd(r.so_hop_dong);
      const hop = cho.filter((x) => chuanHd(x.saleContract) === k).map((x) => x.id);
      if (hop.length) {
        const r2 = await tx.paymentSchedule.updateMany({
          where: { id: { in: hop } }, data: { contractDetailId: c.id },
        });
        noi += r2.count;
      }
    }
  }, { timeout: 120000 });

  console.log(`\n✓ ĐÃ GHI ${n} hợp đồng · nối được ${noi} dòng thanh toán về hợp đồng`);
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error('\n✗ LỖI:', e.message); await prisma.$disconnect(); process.exit(1); });
