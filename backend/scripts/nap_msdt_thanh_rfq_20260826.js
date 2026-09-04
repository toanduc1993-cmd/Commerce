/**
 * nap_msdt_thanh_rfq_20260826.js
 *
 * BƯỚC 2 của luồng: mỗi phiếu Giải trình MSDT → một đợt hỏi giá (BidAnalysis).
 *
 * VÌ SAO KHÔNG DỰNG BẢNG RFQ MỚI
 * Hệ thống không có bảng RFQ riêng: CreateRfqModal gọi POST /api/v1/bid-analyses/from-pr,
 * tức MỘT RFQ CHÍNH LÀ MỘT ĐỢT BidAnalysis. Nối vào đúng cụm bảng đang có.
 *
 * VÌ SAO KHÔNG GỌI SẴN ĐƯỜNG /from-pr
 * Đường đó dành cho luồng xuôi: người dùng chọn dòng PR rồi mở đợt hỏi giá MỚI, mã sinh
 * theo tháng hiện tại. Ở đây ta nạp NGƯỢC hồ sơ đã phê duyệt từ trước, nên dùng chung
 * thư viện sinh mã (lib/bidcode.js) chứ không dùng đường API.
 *
 * BA ĐIỀU KHÔNG ĐƯỢC ĐOÁN — tất cả đều theo lệnh anh Hưng 26/08/2026:
 *   · Nhà cung cấp: tên nào không khớp sổ 310 mã thì ĐỂ TRỐNG, ghi vào ghi chú để đẩy
 *     sang màn Ánh xạ NCC. Không tạo NCC mới, không ghép gần đúng.
 *   · Ngày: 48/85 phiếu không đọc được ngày. ĐỂ TRỐNG, không lấy ngày sửa tệp thay thế.
 *   · Nối dòng PR: chỉ nối khi mã TRÙNG KHÍT. Đo trước: 22/86 dòng nối được (25%) —
 *     biểu mẫu dùng ba loại định danh khác nhau (mã dòng PR · số bản vẽ · số thứ tự),
 *     và số bản vẽ không có mặt ở bất kỳ cột nào của PrDetail. Phần còn lại KÊ RA, để rời.
 *
 * Người lập các phiếu này là anh CHU VĂN ĐỨC. Bộ bóc đọc ra hai kiểu
 * "Chu Văn Đức" / "Châu Văn Đức" — cùng một người, gộp lại khi ghi.
 *
 * Chạy khô mặc định. Ghi thật phải thêm --ghi-that.
 *   node backend/scripts/nap_msdt_thanh_rfq_20260826.js
 *   node backend/scripts/nap_msdt_thanh_rfq_20260826.js --ghi-that
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/lib/prisma');
const { projShort, generateNextBidCode, yymmOf } = require('../src/lib/bidcode');

const NGUON = process.env.NGUON_V2 || path.join(
  '/private/tmp/claude-501/-Users-trinhhuuhung-Desktop-IBSHI-01-IBSHI-TH--NG-M-I-IBSHI-TH--NG-M-I-C-NG-NGH--V-T-T-',
  '4d8b6d6e-735c-4343-ba2b-3f21d693f1ed/scratchpad/ocr-v2/ket_qua_v2.ndjson');
const GHI_THAT = process.argv.includes('--ghi-that');

/** Gộp mọi cách viết tên anh Đức về một. */
function chuanNguoiLap(s) {
  if (!s) return null;
  const t = String(s).replace(/\s+/g, ' ').trim();
  return /ch[âuạ]?u?\s*v[ăa]n\s*[đd][ứuư]c/i.test(t.normalize('NFC')) ? 'Chu Văn Đức' : t;
}

