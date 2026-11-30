# Dựng slide thuyết trình trên template BK70 (python-pptx).
# Chạy trong container: python3 build_deck.py template.pptx out.pptx
import copy, re, sys
from lxml import etree
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn

TPL, OUT = sys.argv[1], sys.argv[2]
REPO = "/repo"
RES = f"{REPO}/results/20261124-200114"
FIG = f"{REPO}/report/src/fig"

RED = RGBColor(0xC0, 0x00, 0x00)
GOLD = RGBColor(0xEB, 0xE1, 0xA0)
INK = RGBColor(0x26, 0x26, 0x26)
SOFT = RGBColor(0x59, 0x59, 0x59)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
CARD = RGBColor(0xFB, 0xF4, 0xF3)
CARD_LINE = RGBColor(0xE9, 0xD3, 0xD0)
ORANGE = RGBColor(0xC5, 0x5A, 0x11)
HEAD = "Linh AvantGarde"
BODY = "Lato"

prs = Presentation(TPL)
W, H = prs.slide_width, prs.slide_height  # 13.333 x 7.5 in
tpl_slides = list(prs.slides)
IMG_RED = tpl_slides[0].part.related_part("rId2")
IMG_GOLD = tpl_slides[1].part.related_part("rId2")

# Nền cho slide nội dung: nền trắng BK70, họa tiết phía dưới làm mờ để không đè nội dung.
src = tpl_slides[2].part.related_part("rId2")
import io
im = Image.open(io.BytesIO(src.blob)).convert("RGB").resize((3200, 1800), Image.LANCZOS)
import numpy as np
t = np.linspace(0, 1, im.size[1])[:, None]
alpha = np.clip((t - 0.22) / 0.18, 0, 1) * 0.86  # trên 22% giữ nguyên (logo), dưới mờ dần tới 86% trắng
arr = np.asarray(im).astype(np.float32)
arr = arr * (1 - alpha[..., None]) + 255 * alpha[..., None]
im = Image.fromarray(arr.astype(np.uint8))
im.save("/w/bg_content.jpg", quality=88)

import unicodedata
BLANK = [l for l in prs.slide_layouts if unicodedata.normalize("NFC", l.name) == unicodedata.normalize("NFC", "Trống")
         or len(l.placeholders) == 0][0]

def set_bg(slide, image_part=None, path=None):
    if path:
        image_part, rId = slide.part.get_or_add_image_part(path)
    else:
        rId = slide.part.relate_to(image_part, RT.IMAGE)
    bg = etree.fromstring(
        f'<p:bg xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
        f'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        f'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="{rId}"/><a:srcRect/>'
        f'<a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>')
    cSld = slide._element.find(qn("p:cSld"))
    cSld.insert(0, bg)

def new_slide(kind):
    s = prs.slides.add_slide(BLANK)
    if kind == "red":
        set_bg(s, IMG_RED)
    elif kind == "gold":
        set_bg(s, IMG_GOLD)
    else:
        set_bg(s, path="/w/bg_content.jpg")
    return s

def _runs(p, spec, size, color, bold, font, italic=False):
    # spec: str or list of (text, {bold, color, font, italic})
    if isinstance(spec, str):
        spec = [(spec, {})]
    for text, o in spec:
        r = p.add_run()
        r.text = re.sub(r"(\d) (?=\d{3}\b)", "\\1\u00a0", text)  # số nhóm nghìn không bị tách dòng
        f = r.font
        f.size = Pt(o.get("size", size))
        f.bold = o.get("bold", bold)
        f.italic = o.get("italic", italic)
        f.name = o.get("font", font)
        f.color.rgb = o.get("color", color)

def tb(slide, x, y, w, h, paras, size=18, color=INK, bold=False, font=BODY, align=PP_ALIGN.LEFT,
       anchor=MSO_ANCHOR.TOP, italic=False, space_after=6, line=1.1, name=None):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        box.name = name
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = Inches(0.05)
    tf.margin_top = tf.margin_bottom = Inches(0.03)
    tf.vertical_anchor = anchor
    if isinstance(paras, (str, tuple)) or (isinstance(paras, list) and paras and isinstance(paras[0], tuple)):
        paras = [paras]
    for i, spec in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.space_after = Pt(space_after)
        p.line_spacing = line
        _runs(p, spec, size, color, bold, font, italic)
    return box

def bullets(slide, x, y, w, h, items, size=18, color=INK, numbered=False, space_after=8, name=None):
    box = tb(slide, x, y, w, h, items, size=size, color=color, space_after=space_after, name=name)
    for i, p in enumerate(box.text_frame.paragraphs):
        pPr = p._p.get_or_add_pPr()
        pPr.set("marL", str(Inches(0.32)))
        pPr.set("indent", str(-Inches(0.32)))
        for tag in ("a:buNone", "a:buChar", "a:buAutoNum"):
            for e in pPr.findall(qn(tag)):
                pPr.remove(e)
        buClr = etree.SubElement(pPr, qn("a:buClr"))
        etree.SubElement(buClr, qn("a:srgbClr")).set("val", "C00000")
        if numbered:
            etree.SubElement(pPr, qn("a:buFont")).set("typeface", BODY)
            etree.SubElement(pPr, qn("a:buAutoNum")).set("type", "arabicPeriod")
        else:
            etree.SubElement(pPr, qn("a:buFont")).set("typeface", "Arial")
            etree.SubElement(pPr, qn("a:buChar")).set("char", "•")
    return box

def rect(slide, x, y, w, h, fill=CARD, line=CARD_LINE, radius=True, name=None):
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE,
                                 Inches(x), Inches(y), Inches(w), Inches(h))
    if radius:
        shp.adjustments[0] = 0.06
    shp.fill.solid(); shp.fill.fore_color.rgb = fill
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line; shp.line.width = Pt(0.75)
    shp.shadow.inherit = False
    if name:
        shp.name = name
    shp.text_frame.text = ""
    return shp

def card(slide, x, y, w, h, title, body, size=16, tag=None, name="Thẻ"):
    rect(slide, x, y, w, h, name=name)
    yy = y + 0.2
    if tag:
        tb(slide, x + 0.22, yy, w - 0.44, 0.35, tag, size=13, color=RED, bold=True); yy += 0.38
    # Linh AvantGarde đậm khá rộng: ước lượng số dòng của tiêu đề để nội dung không đè lên
    import math
    cpl = max(1, int((w - 0.44) * 72 / (19 * 0.62)))
    th = 0.42 * math.ceil(len(title) / cpl) + 0.13
    tb(slide, x + 0.22, yy, w - 0.44, th, title, size=19, color=INK, bold=True, font=HEAD); yy += th
    if isinstance(body, list) and body and isinstance(body[0], str) and len(body) > 1:
        bullets(slide, x + 0.22, yy, w - 0.44, h - (yy - y) - 0.15, body, size=size)
    else:
        tb(slide, x + 0.22, yy, w - 0.44, h - (yy - y) - 0.15, body, size=size, color=SOFT, line=1.15)

def stat(slide, x, y, w, num, label, color=RED, num_size=30, dark=False):
    tb(slide, x, y, w, 0.55, num, size=num_size, color=(GOLD if dark else color), bold=True, font=HEAD)
    tb(slide, x, y + 0.56, w, 0.6, label, size=13, color=(WHITE if dark else SOFT), line=1.05)

def picture(slide, path, x, y, w, h, alt):
    iw, ih = Image.open(path).size
    s = min(w / iw, h / ih)
    pw, ph = iw * s, ih * s
    pic = slide.shapes.add_picture(path, Inches(x + (w - pw) / 2), Inches(y + (h - ph) / 2), Inches(pw), Inches(ph))
    pic._element.find(qn("p:nvPicPr")).find(qn("p:cNvPr")).set("descr", alt)
    return pic

def title(slide, text):
    tb(slide, 0.6, 1.4, 12.1, 0.7, text, size=28, color=RED, bold=True, font=HEAD, name="Tiêu đề")

def footer(slide, n):
    tb(slide, 0.6, 7.02, 6, 0.3, "XDP Firewall chống DDoS · Mạng thế hệ mới", size=11, color=SOFT)
    tb(slide, 11.9, 7.02, 0.8, 0.3, str(n), size=11, color=SOFT, align=PP_ALIGN.RIGHT)

