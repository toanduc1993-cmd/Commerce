/**
 * baoGiaDuAnController.js — Báo giá NCC theo dự án, đọc từ da_bao_gia_chi_tiet
 *
 * Vì sao không dùng Module 3 sẵn có: BidAnalysis / BidQuoteItem / BidQuoteVendor /
 * BidQuoteOffer đều đang 0 dòng sau đợt nạp lại 22/08. Dữ liệu giá mới (1.067 dòng
 * bóc từ tracker anh Đức) nằm ở các bảng da_* chưa vào Prisma → dùng $queryRaw.
 *
 * KHÔNG quy đổi tiền tệ ở đây. Giá lẫn VND/USD, khác cơ sở tính (KG/PSC/CIF) và khác
 * tình trạng VAT — so sánh "rẻ nhất" chỉ được làm TRONG CÙNG một đơn vị, và bỏ qua
 * dòng đã gắn cờ nghi vấn nhãn đơn vị.
 */
const prisma = require('../lib/prisma');
const { duAnBatBuoc } = require('../lib/duAn');

const n = (v) => (v === null || v === undefined ? null : Number(v));

/** GET /api/v1/bao-gia-du-an?duAn=095 */
async function baoGiaDuAn(req, res, next) {
  try {
    const duAn = String(req.query.duAn || '095');

    const gia = await prisma.$queryRaw`
      SELECT item, dot, ten_ncc_sheet, vendor_codes, ncc_khop, pham_vi,
             don_gia, thanh_tien, tien_te, co_so, truoc_vat, ty_gia,
             -- 25/08/2026 — hai cột VNĐ SUY RA, chạy song song với số gốc.
             -- Là cột GENERATED trong CSDL: máy tự tính từ (số gốc × tỷ giá đã
             -- chốt), không ai gõ tay vào được. NULL = chưa quy đổi được, KHÔNG
             -- phải 0 — dòng nào nằm ở cột lẫn hai loại tiền thì để trống hẳn.
             don_gia_vnd, thanh_tien_vnd, ty_gia_ap_dung,
             xep_hang, nghi_van, cot_don_gia, so_dong_sheet
      FROM da_bao_gia_chi_tiet
      WHERE du_an = ${duAn}
      ORDER BY item, xep_hang NULLS LAST, don_gia`;

    // Thông tin item lấy từ dòng nhu cầu PR + bảng nối mã vật tư.
    const items = await prisma.$queryRaw`
      SELECT p."itemCode"  AS item, p."itemName" AS ten, p.profile, p.grade, p.uom,
             p."reqQty", p."reqWeight", p."matCode", p."materialKind",
             nm.ket_qua, nm.phan_muc
      FROM "PrDetail" p
      LEFT JOIN da_noi_item_matcode nm
             ON nm.du_an = ${duAn} AND nm.item = p."itemCode"
      WHERE p."itemCode" IN (SELECT DISTINCT item FROM da_bao_gia_chi_tiet WHERE du_an = ${duAn})`;

    const tenNcc = await prisma.$queryRaw`
      SELECT code, COALESCE("shortName", name) AS ten FROM "Vendor"`;
    const nhan = new Map(tenNcc.map((v) => [v.code, v.ten]));

    const theoItem = new Map();
    for (const it of items) {
      theoItem.set(it.item, {
        item: it.item, ten: it.ten, phanMuc: it.phan_muc, profile: it.profile,
        grade: it.grade, uom: it.uom, reqQty: n(it.reqQty), reqWeight: n(it.reqWeight),
        matCode: it.matCode, ketQuaNoi: it.ket_qua,
        // 25/08/2026 — trục vật liệu THEP/INOX/MAKEM suy từ chính cột grade bằng
        // lib_van_tay (phan_vat_lieu_prdetail_20260825.py). Dùng làm BỘ LỌC THÔ
        // cạnh bộ lọc mác chi tiết: mác viết 168 kiểu khác nhau, lọc thẳng theo
        // mác thì ra danh sách không ai dùng nổi.
        vatLieu: it.materialKind,
        baoGia: [],
      });
    }
    for (const g of gia) {
      const codes = g.vendor_codes || [];
      const row = {
        dot: g.dot,
        nccSheet: g.ten_ncc_sheet,
        vendorCodes: codes,
        nccTen: codes.length ? codes.map((c) => nhan.get(c) || c).join(' + ') : g.ten_ncc_sheet,
        nccKhop: g.ncc_khop,
        phamVi: g.pham_vi,
        donGia: n(g.don_gia),
        thanhTien: n(g.thanh_tien),
        tienTe: g.tien_te,
        coSo: g.co_so,
        truocVat: g.truoc_vat,
        tyGia: n(g.ty_gia),                    // tỷ giá NCC tự quy trong báo giá họ
        tyGiaApDung: n(g.ty_gia_ap_dung),      // tỷ giá CÔNG TY áp
        donGiaVnd: n(g.don_gia_vnd),
        thanhTienVnd: n(g.thanh_tien_vnd),
        xepHang: n(g.xep_hang),
        nghiVan: g.nghi_van,
        // 25/08/2026 — anh Hưng: "dòng nào treo thì ghi nhận lại, xem như CHƯA
        // CÓ GIÁ, anh bổ sung sau". Con số vẫn giữ để đối chiếu với sổ gốc,
        // nhưng KHÔNG được dùng như một mức giá: không so rẻ nhất, không cộng
        // vào tổng, và trên màn phải nhìn ra ngay là chưa dùng được.
        chuaCoGia: Boolean(g.nghi_van),
        o: `${g.cot_don_gia}${g.so_dong_sheet}`,
      };
      const t = theoItem.get(g.item);
      if (t) t.baoGia.push(row);
      else theoItem.set(g.item, { item: g.item, ten: null, baoGia: [row] });
    }

    // Rẻ nhất: chỉ so TRONG CÙNG một đơn vị tiền + cơ sở tính, và bỏ dòng nghi vấn.
    for (const t of theoItem.values()) {
      const hopLe = t.baoGia.filter((b) => !b.nghiVan && b.donGia > 0);
      const nhom = new Map();
      for (const b of hopLe) {
        const k = `${b.tienTe || '?'}|${b.coSo || '?'}`;
        if (!nhom.has(k) || b.donGia < nhom.get(k).donGia) nhom.set(k, b);
      }
      const reNhat = new Set([...nhom.values()].map((b) => `${b.dot}|${b.o}`));
      // Chỉ đánh dấu "rẻ nhất" khi nhóm đơn vị đó có từ 2 báo giá trở lên — một mình
      // một đơn vị thì không có gì để so.
      const dem = new Map();
      for (const b of hopLe) {
        const k = `${b.tienTe || '?'}|${b.coSo || '?'}`;
        dem.set(k, (dem.get(k) || 0) + 1);
      }
      for (const b of t.baoGia) {
        const k = `${b.tienTe || '?'}|${b.coSo || '?'}`;
        b.reNhat = reNhat.has(`${b.dot}|${b.o}`) && (dem.get(k) || 0) >= 2;
      }
      t.soNcc = new Set(t.baoGia.filter((b) => b.vendorCodes.length).map((b) => b.vendorCodes[0])).size;
      t.soDot = new Set(t.baoGia.map((b) => b.dot)).size;
      t.coNghiVan = t.baoGia.some((b) => b.nghiVan);
      t.soChuaCoGia = t.baoGia.filter((b) => b.chuaCoGia).length;
      // Số báo giá DÙNG ĐƯỢC — đây mới là con số để nói "item này có mấy giá".
      t.soGiaDungDuoc = t.baoGia.filter((b) => !b.chuaCoGia && b.donGia > 0).length;
    }

    const daChon = await prisma.$queryRaw`
      SELECT item, dot, so_dong_sheet, cot_don_gia, nguoi_chon, chon_luc, ghi_chu
      FROM da_chon_ncc WHERE du_an = ${duAn}`;
    const mapChon = new Map(daChon.map((c) => [c.item, c]));
    for (const [ma, t] of theoItem) {
      const c = mapChon.get(ma);
      t.daChon = c
        ? { dot: c.dot, o: `${c.cot_don_gia}${c.so_dong_sheet}`,
            nguoiChon: c.nguoi_chon, chonLuc: c.chon_luc, ghiChu: c.ghi_chu }
        : null;
      for (const b of t.baoGia) {
        b.duocChon = !!c && c.dot === b.dot && `${c.cot_don_gia}${c.so_dong_sheet}` === b.o;
      }
    }

    const dsItem = [...theoItem.values()].sort(
      (a, b) => b.soNcc - a.soNcc || b.baoGia.length - a.baoGia.length || a.item.localeCompare(b.item)
    );

    // ── Các bước, tính từ số liệu thật chứ không cắm cứng ───────────────────
    const [pr] = await prisma.$queryRaw`
      SELECT count(*)::int AS so FROM "PrDetail" p
       JOIN "PurchaseRequisition" r ON r.id = p."prId"
       JOIN "Project" j ON j.id = r."projectId" WHERE j.code LIKE ${'%' + duAn}`;
    const [noi] = await prisma.$queryRaw`
      SELECT count(*) FILTER (WHERE chinh_thuc)::int AS chinh_thuc,
             count(*)::int AS tong
      FROM da_noi_item_matcode WHERE du_an = ${duAn}`;
    const [ax] = await prisma.$queryRaw`
      SELECT count(*) FILTER (WHERE trang_thai='DA-DUYET')::int AS duyet,
             count(*)::int AS tong
      FROM da_anh_xa_ncc WHERE du_an = ${duAn}`;

    // ── Danh sách các đợt báo giá đã có (đây là "danh sách báo giá đã up") ──
    const dotRaw = await prisma.$queryRaw`
      SELECT b.dot,
             count(*)::int                                   AS dong_gia,
             count(DISTINCT b.item)::int                      AS so_item,
             count(DISTINCT b.ten_ncc_sheet)::int             AS so_ncc,
             count(*) FILTER (WHERE b.nghi_van IS NOT NULL)::int AS nghi_van,
             count(*) FILTER (WHERE b.ncc_khop = 'NGOAI-SO')::int AS ngoai_so,
             count(*) FILTER (WHERE b.xep_hang IS NOT NULL)::int  AS co_hang,
             array_agg(DISTINCT COALESCE(b.tien_te, '?'))     AS tien_te,
             array_agg(DISTINCT b.ten_ncc_sheet)              AS ncc
      FROM da_bao_gia_chi_tiet b
      WHERE b.du_an = ${duAn}
      GROUP BY b.dot`;

    // Số item của mỗi đợt đã được chốt nhà cung cấp — để biết đợt nào xử lý xong.
    const daChonTheoDot = await prisma.$queryRaw`
      SELECT dot, count(*)::int AS so FROM da_chon_ncc WHERE du_an = ${duAn} GROUP BY dot`;
    const mapChonDot = new Map(daChonTheoDot.map((r) => [r.dot, r.so]));

    const dot = dotRaw
      .map((r) => ({
        dot: r.dot,
        dongGia: r.dong_gia,
        soItem: r.so_item,
        soNcc: r.so_ncc,
        nghiVan: r.nghi_van,
        ngoaiSo: r.ngoai_so,
        coHang: r.co_hang,
        tienTe: (r.tien_te || []).filter(Boolean).sort(),
        ncc: (r.ncc || []).filter(Boolean).sort(),
        daChon: mapChonDot.get(r.dot) || 0,
      }))
      .sort((a, b) => b.dongGia - a.dongGia || a.dot.localeCompare(b.dot));

    const soSoSanh = dsItem.filter((t) => t.soNcc >= 2).length;
    // 27/08/2026 — TÁCH HAI LOẠI LỰA CHỌN.
    // Trước đây bước 5 ghi `${daChon.length}/${soSoSanh}` — tử số đếm MỌI lượt chọn,
    // mẫu số chỉ đếm item CÓ TỪ 2 HÃNG chào. Tử số không phải tập con của mẫu số nên
    // phân số đó vô nghĩa: 095 có 102 lượt chọn thì chỉ 57 nằm trong 194 item so sánh
    // được, 45 lượt còn lại là item chỉ một hãng chào — chỗ không có gì để so.
    // Con số cũ thổi phồng tiến độ của đúng phần việc khó nhất.
    const soChonSoSanh = dsItem.filter((t) => t.daChon && t.soNcc >= 2).length;
    const soChonMotHang = dsItem.filter((t) => t.daChon && t.soNcc < 2).length;
    const buoc = [
      { ma: '1', ten: 'Nhập PR', xong: pr.so > 0,
        soLieu: `${pr.so} dòng nhu cầu` },
      { ma: '2', ten: 'Nối mã vật tư', xong: noi.chinh_thuc > 0,
        soLieu: `${noi.chinh_thuc}/${noi.tong} chính thức · ${noi.tong - noi.chinh_thuc} chờ duyệt`,
        canhBao: noi.tong - noi.chinh_thuc > 0 },
      { ma: '3', ten: 'Ánh xạ nhà cung cấp', xong: ax.duyet > 0,
        soLieu: `${ax.duyet}/${ax.tong} đã duyệt`, duongDan: '/anh-xa-ncc' },
      { ma: '4', ten: 'Báo giá', xong: gia.length > 0,
        soLieu: `${gia.length} dòng · ${dsItem.length} item · ${soSoSanh} item so sánh được` },
      { ma: '5', ten: 'Chọn nhà cung cấp', xong: daChon.length > 0,
        soLieu:
          `${soChonSoSanh}/${soSoSanh} item so sánh thật đã chốt` +
          (soChonMotHang ? ` · ${soChonMotHang} item chỉ một hãng chào` : ''),
        canhBao: soChonSoSanh < soSoSanh },
    ];

    res.json({
      duAn,
      tong: {
        dongGia: gia.length,
        soDot: new Set(gia.map((g) => g.dot)).size,
        soItem: dsItem.length,
        soItemSoSanh: soSoSanh,
        coXepHang: gia.filter((g) => g.xep_hang !== null).length,
        nghiVan: gia.filter((g) => g.nghi_van).length,
        ngoaiSo: gia.filter((g) => g.ncc_khop === 'NGOAI-SO').length,
        daChon: daChon.length,
        daChonSoSanh: soChonSoSanh,
        daChonMotHang: soChonMotHang,
        soDongPr: pr.so,
      },
      buoc,
      dot,
      item: dsItem,
    });
  } catch (err) { next(err); }
}


