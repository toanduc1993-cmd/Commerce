/**
 * nap_hop_dong_ngan_20260828.js — nạp 113 hợp đồng rổ 01-HOP-DONG của chị Ngần.
 *
 * BA MỨC TIN, nạp khác nhau — KHÔNG trộn làm một:
 *   A · ĐÃ ĐỐI CHIẾU (24 hợp đồng): cộng thành tiền các dòng ra đúng tổng ghi trên
 *       chứng từ (thẳng, hoặc sau khi cộng VAT). Nạp ĐỦ dòng hàng kèm số lượng, đơn giá.
 *   B · DÒNG QUA PHÉP NHÂN, không có tổng để đối (8 hợp đồng): nạp dòng, gắn cờ.
 *   C · CÒN LẠI (81 hợp đồng): chỉ nạp PHẦN ĐẦU (số HĐ · ngày · NCC · tổng nếu đọc
 *       chắc), KHÔNG nạp dòng hàng. Bảng hàng đọc không đủ tin để làm số tiền.
 *
 * Vì sao chia ba: 508 dòng bóc được thì chỉ 29% qua được phép kiểm. Nạp hết là đưa
 * 71% số chưa kiểm vào sổ, mà sổ này dùng để đối chiếu tiền. Thà ít mà chắc.
 *
 * NHÀ CUNG CẤP: khớp bằng MST trước (chính xác), rồi mới tới tên trong tên tệp.
 * Không khớp được thì để trống + cờ, chờ ánh xạ tay.
 *
 * dataSource = 'HD-KHO-NGAN' — tách khỏi 'OCR_CONTRACT' và 'TU-HO-SO-THANH-TOAN'
 * để các bộ nạp khác chạy --thay-the không xoá nhầm nhau.
 *
 *   node backend/scripts/nap_hop_dong_ngan_20260828.js            # chạy khô
 *   node backend/scripts/nap_hop_dong_ngan_20260828.js --ghi-that
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/lib/prisma');

const GHI_THAT = process.argv.includes('--ghi-that');
// Nạp lại thì phải BỎ mẻ cũ, không thì nhân đôi. CHỈ xoá dataSource='HD-KHO-NGAN' —
// đúng mẻ do bộ này ghi; không đụng OCR_CONTRACT hay TU-HO-SO-THANH-TOAN.
const THAY_THE = process.argv.includes('--thay-the');
const NGUON = path.join(__dirname, '..', 'data', 'ocr-lam-viec', 'hop_dong_ngan_boc.json');
const chuanHd = (s) => String(s || '').toUpperCase()
  .replace(/[^A-Z0-9]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
const kdTen = (s) => String(s || '').toUpperCase().normalize('NFD')
  .replace(/\p{Mn}/gu, '').replace(/Đ/g, 'D').replace(/[^A-Z0-9]/g, '');

function mucTin(r) {
  const h = r.hang || [];
  if (!h.length) return { muc: 'C', vi_sao: 'không bóc được bảng hàng' };
  const tong = ['KHỚP', 'CHỈ CÓ BẰNG CHỮ'].includes(r.doi_chieu) ? r.tong_bang_chu : r.tong_bang_so;
  const cong = h.reduce((s, x) => s + x.thanh_tien, 0);
  if (tong && cong) {
    for (const [he, nhan] of [[1, 'khớp thẳng'], [1.1, 'khớp sau VAT 10%'], [1.08, 'khớp sau VAT 8%']]) {
      if (Math.abs(cong * he - tong) <= Math.max(1000, 0.02 * tong)) {
        return { muc: 'A', vi_sao: `cộng dòng ${nhan} tổng chứng từ`, tong, cong };
      }
    }
  }
  if (h.every((x) => x.nhan_khop)) {
    return { muc: 'B', vi_sao: 'mọi dòng qua phép nhân nhưng không có tổng để đối', cong };
  }
  return { muc: 'C', vi_sao: tong ? 'cộng dòng LỆCH tổng chứng từ' : 'không đọc được tổng', tong, cong };
}

async function main() {
  const ds = JSON.parse(fs.readFileSync(NGUON, 'utf8'));
  const ncc = await prisma.vendor.findMany({ select: { code: true, name: true, taxCode: true } });
  const theoMst = new Map();
  for (const v of ncc) {
    const m = String(v.taxCode || '').replace(/\D/g, '');
    if (m && !theoMst.has(m)) theoMst.set(m, v);
  }
  const daCo = new Set((await prisma.contractDetail.findMany({
    where: { contractNo: { not: null } }, select: { contractNo: true },
  })).map((c) => chuanHd(c.contractNo)));

  const ke = { A: [], B: [], C: [] };
  for (const r of ds) {
    const t = mucTin(r);
    r._t = t;
    // NCC: MST trước, rồi tên trong TÊN TỆP (tên tệp do người đặt, đáng tin hơn OCR thân bài)
    r._ncc = r.mst && theoMst.get(r.mst) ? theoMst.get(r.mst) : null;
    if (!r._ncc) {
      const k = kdTen(r.ten);
      r._ncc = ncc.find((v) => kdTen(v.name).length >= 10 && k.includes(kdTen(v.name))) || null;
    }
    ke[t.muc].push(r);
  }

  const dongA = ke.A.reduce((s, r) => s + r.hang.length, 0);
  const dongB = ke.B.reduce((s, r) => s + r.hang.length, 0);
  const tienA = ke.A.reduce((s, r) => s + r._t.cong, 0);
  console.log(`\n═══ ${GHI_THAT ? 'GHI THẬT' : 'CHẠY KHÔ (chưa ghi gì)'} ═══`);
  console.log(`  A · đã đối chiếu    : ${ke.A.length} hợp đồng · ${dongA} dòng hàng · ${Math.round(tienA).toLocaleString('vi-VN')} đ`);
  console.log(`  B · dòng qua phép nhân: ${ke.B.length} hợp đồng · ${dongB} dòng hàng (gắn cờ)`);
  console.log(`  C · chỉ nạp phần đầu: ${ke.C.length} hợp đồng`);
  const cc = {};
  for (const r of ke.C) cc[r._t.vi_sao] = (cc[r._t.vi_sao] || 0) + 1;
  for (const [k, v] of Object.entries(cc)) console.log(`        ${String(v).padStart(3)}  ${k}`);
  console.log(`  NCC khớp sổ mã      : ${ds.filter((r) => r._ncc).length}/${ds.length}`);
  console.log(`  số HĐ đã có trong sổ: ${ds.filter((r) => r.so_hop_dong && daCo.has(chuanHd(r.so_hop_dong))).length}`);

  if (!GHI_THAT) {
    console.log('\n  ── 5 dòng mức A, xem thử ──');
    let i = 0;
    for (const r of ke.A) for (const h of r.hang) {
      if (i++ >= 5) break;
      console.log(`     ${h.ten.slice(0, 44).padEnd(44)} ${String(h.so_luong).padStart(9)} × ` +
        `${String(h.don_gia).padStart(12)} = ${String(h.thanh_tien).padStart(14)}  [${h.bac}]`);
    }
    console.log('\nChưa ghi gì. Thêm --ghi-that để ghi thật.\n');
    await prisma.$disconnect(); return;
  }

  let nHd = 0, nDong = 0;
  await prisma.$transaction(async (tx) => {
    if (THAY_THE) {
      const bam = await tx.paymentSchedule.count({
        where: { contractDetail: { dataSource: 'HD-KHO-NGAN' } } });
      if (bam > 0) throw new Error(`${bam} dòng thanh toán đang trỏ vào mẻ này — gỡ trước đã.`);
      const x = await tx.contractDetail.deleteMany({ where: { dataSource: 'HD-KHO-NGAN' } });
      console.log(`   đã bỏ ${x.count} dòng HD-KHO-NGAN cũ (cùng giao dịch)`);
    }
    for (const r of ds) {
      const t = r._t;
      const chung = {
        contractNo: r.so_hop_dong || null,
        vendorName: r._ncc ? r._ncc.name : null,
        contractType: 'DOMESTIC',
        contractDate: r.ngay ? new Date(r.ngay) : null,
        projectCode: null, currency: 'VND',
        dataSource: 'HD-KHO-NGAN', status: 'COMPLETED',
      };
      const ghi = (them, notes) => tx.contractDetail.create({ data: { ...chung, ...them, notes } });
      const goc = `Bóc từ "${r.ten}" (${r.nguon}, ${r.so_trang} trang) ngày 28/08/2026. `
                + `Đối chiếu tổng số↔chữ: ${r.doi_chieu}. Mức tin ${t.muc} — ${t.vi_sao}. `
                + (r._ncc ? `NCC khớp sổ: ${r._ncc.code}.` : `NCC CHƯA khớp sổ — chờ ánh xạ tay.`);
      if (t.muc === 'C') {
        await ghi({ totalNoVAT: 0, totalWithVAT: Math.round(t.tong || 0) },
          `${goc} CỜ: CHUA-NAP-DONG-HANG — bảng hàng đọc không đủ tin, chỉ nạp phần đầu.`);
        nHd++; nDong++;
        continue;
      }
      for (const h of r.hang) {
        await ghi({
          itemName: h.ten, uom: null,
          contractQty: h.so_luong || 0, unitPriceNoVAT: h.don_gia || 0,
          totalNoVAT: Math.round(h.thanh_tien || 0),
          totalWithVAT: Math.round((h.thanh_tien || 0) * 1.1),
        }, `${goc} Dòng: ${h.bac}. `
         + `LƯU Ý ĐƠN VỊ: với thép, con số ở cột số lượng là KHỐI LƯỢNG (kg) chứ không `
         + `phải số cây — chứng từ tính tiền theo kg. Đã giữ nguyên số của chứng từ, `
         + `không tự quy đổi.`
         + (h.bac === 'SUY-RA-SO-LUONG'
            ? ' CỜ: SỐ LƯỢNG SUY TỪ thành tiền ÷ đơn giá, chứng từ không in cột này.' : ''));
        nDong++;
      }
      nHd++;
    }
  }, { timeout: 300000 });
  console.log(`\n✓ ĐÃ GHI ${nHd} hợp đồng · ${nDong} dòng ContractDetail`);
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error('\n✗ LỖI:', e.message); await prisma.$disconnect(); process.exit(1); });
