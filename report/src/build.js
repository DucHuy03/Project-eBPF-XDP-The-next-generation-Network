// Dựng file Word dàn ý báo cáo. Chạy trong container node: node build.js <repo_dir> <out.docx>
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, ShadingType, BorderStyle, LevelFormat, PageBreak, TableOfContents, Footer, PageNumber,
  ImageRun, LineRuleType,
} = require("docx");

const REPO = process.argv[2] || "/repo";
const OUT = process.argv[3] || "out.docx";
const RES = path.join(REPO, "results/20261124-200114");

const FONT = "Times New Roman";
const SZ = 26; // 13 pt
const GUIDE_FILL = "EAF1F8";
const GUIDE_INK = "1F3A5F";
const WRITE_INK = "C55A11";
const CONTENT_W = 11906 - 1701 - 1134; // A4 trừ lề trái 3 cm, phải 2 cm = 9071 DXA

// ---------- helpers ----------
const t = (text, o = {}) => new TextRun({ text, font: FONT, size: SZ, ...o });

function P(children, o = {}) {
  return new Paragraph({ children: Array.isArray(children) ? children : [children], ...o });
}
const H1 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(s)] });
const H1nb = (s) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(s)] });
const H2 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(s)] });
const H3 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(s)] });

const guideBorder = { left: { style: BorderStyle.SINGLE, size: 18, color: "4A7DB5", space: 6 } };
const gShade = { type: ShadingType.CLEAR, fill: GUIDE_FILL, color: "auto" };
const gRun = (s, o = {}) => new TextRun({ text: s, font: FONT, size: 22, color: GUIDE_INK, ...o });

// Ô gợi ý: tiêu đề + gạch đầu dòng (chỉ từ khóa / câu hỏi), + dòng nguồn.
function guide(items, src, title = "Gợi ý — xóa ô này trước khi nộp") {
  const out = [new Paragraph({ shading: gShade, border: guideBorder, spacing: { before: 120, after: 0 },
    children: [gRun(title, { bold: true })] })];
  for (const it of items) {
    out.push(new Paragraph({ shading: gShade, border: guideBorder, numbering: { reference: "gbullet", level: 0 },
      spacing: { before: 0, after: 0, line: 276 }, children: [gRun(it)] }));
  }
  if (src) {
    out.push(new Paragraph({ shading: gShade, border: guideBorder, spacing: { before: 40, after: 120 },
      children: [gRun("Nguồn trong repo: ", { bold: true, italics: true }), gRun(src, { italics: true })] }));
  } else {
    out[out.length - 1] = new Paragraph({ shading: gShade, border: guideBorder,
      numbering: { reference: "gbullet", level: 0 }, spacing: { before: 0, after: 120, line: 276 },
      children: [gRun(items[items.length - 1])] });
  }
  return out;
}

const write = (hint) => P([t(`[Viết ở đây — ${hint}]`, { color: WRITE_INK, italics: true })], { spacing: { before: 120, after: 160 } });

// Chỗ đặt hình chưa có
function figSlot(label, desc) {
  return [
    P([t("[ Chèn hình ]", { color: "808080" })], { alignment: AlignmentType.CENTER, spacing: { before: 120, after: 0 },
      border: { top: { style: BorderStyle.DASHED, size: 6, color: "999999", space: 18 },
                bottom: { style: BorderStyle.DASHED, size: 6, color: "999999", space: 18 },
                left: { style: BorderStyle.DASHED, size: 6, color: "999999", space: 4 },
                right: { style: BorderStyle.DASHED, size: 6, color: "999999", space: 4 } } }),
    caption(`${label}: `, desc),
  ];
}
function caption(label, desc, keepNext = false) {
  return P([t(label, { bold: true, size: 24 }), t(desc, { italics: true, size: 24, color: desc.startsWith("[") ? WRITE_INK : "000000" })],
    { alignment: AlignmentType.CENTER, keepNext, spacing: { before: 60, after: 200 } });
}
// Hình có sẵn (biểu đồ benchmark)
function figImage(file, label, widthPx = 600) {
  const buf = fs.readFileSync(file);
  // đọc kích thước PNG từ header IHDR
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  return [
    P([new ImageRun({ type: "png", data: buf, transformation: { width: widthPx, height: Math.round(widthPx * h / w) },
      altText: { title: label, description: label, name: path.basename(file) } })], { alignment: AlignmentType.CENTER, spacing: { before: 120, line: 240, lineRule: LineRuleType.AUTO } }),
    caption(`${label}: `, "[tự đặt chú thích — nói hình cho thấy điều gì]"),
  ];
}

// Bảng: headers, rows (mảng chuỗi; "" = ô trống để bạn điền), widths (tỉ lệ)
function table(label, desc, headers, rows, ratios) {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const widths = ratios.map((r) => Math.floor((CONTENT_W * r) / sum));
  widths[widths.length - 1] += CONTENT_W - widths.reduce((a, b) => a + b, 0);
  const border = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const cell = (text, i, head) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    shading: head ? { type: ShadingType.CLEAR, fill: "D9E2EC", color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [P([t(text, { size: 22, bold: head })])],
  });
  return [
    caption(`${label}: `, desc, true),
    new Table({
      width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: widths,
      rows: [
        new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, i, true)) }),
        ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, i, false)) })),
      ],
    }),
    P([t("")], { spacing: { after: 120 } }),
  ];
}

