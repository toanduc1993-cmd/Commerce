/**
 * capMaController.js — Duyệt đề xuất cấp mã vật tư
 *
 * Mã vật tư là mã ĐÃ KHOÁ: máy chỉ đề xuất, người duyệt mới thành mã.
 * Duyệt xong ghi vào "MatCode" với mappingStatus='DE-XUAT' — đúng trạng thái sổ
 * cấp mã DA dùng cho mã chờ nhập master. KHÔNG ghi ngược vào sổ trong vault;
 * xuất tệp cho DA dán là việc riêng.
 */
const prisma = require('../lib/prisma');
const { duAnBatBuoc } = require('../lib/duAn');

const NGUON = 'CAP_MA_DA_20260823';

/** GET /api/v1/cap-ma?duAn=095 */
async function danhSachCapMa(req, res, next) {
  try {
    const duAn = String(req.query.duAn || '095');
    const dong = await prisma.$queryRaw`
      SELECT item, ten_vat_tu, profile, grade, uom, phan_muc, cum, ma_de_xuat,
             ly_do, do_chac, ung_vien, trang_thai, ma_chot, nguoi_duyet, duyet_luc, ghi_chu
      FROM da_cap_ma_de_xuat WHERE du_an = ${duAn}
      ORDER BY do_chac, phan_muc, item`;

    const tong = dong.reduce((a, d) => {
      a.dong += 1;
      a[d.trang_thai === 'DA-DUYET' ? 'daDuyet' : d.trang_thai === 'TU-CHOI' ? 'tuChoi' : 'choDuyet'] += 1;
      if (d.trang_thai === 'CHO-DUYET') a.theoDoChac[d.do_chac] = (a.theoDoChac[d.do_chac] || 0) + 1;
      return a;
    }, { dong: 0, daDuyet: 0, choDuyet: 0, tuChoi: 0, theoDoChac: {} });

    res.json({
      duAn,
      tong,
      dong: dong.map((d) => ({
        item: d.item, tenVatTu: d.ten_vat_tu, profile: d.profile, grade: d.grade,
        uom: d.uom, phanMuc: d.phan_muc, cum: d.cum, maDeXuat: d.ma_de_xuat,
        lyDo: d.ly_do, doChac: d.do_chac, ungVien: d.ung_vien || [],
        trangThai: d.trang_thai, maChot: d.ma_chot,
        nguoiDuyet: d.nguoi_duyet, duyetLuc: d.duyet_luc, ghiChu: d.ghi_chu,
      })),
    });
  } catch (err) { next(err); }
}

/**
 * Ghi mã đã duyệt vào danh mục, ở trạng thái DE-XUAT.
 *
 * HAI HỆ MÃ CHẠY SONG SONG (lệnh anh Hưng 20/08): cột dấu chấm là khoá NHẬN dữ liệu
 * từ sổ kế toán, cột gạch nối là khoá HIỂN THỊ/XUẤT. Mã mới cấp phải có ĐỦ CẢ HAI,
 * nếu không nó sẽ vô hình ở mọi màn hình dùng mã gạch nối.
 *
 * Luật đổi chấm→gạch nối cho mã CŨ nằm ở lib_ma_vat_tu.py và chỉ ở đó — không chép
 * lại. Ở đây khác: mã do CHÍNH TA vừa sinh, đã qua CHECK
 * `^[A-Z]{2,4}\.[A-Z0-9]{2,6}\.[0-9]+$` nên chắc chắn đúng ba đoạn, không có ký tự
 * lạ, không có '--'. Với khuôn chặt đó phép đổi là thay '.' bằng '-', không mơ hồ.
 * Vẫn kiểm va chạm trước khi ghi.
 */
async function ghiVaoMatCode(ma, ten, cum) {
  const prefix = ma.split('.')[0];
  const maMoi = ma.replace(/\./g, '-');

  const [dung] = await prisma.$queryRaw`
    SELECT "maCu" FROM "MatCodeMap" WHERE "maMoi" = ${maMoi} AND "maCu" <> ${ma}`;
  if (dung) {
    throw new Error(`Mã gạch nối ${maMoi} đã thuộc về ${dung.maCu} — không cấp chồng`);
  }

  // Từ điển trước, danh mục sau: trigger MatCode_dien_ma_moi đọc từ điển để điền
  // cột mã gạch nối, nên thứ tự này quan trọng.
  await prisma.$executeRaw`
    INSERT INTO "MatCodeMap" ("maCu", "maMoi", prefix, doan, "soDoan", "maMoiGop", ten, nguon)
    VALUES (${ma}, ${maMoi}, ${prefix},
            to_jsonb(string_to_array(${ma}, '.')),
            array_length(string_to_array(${ma}, '.'), 1),
            ${maMoi.replace(/-/g, '')}, ${ten}, ${NGUON})
    ON CONFLICT ("maCu") DO NOTHING`;

  await prisma.$executeRaw`
    INSERT INTO "MatCode" ("matCode", prefix, name, "mappingStatus", source, "updatedAt")
    VALUES (${ma}, ${prefix}, ${ten}, 'DE-XUAT', ${NGUON}, now())
    ON CONFLICT ("matCode") DO NOTHING`;
}

