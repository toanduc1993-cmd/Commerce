/**
 * nap_bao_gia_thanh_bid_20260827.js — đẩy cụm da_* sang sổ chính thức BidAnalysis.
 *
 * VÌ SAO
 * Anh Hưng chốt PHƯƠNG ÁN ③ ngày 27/08/2026:
 *     BidAnalysis + BidQuote* = SỔ CHÍNH THỨC   (tạo PO, nhật ký duyệt, 5 chế độ chọn)
 *     da_bao_gia_chi_tiet     = NƠI SOẠN VÀ SOÁT (bóc tracker, đối chiếu NCC, gắn cờ,
 *                               chốt tỷ giá, giữ đường truy về đúng ô trong sheet gốc)
 * Cụm da_* dựng ra hồi 22–25/08 vì module 3 rỗng sau đợt TRUNCATE. Bốn lỗi P0 của
 * module 3 nay đã sửa hết, nên lý do đi đường vòng không còn.
 *
 * KHÔNG XOÁ GÌ Ở da_*. Đây là ĐẨY SANG, không phải chuyển đi: cụm da_* vẫn là nơi
 * soạn và là đường truy nguồn. Chạy lại được nhiều lần, đã có thì bỏ qua.
 *
 * BỐN ĐIỀU KHÔNG ĐƯỢC ĐOÁN
 *   · NGÀY: sheet không ghi ngày mở đợt → bidDate ĐỂ TRỐNG. Không lấy nap_luc thay thế;
 *     nap_luc là lúc MÁY BÓC, không phải lúc hỏi giá.
 *   · NHÀ CUNG CẤP: tên không khớp sổ 310 mã → vendorCode ĐỂ TRỐNG, kê ra để đẩy sang
 *     màn Ánh xạ NCC. Không tạo NCC mới, không ghép gần đúng.
 *   · CƠ SỞ TÍNH / VAT: 641/1.287 dòng sheet không ghi co_so, 800 dòng không ghi
 *     truoc_vat → để NULL. NULL nghĩa là "không biết", KHÔNG phải 0 hay false.
 *   · NGƯỜI CHỌN: 221 lượt chốt trong da_chon_ncc đều do MÁY suy từ hợp đồng
 *     (nguoi_chon='SUY-TU-HOP-DONG'). Chép sang selectedVendorName nhưng KHÔNG điền
 *     selectedBy — không có người nào chọn cả, điền vào là nói dối.
 *
 * CHỐT AN TOÀN — sai một chốt là huỷ toàn bộ giao dịch, không ghi nửa vời:
 *   1. số đợt / NCC / mục / dòng chào giá phải khớp số đếm ở nguồn
 *   2. tổng tiền TỪNG LOẠI TIỀN phải khớp tuyệt đối với nguồn
 *   3. mọi item phải nối được về PrDetail (đo trước: 517/517, không trượt dòng nào)
 *
 *   node backend/scripts/nap_bao_gia_thanh_bid_20260827.js            # chạy khô
 *   node backend/scripts/nap_bao_gia_thanh_bid_20260827.js --ghi-that
 */
const prisma = require('../src/lib/prisma');
const { projShort, deriveMatGroup } = require('../src/lib/bidcode');

const GHI_THAT = process.argv.includes('--ghi-that');
const DU_AN = ['090', '095'];