const CFGS = ["baseline", "xdp-native", "xdp-generic", "ipt-legacy-raw", "ipt-legacy-filter", "ipt-nft-raw", "ipt-nft-filter", "nft-set"];
const blankRows = (names, n) => names.map((c) => [c, ...Array(n).fill("")]);

// ---------- nội dung ----------
const body = [];

// Trang bìa
const cover = (s, o = {}) => P([t(s, { bold: true, ...o })], { alignment: AlignmentType.CENTER, spacing: { after: 120 } });
body.push(
  cover("ĐẠI HỌC BÁCH KHOA HÀ NỘI"),
  cover("TRƯỜNG CÔNG NGHỆ THÔNG TIN VÀ TRUYỀN THÔNG"),
  P([t("")], { spacing: { after: 1600 } }),
  cover("BÁO CÁO PROJECT GIỮA KỲ", { size: 32 }),
  cover("Môn học: Mạng thế hệ mới", { bold: false }),
  P([t("")], { spacing: { after: 400 } }),
  cover("ĐỀ TÀI: [tự đặt tên đề tài]", { size: 30, color: WRITE_INK }),
  P([t("Gợi ý từ khóa: XDP firewall chống DDoS · đếm gói · so sánh với iptables/nftables", { italics: true, size: 22, color: GUIDE_INK })],
    { alignment: AlignmentType.CENTER, spacing: { after: 1400 } }),
  ...[["Học viên thực hiện:", "[Họ tên — MSHV]"], ["Giảng viên hướng dẫn:", "[Họ tên]"], ["Mã nguồn:", "github.com/DucHuy03/Project-eBPF-XDP-The-next-generation-Network"], ["Video demo:", "[link]"]]
    .map(([k, v]) => P([t(k + " ", { bold: true }), t(v, { color: v.startsWith("[") ? WRITE_INK : "000000" })], { indent: { left: 1700 }, spacing: { after: 100 } })),
  P([t("")], { spacing: { after: 1400 } }),
  cover("Hà Nội, 11/2026", { bold: false }),
);

// Cách dùng file
body.push(
  H1("CÁCH DÙNG FILE NÀY (xóa trang này trước khi nộp)"),
  ...guide([
    "Ô nền xanh = gợi ý: từ khóa, câu hỏi cần trả lời, nguồn số liệu trong repo. Xóa hết trước khi nộp.",
    "Chữ cam [Viết ở đây …] = chỗ bạn tự viết, kèm số trang gợi ý.",
    "Quy định môn: báo cáo do học viên tự viết, AI chỉ trợ giúp. Vì vậy file này chỉ có khung, không có câu văn soạn sẵn.",
    "Ba biểu đồ benchmark ở chương 4 đã chèn sẵn từ results/20261124-200114/. Các hình khác có khung đặt chỗ.",
    "Mục lục: sau khi viết xong, chuột phải vào mục lục → Update Field → Update entire table.",
    "Giới hạn 20 trang. Hỏi giảng viên xem bìa, mục lục, phụ lục có tính vào 20 trang không.",
    "Đánh số hình/bảng theo chương (Hình 3.2, Bảng 4.1); mọi hình/bảng phải được nhắc tới trong lời văn.",
  ], null, "Quy ước"),
);
body.push(...table("Bảng 0", "Phân bổ trang gợi ý (≈ 18/20 trang)", ["Phần", "Trang", "Trọng tâm"], [
  ["Ch.1 Giới thiệu", "1,5", "Vì sao cần, mục tiêu, phạm vi"],
  ["Ch.2 Cơ sở lý thuyết", "4,5", "Đường đi gói, netfilter, eBPF, XDP, so sánh"],
  ["Ch.3 Thiết kế & triển khai", "4,5", "Kiến trúc, data plane, control plane, lab"],
  ["Ch.4 Thực nghiệm & đánh giá", "5", "Phương pháp, 3 phép đo, demo, thảo luận"],
  ["Ch.5 Hạn chế & hướng phát triển", "1,5", "Trung thực về giới hạn"],
  ["Ch.6 Kết luận + Tài liệu tham khảo", "1", ""],
], [4, 1, 5]));

// Mục lục + viết tắt
body.push(
  H1("MỤC LỤC"),
  new TableOfContents("Mục lục", { hyperlink: true, headingStyleRange: "1-3" }),
  H1("DANH MỤC TỪ VIẾT TẮT"),
  ...guide(["Cột “Ý nghĩa” để bạn tự điền. Xóa dòng không dùng, thêm dòng còn thiếu."], null),
  ...table("Bảng", "Từ viết tắt", ["Viết tắt", "Tiếng Anh", "Ý nghĩa"], [
    ["eBPF", "extended Berkeley Packet Filter", ""], ["XDP", "eXpress Data Path", ""],
    ["JIT", "Just-In-Time compilation", ""], ["LPM", "Longest Prefix Match", ""],
    ["skb", "socket buffer (struct sk_buff)", ""], ["NIC", "Network Interface Card", ""],
    ["pps", "packets per second", ""], ["DDoS", "Distributed Denial of Service", ""],
    ["GRO / TSO", "Generic Receive Offload / TCP Segmentation Offload", ""],
    ["BTF / CO-RE", "BPF Type Format / Compile Once – Run Everywhere", ""],
    ["SDN", "Software-Defined Networking", ""], ["veth", "virtual Ethernet pair", ""],
  ], [2, 5, 5]),
);