/**
 * Gỡ mã khỏi danh mục khi người duyệt đổi ý.
 * Chỉ gỡ mã do chính đợt cấp này sinh ra (source = NGUON) và chưa chỗ nào dùng tới —
 * mã vật tư là mã đã khoá, không được xoá mã của người khác hay mã đang có dữ liệu.
 */
async function goMaNeuChuaDung(ma) {
  const [dung] = await prisma.$queryRaw`
    SELECT 1 AS co FROM "PrDetail" WHERE "matCode" = ${ma}
    UNION ALL SELECT 1 FROM da_noi_item_matcode WHERE mat_code = ${ma}
    UNION ALL SELECT 1 FROM da_phieu_nhap_ke_toan WHERE mat_code = ${ma}
    LIMIT 1`;
  if (dung) return false;
  await prisma.$executeRaw`
    DELETE FROM "MatCode" WHERE "matCode" = ${ma} AND source = ${NGUON}`;
  await prisma.$executeRaw`DELETE FROM "MatCodeMap" WHERE "maCu" = ${ma}`;
  return true;
}

/**
 * PATCH /api/v1/cap-ma
 * body: { duAn, item, maChot, trangThai, ghiChu }
 *   DA-DUYET  — phải có maChot đúng khuôn, chưa ai dùng
 *   TU-CHOI   — không cấp mã cho item này
 *   CHO-DUYET — trả lại hàng chờ
 */
async function capNhatCapMa(req, res, next) {
  try {
    const kq = duAnBatBuoc(req.body);
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    const duAn = kq.duAn;
    const item = String(req.body.item || '').trim();
    const trangThai = String(req.body.trangThai || '').trim();
    const ghiChu = req.body.ghiChu ? String(req.body.ghiChu) : null;
    let maChot = req.body.maChot ? String(req.body.maChot).trim().toUpperCase() : null;

    if (!item) return res.status(400).json({ error: 'Thiếu mã item' });
    if (!['DA-DUYET', 'TU-CHOI', 'CHO-DUYET'].includes(trangThai)) {
      return res.status(400).json({ error: `Trạng thái không hợp lệ: ${trangThai}` });
    }
    if (trangThai !== 'DA-DUYET') maChot = null;

    if (trangThai === 'DA-DUYET') {
      if (!maChot) return res.status(400).json({ error: 'Duyệt thì phải có mã' });
      if (!/^[A-Z]{2,4}\.[A-Z0-9]{2,6}\.[0-9]+$/.test(maChot)) {
        return res.status(400).json({ error: `Mã sai khuôn <TIỀN TỐ>.<CỤM>.<SỐ>: ${maChot}` });
      }
      // Không được đè lên mã đã tồn tại trong danh mục.
      const [da] = await prisma.$queryRaw`
        SELECT "matCode" FROM "MatCode" WHERE "matCode" = ${maChot}`;
      if (da) return res.status(409).json({ error: `Mã ${maChot} đã có trong danh mục vật tư` });
      // Không được trùng mã vừa chốt cho item khác.
      const [trung] = await prisma.$queryRaw`
        SELECT item FROM da_cap_ma_de_xuat
        WHERE ma_chot = ${maChot} AND NOT (du_an = ${duAn} AND item = ${item})`;
      if (trung) return res.status(409).json({ error: `Mã ${maChot} vừa chốt cho item ${trung.item}` });
    }

    const [truoc] = await prisma.$queryRaw`
      SELECT ma_chot FROM da_cap_ma_de_xuat WHERE du_an = ${duAn} AND item = ${item}`;
    const maCu = truoc?.ma_chot || null;

    const nguoi = req.user?.username || req.user?.email || 'khong-ro';

    // Cùng lý do như duyệt hàng loạt: mã phải CÓ THẬT trong "MatCode" trước khi
    // bảng đề xuất trỏ vào nó. Mã người chọn từ sổ có sẵn thì ghiVaoMatCode
    // không tạo trùng — nó kiểm tồn tại trước.
    if (trangThai === 'DA-DUYET') {
      const [d0] = await prisma.$queryRaw`
        SELECT ten_vat_tu, cum FROM da_cap_ma_de_xuat WHERE du_an = ${duAn} AND item = ${item}`;
      await ghiVaoMatCode(maChot, d0?.ten_vat_tu || item, d0?.cum);
    }

    const n = await prisma.$executeRaw`
      UPDATE da_cap_ma_de_xuat
         SET ma_chot = ${maChot}, trang_thai = ${trangThai}, ghi_chu = ${ghiChu},
             nguoi_duyet = ${trangThai === 'CHO-DUYET' ? null : nguoi},
             duyet_luc = ${trangThai === 'CHO-DUYET' ? null : new Date()}
       WHERE du_an = ${duAn} AND item = ${item}`;
    if (!n) return res.status(404).json({ error: `Không thấy item ${item}` });

    if (trangThai !== 'DA-DUYET' && maCu) {
      // Bỏ duyệt / từ chối thì phải gỡ luôn mã khỏi danh mục, không để lại mã mồ côi.
      // CHỈ gỡ mã do chính đợt cấp này sinh ra và CHƯA ai dùng — mã đã khoá, không xoá bừa.
      await goMaNeuChuaDung(maCu);
    }
    res.json({ ok: true, item, maChot, trangThai });
  } catch (err) { next(err); }
}