def table(slide, x, y, w, rows, col_w, size=13, row_h=0.36):
    nr, nc = len(rows), len(rows[0])
    gt = slide.shapes.add_table(nr, nc, Inches(x), Inches(y), Inches(w), Inches(row_h * nr))
    t = gt.table
    tot = sum(col_w)
    for j, cw in enumerate(col_w):
        t.columns[j].width = Inches(w * cw / tot)
    for i, r in enumerate(rows):
        t.rows[i].height = Inches(row_h)
        for j, val in enumerate(r):
            c = t.cell(i, j)
            c.margin_left = c.margin_right = Inches(0.08)
            c.margin_top = c.margin_bottom = Inches(0.03)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            c.fill.solid()
            c.fill.fore_color.rgb = RED if i == 0 else (WHITE if i % 2 else CARD)
            tf = c.text_frame
            tf.paragraphs[0].text = ""
            _runs(tf.paragraphs[0], val, size, WHITE if i == 0 else INK, i == 0, BODY)
    # tắt style dải màu mặc định để màu ô tự đặt có hiệu lực rõ ràng
    tblPr = gt._element.graphic.graphicData.tbl.tblPr
    tblPr.set("bandRow", "0"); tblPr.set("firstRow", "1")
    return gt

def notes(slide, text):
    slide.notes_slide.notes_text_frame.text = text

n = 0
def nxt():
    global n; n += 1; return n

# ---------- 1. Bìa ----------
s = new_slide("red"); nxt()
def spaced(box, spc):  # giãn chữ (đơn vị 1/100 pt) cho dòng chữ in hoa nhỏ
    for p in box.text_frame.paragraphs:
        for r in p.runs:
            r.font._element.set("spc", str(spc))
    return box
CX = W / 914400 / 2  # tâm ngang của slide (inch)
spaced(tb(s, 1.0, 1.9, 11.33, 0.4, "MÔN MẠNG THẾ HỆ MỚI  ·  BÁO CÁO PROJECT GIỮA KỲ  ·  ĐỀ TÀI SỐ 2",
          size=15, color=GOLD, bold=True, align=PP_ALIGN.CENTER), 120)
tb(s, 0.5, 2.3, 12.33, 0.95, "XDP FIREWALL CHỐNG DDoS", size=52, color=GOLD, bold=True, font=HEAD,
   align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
rect(s, CX - 1.0, 3.35, 2.0, 0.04, fill=GOLD, line=None, radius=False, name="Gạch chân tiêu đề")
tb(s, 1.5, 3.52, 10.33, 0.85, ["Đếm gói và so sánh hiệu năng với iptables/nftables",
                               "trên data plane lập trình được eBPF/XDP"],
   size=21, color=WHITE, align=PP_ALIGN.CENTER, space_after=0, line=1.15)
# Khối thông tin: hai cột đối xứng qua đường kẻ dọc ở giữa
rect(s, CX - 0.015, 4.72, 0.03, 1.0, fill=GOLD, line=None, radius=False, name="Đường kẻ giữa")
spaced(tb(s, CX - 4.3, 4.65, 4.0, 0.3, "HỌC VIÊN THỰC HIỆN", size=12, color=GOLD, bold=True, align=PP_ALIGN.RIGHT), 100)
tb(s, CX - 4.3, 4.98, 4.0, 0.8, ["Nguyễn Đức Huy  ·  20261238M", "Vũ Quang Huy  ·  20261267M"],
   size=17, color=WHITE, align=PP_ALIGN.RIGHT, space_after=2)
spaced(tb(s, CX + 0.3, 4.65, 4.0, 0.3, "GIẢNG VIÊN HƯỚNG DẪN", size=12, color=GOLD, bold=True), 100)
tb(s, CX + 0.3, 4.98, 4.0, 0.8, ["TS. Trần Hoàng Hải", [("Hà Nội, 11/2026", {"italic": True, "color": GOLD})]],
   size=17, color=WHITE, space_after=2)
notes(s, "Chào thầy và các bạn. Chúng em là Nguyễn Đức Huy và Vũ Quang Huy, dưới sự hướng dẫn của thầy Trần Hoàng Hải. Chúng em trình bày đề tài số 2: data plane lập trình được với eBPF/XDP. Em xây dựng một firewall XDP chống flood DDoS, có đếm gói và dashboard, rồi đo so sánh với iptables và nftables. Bài gồm bốn phần: bối cảnh và lý thuyết, thiết kế hệ thống, kết quả thực nghiệm, cuối cùng là demo, hạn chế và kết luận. Thời lượng khoảng 15 phút.")

# ---------- 2. Linux nhận một gói tin ----------
s = new_slide("w"); i = nxt(); title(s, "Linux nhận một gói tin như thế nào?"); footer(s, i)
iw, ig = 1.85, 0.2
ix = lambda k: 0.6 + k * (iw + ig)
# nhóm bước: phần cứng / driver / ngăn xếp mạng
for (a, b, lbl) in [(0, 0, "Phần cứng"), (1, 3, "Driver (ngắt + softirq)"), (4, 5, "Ngăn xếp mạng của kernel")]:
    x0, x1 = ix(a), ix(b) + iw
    rect(s, x0, 2.48, x1 - x0, 0.04, fill=SOFT, line=None, radius=False, name="Nhóm " + lbl)
    tb(s, x0, 2.15, x1 - x0, 0.3, lbl, size=13, color=SOFT, bold=True, align=PP_ALIGN.CENTER)
intro_steps = [
    ("NIC nhận frame", "Card mạng ghi gói vào ring buffer trong RAM bằng DMA — CPU chưa tốn gì."),
    ("Ngắt (IRQ)", "Báo CPU có gói mới. Hàm ngắt chỉ lên lịch softirq NET_RX rồi thoát."),
    ("NAPI poll", "Driver lấy gói khỏi ring theo lô; tải cao thì tắt ngắt, poll liên tục."),
    ("Cấp phát sk_buff", "Tạo cấu trúc mô tả gói, hơn 200 byte siêu dữ liệu cho các tầng sau."),
    ("GRO, IP, netfilter", "Kiểm tra header, iptables/nftables, conntrack, định tuyến."),
    ("Đích", "Giao cho socket ứng dụng, hoặc chuyển tiếp ra interface khác (router)."),
]
for k, (t, b) in enumerate(intro_steps):
    x = ix(k)
    hot = (k == 4)  # bước có iptables
    rect(s, x, 2.7, iw, 2.55, fill=CARD, line=(RED if hot else CARD_LINE), name=f"Bước {k + 1}")
    oval = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x + 0.18), Inches(2.85), Inches(0.46), Inches(0.46))
    oval.fill.solid(); oval.fill.fore_color.rgb = RED; oval.line.fill.background(); oval.shadow.inherit = False
    oval.name = "Số bước"
    tf = oval.text_frame; tf.margin_left = tf.margin_right = 0; tf.paragraphs[0].alignment = PP_ALIGN.CENTER
    _runs(tf.paragraphs[0], str(k + 1), 15, WHITE, True, HEAD)
    tb(s, x + 0.15, 3.38, iw - 0.3, 0.6, t, size=15, color=(RED if hot else INK), bold=True, font=HEAD, line=1.0)
    tb(s, x + 0.15, 3.98, iw - 0.3, 1.2, b, size=13, color=SOFT, line=1.1)
    if k:
        tb(s, x - ig - 0.04, 3.7, ig + 0.08, 0.5, "›", size=22, color=RED, bold=True, align=PP_ALIGN.CENTER)
tb(s, ix(4), 5.3, iw, 0.3, "iptables ở đây", size=13, color=RED, bold=True, align=PP_ALIGN.CENTER)
rect(s, 0.6, 5.75, 12.1, 0.95, fill=RGBColor(0xC0, 0, 0), line=None, name="Câu hỏi dẫn")
tb(s, 0.85, 5.8, 11.6, 0.85, [[("Mọi gói, kể cả gói rác, đi qua bước 1–4 rồi iptables mới được hỏi ý kiến. ", {}),
    ("Nếu bị flood, có thể bỏ gói sớm hơn không?", {"bold": True, "color": GOLD})]],
   size=18, color=WHITE, anchor=MSO_ANCHOR.MIDDLE)
