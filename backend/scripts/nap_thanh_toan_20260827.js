/**
 * nap_thanh_toan_20260827.js — nạp bước 6 Thanh toán từ 24 Giấy đề nghị thanh toán.
 *
 * HAI TẦNG, theo phương án ③:
 *   PaymentSchedule        ← phần đầu hồ sơ. CHỈ nạp hồ sơ đọc chắc được số tiền:
 *                            "KHỚP" (số và chữ trùng nhau) hoặc "CHỈ CÓ BẰNG CHỮ/SỐ"
 *                            (chỉ một đường đọc được). Hồ sơ "LỆCH" thì KHÔNG nạp —
 *                            hai đường đọc ra hai số khác nhau nghĩa là có bên sai,
 *                            chọn bừa một bên là đưa tiền sai vào sổ.
 *   da_thanh_toan_chi_tiet ← dòng trong bảng chi tiết, kèm cờ hồ sơ nào tổng dòng khớp.
 *
 * KHÔNG ĐOÁN: nối về ContractDetail chỉ khi SỐ HỢP ĐỒNG trùng khít sau khi bỏ dấu cách
 * và ký tự lạ. Không khớp thì để trống contractDetailId, ghi số hợp đồng vào saleContract
 * để người soát tự nối.
 *
 *   node backend/scripts/nap_thanh_toan_20260827.js            # chạy khô
 *   node backend/scripts/nap_thanh_toan_20260827.js --ghi-that
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/lib/prisma');

const GHI_THAT = process.argv.includes('--ghi-that');
const NGUON = path.join(__dirname, '..', 'data', 'ocr-lam-viec', 'thanh_toan_boc.json');
const CHAC = new Set(['KHỚP', 'CHỈ CÓ BẰNG CHỮ', 'CHỈ CÓ BẰNG SỐ']);

/** Chuẩn hoá số hợp đồng để so khít: bỏ mọi ký tự không phải chữ/số. */
const chuanHd = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function main() {
  const ds = JSON.parse(fs.readFileSync(NGUON, 'utf8'));

  const hd = await prisma.contractDetail.findMany({
    where: { contractNo: { not: null } },
    select: { id: true, contractNo: true, projectCode: true },
  });
  const theoSo = new Map();
  for (const c of hd) {
    const k = chuanHd(c.contractNo);
    if (k && !theoSo.has(k)) theoSo.set(k, c);
  }

  const duAn = await prisma.project.findMany({ select: { id: true, code: true } });
  const idDuAn = new Map(duAn.map((p) => [p.code, p.id]));

  const nap = ds.filter((r) => CHAC.has(r.doi_chieu) && r.tong);
  const bo  = ds.filter((r) => !CHAC.has(r.doi_chieu) || !r.tong);
  let noiDuoc = 0;
  for (const r of nap) if (theoSo.get(chuanHd(r.so_hop_dong))) noiDuoc += 1;

  const tongTien = nap.reduce((s, r) => s + r.tong, 0);
  const soDong = ds.reduce((s, r) => s + r.dong.length, 0);

  console.log(`\n═══ ${GHI_THAT ? 'GHI THẬT' : 'CHẠY KHÔ (chưa ghi gì)'} ═══`);
  console.log(`  hồ sơ đọc chắc được tiền : ${nap.length}/${ds.length} → PaymentSchedule`);
  console.log(`  hồ sơ KHÔNG nạp          : ${bo.length} (số và chữ lệch, hoặc không đọc ra tổng)`);
  console.log(`  nối được về hợp đồng     : ${noiDuoc}/${nap.length} theo số hợp đồng trùng khít`);
  console.log(`  tổng tiền sẽ nạp         : ${tongTien.toLocaleString('vi-VN')} đ`);
  console.log(`  dòng chi tiết            : ${soDong} → da_thanh_toan_chi_tiet`);
  console.log(`     trong đó thuộc hồ sơ có tổng dòng KHỚP: ` +
    ds.filter((r) => r.tong && r.tong_dong === r.tong).reduce((s, r) => s + r.dong.length, 0));

  if (bo.length) {
    console.log(`\n  ── ${bo.length} hồ sơ để lại cho người soát ──`);
    for (const r of bo) console.log(`     ${r.doi_chieu.padEnd(22)} ${r.ten.slice(0, 46)}`);
  }

  if (!GHI_THAT) { console.log('\nChưa ghi gì. Thêm --ghi-that để ghi thật.\n'); await prisma.$disconnect(); return; }

  const daCo = await prisma.paymentSchedule.count();
  if (daCo > 0) { console.error(`\n✗ PaymentSchedule đã có ${daCo} dòng — dọn tay trước khi nạp lại.`); process.exit(3); }

  let n = 0, nct = 0, tongGhi = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of nap) {
      const c = theoSo.get(chuanHd(r.so_hop_dong));
      // Dự án: hồ sơ nhắc nhiều dự án thì lấy cái đầu để nối bảng, giữ ĐỦ danh sách
      // trong projectCode — không cắt bớt thông tin của chứng từ.
      const maDa = (r.du_an || []).find((x) => idDuAn.has(x)) || null;
      await tx.paymentSchedule.create({
        data: {
          projectId: maDa ? idDuAn.get(maDa) : null,
          contractDetailId: c ? c.id : null,
          supplier: r.don_vi_huong || r.noi_dung || null,
          saleContract: r.so_hop_dong || null,
          projectCode: (r.du_an || []).join(',') || null,
          value: r.tong, currency: 'VND',
          signDate: r.ngay_hop_dong ? new Date(r.ngay_hop_dong) : null,
          status: 'PLANNED',
          notes: `Bóc từ "${r.ten}" ngày 27/08/2026. Đối chiếu số–chữ: ${r.doi_chieu}.`
               + (r.nguoi_de_nghi ? ` Người đề nghị: ${r.nguoi_de_nghi}.` : '')
               + (c ? '' : ' Chưa nối được về hợp đồng — cần soát tay.'),
        },
      });
      n += 1; tongGhi += r.tong;
    }
    for (const r of ds) {
      for (const d of r.dong) {
        await tx.$executeRaw`
          INSERT INTO da_thanh_toan_chi_tiet
            (nguon_tep, ten_tep, du_an, so_hoa_don, mo_ta, so_tien, tong_dong_khop, doi_chieu_tong)
          VALUES (${r.tep}, ${r.ten}, ${d.du_an}, ${d.so_hoa_don}, ${d.mo_ta},
                  ${d.so_tien}, ${!!(r.tong && r.tong_dong === r.tong)}, ${r.doi_chieu})`;
        nct += 1;
      }
    }
    if (n !== nap.length || nct !== soDong) throw new Error(`Chốt hỏng: ${n}/${nap.length} · ${nct}/${soDong}`);
    if (Math.abs(tongGhi - tongTien) > 0.5) throw new Error(`Chốt hỏng: tiền lệch`);
  }, { timeout: 120000 });

  console.log(`\n✓ ĐÃ GHI: ${n} dòng PaymentSchedule (${tongGhi.toLocaleString('vi-VN')} đ) · ${nct} dòng chi tiết`);
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error('\n✗ LỖI:', e.message); await prisma.$disconnect(); process.exit(1); });