// ===== Chương 1 =====
body.push(H1("CHƯƠNG 1. GIỚI THIỆU"));
body.push(H2("1.1. Bối cảnh và động lực"));
body.push(...guide([
  "DDoS dạng volumetric: gói nhỏ (64 B), số gói/giây rất lớn. Vì sao nút cổ chai là CPU xử lý từng gói chứ không phải băng thông?",
  "Firewall truyền thống trong Linux (netfilter/iptables) xử lý gói ở đâu, sau bước tốn kém nào?",
  "Ý tưởng data plane lập trình được (SDN, P4, eBPF/XDP): đưa logic xử lý gói xuống sớm hơn, gần driver hơn.",
  "Có thể dẫn 1 số liệu DDoS từ báo cáo công khai (Cloudflare, Akamai…). Tự tìm và trích dẫn.",
], null));
body.push(write("~½ trang"));
body.push(H2("1.2. Mục tiêu đề tài"));
body.push(...guide([
  "6 mục tiêu ở PROJECT_OVERVIEW.md §1. Viết lại bằng lời của bạn.",
  "Mỗi mục tiêu nên đi kèm sản phẩm kiểm chứng được (chương trình, lab, số liệu, demo).",
], "PROJECT_OVERVIEW.md §1; specs/001-xdp-firewall/spec.md (User Stories US1–US4)"));
body.push(write("~⅓ trang, có thể dùng danh sách"));
body.push(H2("1.3. Phạm vi"));
body.push(...guide([
  "Trong phạm vi: IPv4 chiều vào; chặn IP/CIDR nguồn; chặn port đích TCP/UDP; đếm gói theo action và theo rule; đổi rule lúc đang chạy; dashboard; benchmark 8 cấu hình.",
  "Ngoài phạm vi: rate limit, load balancer L4, IPv6, lọc có trạng thái, NIC vật lý.",
  "Lý do giới hạn: thời gian, môi trường WSL2. Nêu thẳng, không cần biện minh dài.",
], "specs/001-xdp-firewall/spec.md (phần Out of Scope / Assumptions)"));
body.push(write("~⅓ trang"));
body.push(H2("1.4. Cấu trúc báo cáo"));
body.push(write("1 đoạn ngắn: mỗi chương 1 câu"));

// ===== Chương 2 =====
body.push(H1("CHƯƠNG 2. CƠ SỞ LÝ THUYẾT"));
body.push(H2("2.1. Đường đi của gói tin trong nhân Linux"));
body.push(...guide([
  "NIC → DMA ring → driver (NAPI poll) → [XDP] → cấp phát sk_buff → GRO → netfilter PREROUTING → định tuyến → FORWARD/INPUT → …",
  "sk_buff là gì? Cấp phát nó tốn gì? Vì sao drop càng sớm càng rẻ?",
  "Đánh dấu trên hình 3 vị trí đề tài dùng: hook XDP, bảng raw PREROUTING, bảng filter FORWARD.",
  "Đây là hình quan trọng nhất chương 2: chương 4 sẽ dùng nó để giải thích kết quả.",
], null));
body.push(...figSlot("Hình 2.1", "[Đường đi của gói trong kernel và vị trí các hook — tự vẽ]"));
body.push(write("~¾ trang"));

body.push(H2("2.2. Netfilter, iptables và nftables"));
body.push(...guide([
  "5 hook của netfilter; bảng raw (chạy trước conntrack) và bảng filter.",
  "Chain là danh sách rule duyệt tuần tự: chi phí tăng theo số rule (O(n)).",
  "iptables-legacy và iptables-nft: cùng cú pháp, backend khác nhau.",
  "nftables set (hash / interval): tra cứu không duyệt tuần tự.",
  "Vì sao benchmark có nft-set: tách hai yếu tố “vị trí hook” và “cấu trúc dữ liệu tra cứu”.",
], "PROJECT_OVERVIEW.md (phần benchmark, ghi chú về nft-set); bench/configs.sh hàm apply()"));
body.push(write("~¾ trang"));

body.push(H2("2.3. eBPF"));
body.push(H3("2.3.1. Từ BPF cổ điển đến eBPF"));
body.push(...guide(["cBPF (McCanne & Jacobson, 1993) dùng cho tcpdump → eBPF (Linux 3.18, 2014): máy ảo đa dụng trong kernel."], null));
body.push(write("~¼ trang"));
body.push(H3("2.3.2. Kiến trúc và vòng đời chương trình eBPF"));
body.push(...guide([
  "Bytecode, thanh ghi, stack 512 B.",
  "Verifier: chứng minh an toàn trước khi chạy (truy cập bộ nhớ trong giới hạn, vòng lặp có cận, kiểm tra NULL).",
  "JIT: dịch bytecode sang mã máy.",
  "Helper function; map (giới thiệu 3 loại đề tài dùng: LPM_TRIE, HASH, PERCPU_ARRAY).",
  "Hook (XDP, TC, kprobe…); load → attach (bpf_link) → pin trong bpffs.",
], "docs/ARCHITECTURE.md §4 B1–B4; internal/fw/loader.go"));
body.push(...figSlot("Hình 2.2", "[Vòng đời chương trình eBPF: clang → .o → verifier → JIT → hook; map ↔ user space — tự vẽ]"));
body.push(write("~¾ trang"));
body.push(H3("2.3.3. BTF và CO-RE"));
body.push(...guide(["BTF và CO-RE là gì? Khi nào cần? Vì sao chương trình của đề tài không cần (chỉ đọc header gói, không đọc struct nội bộ kernel)."],
  ".specify/memory/constitution.md (bản 1.0.1, nguyên tắc I); đầu file bpf/xdp_fw.c"));