notes(s, "[MỞ ĐẦU — khoảng 1,5 phút]\nTrước khi vào bài toán, em đi qua cách Linux nhận một gói tin, vì toàn bộ đề tài xoay quanh câu hỏi: nên bỏ gói rác ở bước nào trên con đường này.\n\n[BƯỚC 1 — NIC]\nKhi frame tới, card mạng tự ghi gói vào một vùng nhớ vòng, gọi là ring buffer, trong RAM bằng DMA. Bước này phần cứng làm, CPU chưa tốn gì.\n\n[BƯỚC 2 — NGẮT]\nCard mạng phát ngắt báo CPU có gói mới. Hàm xử lý ngắt làm rất ít: nó chỉ lên lịch một softirq tên là NET_RX rồi thoát, để không giữ CPU lâu trong ngữ cảnh ngắt.\n\n[BƯỚC 3 — NAPI POLL]\nTrong softirq, driver gọi hàm poll để lấy gói ra khỏi ring theo lô, mỗi lần tối đa 64 gói. Khi tải cao, kernel tắt ngắt và poll liên tục, nên không phải mỗi gói một lần ngắt. Đến đây, gói vẫn chỉ là một vùng byte thô trong bộ nhớ.\n\n[BƯỚC 4 — CẤP PHÁT SK_BUFF]\nKernel cấp phát cấu trúc sk_buff để mô tả gói — hơn 200 byte siêu dữ liệu mà mọi tầng phía sau dùng. Cấp phát, khởi tạo và sau này giải phóng sk_buff là một phần chi phí đáng kể cho mỗi gói.\n\n[BƯỚC 5 — NGĂN XẾP MẠNG]\nGói đi qua GRO, kiểm tra header IP, rồi tới netfilter — nơi iptables và nftables làm việc — conntrack và tra bảng định tuyến.\n\n[BƯỚC 6 — ĐÍCH]\nCuối cùng gói được giao cho socket của ứng dụng, hoặc với router như fw-node của em thì được chuyển tiếp ra interface khác.\n\n[CHUYỂN Ý]\nĐiểm cần nhớ: firewall truyền thống, iptables, nằm ở bước 5. Nghĩa là mọi gói, kể cả gói rác, đã đi qua bốn bước trước đó rồi mới bị hỏi có được qua hay không. Vậy nếu đang bị flood, có cách nào bỏ gói sớm hơn không? Đó là câu hỏi của các slide tiếp theo.")

# ---------- 2. Vấn đề ----------
s = new_slide("w"); i = nxt(); title(s, "Flood DDoS đánh vào số gói mỗi giây"); footer(s, i)
cw = 3.85
for k, (t, b) in enumerate([
    ("Gói nhỏ, tốc độ lớn", "Gói 64 byte. Mỗi gói, dù bị loại, vẫn tốn một lượng CPU gần như cố định để nhận và ra quyết định."),
    ("Netfilter xử lý muộn", "iptables và nftables chạy sau khi kernel đã cấp phát sk_buff và đưa gói qua một phần ngăn xếp mạng."),
    ("Chain tuyến tính", "iptables so khớp rule lần lượt: chặn 10 000 địa chỉ là tới 10 000 phép so cho mỗi gói.")]):
    card(s, 0.6 + k * (cw + 0.275), 2.3, cw, 2.55, t, b, size=17)
rect(s, 0.6, 5.15, 12.1, 1.15, fill=RGBColor(0xC0, 0, 0), line=None, name="Câu hỏi")
tb(s, 0.85, 5.25, 11.6, 0.95, [[("Câu hỏi của đề tài: ", {"bold": True, "color": GOLD}),
    ("đưa logic lọc xuống sớm hơn, ngay trong driver bằng eBPF/XDP, có thực sự rẻ hơn không — và rẻ hơn vì đâu?", {})]],
   size=19, color=WHITE, anchor=MSO_ANCHOR.MIDDLE)
notes(s, "Giờ xét chuyện gì xảy ra khi bị tấn công. Flood dạng volumetric gửi rất nhiều gói nhỏ, 64 byte. Nút cổ chai thường là CPU xử lý từng gói chứ không phải băng thông, vì mỗi gói tốn một lượng CPU gần như cố định. Firewall truyền thống trên Linux là netfilter, chạy khi gói đã có sk_buff. Thêm nữa, iptables duyệt rule tuần tự, chặn càng nhiều địa chỉ thì càng chậm. Câu hỏi của đề tài: lọc sớm hơn bằng XDP có rẻ hơn không, và nếu rẻ hơn thì vì sao.")

# ---------- 3. Điểm nghẽn và các hướng giải quyết ----------
s = new_slide("w"); i = nxt(); title(s, "Gói bị bỏ vẫn phải trả đủ chi phí"); footer(s, i)
bw, gap = 1.8, 0.26
steps = ["NIC ghi gói vào RAM bằng DMA", "Ngắt → softirq, driver poll NAPI", "Cấp phát sk_buff",
         "GRO, kiểm tra header IP", "PREROUTING raw → conntrack", "Định tuyến → FORWARD filter"]
for k, t in enumerate(steps):
    x = 0.6 + k * (bw + gap)
    rect(s, x, 2.7, bw, 1.0, name=f"Bước {k + 1}")
    tb(s, x + 0.08, 2.7, bw - 0.16, 1.0, t, size=14, color=INK, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE, line=1.0)
    if k:
        tb(s, x - gap, 2.9, gap, 0.6, "›", size=24, color=RED, bold=True, align=PP_ALIGN.CENTER)
# vị trí hook XDP: giữa bước 2 và 3
xh = 0.6 + 2 * bw + 1.5 * gap
rect(s, xh - 0.03, 2.5, 0.06, 1.35, fill=RED, line=None, radius=False, name="Hook XDP")
tb(s, xh - 1.0, 2.18, 2.0, 0.3, "XDP: ngay sau poll", size=13, color=RED, bold=True, align=PP_ALIGN.CENTER)
# chi phí trả trước khi iptables raw ra quyết định: bước 1-5
rect(s, 0.6, 3.9, 5 * bw + 4 * gap, 0.06, fill=SOFT, line=None, radius=False, name="Chi phí")
tb(s, 0.6, 4.0, 12.1, 0.4, "Mọi gói flood đều đi qua các bước này trước khi iptables kịp ra quyết định DROP — chi phí gần như cố định cho mỗi gói.",
   size=15, color=SOFT, italic=True)
sw = 3.85
for k, (t, b) in enumerate([
    ("Sửa kernel, mô-đun", "Viết bộ lọc trong driver. Nhanh, nhưng một lỗi là treo cả máy; phải bảo trì theo từng phiên bản kernel."),
    ("Kernel bypass (DPDK)", "User space chiếm card mạng, poll trên nhân CPU riêng. Nhanh nhất, nhưng mất ngăn xếp mạng của kernel.")]):
    card(s, 0.6 + k * (sw + 0.275), 4.55, sw, 2.25, t, b, size=15)
x3 = 0.6 + 2 * (sw + 0.275)
rect(s, x3, 4.55, sw, 2.25, fill=RED, line=None, name="XDP được chọn")
tb(s, x3 + 0.22, 4.75, sw - 0.44, 0.45, "XDP + eBPF — đề tài chọn", size=19, color=GOLD, bold=True, font=HEAD)
tb(s, x3 + 0.22, 5.3, sw - 0.44, 1.45, "Hook trong driver, ngay sau poll, trước sk_buff. Verifier bảo đảm an toàn, JIT cho tốc độ mã máy. Đổi được khi đang chạy; gói hợp lệ XDP_PASS về ngăn xếp.",
   size=14, color=WHITE, line=1.15)
notes(s, "Vì sao netfilter tốn kém khi bị flood? Card mạng ghi gói vào RAM bằng DMA rồi phát ngắt; kernel chuyển việc sang softirq, driver poll lấy gói theo lô, rồi cấp phát sk_buff, qua GRO và kiểm tra header IP, lúc đó mới tới bảng raw của iptables. Nếu rule đặt ở bảng filter thì gói còn qua conntrack và định tuyến. Mỗi gói flood, dù cuối cùng bị bỏ, vẫn trả đủ chi phí này, và chi phí đó gần như cố định cho mỗi gói. Có ba hướng giải quyết. Một là sửa kernel hoặc viết mô-đun kernel: nhanh nhưng lỗi là treo máy. Hai là kernel bypass như DPDK: nhanh nhất nhưng mất ngăn xếp mạng của kernel. Ba là XDP: gắn chương trình eBPF ngay trong driver, đặt ngay sau bước poll — lúc driver vừa lấy gói khỏi ring buffer — và trước khi cấp phát sk_buff. Gói rác bị bỏ tại đây thì không tốn chi phí sk_buff, GRO, netfilter hay định tuyến; verifier bảo đảm chương trình không làm hỏng kernel, JIT dịch sang mã máy. Đề tài chọn hướng thứ ba.")

# ---------- 4. Đường đi của gói ----------
s = new_slide("w"); i = nxt(); title(s, "Ba vị trí loại bỏ gói được so sánh"); footer(s, i)
picture(s, f"{FIG}/f21_path.png", 0.6, 2.2, 12.1, 1.5, "Đường đi của gói trong kernel Linux và ba vị trí lọc")
for k, (tg, b) in enumerate([
    ("① Hook XDP", "Trong driver, trước khi cấp phát sk_buff. Cấu hình xdp-native, xdp-generic."),
    ("② PREROUTING, bảng raw", "Ngay khi vào netfilter, trước conntrack. Cấu hình ipt-*-raw, nft-set."),
    ("③ FORWARD, bảng filter", "Sau conntrack và quyết định định tuyến. Cấu hình ipt-*-filter.")]):
    x = 0.6 + k * (cw + 0.275)
    rect(s, x, 3.95, cw, 1.7)
    tb(s, x + 0.22, 4.1, cw - 0.44, 0.4, tg, size=18, color=RED, bold=True, font=HEAD)
    tb(s, x + 0.22, 4.55, cw - 0.44, 1.0, b, size=16, color=SOFT, line=1.15)
