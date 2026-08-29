/**
 * noi_hopdong_ve_pr_20260828.js — nối dòng HỢP ĐỒNG về dòng YÊU CẦU MUA (PrDetail).
 *
 * VÌ SAO
 * Anh Hưng muốn theo được MỘT MÃ VẬT TƯ suốt 13 bước. Đo ra chuỗi đứt ở đây:
 * ContractDetail.prDetailId = 0/584 — hợp đồng không biết nó mua cho dòng PR nào.
 *
 * HAI BẬC BẰNG CHỨNG, chỉ nối khi ra ĐÚNG MỘT dòng PR:
 *   BẬC 1 · MÃ VẬT TƯ ghi thẳng trên hợp đồng (ibsCode) → nối trực tiếp. Chắc nhất.
 *   BẬC 2 · CÙNG nhà cung cấp + CÙNG đơn giá (±1%) với một dòng chào giá, và dòng
 *           chào giá đó chỉ trỏ về đúng một mã vật tư.
 *
 * BA HƯỚNG ĐÃ THỬ VÀ BỎ — ghi lại để người sau khỏi làm lại:
 *   · Chỉ khớp ĐƠN GIÁ: 384/493 dòng khớp nhưng 311 ra nhiều mã. Thép bán theo kg
 *     trùng đơn giá rất nhiều, một mình con số ấy không phân xử được.
 *   · Khớp TÊN HÀNG với mục báo giá: 0/566. Hai bên dùng bộ từ vựng khác hẳn.
 *   · Khớp TÊN HÀNG với PrDetail: 0. Hợp đồng ghi "Sơn Tankguard Storage L Grey 18.8L",
 *     PR ghi kiểu khác.
 *
 * Nối được bao nhiêu thì nối, phần còn lại ĐỂ TRỐNG và kê ra. Nối bừa một dòng hợp
 * đồng vào sai dòng PR là làm hỏng chính cái lịch sử mà anh Hưng cần tra.
 *
 *   node backend/scripts/noi_hopdong_ve_pr_20260828.js            # chạy khô
 *   node backend/scripts/noi_hopdong_ve_pr_20260828.js --ghi-that
 */
const prisma = require('../src/lib/prisma');
const GHI_THAT = process.argv.includes('--ghi-that');

const kd = (s) => String(s || '').toUpperCase()
  .normalize('NFD').replace(/\p{Mn}/gu, '')
  .replace(/Đ/g, 'D').replace(/[^A-Z0-9]/g, '');

async function main() {
  const hd = await prisma.contractDetail.findMany({
    where: { prDetailId: null },
    select: { id: true, itemCode: true, vendorName: true, unitPriceNoVAT: true,
              contractNo: true, itemName: true, projectCode: true },
  });
  const pr = await prisma.prDetail.findMany({ select: { id: true, itemCode: true } });
  const theoMa = new Map();
  for (const p of pr) if (p.itemCode && !theoMa.has(p.itemCode)) theoMa.set(p.itemCode, p.id);

  const chao = await prisma.bidQuoteOffer.findMany({
    where: { unitPrice: { gt: 0 }, qualitySource: { not: 'EXCEL_SCRAPE_NGHI_NHAN' } },
    select: { unitPrice: true, vendor: { select: { vendorName: true } },
              item: { select: { itemCode: true } } },
  });

  const ke = { bac1: 0, bac2: 0, nhieuMa: 0, khongThay: 0, maLa: 0 };
  const noi = [];
  for (const c of hd) {
    // BẬC 1 — mã vật tư ghi thẳng trên hợp đồng
    if (c.itemCode && theoMa.has(c.itemCode)) {
      noi.push({ id: c.id, prId: theoMa.get(c.itemCode), bac: 'BAC-1-MA-TREN-HOP-DONG',
                 lyDo: `Hợp đồng ghi thẳng mã ${c.itemCode}.` });
      ke.bac1++; continue;
    }
    if (c.itemCode) ke.maLa++;
    // BẬC 2 — cùng NCC + cùng đơn giá, và ra đúng một mã
    if (!(c.unitPriceNoVAT > 0) || !c.vendorName) { ke.khongThay++; continue; }
    const vn = kd(c.vendorName);
    const ma = new Set();
    for (const o of chao) {
      const bn = kd(o.vendor?.vendorName);
      if (bn.length < 4) continue;
      if (!(vn.includes(bn) || bn.includes(vn))) continue;
      if (Math.abs(c.unitPriceNoVAT - o.unitPrice) > Math.max(1, 0.01 * o.unitPrice)) continue;
      if (o.item?.itemCode) ma.add(o.item.itemCode);
    }
    if (ma.size === 1) {
      const m = [...ma][0];
      if (theoMa.has(m)) {
        noi.push({ id: c.id, prId: theoMa.get(m), bac: 'BAC-2-CUNG-NCC-CUNG-DON-GIA',
                   lyDo: `Cùng NCC "${c.vendorName}" và cùng đơn giá ${c.unitPriceNoVAT} `
                       + `với dòng chào giá của mã ${m}; chỉ ra đúng một mã.` });
        ke.bac2++; continue;
      }
    }
    if (ma.size > 1) ke.nhieuMa++; else ke.khongThay++;
  }

  console.log(`\n═══ ${GHI_THAT ? 'GHI THẬT' : 'CHẠY KHÔ (chưa ghi gì)'} ═══`);
  console.log(`  dòng hợp đồng chưa nối : ${hd.length}`);
  console.log(`  BẬC 1 · mã trên hợp đồng: ${ke.bac1}`);
  console.log(`  BẬC 2 · cùng NCC + giá  : ${ke.bac2}`);
  console.log(`  ─ SẼ NỐI               : ${noi.length}`);
  console.log(`  bỏ qua — ra nhiều mã   : ${ke.nhieuMa}`);
  console.log(`  bỏ qua — không thấy gì : ${ke.khongThay}`);
  console.log(`  mã trên HĐ không có trong PR: ${ke.maLa}`);

  if (!GHI_THAT) { console.log('\nChưa ghi gì. Thêm --ghi-that để ghi thật.\n'); await prisma.$disconnect(); return; }

  let n = 0;
  await prisma.$transaction(async (tx) => {
    for (const x of noi) {
      const c = await tx.contractDetail.findUnique({ where: { id: x.id }, select: { notes: true } });
      await tx.contractDetail.update({
        where: { id: x.id },
        data: { prDetailId: x.prId,
                notes: `${(c.notes || '').slice(0, 1500)} | NỐI PR ${x.bac}: ${x.lyDo}` },
      });
      n++;
    }
  }, { timeout: 180000 });
  console.log(`\n✓ Đã nối ${n} dòng hợp đồng về dòng PR.`);
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error('\n✗ LỖI:', e.message); await prisma.$disconnect(); process.exit(1); });