body.push(write("2–3 câu"));

body.push(H2("2.4. XDP — eXpress Data Path"));
body.push(...guide([
  "Vị trí hook: trong driver, trước khi cấp phát sk_buff. Ngữ cảnh xdp_md có data, data_end.",
  "Các action (bảng 2.1) và 3 chế độ native/generic/offload (bảng 2.2).",
  "Nhắc ngắn AF_XDP, XDP_REDIRECT nếu còn chỗ.",
  "Nguồn chính: bài báo XDP của Høiland-Jørgensen et al. (CoNEXT 2018).",
], null));
body.push(...table("Bảng 2.1", "Các action của XDP", ["Action", "Ý nghĩa", "Đề tài có dùng?"],
  [["XDP_ABORTED", "", ""], ["XDP_DROP", "", ""], ["XDP_PASS", "", ""], ["XDP_TX", "", ""], ["XDP_REDIRECT", "", ""]], [3, 6, 2]));
body.push(...table("Bảng 2.2", "Các chế độ gắn XDP", ["Chế độ", "Chạy ở đâu", "Yêu cầu", "Hiệu năng tương đối"],
  [["native (driver)", "", "", ""], ["generic (skb)", "", "", ""], ["offload", "", "", ""]], [2, 3, 3, 3]));
body.push(write("~½ trang lời văn quanh 2 bảng"));

body.push(H2("2.5. So sánh với giải pháp truyền thống và thương mại"));
body.push(...guide([
  "Đề bài yêu cầu rõ phần này.",
  "Tiêu chí gợi ý: vị trí xử lý, cấu trúc tra cứu, cập nhật rule, lọc có trạng thái, khả năng lập trình, yêu cầu driver/phần cứng, vận hành/gỡ lỗi, quan sát.",
  "Cột DPDK / firewall thương mại là tùy chọn. Bỏ nếu không đủ nguồn.",
  "Chương 2 chỉ so sánh trên lý thuyết; chương 4 kiểm chứng bằng số đo.",
], null));
body.push(...table("Bảng 2.3", "So sánh XDP với các giải pháp khác",
  ["Tiêu chí", "iptables", "nftables", "XDP/eBPF", "DPDK / thương mại (tùy chọn)"],
  [["Vị trí xử lý gói", "", "", "", ""], ["Cấu trúc tra cứu rule", "", "", "", ""], ["Cập nhật rule khi chạy", "", "", "", ""],
   ["Lọc có trạng thái", "", "", "", ""], ["Khả năng lập trình", "", "", "", ""], ["Yêu cầu driver/phần cứng", "", "", "", ""],
   ["Vận hành, gỡ lỗi", "", "", "", ""]], [3, 2, 2, 2, 3]));
body.push(write("~½ trang"));

body.push(H2("2.6. eBPF/XDP trong mạng thế hệ mới"));
body.push(...guide([
  "Liên hệ với SDN / P4: điểm giống và khác (chạy trên CPU đa dụng, phần mềm, trong kernel).",
  "Ứng dụng thực tế: Cilium, Katran (Meta), Cloudflare (chống DDoS). Tự tìm nguồn và trích dẫn.",
], null));
body.push(write("~⅓ trang"));