tb(s, 0.6, 5.95, 12.1, 0.5, "Nguyên lý: gói bị loại càng sớm thì càng ít công việc bị lãng phí cho nó.", size=18, color=INK, italic=True)
notes(s, "Trên cùng đường đi đó, em so sánh ba vị trí loại bỏ gói: một là hook XDP trong driver, trước sk_buff; hai là bảng raw của PREROUTING, trước conntrack; ba là bảng filter của FORWARD, sau định tuyến. Lý thuyết nói vị trí một rẻ nhất. Phần kết quả sẽ cho thấy điều này đúng tới đâu trên môi trường ảo.")

# ---------- 4. eBPF và XDP ----------
s = new_slide("w"); i = nxt(); title(s, "eBPF và XDP"); footer(s, i)
hw = 5.9
card(s, 0.6, 2.3, hw, 4.3, "eBPF — máy ảo an toàn trong kernel", [
    "Viết bằng C, clang biên dịch ra bytecode",
    "Verifier chứng minh an toàn trước khi chạy: không đọc vượt biên, vòng lặp có cận, stack 512 byte",
    "JIT dịch sang mã máy",
    "Map: trạng thái dùng chung với user space; pin trong bpffs để sống sau tiến trình nạp"], size=17)
card(s, 6.8, 2.3, hw, 4.3, "XDP — hook sớm nhất trong driver", [
    "Gọi cho mỗi gói, trước khi cấp phát sk_buff",
    "Trả về một action: XDP_DROP, XDP_PASS (và TX, REDIRECT, ABORTED)",
    "Chế độ native (driver), generic (sau skb), offload (SmartNIC)",
    "veth của Docker hỗ trợ chế độ native"], size=17)
notes(s, "eBPF là một máy ảo trong kernel. Chương trình viết bằng C, clang biên dịch ra bytecode. Trước khi chạy, verifier phân tích mọi đường thực thi để chứng minh chương trình an toàn: không đọc vượt biên, vòng lặp có cận. Sau đó JIT dịch sang mã máy. Trạng thái nằm trong map, dùng chung với user space, và có thể pin vào bpffs. XDP là hook eBPF trong driver, chạy trước khi cấp phát sk_buff, trả về DROP hoặc PASS. Có ba chế độ: native, generic và offload. Đề tài dùng native và generic.")

# ---------- 5. Mục tiêu ----------
s = new_slide("w"); i = nxt(); title(s, "Mục tiêu và phạm vi"); footer(s, i)
for k, (t, b) in enumerate([
    ("Firewall XDP", "Chặn IP/subnet nguồn và cặp (giao thức, port đích). Đếm gói theo kết quả và theo từng rule. Thêm/xóa rule khi đang chạy."),
    ("Quan sát và lab", "CLI xdpfw, dashboard Grafana. Lab 6 container dựng lại bằng một lệnh make up từ repo Git."),
    ("So sánh định lượng", "8 cấu hình × 3 phép đo: chi phí drop, mở rộng theo số rule, ảnh hưởng tới traffic hợp lệ.")]):
    card(s, 0.6 + k * (cw + 0.275), 2.3, cw, 2.9, t, b, size=17)
tb(s, 0.6, 5.6, 12.1, 0.8, [[("Ngoài phạm vi: ", {"bold": True, "color": RED}),
    ("rate limit, cân bằng tải L4, IPv6, lọc có trạng thái. Chỉ xử lý IPv4 chiều vào.", {})]], size=18)
notes(s, "Đề tài có ba mục tiêu. Một: firewall XDP chặn theo địa chỉ hoặc subnet nguồn và theo giao thức cộng port đích, có bộ đếm, đổi rule khi đang chạy. Hai: quan sát được qua CLI và Grafana, lab dựng lại bằng một lệnh. Ba: so sánh định lượng với tám cấu hình qua ba phép đo. Em giới hạn ở IPv4 chiều vào; rate limit, cân bằng tải, IPv6 và lọc có trạng thái nằm ngoài phạm vi.")

# ---------- 6. Kiến trúc ----------
s = new_slide("w"); i = nxt(); title(s, "Kiến trúc: hai nửa chỉ trao đổi qua BPF map"); footer(s, i)
picture(s, f"{FIG}/f31_blocks.png", 0.6, 2.15, 12.1, 4.7, "Sơ đồ khối hệ thống: CLI, control plane, BPF map, chương trình XDP, exporter, Prometheus, Grafana")
notes(s, "Toàn bộ firewall nằm trong container fw-node, chia hai nửa. Data plane là chương trình XDP trong kernel, chạy cho từng gói, chỉ tra bảng rồi trả DROP hoặc PASS. Control plane là CLI xdpfw viết bằng Go, nạp chương trình, ghi rule, đọc bộ đếm. Điểm quan trọng: hai nửa không gọi hàm của nhau, chỉ chia sẻ bốn BPF map. Vì vậy thêm rule có hiệu lực ngay với gói kế tiếp, không cần nạp lại. Bên trái là phần giám sát: Prometheus lấy metric mỗi giây, Grafana vẽ.")

# ---------- 7. Data plane ----------
s = new_slide("w"); i = nxt(); title(s, "Data plane: bpf/xdp_fw.c, khoảng 190 dòng C"); footer(s, i)
picture(s, f"{FIG}/f32_flow.png", 0.6, 2.15, 3.4, 4.75, "Lưu đồ hàm xdp_fw")
bullets(s, 4.4, 2.35, 8.3, 4.4, [
    [("Không hiểu thì cho qua: ", {"bold": True}), ("ARP, IPv6, gói hỏng → XDP_PASS, chỉ đếm parse_err", {})],
    [("Kiểm IP trước giao thức: ", {"bold": True}), ("IP bị chặn thì chặn cả ICMP và fragment", {})],
    [("LPM trie ", {"bold": True}), ("cho IP/CIDR nguồn, ", {}), ("hash ", {"bold": True}), ("cho (giao thức, port đích)", {})],
    [("Bộ đếm per-CPU: ", {"bold": True}), ("mỗi CPU một bản, không cần khóa", {})],
    [("Kiểm tra biên: ", {"bold": True}), ("mọi lần đọc gói so với data_end, điều kiện để qua verifier", {})]], size=19, space_after=14)
notes(s, "Đây là lưu đồ của chương trình XDP. Nguyên tắc đầu tiên: gói nào firewall không hiểu thì cho qua, như ARP, IPv6 hay gói hỏng, để không bao giờ làm hỏng traffic ngoài phạm vi. Rule IP được kiểm tra trước giao thức, nên IP bị chặn thì mọi gói của nó đều bị chặn. IP và subnet tra bằng LPM trie, port tra bằng bảng băm. Bộ đếm là map per-CPU, mỗi CPU một bản nên không cần khóa. Và mọi lần đọc dữ liệu gói đều phải so với data_end, nếu không verifier từ chối chương trình.")

# ---------- 8. Control plane ----------
s = new_slide("w"); i = nxt(); title(s, "Control plane và giám sát"); footer(s, i)
for k, (t, b) in enumerate([
    ("Sống sau khi CLI thoát", "xdpfw (Go, cilium/ebpf). Lệnh load ghim 4 map và bpf_link vào /sys/fs/bpf/xdpfw; các lệnh sau mở lại map từ đó."),
    ("Đổi rule tức thì", "block-ip, block-port ghi thẳng vào map. Gói kế tiếp đã thấy rule, không nạp lại chương trình (đo được 113 ms)."),
    ("Quan sát", "Exporter /metrics → Prometheus mỗi 1 s → Grafana dùng rate() để ra số gói mỗi giây theo action và theo rule.")]):
    card(s, 0.6 + k * (cw + 0.275), 2.3, cw, 2.85, t, b, size=16)