/**
 * POST /api/v1/cap-ma/duyet-hang-loat
 * Duyệt mọi dòng CHO-DUYET có do_chac='CHAC' — cụm rõ, tiền lệ rõ, máy đã kiểm va chạm.
 */
async function duyetHangLoatCapMa(req, res, next) {
  try {
    const kq = duAnBatBuoc(req.body);
    if (kq.loi) return res.status(400).json({ error: kq.loi });
    const duAn = kq.duAn;
    const nguoi = req.user?.username || req.user?.email || 'khong-ro';
    const dong = await prisma.$queryRaw`
      SELECT item, ma_de_xuat, cum,
             btrim(regexp_replace(concat_ws(' ', ten_vat_tu, profile, grade),
                                  '\s+', ' ', 'g')) AS ten_vat_tu
        FROM da_cap_ma_de_xuat
      WHERE du_an = ${duAn} AND trang_thai = 'CHO-DUYET'
        AND do_chac = 'CHAC' AND ma_de_xuat IS NOT NULL`;

    let ok = 0; const bo = [];
    for (const d of dong) {
      const [da] = await prisma.$queryRaw`
        SELECT "matCode" FROM "MatCode" WHERE "matCode" = ${d.ma_de_xuat}`;
      if (da) { bo.push({ item: d.item, ma: d.ma_de_xuat, vi: 'mã đã tồn tại' }); continue; }
      // 25/08/2026 — TẠO MÃ TRƯỚC, CHỐT SAU. Trước đây ngược lại, mà mỗi
      // $executeRaw của Prisma tự commit riêng, nên giữa hai lệnh có một khoảnh
      // khắc bảng đề xuất trỏ vào mã CHƯA tồn tại trong "MatCode". Nếu
      // ghiVaoMatCode hỏng giữa chừng thì tham chiếu treo đó nằm lại vĩnh viễn.
      // Đảo thứ tự: hỏng ở bước sau thì cùng lắm thừa một mã trong danh mục —
      // mã thật, vô hại — chứ không để lại dòng trỏ vào hư không.
      // Chốt da_cap_ma_chot_phai_co_that bắt đúng lỗi này.
      await ghiVaoMatCode(d.ma_de_xuat, d.ten_vat_tu, d.cum);
      await prisma.$executeRaw`
        UPDATE da_cap_ma_de_xuat
           SET ma_chot = ${d.ma_de_xuat}, trang_thai = 'DA-DUYET',
               nguoi_duyet = ${nguoi}, duyet_luc = ${new Date()}
         WHERE du_an = ${duAn} AND item = ${d.item} AND trang_thai = 'CHO-DUYET'`;
      ok += 1;
    }
    res.json({ ok: true, soDuyet: ok, boQua: bo });
  } catch (err) { next(err); }
}

module.exports = { danhSachCapMa, capNhatCapMa, duyetHangLoatCapMa };
