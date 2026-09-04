#!/bin/zsh
# Chạy TUẦN TỰ bốn rổ trong MỘT tiến trình. Không song song — hai máy nặng cùng lúc là treo.
# Mỗi rổ một tệp NDJSON riêng: rổ nào xong là xong hẳn, không phụ thuộc rổ khác.
set -u
PY=/opt/homebrew/bin/python3.11
S="/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/VẬT TƯ/backend/scripts"
R="/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/IBSHI/00-RAW/MUA-HANG/tu-synology"
D="/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/VẬT TƯ/backend/data/ocr-lam-viec/vong1"
mkdir -p "$D"
# thứ tự: nhỏ nhất và treo lâu nhất trước; hợp đồng cuối vì 6,8 giờ
for J in "03-DON-HANG-PO:" "10-THANH-TOAN:" "04-YEU-CAU-MUA-PR:--giu-pr" "01-HOP-DONG:"; do
  RO="${J%%:*}"; CO="${J#*:}"
  echo ""
  echo "████ RỔ $RO ${CO:+($CO)} · bắt đầu $(date '+%d/%m %H:%M') ████"
  "$PY" "$S/ocr_phoi_hop_20260829.py" "$R/$RO" ${CO:+$CO} --ra "$D/$RO.ndjson" 2>&1 \
    | grep -vE "Loading weights|resource_tracker|warnings.warn"
  echo "████ RỔ $RO · xong $(date '+%d/%m %H:%M') ████"
done
echo ""
echo "═══ XONG CẢ BỐN RỔ · $(date '+%d/%m %H:%M') ═══"