rect(s, 0.6, 5.45, 12.1, 1.0, fill=RGBColor(0x26, 0x26, 0x26), line=None, name="Lệnh mẫu")
tb(s, 0.85, 5.55, 11.6, 0.8, ["$ xdpfw block-ip 10.10.1.66/32", "added ip rule id=0 10.10.1.66/32"], size=16, color=RGBColor(0xF2, 0xF2, 0xF2), font="Courier New", space_after=2)
notes(s, "Mỗi lệnh xdpfw là một tiến trình ngắn, chạy xong là thoát. Để firewall vẫn chạy, lệnh load ghim các map và đối tượng bpf_link vào bpffs; các lệnh sau mở lại map từ đó, còn unload bỏ ghim thì kernel tự gỡ chương trình. Thêm rule chỉ là ghi một phần tử vào map, nên có hiệu lực với gói ngay sau đó; đo trên lab, sau khi gỡ rule attacker kết nối lại được trong 113 mili giây. Phần giám sát: exporter đọc map mỗi lần Prometheus hỏi, mỗi giây một lần, và Grafana dùng rate để vẽ số gói mỗi giây.")

# ---------- 9. Lab ----------
s = new_slide("w"); i = nxt(); title(s, "Lab docker-compose dựng bằng một lệnh"); footer(s, i)
picture(s, f"{FIG}/f35_topo.png", 0.6, 2.15, 12.1, 2.55, "Topology lab: client, attacker, fw-node, server, Prometheus, Grafana")
sw = 2.85
for k, (num, lbl) in enumerate([("6 · 3", "container · mạng Docker"), ("40–55 s", "make up từ bản clone mới (image có sẵn)"),
                                ("internal", "net_ext, net_int không ra ngoài: flood chỉ ở trong lab"), ("0–3 | 4–7", "CPU nhóm sinh tải | CPU fw-node")]):
    x = 0.6 + k * (sw + 0.233)
    rect(s, x, 5.0, sw, 1.55)
    stat(s, x + 0.2, 5.12, sw - 0.4, num, lbl, num_size=26)
notes(s, "Lab gồm sáu container trên ba mạng. Client và attacker ở mạng ngoài, server ở mạng trong, fw-node định tuyến giữa hai mạng nên mọi traffic phải đi qua nó; XDP gắn ở interface phía mạng ngoài. Prometheus và Grafana ở mạng quản trị riêng. Hai mạng ext và int được khai báo internal nên traffic tấn công không ra khỏi máy, đúng yêu cầu lab cô lập. Lệnh make up dựng toàn bộ trong khoảng 40 đến 55 giây và tự chờ tới khi web, Prometheus và Grafana đều sẵn sàng.")

# ---------- 10. Phương pháp ----------
s = new_slide("w"); i = nxt(); title(s, "Phương pháp: 8 cấu hình × 3 phép đo"); footer(s, i)
table(s, 0.6, 2.25, 6.3, [["Cấu hình", "Hook", "Tra cứu"],
    ["baseline", "—", "không lọc"], ["xdp-native", "XDP (driver)", "LPM trie"], ["xdp-generic", "XDP (generic)", "LPM trie"],
    ["ipt-legacy-raw", "PREROUTING", "tuyến tính"], ["ipt-legacy-filter", "FORWARD", "tuyến tính"],
    ["ipt-nft-raw", "PREROUTING", "tuyến tính"], ["ipt-nft-filter", "FORWARD", "tuyến tính"], ["nft-set", "PREROUTING", "set có chỉ mục"]],
    [2.4, 2.0, 1.9], size=14, row_h=0.43)
for k, (t, b) in enumerate([("Đo 1", "chi phí drop với 1 rule"), ("Đo 2", "10 → 10 000 rule, rule khớp đặt cuối"), ("Đo 3", "throughput, RTT của client khi bị flood")]):
    y = 2.25 + k * 0.78
    rect(s, 7.2, y, 5.5, 0.66)
    tb(s, 7.4, y + 0.1, 5.1, 0.5, [[(t + " — ", {"bold": True, "color": RED}), (b, {})]], size=17, anchor=MSO_ANCHOR.MIDDLE)
tb(s, 7.2, 4.65, 5.5, 2.0, ["Tải: trafgen, UDP 64 B, 1 luồng, tối đa hoặc 200 000 gói/s.",
    "Trên veth, phần nhận chạy trên CPU bên gửi → đo CPU toàn hệ thống (thang 0–800) và pps tối đa.",
    "3 lần × 25 s mỗi điểm, tổng 264 lần đo."], size=15, color=SOFT, line=1.1)
notes(s, "[Ý CHÍNH CỦA SLIDE — khoảng 1,5 phút]\nBên trái là 8 cấu hình được so sánh, bên phải là 3 phép đo. Mỗi cấu hình được đo bằng cả 3 phép đo. Để so sánh công bằng, mọi cấu hình nhận cùng một gói tấn công và cùng một danh sách rule; chỉ khác công cụ lọc, vị trí lọc và cách tìm rule.\n\n[8 CẤU HÌNH — đọc theo 2 cột của bảng]\nCột \"Hook\" là vị trí trên đường đi của gói nơi gói bị bỏ. Cột \"Tra cứu\" là cách tìm rule khớp.\n\n1. baseline: không lọc gì. fw-node chuyển tiếp toàn bộ gói flood tới server. Đây là mốc để biết hệ thống tốn bao nhiêu khi không có firewall.\n\n2. xdp-native: firewall của đề tài, gắn ở chế độ native, tức hook trong driver veth, ngay sau bước poll, trước khi cấp phát sk_buff. Rule là các phần tử /32 trong map LPM trie, tìm theo cây.\n\n3. xdp-generic: cùng chương trình, cùng map, nhưng gắn ở chế độ generic. Hook nằm sau khi đã cấp phát sk_buff. Dùng để so sánh với native: trên card thật, native phải rẻ hơn generic.\n\n4. ipt-legacy-raw: iptables, backend legacy (x_tables truyền thống), rule đặt ở bảng raw của chain PREROUTING. Đây là điểm sớm nhất của netfilter, trước conntrack. Rule dạng \"-s IP/32 -j DROP\", so khớp lần lượt từ trên xuống.\n\n5. ipt-legacy-filter: cùng backend legacy nhưng rule đặt ở bảng filter của chain FORWARD — nơi người ta thường đặt rule firewall. Gói bị bỏ muộn hơn: sau conntrack và sau quyết định định tuyến. Vẫn so khớp tuần tự.\n\n6. ipt-nft-raw: cùng cú pháp iptables nhưng backend nft — lệnh iptables được dịch thành chương trình của nf_tables. Vị trí raw PREROUTING, vẫn tuần tự.\n\n7. ipt-nft-filter: backend nft, vị trí filter FORWARD, tuần tự.\n   Bốn cấu hình iptables tạo thành lưới 2 × 2: hai backend (legacy, nft) × hai vị trí (raw, filter). So raw với filter cho thấy tác động của vị trí lọc; so legacy với nft cho thấy tác động của backend.\n\n8. nft-set: nftables, chỉ một rule \"ip saddr @blk drop\" đặt ở prerouting với ưu tiên raw — cùng vị trí với iptables raw. Nhưng các địa chỉ nằm trong một set có chỉ mục, nên tìm không phải duyệt tuần tự.\n   Lý do có cấu hình này: khi nói \"XDP nhanh hơn iptables\" thực ra đang gộp hai yếu tố — vị trí hook (bỏ gói sớm hay muộn) và cấu trúc tra cứu (tuần tự hay có chỉ mục). nft-set có vị trí giống iptables raw nhưng cách tra cứu giống XDP, nên giúp tách riêng hai yếu tố đó.\n\n[3 PHÉP ĐO]\nTải chung: attacker dùng trafgen gửi gói UDP 64 byte — gói nhỏ nhất của Ethernet — từ 10.10.1.66 tới server, cổng 9999, một luồng. Mỗi điểm đo: khởi động 5 giây, đo 25 giây, lặp 3 lần, báo trung bình và độ lệch chuẩn. Tổng cộng 264 lần đo, khoảng 2 giờ 25 phút.\n\nPhép đo 1 — chi phí loại bỏ gói với 1 rule. Câu hỏi: chỉ chặn một địa chỉ attacker, cấu hình nào loại flood rẻ nhất? Đo hai chỉ số.\n - Số gói tối đa mỗi giây khi attacker gửi hết sức. Trên veth, một CPU vừa gửi vừa xử lý phần nhận và lọc, nên lọc càng rẻ thì gửi được càng nhiều gói. Cao là tốt.\n - CPU toàn hệ thống khi giữ tải cố định 200 nghìn gói/s. Lấy %sys + %irq + %soft của cả 8 CPU, thang 0–800, 100 tương đương một nhân bận hoàn toàn. Thấp là tốt.\n\nPhép đo 2 — mở rộng theo số rule. Câu hỏi: khi phải chặn cả một botnet, chi phí tăng thế nào? Số rule tăng 10, 100, 1 000, 10 000. Danh sách gồm N − 1 địa chỉ ngẫu nhiên không khớp, sinh với seed cố định để mọi cấu hình nhận cùng danh sách, và địa chỉ attacker đặt ở dòng cuối — trường hợp xấu nhất với iptables vì mỗi gói phải so qua mọi rule trước đó. Đo cùng hai chỉ số như phép đo 1, cộng thêm thời gian chạy của riêng chương trình XDP mỗi gói, lấy từ bpf_stats. Baseline không có rule nên không tham gia phép đo này.\n\nPhép đo 3 — ảnh hưởng tới traffic hợp lệ. Câu hỏi: khi bị flood, người dùng thật có bị ảnh hưởng không, và bản thân firewall có làm chậm họ không? Mỗi cấu hình đo hai lần: không có flood và có flood 200 nghìn gói/s. Trong lúc đó client chạy ping 5 gói mỗi giây để lấy độ trễ p99, rồi chạy iperf3 để lấy throughput TCP.\n\n[VÌ SAO ĐO CPU TOÀN HỆ THỐNG — câu hay bị hỏi]\nTrên veth, khi attacker gửi một gói, phần xử lý nhận ở fw-node — gồm cả XDP và netfilter — chạy ngay trên CPU của attacker, không phải trên CPU 4 đến 7 đã ghim cho fw-node. Nếu chỉ đo CPU của fw-node thì sẽ thấy gần như bằng 0 và bỏ sót chi phí lọc. Vì vậy đề tài đo CPU của cả máy và đo thêm số gói tối đa.")

