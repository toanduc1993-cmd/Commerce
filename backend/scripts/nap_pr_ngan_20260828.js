/**
 * nap_pr_ngan_20260828.js — nạp PR vật tư tiêu hao / sơn từ kho hồ sơ của chị Ngần.
 *
 * VÌ SAO CÓ BỘ NÀY
 * Anh Hưng 28/08/2026: "Sơn và dây que hàn có PR riêng, không phải từ thiết kế mà từ
 * dự án… Vật tư tiêu hao cũng là nguồn PR khác, từ kho hoặc bộ phận quản lý thiết bị.
 * Tất cả đều nằm ở kho PR của Ngần."
 * Đo lại thì đúng: 995 dòng PrDetail đang có đều từ PR THIẾT KẾ (Department:
 * ENGINEERING, mã I95-VTC01-xxx). Nhóm tiêu hao dùng HỆ MÃ KHÁC — mã kế toán dạng
 * VLP.CTRU.001 — và khớp khít sổ MatCode của anh Huyến.
 *
 * NGUYÊN TẮC: LẤY TÊN TỪ SỔ, KHÔNG LẤY TỪ OCR
 * Phiếu tiêu hao là bản scan xấu: OCR đọc "Lưỡi cua Honsberg L7600 §", còn sổ ghi
 * "Lưỡi cưa Honsberg L7600 54mmx1.6mmx3/4TPI secura". Mã thì ngắn, có cấu trúc nên OCR
 * đọc đúng dễ; mã đúng rồi thì tên và đơn vị tra sổ ra chính xác. Chỉ nạp mã KHỚP SỔ.
 *
 * SỐ LƯỢNG ĐỂ TRỐNG — CÓ CHỦ Ý
 * Ô số lượng trên biểu mẫu là VIẾT TAY. Toạ độ từng từ cho thấy bên phải dòng hàng
 * trống hoàn toàn (cả trang chỉ 203 từ). Không đọc được thì để 0 và gắn cờ, tuyệt đối
 * không suy từ hợp đồng hay hoá đơn — đó là số của chứng từ khác.
 *
 *   node backend/scripts/nap_pr_ngan_20260828.js            # chạy khô
 *   node backend/scripts/nap_pr_ngan_20260828.js --ghi-that
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/lib/prisma');

const GHI_THAT = process.argv.includes('--ghi-that');
const TM = path.join(__dirname, '..', 'data', 'ocr-lam-viec');

// Mã kế toán: 2-4 chữ · 2-7 chữ+số bắt đầu bằng chữ · 2-3 số.
// Nhóm giữa PHẢI bắt đầu bằng chữ — nếu không thì "DATE.14.011" và "BPK.17.010"
// (ngày tháng, số hiệu) lọt vào. Đã đo: bỏ luật này thì 20/27 mã bắt được là rác.
const RE_MA = /\b([A-Z]{2,4})\s*[.\-]\s*([A-Z][A-Z0-9]{1,6})\s*[.\-]\s*(\d{2,3})\b/g;
const BO = new Set(['DATE', 'BRA', 'REV', 'PAGE', 'NO', 'VPI', 'WNC', 'SED', 'SHI', 'BNE']);

/**
 * Tên tệp EXCEL GỐC in ở chân bản scan: "Page 1 of 1  5. PR-BRA-I-090-PM-003-VAT TU DAU".
 * Đây là thứ đáng giá nhất cho danh sách gửi anh Hưng — thay vì báo "không đọc được",
 * chỉ thẳng bản Excel cần mở. OCR hay đọc ".xlsx" thành "xisx"/"x;sx" nên bỏ phần đuôi.
 */
function tenExcelGoc(chu) {
  const ra = new Set();
  for (const m of String(chu).matchAll(/\bPR\s*[-–][^\n]{6,70}/gi)) {
    let t = m[0].replace(/\s+/g, ' ').trim()
      .replace(/\s*[.,;]?\s*x[i;:l]?sx?\s*$/i, '')   // đuôi .xlsx bị OCR làm lệch
      .replace(/[|_—–]+$/, '').trim();
    if (t.length >= 12) ra.add(t);
  }
  return [...ra].slice(0, 3);
}

function maTrong(s) {
  const ra = new Set();
  for (const m of String(s).toUpperCase().matchAll(RE_MA)) {
    if (BO.has(m[1])) continue;
    ra.add(`${m[1]}.${m[2]}.${String(parseInt(m[3], 10)).padStart(3, '0')}`);
  }
  return [...ra];
}

/** du_an ở tệp OCR là CHUỖI ("095" hoặc "090/095"), ở tệp chữ nhúng là MẢNG.
 *  Bộ chạy tesseract chép nguyên cột 2 của tsv nên kiểu khác nhau — nhận cả hai. */
function dsDuAn(v) {
  if (Array.isArray(v)) return v.filter(Boolean);
  if (typeof v === 'string') return v.split('/').map((x) => x.trim()).filter(Boolean);
  return [];
}