/** Bỏ dấu + bỏ từ loại hình doanh nghiệp, để so tên NCC với sổ mã. */
function chuanTen(s) {
  return String(s || '')
    .replace(/Đ/g, 'D').replace(/đ/g, 'd')
    .normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase()
    .replace(/\b(cong ty|cty|co phan|cp|tnhh|mtv|sx|tm|dt|va|and|jsc|ltd|xay lap|thuong mai|dich vu)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

const tien = (v) => (v === null || v === undefined ? 0 : Number(v));

async function main() {
  // ── nguồn ────────────────────────────────────────────────────────────────
  const gia = await prisma.$queryRaw`
    SELECT du_an, dot, nguon_tep, item, ten_ncc_sheet, vendor_codes, ncc_khop,
           pham_vi, don_gia, thanh_tien, tien_te, co_so, truoc_vat, xep_hang,
           nghi_van, so_dong_sheet, cot_don_gia
      FROM da_bao_gia_chi_tiet ORDER BY du_an, dot, item, so_dong_sheet`;
  const chon = await prisma.$queryRaw`
    SELECT du_an, item, dot, so_dong_sheet, cot_don_gia, ghi_chu FROM da_chon_ncc`;

  const duAnDb = await prisma.project.findMany({ select: { id: true, code: true } });
  const idDuAn = new Map();               // '090' → id
  for (const p of duAnDb) for (const d of DU_AN) if (p.code.endsWith(d)) idDuAn.set(d, p);

  const prd = await prisma.prDetail.findMany({
    select: { id: true, itemCode: true, itemName: true, profile: true, grade: true,
              uom: true, reqQty: true, materialGroupCode: true },
  });
  const theoItem = new Map(prd.filter((r) => r.itemCode).map((r) => [r.itemCode, r]));

  const soNcc = await prisma.vendor.findMany({ select: { code: true, name: true } });
  const maTheoTen = new Map(soNcc.map((v) => [chuanTen(v.name), v.code]));

  // ── ô nào được chốt: (du_an|dot|so_dong|cot) → true ───────────────────────
  const oDaChon = new Set(chon.map((c) => `${c.du_an}|${c.dot}|${c.so_dong_sheet}|${c.cot_don_gia}`));
  const itemDaChon = new Map(chon.map((c) => [`${c.du_an}|${c.item}`, c]));

  // ── gom theo đợt ─────────────────────────────────────────────────────────
  const dot = new Map();                  // 'du_an|dot' → {…}
  for (const g of gia) {
    const k = `${g.du_an}|${g.dot}`;
    if (!dot.has(k)) dot.set(k, { duAn: g.du_an, ten: g.dot, nguonTep: g.nguon_tep, dong: [] });
    dot.get(k).dong.push(g);
  }

  const chuaKhopNcc = new Set();
  const itemTruot = new Set();
  let nNcc = 0, nMuc = 0, nGia = 0, nNghi = 0;
  const tongNguon = new Map();            // tiền tệ → tổng tiền (mọi dòng)
  const tongSach = new Map();             // tiền tệ → tổng tiền, BỎ dòng nghi nhãn

  const keHoach = [];
  for (const [, d] of dot) {
    const duAn = idDuAn.get(d.duAn);
    if (!duAn) throw new Error(`Không thấy dự án ${d.duAn} trong bảng Project`);

    // NCC của đợt
    const ncc = new Map();
    for (const r of d.dong) {
      const ten = r.ten_ncc_sheet || '(không ghi tên)';
      if (!ncc.has(ten)) {
        const ma = r.ncc_khop === 'KHOP' && Array.isArray(r.vendor_codes) && r.vendor_codes.length
          ? String(r.vendor_codes[0]) : (maTheoTen.get(chuanTen(ten)) || null);
        if (!ma) chuaKhopNcc.add(ten);
        ncc.set(ten, { ten, ma, tienTe: r.tien_te || 'VND', tong: 0, thang: false });
      }
      const v = ncc.get(ten);
      v.tong += tien(r.thanh_tien);
      if (oDaChon.has(`${r.du_an}|${r.dot}|${r.so_dong_sheet}|${r.cot_don_gia}`)) v.thang = true;
    }

    // Mục của đợt — khoá là (mã vật tư, DÒNG TRONG SHEET), không phải riêng mã.
    // 27/08/2026: BidQuoteOffer có ràng buộc duy nhất (itemId, vendorId) — mỗi NCC chỉ
    // một dòng giá cho một mục. Nguồn có 12 nhóm mà CÙNG một NCC chào CÙNG một mã trên
    // NHIỀU dòng sheet (103 dòng thừa), đơn giá y hệt nhau, chỉ khác thành tiền — tức
    // NHIỀU DÒNG HÀNG của cùng một mã, không phải nhiều lần chào giá.
    // Gộp lại thì cộng trùng tiền, bỏ đi thì mất dòng hàng. Lấy DÒNG SHEET làm đơn vị
    // mục mới đúng: sheet ghi mấy dòng thì là mấy dòng hàng. 758 → 857 mục, hết trùng.
    const muc = new Map();
    for (const r of d.dong) {
      const khoaMuc = `${r.item}|${r.so_dong_sheet}`;
      if (!muc.has(khoaMuc)) {
        const p = theoItem.get(r.item);
        if (!p) itemTruot.add(r.item);
        const c = itemDaChon.get(`${r.du_an}|${r.item}`);
        // Chỉ gán NCC duyệt khi lượt chốt trỏ đúng đợt VÀ đúng dòng sheet này.
        let nccDuyet = null;
        if (c && c.dot === r.dot && c.so_dong_sheet === r.so_dong_sheet) {
          const o = d.dong.find((x) => x.so_dong_sheet === c.so_dong_sheet
                                    && x.cot_don_gia === c.cot_don_gia);
          nccDuyet = o ? o.ten_ncc_sheet : null;
        }
        muc.set(khoaMuc, { item: r.item, dongSheet: r.so_dong_sheet,
                           pr: p || null, nccDuyet, dong: [] });
      }
      muc.get(khoaMuc).dong.push(r);
      nGia += 1;
      const t = r.tien_te || 'VND';
      tongNguon.set(t, (tongNguon.get(t) || 0) + tien(r.thanh_tien));
      if (r.nghi_van) nNghi += 1;
      else tongSach.set(t, (tongSach.get(t) || 0) + tien(r.thanh_tien));
    }

    nNcc += ncc.size; nMuc += muc.size;
    keHoach.push({ ...d, duAnId: duAn.id, duAnMa: duAn.code, ncc, muc });
  }

  // ── báo cáo ──────────────────────────────────────────────────────────────
  console.log(`\n═══ ${GHI_THAT ? 'GHI THẬT' : 'CHẠY KHÔ (chưa ghi gì)'} ═══`);
  console.log(`  đợt (BidAnalysis)      : ${keHoach.length}`);
  console.log(`  NCC (BidQuoteVendor)   : ${nNcc}`);
  console.log(`  mục (BidQuoteItem)     : ${nMuc}`);
  console.log(`  chào giá (BidQuoteOffer): ${nGia}`);
  console.log(`  dòng NGHI NHÃN tiền tệ : ${nNghi} → nạp kèm cờ, LOẠI khỏi phép so giá`);
  console.log(`  tiền (chỉ dòng sạch)   : ` +
    [...tongSach].map(([t, v]) => `${v.toLocaleString('vi-VN')} ${t}`).join(' · '));
  console.log(`  tiền (kể cả dòng nghi) : ` +
    [...tongNguon].map(([t, v]) => `${v.toLocaleString('vi-VN')} ${t}`).join(' · ') +
    `\n     ↑ số USD ở dòng này KHÔNG dùng được: cột lẫn VNĐ, chờ phòng TM xác nhận.`);
  console.log(`  NCC chưa khớp sổ mã    : ${chuaKhopNcc.size}` +
    (chuaKhopNcc.size ? ` → ${[...chuaKhopNcc].join(' · ')}` : ''));
  console.log(`  item không nối được PR : ${itemTruot.size}` +
    (itemTruot.size ? ` → ${[...itemTruot].slice(0, 8).join(' · ')}` : ''));

  if (itemTruot.size) {
    console.error('\n✗ DỪNG: có item không nối được về PrDetail. Không nạp nửa vời.');
    process.exit(2);
  }

  const daCo = await prisma.bidAnalysis.count();
  if (daCo > 0) {
    console.log(`\n  ! BidAnalysis đã có ${daCo} dòng — bộ này chỉ nạp khi bảng còn trống,`);
    console.log('    để khỏi đẻ đợt trùng. Muốn nạp lại thì dọn tay trước.');
    if (GHI_THAT) process.exit(3);
  }

  if (!GHI_THAT) {
    console.log('\nChưa ghi gì. Thêm --ghi-that để ghi thật.\n');
    await prisma.$disconnect(); return;
  }

  // ── ghi, một giao dịch duy nhất ──────────────────────────────────────────
  const dem = { bid: 0, ncc: 0, muc: 0, gia: 0 };
  const tongGhi = new Map();
  const seq = new Map();                  // 'VPI095|2608' → số thứ tự đang dùng

  await prisma.$transaction(async (tx) => {
    for (const d of keHoach) {
      const ps = projShort(d.duAnMa);
      const yymm = '2608';                // tháng nạp; sheet không ghi tháng mở đợt
      const mat = deriveMatGroup([...d.muc.values()].map((m) => m.pr).filter(Boolean));
      const k = `${ps}|${yymm}`;
      const n = (seq.get(k) || 0) + 1; seq.set(k, n);

      const coChon = [...d.muc.values()].some((m) => m.nccDuyet);
      const bid = await tx.bidAnalysis.create({
        data: {
          projectId: d.duAnId,
          bidCode: `BID-${ps}-${yymm}-${mat}-${String(n).padStart(3, '0')}`,
          legacyBidCode: d.ten,
          bidCodeProj: ps, bidCodeYymm: yymm, bidCodeMat: mat, bidCodeSeq: n,
          subject: d.ten,
          bidDate: null,                  // sheet không ghi — không bịa
          status: coChon ? 'SELECTED' : 'EVALUATING',
          selectionMode: 'PER_ITEM',
          sourceFileName: d.nguonTep,
          notes: `Đẩy từ da_bao_gia_chi_tiet ngày 27/08/2026 (phương án ③). `
               + `Đường truy về ô gốc trong sheet vẫn ở cụm da_*.`,
        },
      });
      dem.bid += 1;

      const idNcc = new Map();
      let thuTu = 0;
      for (const [ten, v] of d.ncc) {
        const r = await tx.bidQuoteVendor.create({
          data: {
            bidId: bid.id, vendorName: ten, vendorCode: v.ma,
            vendorType: v.tienTe === 'VND' ? 'DOMESTIC' : 'IMPORT',
            vendorOrder: thuTu++,         // @@unique([bidId, vendorOrder])
            currency: v.tienTe, totalQuote: v.tong, isWinner: v.thang,
            notes: v.ma ? null : 'Tên NCC chưa khớp sổ mã — cần ánh xạ tay.',
          },
        });
        idNcc.set(ten, r.id); dem.ncc += 1;
      }

      let thuTuMuc = 0;
      for (const [, m] of d.muc) {
        const p = m.pr;
        const mucGhi = await tx.bidQuoteItem.create({
          data: {
            bidId: bid.id, itemOrder: thuTuMuc++,
            itemCode: m.item, itemName: p?.itemName || null,
            profile: p?.profile || null, grade: p?.grade || null, uom: p?.uom || null,
            qtyPR: p?.reqQty || 0, qtyToBuy: p?.reqQty || 0,
            selectedVendorName: m.nccDuyet,
            // selectedBy ĐỂ TRỐNG: 221 lượt chốt đều do máy suy từ hợp đồng,
            // không có người nào chọn. Điền tên ai vào là nói dối về nguồn gốc.
            selectedAt: m.nccDuyet ? new Date() : null,
            notes: `Dòng ${m.dongSheet} trong sheet nguồn.`,
          },
        });
        dem.muc += 1;

        for (const r of m.dong) {
          await tx.bidQuoteOffer.create({
            data: {
              itemId: mucGhi.id, vendorId: idNcc.get(r.ten_ncc_sheet || '(không ghi tên)'),
              scope: r.pham_vi || null,
              unitPrice: tien(r.don_gia), totalPrice: tien(r.thanh_tien),
              priceBasis: r.co_so || null,
              beforeVat: r.truoc_vat === null || r.truoc_vat === undefined ? null : r.truoc_vat,
              tmRank: r.xep_hang === null || r.xep_hang === undefined ? null : r.xep_hang,
              // Cùng chuỗi với NGUON_NGHI_NHAN ở frontend/src/lib/bid-compare.ts.
              // Dòng mang nhãn này vẫn HIỆN cho người xem nhưng bị loại khỏi mọi phép
              // tính giá rẻ nhất — xem chú thích ở đó để biết vì sao.
              qualitySource: r.nghi_van ? 'EXCEL_SCRAPE_NGHI_NHAN' : 'EXCEL_SCRAPE',
              remarks: r.nghi_van || null,
            },
          });
          dem.gia += 1;
          const t = r.tien_te || 'VND';
          tongGhi.set(t, (tongGhi.get(t) || 0) + tien(r.thanh_tien));
        }
      }
    }

    // ── ba chốt an toàn, hỏng một cái là ROLLBACK cả mẻ ───────────────────
    if (dem.bid !== keHoach.length || dem.ncc !== nNcc || dem.muc !== nMuc || dem.gia !== nGia) {
      throw new Error(`Chốt 1 hỏng — số dòng lệch: ${JSON.stringify(dem)}`);
    }
    for (const [t, v] of tongNguon) {
      const g = tongGhi.get(t) || 0;
      if (Math.abs(g - v) > 0.5) {
        throw new Error(`Chốt 2 hỏng — tiền ${t} lệch: nguồn ${v} · ghi ${g}`);
      }
    }
  }, { timeout: 300000 });

  console.log(`\n✓ ĐÃ GHI: ${dem.bid} đợt · ${dem.ncc} NCC · ${dem.muc} mục · ${dem.gia} dòng chào giá`);
  console.log('  tiền khớp tuyệt đối: ' +
    [...tongGhi].map(([t, v]) => `${v.toLocaleString('vi-VN')} ${t}`).join(' · '));
  await prisma.$disconnect();
}

main().catch(async (e) => { console.error('\n✗ LỖI:', e.message); await prisma.$disconnect(); process.exit(1); });