def result_slide(ttl, img, alt, stats_, note, foot):
    s = new_slide("w"); i = nxt(); title(s, ttl); footer(s, i)
    picture(s, img, 0.6, 2.2, 8.7, 4.5, alt)
    for k, (num, lbl, col) in enumerate(stats_):
        y = 2.25 + k * 1.12
        stat(s, 9.65, y, 3.1, num, lbl, color=col)
    tb(s, 0.6, 6.68, 8.7, 0.3, foot, size=11, color=SOFT, italic=True)
    notes(s, note)

# ---------- 11. Đo 1 ----------
result_slide("Đo 1 — Với 1 rule, XDP không rẻ hơn iptables raw", f"{RES}/drop_cost.png", "Biểu đồ Đo 1",
    [("27,8", "ipt-legacy-raw", INK), ("31,5", "xdp-native", RED), ("44,3", "ipt-legacy-filter", INK), ("81,1", "baseline (không lọc)", INK)],
    "[CÁCH ĐỌC BIỂU ĐỒ]\nHai biểu đồ, cùng 8 cấu hình trên trục ngang; cột xám là baseline, không lọc gì. Thanh lỗi trên mỗi cột là ±1 độ lệch chuẩn của 3 lần đo.\n- Biểu đồ trái: số gói tối đa mỗi giây fw-node loại được khi attacker gửi hết sức bằng một luồng. Cột càng CAO thì việc lọc càng rẻ.\n- Biểu đồ phải: CPU toàn hệ thống khi flood cố định 200 nghìn gói/s, thang 0–800 vì cộng 8 CPU. Cột càng THẤP càng tốt. Bốn con số bên phải slide lấy từ biểu đồ này.\n\n[LỜI TRÌNH BÀY]\nThứ nhất, mọi cấu hình lọc đều giảm mạnh CPU so với baseline 81: baseline phải chuyển tiếp toàn bộ gói rác tới server, còn khi có lọc thì gói bị bỏ sớm.\nThứ hai, so các vị trí lọc: bảng raw rẻ nhất, 27,8; XDP native 31,5; bảng filter đắt hơn, 44 với iptables-legacy và 53 với backend nft, vì gói phải qua conntrack và định tuyến rồi mới tới bảng filter — đúng thứ tự trên hình đường đi của gói. Biểu đồ trái cho cùng kết luận: ipt-legacy-raw đạt khoảng 788 nghìn gói/s, XDP native 685 nghìn.\nThứ ba, điều bất ngờ: XDP không thắng iptables raw. Lý do nằm ở môi trường: trên veth, gói tới fw-node đã là sk_buff do phía attacker tạo ra, nên lợi thế bỏ gói trước khi cấp phát skb không còn; driver veth còn phải dựng xdp_buff từ skb. Bằng chứng: XDP native 31,5 và generic 31,7 gần như bằng nhau, trong khi trên card mạng thật native phải rẻ hơn generic rõ rệt. Tiêu chí SC-007, XDP rẻ hơn iptables bảng filter, vẫn đạt.\n\n[NẾU BỊ HỎI]\n- Vì sao đo CPU toàn hệ thống? Trên veth, phần xử lý nhận chạy trên CPU của bên gửi, nên đo riêng CPU của fw-node sẽ bỏ sót phần lớn chi phí lọc.\n- Vì sao ipt-nft-raw có thanh lỗi lớn? trafgen không giữ chính xác tốc độ khi chi phí phía nhận thay đổi, làm tăng độ lệch ở vài điểm; vì vậy mỗi điểm đo 3 lần và báo cả độ lệch.\n- Số tuyệt đối có dùng được cho máy thật không? Không, chỉ có giá trị so sánh tương đối giữa các cấu hình trên cùng môi trường.",
    "Số bên phải: CPU toàn hệ thống /800 ở 200 000 gói/s, trung bình 3 lần đo")

# ---------- 12. Đo 2 ----------
result_slide("Đo 2 — 10 000 rule: iptables sụp, XDP vẫn phẳng", f"{RES}/rule_scaling.png", "Biểu đồ Đo 2",
    [("÷25–30", "pps tối đa của iptables, còn 16–19 nghìn gói/s", INK), ("+16%", "CPU của xdp-native (41,8 → 48,6)", RED),
     ("+2%", "CPU của nft-set", INK), ("69 → 149", "ns/gói của chương trình XDP", RED)],
    "[CÁCH ĐỌC BIỂU ĐỒ]\nBa biểu đồ, trục ngang là số rule 10, 100, 1 000, 10 000 theo thang log. Rule khớp attacker luôn đặt CUỐI danh sách — trường hợp xấu nhất với iptables. Mỗi màu là một cấu hình, cùng màu với Đo 1.\n- Trái: pps tối đa, cao là tốt.\n- Giữa: CPU ở tải cố định 200 nghìn gói/s, thấp là tốt.\n- Phải: thời gian chạy của riêng chương trình XDP cho mỗi gói, đo bằng bpf_stats của kernel, nên chỉ có hai đường XDP.\n\n[LỜI TRÌNH BÀY]\nBiểu đồ trái: bốn đường iptables đi xuống rất dốc, từ 400–600 nghìn gói/s ở 10 rule còn khoảng 16–19 nghìn ở 10 nghìn rule, giảm 25 đến 30 lần. Lý do: chain iptables so khớp tuần tự, mỗi gói phải đi qua toàn bộ rule trước khi gặp rule khớp ở cuối, chi phí tăng tuyến tính theo số rule. Ba đường phía trên gần như nằm ngang: XDP native, XDP generic và nft-set.\nBiểu đồ giữa cho thấy cùng hiện tượng: từ 1 000 rule, các đường iptables chạm khoảng 100 trên 800 và nằm đó. 100 tương ứng khoảng một nhân CPU bận hoàn toàn: luồng flood được xử lý trên một nhân, nhân đó bão hòa nên iptables không theo kịp 200 nghìn gói/s nữa, chỉ xử lý được 113 đến 162 nghìn. XDP native chỉ tăng từ 41,8 lên 48,6, tức 16 phần trăm, trong ngưỡng 20 phần trăm của tiêu chí SC-008; nft-set gần như phẳng, chỉ tăng 2 phần trăm.\nBiểu đồ phải giải thích 16 phần trăm đó: thời gian chương trình XDP tăng từ 69 lên 149 nano giây mỗi gói. LPM trie không phải O(1): cây sâu hơn khi có nhiều prefix nên mỗi lần tra thêm vài bước, nhưng tăng rất chậm so với tuyến tính.\nCâu chốt: khác biệt lớn nhất giữa XDP và iptables nằm ở cấu trúc tra cứu, không phải vị trí hook — nft-set chạy ở hook netfilter vẫn mở rộng tốt nhờ set có chỉ mục. Đó là nội dung slide tiếp theo.\n\n[NẾU BỊ HỎI]\n- Vì sao đặt rule khớp ở cuối? Để đo trường hợp xấu nhất của duyệt tuần tự; nếu rule khớp nằm đầu chain, iptables không chậm đi.\n- Vì sao XDP ở đây chỉ khoảng 500–540 nghìn gói/s, thấp hơn 685 nghìn ở Đo 1? Đó là hai phép đo khác nhau và số tuyệt đối trên WSL dao động giữa các lượt; nên so sánh các đường trong cùng một biểu đồ.\n- Có cách nào làm iptables nhanh lên không? Có: ipset hoặc nftables set — chính là cấu hình nft-set trong biểu đồ.",
    "Rule khớp attacker đặt cuối danh sách · trung bình 3 lần đo")