/**
 * PATCH /api/v1/bao-gia-du-an/chon
 * body: { duAn, item, dot, o, ghiChu }  ·  o rỗng = bỏ chọn
 *
 * `o` là ô nguồn dạng "L15" — tách thành cột + số dòng để khớp đúng dòng báo giá.
 */
async function chonNcc(req, res, next) {
  try {
    const kq = duAnBatBuoc(req.body);
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    const duAn = kq.duAn;
    const item = String(req.body.item || '').trim();
    const dot = String(req.body.dot || '').trim();
    const o = String(req.body.o || '').trim();
    const ghiChu = req.body.ghiChu ? String(req.body.ghiChu) : null;
    if (!item) return res.status(400).json({ error: 'Thiếu mã item' });

    if (!o) {
      await prisma.$executeRaw`
        DELETE FROM da_chon_ncc WHERE du_an = ${duAn} AND item = ${item}`;
      return res.json({ ok: true, item, daChon: null });
    }

    const m = /^([A-Z]+)(\d+)$/i.exec(o);
    if (!m) return res.status(400).json({ error: `Ô nguồn không hợp lệ: ${o}` });
    const cot = m[1].toUpperCase();
    const dong = Number(m[2]);

    // Dòng báo giá phải có thật VÀ đúng item — chống chọn nhầm sang item khác.
    const [bg] = await prisma.$queryRaw`
      SELECT nguon_tep, item FROM da_bao_gia_chi_tiet
      WHERE du_an = ${duAn} AND dot = ${dot}
        AND so_dong_sheet = ${dong} AND cot_don_gia = ${cot}`;
    if (!bg) return res.status(404).json({ error: `Không thấy báo giá ở ô ${o} của đợt "${dot}"` });
    if (bg.item !== item) {
      return res.status(400).json({ error: `Ô ${o} thuộc item ${bg.item}, không phải ${item}` });
    }

    const nguoi = req.user?.username || req.user?.email || 'khong-ro';
    await prisma.$executeRaw`
      INSERT INTO da_chon_ncc (du_an, item, nguon_tep, dot, so_dong_sheet, cot_don_gia,
                               nguoi_chon, chon_luc, ghi_chu)
      VALUES (${duAn}, ${item}, ${bg.nguon_tep}, ${dot}, ${dong}, ${cot},
              ${nguoi}, ${new Date()}, ${ghiChu})
      ON CONFLICT (du_an, item) DO UPDATE SET
        nguon_tep = EXCLUDED.nguon_tep, dot = EXCLUDED.dot,
        so_dong_sheet = EXCLUDED.so_dong_sheet, cot_don_gia = EXCLUDED.cot_don_gia,
        nguoi_chon = EXCLUDED.nguoi_chon, chon_luc = EXCLUDED.chon_luc,
        ghi_chu = EXCLUDED.ghi_chu`;

    res.json({ ok: true, item, dot, o });
  } catch (err) { next(err); }
}