async function main() {
  const ds = fs.readFileSync(path.join(TM, 'pr_ngan_ocr.ndjson'), 'utf8')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));

  const so = new Map();
  for (const m of await prisma.matCode.findMany({
    select: { matCode: true, matCodeMoi: true, name: true, uom: true, mappingStatus: true, prefix: true },
  })) so.set(m.matCode, m);

  const duAn = await prisma.project.findMany({ select: { id: true, code: true } });
  const idDuAn = new Map();
  for (const p of duAn) for (const d of ['090', '095']) if (p.code.endsWith(d)) idDuAn.set(d, p);

  const nap = [], thieu = [];
  for (const d of ds) {
    const chu = (d.trang || []).map((t) => t.chu || '').join('\n');
    const ma = maTrong(chu);
    const khop = ma.filter((m) => so.has(m));
    const la = ma.filter((m) => !so.has(m));
    const dsDa = dsDuAn(d.du_an);
    const da = dsDa[0] || null;
    if (!khop.length || !da || !idDuAn.has(da)) {
      thieu.push({ ten: d.ten, tep: d.tep, du_an: dsDa.join('/'),
                   ly_do: !da ? 'không rõ dự án'
                        : !ma.length ? 'không bắt được mã vật tư nào'
                        : 'mã bắt được không có trong sổ: ' + la.join(' · '),
                   excel: tenExcelGoc(chu).join(' ; '),
                   so_ky_tu: d.so_ky_tu, so_trang: (d.trang || []).length });
      continue;
    }
    nap.push({ ...d, du_an: da, ma: khop, ma_la: la });
  }

  const tongMuc = nap.reduce((s, r) => s + r.ma.length, 0);
  console.log(`\n═══ ${GHI_THAT ? 'GHI THẬT' : 'CHẠY KHÔ (chưa ghi gì)'} ═══`);
  console.log(`  phiếu PR đã OCR       : ${ds.length}`);
  console.log(`  NẠP ĐƯỢC              : ${nap.length} phiếu · ${tongMuc} dòng vật tư`);
  console.log(`  CHƯA nạp được         : ${thieu.length} phiếu → xuất danh sách cho anh Hưng`);
  const c = {};
  for (const t of thieu) { const k = t.ly_do.split(':')[0]; c[k] = (c[k] || 0) + 1; }
  for (const [k, v] of Object.entries(c)) console.log(`      ${String(v).padStart(3)}  ${k}`);
  const coExcel = thieu.filter((t) => t.excel).length;
  console.log(`  → trong đó ${coExcel}/${thieu.length} phiếu ĐỌC ĐƯỢC TÊN EXCEL GỐC ở chân trang`);

  // Danh sách phiếu THIẾU — để anh Hưng đi tìm bản Excel gốc
  // Sắp phiếu CÓ tên Excel lên đầu — đó là những phiếu anh Hưng tìm được ngay.
  thieu.sort((a, b) => (b.excel ? 1 : 0) - (a.excel ? 1 : 0) || a.ten.localeCompare(b.ten));
  const tsv = ['dự án\tTÊN EXCEL GỐC (in ở chân bản scan)\tlý do chưa nạp được\tsố trang\tký tự OCR\ttên tệp scan\tđường dẫn']
    .concat(thieu.map((t) => [t.du_an, t.excel || '(chân trang không đọc được)',
                              t.ly_do, t.so_trang, t.so_ky_tu, t.ten, t.tep].join('\t')));
  fs.writeFileSync(path.join(TM, 'PR-CAN-TIM-BAN-EXCEL.tsv'), tsv.join('\n'));
  console.log(`\n  → danh sách phiếu cần tìm bản Excel: ${path.join(TM, 'PR-CAN-TIM-BAN-EXCEL.tsv')}`);

  if (!GHI_THAT) {
    console.log('\n  ── 6 dòng sẽ nạp, xem thử ──');
    let i = 0;
    for (const r of nap) for (const m of r.ma) {
      if (i++ >= 6) break;
      const x = so.get(m);
      console.log(`     ${m.padEnd(15)} ${x.name.slice(0, 46).padEnd(46)} ${(x.uom || '—').padEnd(6)} SL=(trống)`);
    }
    console.log('\nChưa ghi gì. Thêm --ghi-that để ghi thật.\n');
    await prisma.$disconnect(); return;
  }

  let nPr = 0, nDong = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of nap) {
      const ref = `PR-NGAN-${r.du_an}-${path.basename(r.ten, path.extname(r.ten)).slice(0, 40)}`;
      const co = await tx.purchaseRequisition.findUnique({ where: { prRef: ref } });
      if (co) continue;
      const pr = await tx.purchaseRequisition.create({
        data: { projectId: idDuAn.get(r.du_an).id, prRef: ref,
                docNo: path.basename(r.ten), department: 'Kho / Dự án (hồ sơ chị Ngần)',
                status: 'DRAFT' },
      });
      nPr++;
      for (const m of r.ma) {
        const x = so.get(m);
        await tx.prDetail.create({
          data: {
            prId: pr.id, itemCode: m,
            matCode: x.matCode, matCodeMoi: x.matCodeMoi, matCodeSource: 'SO-MA-VAT-TU',
            materialGroupCode: null,
            itemName: x.name, uom: x.uom || 'Cái',
            reqQty: 0,
            statusFlag: 'Chờ báo giá',
            remarks: `Bóc từ "${r.ten}" ngày 28/08/2026. Tên và đơn vị LẤY TỪ SỔ MatCode `
                   + `(${x.mappingStatus}), không dùng chữ OCR. `
                   + `CỜ: SO-LUONG-VIET-TAY-CHUA-DOC-DUOC — ô số lượng trên phiếu là chữ viết tay, `
                   + `máy không đọc được; KHÔNG suy từ hợp đồng hay hoá đơn.`
                   + (r.ma_la.length ? ` Mã đọc được nhưng không có trong sổ: ${r.ma_la.join(' · ')}.` : ''),
          },
        });
        nDong++;
      }
    }
  }, { timeout: 180000 });
  console.log(`\n✓ ĐÃ GHI ${nPr} phiếu PR · ${nDong} dòng vật tư (số lượng để trống)`);
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error('\n✗ LỖI:', e.message); await prisma.$disconnect(); process.exit(1); });