# ---------- 13. Điều rút ra ----------
s = new_slide("gold"); nxt()
tb(s, 1.0, 1.75, 11.33, 0.4, "ĐIỀU RÚT RA", size=18, color=RED, bold=True, align=PP_ALIGN.CENTER)
tb(s, 1.0, 2.2, 11.33, 1.0, "Cấu trúc tra cứu, không phải vị trí hook", size=40, color=RED, bold=True, font=HEAD, align=PP_ALIGN.CENTER)
tb(s, 1.6, 3.35, 10.13, 1.6, "Trên veth, gói tới đã là sk_buff nên lợi thế “loại trước khi cấp phát skb” của XDP không xuất hiện. Lợi thế còn lại là dùng được LPM trie thay cho chain tuyến tính — và nftables set cũng làm được.",
   size=22, color=INK, align=PP_ALIGN.CENTER, line=1.2)
notes(s, "Gộp hai kết quả lại: trên môi trường veth, vị trí hook chỉ tạo khác biệt nhỏ; cái quyết định khả năng mở rộng là cấu trúc dữ liệu tra cứu. nft-set chạy ở hook netfilter giống iptables mà vẫn mở rộng tốt như XDP. Vì vậy câu XDP nhanh hơn iptables cần hiểu đúng: lợi thế đến từ hai nguồn, và môi trường của em chỉ thể hiện được một nguồn. Trên card mạng vật lý có driver hỗ trợ XDP, lợi thế còn lại được kỳ vọng sẽ xuất hiện.")

# ---------- 14. Đo 3 ----------
result_slide("Đo 3 — XDP trên veth làm giảm throughput TCP", f"{RES}/legit_impact.png", "Biểu đồ Đo 3",
    [("31,9 → 3,9", "Gbit/s TCP khi gắn xdp-native, kể cả không flood", RED), ("13,3", "Gbit/s với xdp-generic", INK),
     ("< 0,4 ms", "RTT p99 ở mọi cấu hình khi có flood", INK), ("4–6%", "throughput giảm do flood ở các cấu hình netfilter", INK)],
    "[CÁCH ĐỌC BIỂU ĐỒ]\nMỗi cấu hình có hai cột: cột NHẠT là không có flood, cột ĐẬM là khi attacker flood 200 nghìn gói/s.\n- Trái: throughput TCP của client đo bằng iperf3, cao là tốt.\n- Phải: độ trễ ping ở phân vị 99 (99 phần trăm gói có RTT thấp hơn mức này), thấp là tốt.\nThanh lỗi ±1 độ lệch chuẩn của 3 lần đo.\n\n[LỜI TRÌNH BÀY]\nCâu hỏi của phép đo này: khi bị flood, người dùng hợp lệ có bị ảnh hưởng không? Ở mức 200 nghìn gói/s thì gần như không: RTT p99 của mọi cấu hình đều dưới 0,4 mili giây, và với các cấu hình netfilter, throughput chỉ giảm 4 đến 6 phần trăm khi có flood. Tải này mới chiếm khoảng một nhân trong tám nhân CPU nên chưa gây nghẽn. Cột baseline không flood ở biểu đồ phải có thanh lỗi lớn vì 3 lần đo dao động mạnh, không phải xu hướng.\nKết quả đáng chú ý nhất là cột cam: chỉ cần gắn XDP native, throughput TCP giảm từ khoảng 32 xuống 3,9 gigabit/s, kể cả khi không có flood; XDP generic còn 13,3. Nguyên nhân: chương trình XDP chỉ làm việc với gói nằm trong một bộ đệm, nên khi gắn XDP native trên veth, kernel tắt GSO/TSO — tức tắt việc gửi cả khối TCP lớn như một gói. TCP phải đi bằng các gói cỡ MTU 1500 byte, số gói kernel phải xử lý tăng hàng chục lần. Đây là chi phí thực tế mà người triển khai XDP trong môi trường container cần biết.\n\n[NẾU BỊ HỎI]\n- Vậy XDP có hại cho người dùng không? Trên veth thì có, về throughput TCP; về độ trễ thì không. Hướng khắc phục cần kiểm chứng thêm là XDP multi-buffer trên driver hỗ trợ.\n- Sao không thấy flood làm hỏng dịch vụ? Tải 200 nghìn gói/s còn nhỏ so với máy 8 CPU; muốn thấy rõ cần tải lớn hơn nhiều hoặc máy yếu hơn — đây là một hạn chế của thí nghiệm.",
    "iperf3 và ping từ client · trung bình 3 lần đo")

# ---------- 15. Demo ----------
s = new_slide("w"); i = nxt(); title(s, "Demo — khoảng 10 phút"); footer(s, i)
steps = [("Traffic hợp lệ", "Topology; client tải web và ping server qua fw-node"),
         ("Flood", "Attacker 200 000 gói/s: CPU khoảng 85–100/800"),
         ("Nạp XDP, chặn attacker", "Drop ≈ 200 000 gói/s, CPU giảm còn khoảng 30–50/800, web vẫn chạy, Grafana hiện drop_ip"),
         ("Đổi rule khi đang flood", "Thêm/xóa rule port: không gián đoạn"),
         ("So sánh với iptables", "1 rule: CPU ngang XDP. 10 000 rule: iptables chỉ còn 10–20 nghìn gói/s, XDP giữ khoảng 200 000")]
for k, (h_, b) in enumerate(steps):
    y = 2.25 + k * 0.82
    oval = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(0.6), Inches(y + 0.08), Inches(0.55), Inches(0.55))
    oval.fill.solid(); oval.fill.fore_color.rgb = RED; oval.line.fill.background(); oval.shadow.inherit = False
    oval.name = "Bước"
    tf = oval.text_frame; tf.margin_left = tf.margin_right = 0; tf.paragraphs[0].alignment = PP_ALIGN.CENTER
    _runs(tf.paragraphs[0], str(k + 1), 18, WHITE, True, HEAD)
    tb(s, 1.4, y, 11.3, 0.72, [[(h_ + ": ", {"bold": True}), (b, {"color": SOFT})]], size=19, anchor=MSO_ANCHOR.MIDDLE)
tb(s, 0.6, 6.45, 12.1, 0.4, [[("Video: ", {"bold": True, "color": RED}), ("[link video demo] · Kịch bản: docs/demo-script.md · Lệnh: lab/demo.sh", {})]], size=16, color=SOFT)
notes(s, "[MỞ ĐẦU]\nSlide này tóm tắt 5 bước demo. Video, hoặc chạy trực tiếp bằng lab/demo_auto.sh, đi đúng thứ tự này. Demo minh họa lại kết quả Đo 1 và Đo 2 trên hệ thống thật.\nCách đọc màn hình: lệnh lab/demo.sh watch in mỗi giây ba cột — \"tới fw\" là số gói/s tới fw-node, \"drop\" là số gói/s bị bỏ, \"CPU /800\" là CPU toàn hệ thống, cùng cách đo với benchmark. Grafana bên cạnh vẽ cùng số liệu từ bộ đếm của chương trình XDP.\n\n[BƯỚC 1 — TRAFFIC HỢP LỆ]\nGiới thiệu topology: client và attacker ở mạng ngoài, server ở mạng trong, fw-node định tuyến ở giữa, XDP gắn ở interface phía ngoài. Client tải được trang web, ping mất 0 phần trăm, RTT khoảng 0,1 ms. Đây là trạng thái bình thường.\n\n[BƯỚC 2 — FLOOD]\nAttacker bắn UDP 64 byte, 200 nghìn gói/s. Chỉ vào cột \"drop\" bằng 0: chưa có bộ lọc, fw-node phải chuyển tiếp hết gói rác tới server; CPU khoảng 80–100 trên 800 — chính là cột baseline 81 của Đo 1. Nói trung thực: ở mức tải này client vẫn dùng được; cái mất là CPU bị tiêu cho gói rác.\n\n[BƯỚC 3 — NẠP XDP VÀ CHẶN ATTACKER]\nChạy xdpfw load ở chế độ native, xdpfw status cho thấy chương trình đã gắn, rồi block-ip địa chỉ attacker. Chỉ vào: cột \"drop\" bằng cột \"tới fw\", CPU giảm còn khoảng 30–50, khớp cột xdp-native 31,5 ở Đo 1. Trên Grafana: ô trạng thái chuyển sang LOADED native, đường drop_ip vọt lên khoảng 200 nghìn, bảng top rule hiện 10.10.1.66. Client vẫn tải được web: rule chỉ chặn đúng nguồn tấn công.\n\n[BƯỚC 4 — ĐỔI RULE KHI ĐANG FLOOD]\nThêm rule chặn tcp/8080; xdpfw list thấy hai rule, cột PACKETS của rule IP đang tăng; xdpfw stats thấy pass, drop_ip, drop_port. Rồi xóa rule port. Ý cần nói: mỗi rule là một phần tử trong BPF map, CLI ghi thẳng vào map nên có hiệu lực ngay, không nạp lại chương trình; flood vẫn bị chặn liên tục, Grafana không có khoảng trống.\n\n[BƯỚC 5 — SO SÁNH VỚI IPTABLES]\nGỡ XDP, đặt 1 rule DROP ở bảng filter FORWARD: CPU khoảng 35–60, cùng cỡ với XDP — khớp Đo 1: với một rule, XDP không vượt trội trên veth. Sau đó nạp 10 nghìn rule, rule khớp attacker ở cuối: số gói xử lý được tụt còn 10–20 nghìn gói/s và CPU nằm ở khoảng 100, tức một nhân bão hòa — khớp Đo 2. Cuối cùng XDP với cùng 10 nghìn rule: trở lại khoảng 200 nghìn gói/s nhờ LPM trie.\n\n[NẾU BỊ HỎI]\n- Số trong demo dao động vì mỗi cấu hình chỉ chạy vài giây, một lần, và trafgen cần 1–2 giây để ổn định sau khi đổi bộ lọc. Số liệu để kết luận là của benchmark; demo để minh họa.\n- Con số 16–19 nghìn ở Đo 2 là pps tối đa khi flood không giới hạn tốc độ; demo đặt flood 200 nghìn gói/s nên đo được 10–20 nghìn.\n- Toàn bộ demo chạy trong [__] phút (tiêu chí SC-009: dưới 10 phút).")

