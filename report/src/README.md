# Nguồn dựng báo cáo

- `report.js` dựng `../Bao_cao_XDP_firewall.docx`; `build.js` dựng `../Bao_cao_dan_y.docx` (dàn ý).
  Số liệu các bảng chương 4 đọc trực tiếp từ `results/20261124-200114/summary.csv`.
- `fig/*.dot`: sơ đồ Graphviz (Hình 2.1, 2.2, 3.1, 3.2, 3.4); `fig/*.png` là bản đã render.

Dựng lại (trong WSL, cần Docker):

```bash
docker run --rm -v "$PWD/report/src/fig":/f -w /f <image có graphviz> sh -c 'for d in *.dot; do dot -Tpng "$d" -o "${d%.dot}.png"; done'
docker run --rm -v "$PWD":/repo -w /repo/report/src node:20-bookworm-slim \
  sh -c 'npm i --no-save docx@9.5.1 >/dev/null && node report.js /repo /repo/report/src/fig /repo/report/Bao_cao_XDP_firewall.docx'
```

## Slide thuyết trình (template BK70)

`slides_bk70.py` dựng `../Slide_XDP_firewall_BK70.pptx` từ template BK70 (`BK70 - Slide trình chiếu Sự kiện.pptx`,
không đưa vào repo): nền đỏ/vàng giữ nguyên của template, nền trắng cho slide nội dung được làm mờ họa tiết phía dưới.
Font: Linh AvantGarde (tiêu đề), Lato (nội dung). Chạy trong container có python-pptx, mount repo tại `/repo`:
`python3 slides_bk70.py template.pptx out.pptx`.