/** Bỏ dấu + bỏ từ loại hình doanh nghiệp, để so tên NCC. */
function chuanTen(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(cong ty|cty|co phan|cp|tnhh|mtv|sx|tm|dt|va|and|jsc|ltd)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

async function main() {
  if (!fs.existsSync(NGUON)) throw new Error(`Không thấy nguồn: ${NGUON}`);

  const duAn = await prisma.project.findMany({ select: { id: true, code: true } });
  const theoMa = new Map(duAn.map((p) => [p.code, p.id]));
  const ncc = await prisma.vendor.findMany({ select: { id: true, code: true, name: true } });
  const nccTheoTen = new Map(ncc.map((v) => [chuanTen(v.name), v]));
  const prDong = await prisma.prDetail.findMany({ select: { id: true, itemCode: true, prId: true } });
  const prTheoMa = new Map(prDong.filter((d) => d.itemCode).map((d) => [d.itemCode, d]));

  const phieu = fs.readFileSync(NGUON, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

  const ke = { phieu: 0, noiDuoc: 0, khongNoi: [], nccKhop: new Set(), nccChua: new Set(),
               khongNgay: 0, nhieuDuAn: 0, boQua: [] };
  const seTao = [];

  for (const p of phieu) {
    const d = p.data || {};
    const maRaw = String(d.du_an || p._du_an_v1 || '');
    const ma090 = /090/.test(maRaw), ma095 = /095/.test(maRaw);
    if (!ma090 && !ma095) { ke.boQua.push([p._pdf_name, 'không rõ dự án']); continue; }
    if (ma090 && ma095) ke.nhieuDuAn++;

    // Phiếu dùng chung hai dự án: mã đợt mang tiền tố MUL, đúng ý nghĩa thư viện sinh mã
    // đã định sẵn. projectId để trống vì cột đó chỉ chứa được MỘT dự án; quan hệ thật
    // ghi ở BidAnalysisPrLink.
    const maDuAn = ma090 && ma095 ? null : (ma090 ? '25-BRA-I-090' : '25-VPI-I-095');
    const proj = ma090 && ma095 ? 'MUL' : projShort(maDuAn);

    const nccs = d.nccs_chao_gia || [];
    const trung = nccs.find((v) => v.duoc_chon || v.xep_hang === 1) || null;
    const tenTrung = (trung && (trung.ten_ncc_full || trung.ten_ncc)) || d.ncc_duoc_chon || null;
    const khopNcc = tenTrung ? nccTheoTen.get(chuanTen(tenTrung)) : null;
    if (tenTrung) (khopNcc ? ke.nccKhop : ke.nccChua).add(tenTrung);

    const ngay = d.ngay && String(d.ngay).trim() ? new Date(d.ngay) : null;
    if (!ngay || isNaN(ngay)) ke.khongNgay++;

    const noi = [];
    for (const it of (d.items || [])) {
      const s = (it.stt || '').trim();
      if (!s) continue;
      const hit = prTheoMa.get(s);
      if (hit) { noi.push(hit); ke.noiDuoc++; }
      else ke.khongNoi.push([p._pdf_name.slice(0, 34), s]);
    }

    ke.phieu++;
    seTao.push({
      tep: p._pdf_name,
      duAn: maDuAn || '(hai dự án)',
      proj,
      legacyBidCode: d.so_msdt ? `MSDT ${d.so_msdt}` : null,
      subject: d.chu_de || null,
      bidDate: ngay && !isNaN(ngay) ? ngay : null,
      nguoiLap: chuanNguoiLap(d.nguoi_de_nghi),
      tenTrung,
      maNcc: khopNcc ? khopNcc.code : null,
      soDongNoi: noi.length,
      soItem: (d.items || []).length,
      projectId: maDuAn ? theoMa.get(maDuAn) : null,
      prIds: [...new Set(noi.map((x) => x.prId))],
      nguon: p._source_pdf_path,
    });
  }

  console.log(`\n═══ CHẠY ${GHI_THAT ? 'THẬT' : 'KHÔ (chưa ghi gì)'} ═══`);
  console.log(`phiếu đọc được          : ${ke.phieu}`);
  console.log(`   dùng chung hai dự án : ${ke.nhieuDuAn}  → mã đợt tiền tố MUL`);
  console.log(`   không đọc được ngày  : ${ke.khongNgay}  → để trống, KHÔNG lấy ngày tệp thay`);
  console.log(`dòng nối được về PR      : ${ke.noiDuoc}`);
  console.log(`dòng KHÔNG nối được      : ${ke.khongNoi.length}  → để rời, kê ở dưới`);
  console.log(`NCC trúng khớp sổ mã     : ${ke.nccKhop.size}`);
  console.log(`NCC chờ duyệt tay        : ${ke.nccChua.size}  → đẩy sang màn Ánh xạ NCC`);
  [...ke.nccChua].slice(0, 8).forEach((t) => console.log(`      · ${t}`));
  console.log(`\nmười dòng đầu không nối được:`);
  ke.khongNoi.slice(0, 10).forEach(([f, s]) => console.log(`      · ${s.padEnd(24)} ${f}`));

  console.log(`\nsẽ tạo ${seTao.length} đợt hỏi giá:`);
  seTao.slice(0, 6).forEach((x) => console.log(
    `   ${(x.legacyBidCode || '(không số)').padEnd(10)} ${x.proj.padEnd(7)} ` +
    `${String(x.soDongNoi).padStart(2)}/${String(x.soItem).padEnd(3)} dòng nối · ` +
    `${x.maNcc ? x.maNcc.padEnd(20) : '(NCC chờ duyệt)'.padEnd(20)} ${(x.subject || '').slice(0, 34)}`));
  if (seTao.length > 6) console.log(`   … và ${seTao.length - 6} đợt nữa`);

  if (!GHI_THAT) {
    console.log(`\nChưa ghi gì vào cơ sở dữ liệu. Thêm --ghi-that để ghi thật.`);
    await prisma.$disconnect();
    return;
  }

  let tao = 0;
  await prisma.$transaction(async (tx) => {
    for (const x of seTao) {
      const yymm = x.bidDate ? yymmOf(x.bidDate) : yymmOf(new Date());
      const { code, seq } = await generateNextBidCode(tx, { projShort: x.proj, yymm, mat: 'MIX' });
      const ba = await tx.bidAnalysis.create({
        data: {
          projectId: x.projectId || null,
          bidCode: code, bidCodeProj: x.proj, bidCodeYymm: yymm,
          bidCodeMat: 'MIX', bidCodeSeq: seq,
          legacyBidCode: x.legacyBidCode,
          subject: x.subject,
          bidDate: x.bidDate,
          status: 'SELECTED',
          notes: [
            `Nạp ngược từ Giải trình MSDT ngày 26/08/2026.`,
            `Người lập bảng so sánh: ${x.nguoiLap || 'không đọc được'}.`,
            x.maNcc ? `NCC trúng: ${x.maNcc}.` : `NCC trúng "${x.tenTrung}" CHƯA khớp sổ mã — chờ duyệt ở màn Ánh xạ NCC.`,
            `Tệp gốc: ${x.nguon}`,
          ].join(' '),
        },
      });
      for (const prId of x.prIds) {
        await tx.bidAnalysisPrLink.create({ data: { bidAnalysisId: ba.id, prId } });
      }
      tao++;
    }
  }, { timeout: 120000 });
  console.log(`\nĐã tạo ${tao} đợt hỏi giá.`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error('DỪNG:', e.message); process.exit(1); });