# ---------- 16. Tiêu chí ----------
s = new_slide("w"); i = nxt(); title(s, "Kiểm thử và tiêu chí thành công"); footer(s, i)
for k, (num, lbl) in enumerate([("26/26", "test chức năng trên lab đạt"), ("9", "hàm test chạy chương trình XDP thật bằng BPF_PROG_TEST_RUN"),
                                ("1 000/1 000", "gói attacker được đếm đúng; gỡ rule có hiệu lực sau 113 ms")]):
    y = 2.25 + k * 1.45
    rect(s, 0.6, y, 4.3, 1.3)
    stat(s, 0.8, y + 0.1, 3.9, num, lbl)
table(s, 5.2, 2.25, 7.5, [["Tiêu chí", "Kết quả", "Đạt"],
    ["SC-001–003", "Chặn đúng, không chặn nhầm, đếm sai lệch 0", "Đạt"], ["SC-004", "Dashboard cập nhật mỗi 1 s", "Đạt"],
    ["SC-005", "Dựng lab 40–55 s", "Đạt"], ["SC-006", "Đủ 88/88 tổ hợp, nhưng mất 2 giờ 25 phút", "Chưa đạt"],
    ["SC-007", "CPU 31,5 so với 44,3 (iptables filter)", "Đạt"], ["SC-008", "CPU XDP +16% (ngưỡng 20%)", "Đạt"],
    ["SC-009", "Demo [__] phút", "[__]"]], [1.5, 4.6, 1.4], size=14, row_h=0.5)
notes(s, "Hệ thống được kiểm thử ba tầng: unit test cho phần kiểm tra đầu vào, chín hàm test chạy chương trình XDP thật bằng BPF_PROG_TEST_RUN với các gói dựng sẵn như IPv6, ARP, gói cụt, IP options, fragment, và 26 kiểm tra chức năng trên lab, đều đạt. Đối chiếu tiêu chí trong đặc tả: đạt hầu hết; riêng SC-006 chưa đạt vì benchmark đầy đủ mất 2 giờ 25 phút, vượt mục tiêu 2 giờ, dù đã đủ toàn bộ tổ hợp. Em báo cáo trung thực điểm này.")

# ---------- 17. Hạn chế ----------
s = new_slide("w"); i = nxt(); title(s, "Hạn chế và hướng phát triển"); footer(s, i)
card(s, 0.6, 2.3, hw, 4.35, "Hạn chế", [
    "veth trên WSL2: gói đã là sk_buff, số liệu chỉ so sánh tương đối",
    "XDP native trên veth tắt GSO/TSO",
    "XDP chỉ chiều vào, không có conntrack sẵn, verifier giới hạn độ phức tạp",
    "Chưa có IPv6, rate limit; rule mất khi unload",
    "Benchmark 2 giờ 25 phút, vượt mục tiêu 2 giờ"], size=16)
card(s, 6.8, 2.3, hw, 4.35, "Hướng phát triển", [
    "Đo lại trên NIC hoặc VM hỗ trợ XDP native (hv_netvsc)",
    "Rate limit theo IP: token bucket trên map LRU_HASH",
    "IPv6 và lọc chiều ra bằng TC-BPF",
    "AF_XDP, cân bằng tải L4",
    "Gửi metric về Grafana, Wazuh của nhóm khác"], size=16)
notes(s, "Hạn chế lớn nhất là môi trường: veth trên WSL2 làm lợi thế chính của XDP không xuất hiện, nên số liệu chỉ có giá trị so sánh tương đối. XDP native trên veth còn tắt GSO và TSO. Bản thân XDP chỉ xử lý chiều vào, không có conntrack sẵn, và verifier giới hạn độ phức tạp. Hệ thống của em chưa có IPv6 và rate limit. Hướng tiếp theo quan trọng nhất là đo lại trên card mạng hoặc máy ảo có driver hỗ trợ XDP native, sau đó bổ sung rate limit theo IP bằng token bucket.")

# ---------- 18. Kết luận ----------
s = new_slide("w"); i = nxt(); title(s, "Kết luận"); footer(s, i)
for k, (h_, b) in enumerate([
    ("Firewall XDP hoàn chỉnh", "Chặn IP/subnet và port, đếm theo rule, đổi rule khi chạy, Grafana, lab một lệnh, kiểm thử 3 tầng."),
    ("Mở rộng nhờ cấu trúc tra cứu", "10 000 rule: XDP và nft-set gần như phẳng, iptables giảm 25–30 lần."),
    ("Môi trường quyết định kết quả", "Trên veth, lợi thế vị trí hook của XDP không xuất hiện; cần hiểu đường đi của gói để đo đúng.")]):
    card(s, 0.6 + k * (cw + 0.275), 2.3, cw, 3.0, h_, b, size=17, tag=f"0{k + 1}")
tb(s, 0.6, 5.7, 12.1, 0.5, "Bước tiếp theo quan trọng nhất: lặp lại phép đo trên card mạng có hỗ trợ XDP native.", size=18, color=INK, italic=True)
notes(s, "Tóm lại, em đã xây dựng một firewall XDP hoàn chỉnh, có quan sát, lab tái lập và kiểm thử. Kết quả đo cho thấy khi số rule lớn, XDP với LPM trie mở rộng tốt trong khi iptables giảm 25 đến 30 lần, nhưng nftables set cũng làm được, nên lợi thế đến từ cấu trúc tra cứu. Và bài học về phương pháp: trên môi trường ảo, lợi thế vị trí hook của XDP không xuất hiện, nên phải hiểu đường đi của gói trong kernel thì mới chọn đúng chỉ số đo và diễn giải trung thực.")

# ---------- 19. Cảm ơn ----------
s = new_slide("red"); nxt()
tb(s, 0.5, 2.0, 12.33, 1.0, "CẢM ƠN THẦY VÀ CÁC BẠN", size=48, color=GOLD, bold=True, font=HEAD, align=PP_ALIGN.CENTER)
tb(s, 0.5, 3.1, 12.33, 0.7, "Hỏi đáp", size=32, color=WHITE, bold=True, font=HEAD, align=PP_ALIGN.CENTER)
tb(s, 0.5, 4.0, 12.33, 0.45, "github.com/DucHuy03/Project-eBPF-XDP-The-next-generation-Network", size=20, color=WHITE, italic=True, align=PP_ALIGN.CENTER)
notes(s, "Em xin cảm ơn, mời thầy và các bạn đặt câu hỏi.")

# ---------- bỏ 3 slide mẫu của template ----------
sldIdLst = prs.slides._sldIdLst
for sld in list(sldIdLst)[:3]:
    prs.part.drop_rel(sld.get(qn("r:id")))
    sldIdLst.remove(sld)

prs.save(OUT)
print("saved", OUT, len(prs.slides), "slides")