/**
 * POST /api/v1/bao-gia-du-an/chon-hang-loat
 * Body: { duAn, chon: [{ item, dot, o }] }
 *
 * Anh Hưng 25/08: bộ lọc mác "phải ăn vào cả hai thao tác hàng loạt… chọn tất cả
 * sau khi lọc thì chỉ chọn đúng phần đang hiện, không chọn cả bảng".
 *
 * Vì thế server KHÔNG tự đoán "rẻ nhất" và KHÔNG tự mở rộng tập. Máy khách gửi
 * đúng danh sách bộ ba (item, đợt, ô nguồn) đang hiện trên màn; server chỉ kiểm
 * và ghi. Đoán hộ ở đây là đúng cái bẫy anh Hưng dặn tránh — lọc một đằng, duyệt
 * một nẻo.
 *
 * Mỗi dòng kiểm y hệt đường chốt lẻ: ô nguồn phải có thật, và phải THUỘC ĐÚNG
 * item đó. Dòng nào hỏng thì bỏ qua kèm lý do, các dòng còn lại vẫn ghi — báo
 * cáo đủ để người dùng biết cái gì đã vào, cái gì không.
 */
async function chonNccHangLoat(req, res, next) {
  try {
    const kq = duAnBatBuoc(req.body);
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    const duAn = kq.duAn;
    const ds = Array.isArray(req.body.chon) ? req.body.chon : [];
    if (!ds.length) return res.status(400).json({ error: 'Danh sách chốt rỗng' });
    if (ds.length > 500) return res.status(400).json({ error: 'Quá 500 dòng một lần' });

    const nguoi = req.user?.username || req.user?.email || 'khong-ro';
    const xong = [];
    const bo = [];

    for (const x of ds) {
      const item = String(x.item || '').trim();
      const dot = String(x.dot || '').trim();
      const o = String(x.o || '').trim();
      if (!item || !dot || !o) { bo.push({ item, vi: 'thiếu item/đợt/ô nguồn' }); continue; }

      const m = /^([A-Z]+)(\d+)$/i.exec(o);
      if (!m) { bo.push({ item, vi: `ô nguồn không hợp lệ: ${o}` }); continue; }
      const cot = m[1].toUpperCase();
      const dong = Number(m[2]);

      const [bg] = await prisma.$queryRaw`
        SELECT nguon_tep, item, nghi_van FROM da_bao_gia_chi_tiet
        WHERE du_an = ${duAn} AND dot = ${dot}
          AND so_dong_sheet = ${dong} AND cot_don_gia = ${cot}`;
      if (!bg) { bo.push({ item, vi: `không thấy báo giá ở ô ${o} của đợt "${dot}"` }); continue; }
      if (bg.item !== item) {
        bo.push({ item, vi: `ô ${o} thuộc item ${bg.item}` });
        continue;
      }
      // Dòng gắn cờ nghi vấn nhãn đơn vị KHÔNG được chốt hàng loạt — phải mở ra xem.
      if (bg.nghi_van) { bo.push({ item, vi: 'dòng có cờ nghi vấn đơn vị, phải chốt lẻ' }); continue; }

      await prisma.$executeRaw`
        INSERT INTO da_chon_ncc (du_an, item, nguon_tep, dot, so_dong_sheet, cot_don_gia,
                                 nguoi_chon, chon_luc, ghi_chu)
        VALUES (${duAn}, ${item}, ${bg.nguon_tep}, ${dot}, ${dong}, ${cot},
                ${nguoi}, ${new Date()}, 'chốt hàng loạt 25/08')
        ON CONFLICT (du_an, item) DO UPDATE SET
          nguon_tep = EXCLUDED.nguon_tep, dot = EXCLUDED.dot,
          so_dong_sheet = EXCLUDED.so_dong_sheet, cot_don_gia = EXCLUDED.cot_don_gia,
          nguoi_chon = EXCLUDED.nguoi_chon, chon_luc = EXCLUDED.chon_luc,
          ghi_chu = EXCLUDED.ghi_chu`;
      xong.push(item);
    }

    res.json({ ok: true, soChot: xong.length, soBoQua: bo.length, boQua: bo });
  } catch (err) { next(err); }
}

module.exports = { baoGiaDuAn, chonNcc, chonNccHangLoat };