// ===== Chương 3 =====
body.push(H1("CHƯƠNG 3. THIẾT KẾ VÀ TRIỂN KHAI HỆ THỐNG"));
body.push(H2("3.1. Yêu cầu hệ thống"));
body.push(...guide([
  "Chọn 8–10 yêu cầu chính, không chép cả 26 FR.",
  "Mỗi yêu cầu cần có cách kiểm chứng (test, phép đo, demo).",
], "specs/001-xdp-firewall/spec.md (FR-xxx, SC-xxx)"));
body.push(...table("Bảng 3.1", "Yêu cầu chính và cách kiểm chứng", ["Mã", "Yêu cầu", "Kiểm chứng bằng"],
  [["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""]], [1, 6, 3]));

body.push(H2("3.2. Kiến trúc tổng thể"));
body.push(...guide([
  "Tự vẽ lại sơ đồ khối (draw.io / PowerPoint) từ docs/ARCHITECTURE.md §2. Có thể gộp 12 khối thành 4 nhóm: data plane, control plane, quan sát, lab + đo.",
  "Ý chính cần làm rõ: data plane và control plane không gọi nhau, chỉ trao đổi qua BPF map.",
], "docs/ARCHITECTURE.md §1–3"));
body.push(...figSlot("Hình 3.1", "[Sơ đồ khối hệ thống — tự vẽ]"));
body.push(write("~½ trang"));

body.push(H2("3.3. Data plane: chương trình XDP"));
body.push(...guide([
  "Lưu đồ xử lý một gói: Ethernet → IPv4 → LPM (IP nguồn) → giao thức/fragment → port đích → PASS.",
  "Các quyết định cần giải thích: gói không hiểu thì PASS; kiểm IP trước giao thức; bộ đếm per-CPU; key giữ network byte order; kiểm tra biên cho verifier.",
  "Có thể trích một đoạn code ngắn (≤ 15 dòng) và giải thích từng dòng.",
], "bpf/xdp_fw.c; docs/ARCHITECTURE.md §3.2, §4 B1–B2"));
body.push(...figSlot("Hình 3.2", "[Lưu đồ xử lý gói trong xdp_fw() — tự vẽ]"));
body.push(...table("Bảng 3.2", "Các BPF map", ["Map", "Kiểu", "Key → Value", "Số phần tử", "Ai ghi / ai đọc"],
  [["blocked_src", "", "", "", ""], ["blocked_port", "", "", "", ""], ["stats", "", "", "", ""], ["rule_hits", "", "", "", ""]], [2, 2, 3, 1.5, 2.5]));
body.push(write("~1 trang"));

body.push(H2("3.4. Control plane: công cụ xdpfw"));
body.push(...guide([
  "Bảng lệnh CLI (bảng 3.3).",
  "Pin trong bpffs: vì sao firewall vẫn chạy sau khi lệnh CLI thoát.",
  "bpf_link: không ghi đè chương trình XDP khác đang gắn.",
  "Cấp rule_id; mã thoát; nạp 10 000 rule một lần.",
  "Hình 3.3 (tùy chọn): sơ đồ tuần tự của lệnh block-ip.",
], "cmd/xdpfw/main.go; internal/fw/*.go; specs/001-xdp-firewall/contracts/cli.md; docs/ARCHITECTURE.md §3.3–3.4"));
body.push(...table("Bảng 3.3", "Lệnh của xdpfw", ["Lệnh", "Chức năng"],
  [["load / unload / status", ""], ["block-ip / unblock-ip", ""], ["block-port / unblock-port", ""], ["list / stats / flush", ""], ["serve", ""]], [4, 7]));
body.push(write("~¾ trang"));

body.push(H2("3.5. Giám sát: exporter, Prometheus, Grafana"));
body.push(...guide([
  "Luồng: map → exporter (/metrics) → Prometheus (scrape 1 s) → Grafana (PromQL rate()).",
  "Vì sao counter cần rate()? Vì sao exporter không cache?",
  "Hình 3.4: chụp dashboard lúc flood đang bị chặn (chụp khi tập demo).",
], "internal/exporter/exporter.go; contracts/metrics.md; lab/grafana/dashboards/xdp-firewall.json"));
body.push(...figSlot("Hình 3.4", "[Ảnh chụp dashboard Grafana khi chặn flood]"));
body.push(write("~½ trang"));

body.push(H2("3.6. Môi trường lab"));
body.push(...guide([
  "Topology: 3 mạng, IP từng node, fw-node làm router.",
  "Quyết định cần nêu: mạng internal cô lập (đề bài yêu cầu tấn công chỉ trong lab cô lập); cpuset tách bên sinh tải và bên lọc; br_netfilter=0 (research R6); dựng bằng một lệnh make up.",
], "lab/docker-compose.yml; Makefile; specs/001-xdp-firewall/research.md R5–R6"));
body.push(...figSlot("Hình 3.5", "[Topology lab — tự vẽ]"));
body.push(...table("Bảng 3.4", "Các container trong lab", ["Container", "Vai trò", "Mạng / IP", "CPU"],
  [["fw-node", "", "", ""], ["client", "", "", ""], ["attacker", "", "", ""], ["server", "", "", ""], ["prometheus", "", "", ""], ["grafana", "", "", ""]], [2, 4, 3, 1.5]));
body.push(write("~½ trang"));

body.push(H2("3.7. Kiểm thử"));
body.push(...guide([
  "3 tầng: unit (parse), BPF_PROG_TEST_RUN (chạy chương trình thật trên gói dựng sẵn), functional (trên lab).",
  "Tự chạy lại make test-unit, make test-bpf, make test rồi ghi kết quả của chính lần chạy đó.",
], "internal/parse/parse_test.go; internal/fw/fw_test.go; tests/functional.sh"));
body.push(...table("Bảng 3.5", "Kết quả kiểm thử", ["Tầng", "Công cụ", "Số ca", "Kết quả"],
  [["Unit", "", "", ""], ["Chương trình BPF", "", "", ""], ["Chức năng trên lab", "", "", ""]], [2.5, 4, 1.5, 2]));

// ===== Chương 4 =====
body.push(H1("CHƯƠNG 4. THỰC NGHIỆM VÀ ĐÁNH GIÁ"));
body.push(H2("4.1. Môi trường thực nghiệm"));
body.push(...guide(["Số liệu lấy từ env.txt (đã điền sẵn). Kiểm tra lại, bỏ bớt dòng nếu thừa."], "results/20261124-200114/env.txt"));
body.push(...table("Bảng 4.1", "Môi trường đo", ["Thành phần", "Giá trị"], [
  ["CPU", "Intel Core i5-10300H @ 2.50 GHz, 8 vCPU cho WSL2"], ["RAM (WSL2)", "8 GB"],
  ["Kernel", "6.18.40.1-microsoft-standard-WSL2"], ["Giao diện mạng", "veth (Docker bridge)"],
  ["Công cụ", "clang 18.1.3; Go 1.23.4; bpftool 7.5.0; iptables 1.8.9 (legacy, nft); nftables 1.0.6; trafgen 0.6.8; Docker 29.10.0"],
  ["Ghim CPU", "attacker/client: CPU 0–3; fw-node: CPU 4–7"],
], [3, 8]));

body.push(H2("4.2. Phương pháp đo"));
body.push(...guide([
  "Tải: trafgen, UDP 64 B, 1 luồng; hai chế độ max (không giới hạn) và fixed (200 000 pps).",
  "Chỉ số: sent_pps; cpu_busy_pct = (%sys + %irq + %soft) × 8, thang 0–800; ns/gói của XDP lấy từ bpf_stats.",
  "Vì sao đo CPU toàn hệ thống chứ không riêng fw-node (research R7, veth).",
  "Lặp: 3 lần × 25 s, bỏ 5 s khởi động; vòng lặp lần đo đặt ngoài cùng.",
  "Rule khớp attacker đặt cuối danh sách (research R9): trường hợp xấu nhất cho chain tuyến tính.",
  "Tổng cộng 264 lần đo, khoảng 2 giờ 25 phút.",
  "Trong bảng 4.2, cột Hook và Cấu trúc tra cứu để bạn tự điền (bài tập hiểu bài tốt).",
], "bench/run_bench.sh (measure, plan); bench/configs.sh; specs/001-xdp-firewall/research.md R7–R9; data-model.md §2"));
body.push(...table("Bảng 4.2", "8 cấu hình so sánh", ["Cấu hình", "Cài đặt", "Hook", "Cấu trúc tra cứu"], [
  ["baseline", "không lọc", "", ""], ["xdp-native", "xdpfw load --mode native", "", ""], ["xdp-generic", "xdpfw load --mode generic", "", ""],
  ["ipt-legacy-raw", "iptables-legacy -t raw PREROUTING", "", ""], ["ipt-legacy-filter", "iptables-legacy filter FORWARD", "", ""],
  ["ipt-nft-raw", "iptables-nft -t raw PREROUTING", "", ""], ["ipt-nft-filter", "iptables-nft filter FORWARD", "", ""],
  ["nft-set", "nft set + chain prerouting priority raw", "", ""],
], [2.5, 4.5, 2, 2]));
body.push(write("~¾ trang"));

// ---- số liệu từ summary.csv (trung bình 3 lần đo) ----
const SUM = (() => {
  const lines = fs.readFileSync(path.join(RES, "summary.csv"), "utf8").trim().split(/\r?\n/);
  const head = lines[0].split(",");
  return lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((v, i) => [head[i], v])));
})();
const get = (exp, cfg, rules, mode) => SUM.find((r) => r.experiment === exp && r.config === cfg && r.rules === String(rules) && r.load_mode === mode);
// Định dạng số kiểu Việt Nam: nhóm nghìn bằng khoảng trắng, thập phân bằng dấu phẩy.
const nf = (x, d = 0) => {
  const [i, f] = Number(x).toFixed(d).split(".");
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (f ? "," + f : "");
};
const pm = (r, col, d = 1) => `${nf(r[col + "_mean"], d)} ± ${nf(r[col + "_std"], d)}`;
// CPU ở tải cố định; nếu cấu hình không theo kịp 200k pps thì ghi kèm số pps thực đạt.
const cpuFixed = (r) => pm(r, "cpu_busy_pct") + (Number(r.sent_pps_mean) < 190000 ? ` (chỉ đạt ${nf(r.sent_pps_mean)} pps)` : "");
const RULES = [10, 100, 1000, 10000];
const NOBASE = CFGS.filter((c) => c !== "baseline");

body.push(H2("4.3. Đo 1 — Chi phí drop với 1 rule"));
body.push(...figImage(path.join(RES, "drop_cost.png"), "Hình 4.1"));
body.push(...guide([
  "Số trong bảng đã điền sẵn từ summary.csv (trung bình 3 lần đo). Đối chiếu lại với biểu đồ trước khi dùng.",
  "Câu hỏi phân tích: Thứ tự xếp hạng ra sao? Vì sao trên veth ipt-legacy-raw ngang hoặc rẻ hơn XDP (gợi ý: gói tới fw-node đã là skb)? raw so với filter chênh bao nhiêu, vì sao? legacy so với nft?",
], "results/20261124-200114/summary.csv"));
body.push(...table("Bảng 4.3", "Chi phí drop với 1 rule (trung bình ± độ lệch chuẩn, 3 lần đo)",
  ["Cấu hình", "pps tối đa, 1 luồng gửi", "CPU /800 ở tải 200 000 pps", "Gói bị drop ở tải 200 000 pps (pps)"],
  CFGS.map((c) => { const mx = get("drop_cost", c, 1, "max"), fx = get("drop_cost", c, 1, "fixed");
    return [c, pm(mx, "sent_pps", 0), cpuFixed(fx), nf(fx.dropped_pps_mean)]; }), [2.6, 3, 3, 2.6]));
body.push(write("~¾ trang phân tích"));

body.push(H2("4.4. Đo 2 — Mở rộng theo số rule"));
body.push(...figImage(path.join(RES, "rule_scaling.png"), "Hình 4.2"));
body.push(...guide([
  "Ba bảng dưới đã điền sẵn từ summary.csv. Báo cáo có thể chỉ giữ 1–2 bảng để đỡ tốn trang; biểu đồ đã thể hiện đủ.",
  "Cột nào có ghi “chỉ đạt … pps” nghĩa là cấu hình không xử lý kịp 200 000 pps, nên CPU đã bão hòa.",
  "Câu hỏi: iptables sụp từ mức nào? XDP ns/gói tăng từ khoảng 70 lên 150 ns: vì sao LPM trie không phải O(1)? nft-set gần như không đổi: điều đó nói gì về “vị trí hook” và “cấu trúc dữ liệu”?",
], "results/20261124-200114/summary.csv"));
const RH = ["Cấu hình", "10 rule", "100 rule", "1 000 rule", "10 000 rule"];
body.push(...table("Bảng 4.4", "pps tối đa với 1 luồng gửi theo số rule (rule khớp đặt cuối)", RH,
  NOBASE.map((c) => [c, ...RULES.map((n) => nf(get("rule_scaling", c, n, "max").sent_pps_mean))]), [3, 2, 2, 2, 2]));
body.push(...table("Bảng 4.5", "CPU /800 ở tải 200 000 pps theo số rule (trung bình ± độ lệch chuẩn)", RH,
  NOBASE.map((c) => [c, ...RULES.map((n) => cpuFixed(get("rule_scaling", c, n, "fixed")))]), [2.4, 2.2, 2.2, 2.6, 2.6]));
body.push(...table("Bảng 4.6", "Thời gian chạy chương trình XDP mỗi gói (ns, bpf_stats, tải 200 000 pps)", RH,
  ["xdp-native", "xdp-generic"].map((c) => [c, ...RULES.map((n) => pm(get("rule_scaling", c, n, "fixed"), "xdp_ns_per_pkt"))]), [3, 2, 2, 2, 2]));
body.push(write("~¾ trang phân tích"));

body.push(H2("4.5. Đo 3 — Ảnh hưởng tới traffic hợp lệ"));
body.push(...figImage(path.join(RES, "legit_impact.png"), "Hình 4.3"));
body.push(...guide([
  "Bảng đã điền sẵn từ summary.csv (throughput iperf3 TCP và RTT p99 của ping, đo ở client).",
  "Câu hỏi: vì sao XDP native làm throughput TCP giảm ngay cả khi không flood (GRO/TSO trên veth)? RTT p99 < 0,4 ms ở mọi cấu hình nói gì về mức tải 200k pps trên máy này?",
], "results/20261124-200114/summary.csv; README.md mục Hạn chế"));
body.push(...table("Bảng 4.7", "Traffic hợp lệ của client (trung bình 3 lần đo)",
  ["Cấu hình", "Throughput TCP, không flood (Mbit/s)", "Throughput TCP, có flood 200 000 pps (Mbit/s)", "RTT p99 không flood (ms)", "RTT p99 có flood (ms)"],
  CFGS.map((c) => { const a = get("legit_impact", c, 1, "none"), b = get("legit_impact", c, 1, "fixed");
    return [c, nf(a.legit_mbps_mean), nf(b.legit_mbps_mean), nf(a.rtt_p99_ms_mean, 3), nf(b.rtt_p99_ms_mean, 3)]; }), [2.6, 2.4, 2.6, 1.8, 1.8]));
body.push(write("~½ trang phân tích"));

body.push(H2("4.6. Kịch bản demo"));
body.push(...guide([
  "Tóm tắt các bước trong docs/demo-script.md (topology → traffic hợp lệ → flood → nạp XDP chặn → đổi rule → so sánh 10 000 rule).",
  "2–3 ảnh chụp: output của lab/demo.sh watch, Grafana. Ghi link video.",
], "docs/demo-script.md; lab/demo.sh"));
body.push(...figSlot("Hình 4.4", "[Ảnh chụp demo]"));
body.push(write("~½ trang"));

body.push(H2("4.7. Thảo luận"));
body.push(...guide([
  "Trả lời câu hỏi chính: XDP rẻ hơn iptables/nftables khi nào, và khi nào thì không?",
  "Kết quả khớp lý thuyết chương 2 ở đâu, lệch ở đâu, vì sao (dùng Hình 2.1)?",
  "Đối chiếu tiêu chí thành công (bảng 4.8), ghi trung thực: SC-006 không đạt (2 giờ 25 phút > 2 giờ).",
], "specs/001-xdp-firewall/spec.md (SC-006..SC-008)"));
body.push(...table("Bảng 4.8","Đối chiếu tiêu chí thành công", ["Tiêu chí", "Mục tiêu", "Kết quả", "Đạt?"],
  [["SC-006", "", "", ""], ["SC-007", "", "", ""], ["SC-008", "", "", ""]], [1.5, 4, 4, 1.5]));
body.push(write("~½ trang"));

// ===== Chương 5 =====
body.push(H1("CHƯƠNG 5. HẠN CHẾ VÀ HƯỚNG PHÁT TRIỂN"));
body.push(H2("5.1. Hạn chế của XDP"));
body.push(...guide(["Chỉ chiều vào; không có conntrack; giới hạn của verifier; native cần driver hỗ trợ; khó gỡ lỗi hơn iptables."], "README.md mục Hạn chế"));
body.push(write("~⅓ trang"));
body.push(H2("5.2. Hạn chế của môi trường thực nghiệm"));
body.push(...guide([
  "veth trên WSL2: gói tới đã là skb, nên lợi thế chính của XDP không xuất hiện.",
  "GRO/TSO mất khi gắn XDP native trên veth.",
  "Bên gửi và bên nhận chung một máy; số liệu chỉ có giá trị so sánh tương đối.",
], "README.md mục Hạn chế; research.md R7"));
body.push(write("~⅓ trang"));
body.push(H2("5.3. Hạn chế của hệ thống đã xây dựng"));
body.push(...guide(["Không IPv6, không lọc có trạng thái, không rate limit; rule mất khi unload; chỉ 1 interface."], null));
body.push(write("~¼ trang"));
body.push(H2("5.4. Hướng phát triển"));
body.push(...guide([
  "Rate limit theo IP (token bucket, map LRU_HASH); TC-BPF cho chiều ra; IPv6.",
  "Đo trên NIC thật hoặc VM (Hyper-V hv_netvsc hỗ trợ XDP native).",
  "AF_XDP; load balancer L4; gửi metric/log sang hệ thống của nhóm khác (đề bài khuyến khích).",
], "CHECKLIST.md mục Ngoài phạm vi"));
body.push(write("~⅓ trang"));

// ===== Chương 6 =====
body.push(H1("CHƯƠNG 6. KẾT LUẬN"));
body.push(...guide([
  "Đối chiếu với từng mục tiêu ở 1.2: đã đạt gì, bằng chứng nào.",
  "1–2 bài học rút ra (ví dụ về phương pháp đo trên môi trường ảo).",
], null));
body.push(write("~½ trang"));

// ===== Tài liệu tham khảo =====
body.push(H1("TÀI LIỆU THAM KHẢO"));
body.push(...guide([
  "Danh sách dưới đây chỉ là gợi ý nguồn có thật. Tự đọc, kiểm tra thông tin xuất bản rồi mới trích; bỏ nguồn nào không dùng.",
  "Thống nhất 1 kiểu trích dẫn (ví dụ IEEE: [1], [2] trong lời văn).",
], null));
const refs = [
  "T. Høiland-Jørgensen et al., “The eXpress Data Path: Fast Programmable Packet Processing in the Operating System Kernel,” ACM CoNEXT, 2018.",
  "S. McCanne and V. Jacobson, “The BSD Packet Filter: A New Architecture for User-level Packet Capture,” USENIX Winter Conference, 1993.",
  "P. Bosshart et al., “P4: Programming Protocol-Independent Packet Processors,” ACM SIGCOMM Computer Communication Review, 2014.",
  "B. Gregg, BPF Performance Tools. Addison-Wesley, 2019.",
  "The Linux Kernel documentation — BPF Documentation, https://docs.kernel.org/bpf/",
  "Cilium Authors, “BPF and XDP Reference Guide,” https://docs.cilium.io/",
  "cilium/ebpf — thư viện eBPF cho Go, https://github.com/cilium/ebpf",
  "The netfilter.org project, https://www.netfilter.org/ ; nftables wiki, https://wiki.nftables.org/",
  "Mã nguồn đề tài, https://github.com/DucHuy03/Project-eBPF-XDP-The-next-generation-Network",
];
refs.forEach((r, i) => body.push(P([t(`[${i + 1}] `), t(r)], { indent: { left: 567, hanging: 567 }, spacing: { after: 80 } })));

// ===== Phụ lục =====
body.push(H1("PHỤ LỤC"));
body.push(H2("Phụ lục A. Hướng dẫn cài đặt và chạy lại"));
body.push(...guide(["Yêu cầu máy, make up, demo, make bench, make plot. Tóm tắt từ README, không chép nguyên văn."], "README.md; specs/001-xdp-firewall/quickstart.md"));
body.push(write("~½ trang"));
body.push(H2("Phụ lục B. Bảng số liệu đầy đủ"));
body.push(...guide(["Tùy chọn: dán summary.csv thành bảng nếu phụ lục không tính vào giới hạn 20 trang."], "results/20261124-200114/summary.csv"));

// ---------- document ----------
const doc = new Document({
  creator: "", title: "Báo cáo project giữa kỳ — dàn ý",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: SZ }, paragraph: { spacing: { line: 312, lineRule: LineRuleType.AUTO, after: 120 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: "000000" },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 360 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 27, bold: true, color: "000000" },
        paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, italics: true, color: "000000" },
        paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [{ reference: "gbullet", levels: [{ level: 0, format: LevelFormat.BULLET, text: "–",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 240 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 } } },
    footers: { default: new Footer({ children: [P([new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })], { alignment: AlignmentType.CENTER })] }) },
    children: body,
  }],
});

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(OUT, b); console.log("wrote", OUT, b.length, "bytes"); });
