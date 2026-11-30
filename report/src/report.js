// Dựng bản nháp báo cáo đầy đủ. Chạy trong container node: node report.js <repo_dir> <fig_dir> <out.docx>
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, ShadingType, BorderStyle, LevelFormat, TableOfContents, Footer, PageNumber, ImageRun, LineRuleType,
} = require("docx");

const REPO = process.argv[2] || "/repo";
const FIG = process.argv[3] || "/work/fig";
const OUT = process.argv[4] || "report.docx";
const RES = path.join(REPO, "results/20261124-200114");

const FONT = "Times New Roman";
const MONO = "Courier New";
const SZ = 26;
const TODO = "C55A11";
const CONTENT_W = 11906 - 1701 - 1134;

// ---------- văn bản: **đậm**, *nghiêng*, ~mã~ ----------
function runs(s, base = {}) {
  const out = [];
  for (const part of s.split(/(\*\*[^*]+\*\*|\*[^*]+\*|~[^~]+~|\[\[[^\]]+\]\])/)) {
    if (!part) continue;
    if (part.startsWith("**")) out.push(new TextRun({ text: part.slice(2, -2), font: FONT, size: SZ, bold: true, ...base }));
    else if (part.startsWith("[[")) out.push(new TextRun({ text: "[" + part.slice(2, -2) + "]", font: FONT, size: SZ, color: TODO, italics: true, ...base }));
    else if (part.startsWith("*")) out.push(new TextRun({ text: part.slice(1, -1), font: FONT, size: SZ, italics: true, ...base }));
    else if (part.startsWith("~")) out.push(new TextRun({ text: part.slice(1, -1), font: MONO, size: SZ - 4, ...base }));
    else out.push(new TextRun({ text: part, font: FONT, size: SZ, ...base }));
  }
  return out;
}
const P = (s, o = {}) => new Paragraph({ children: runs(s), alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 567 }, ...o });
const PL = (s, o = {}) => new Paragraph({ children: runs(s), ...o });
const B = (s) => new Paragraph({ children: runs(s), alignment: AlignmentType.JUSTIFIED, numbering: { reference: "bullet", level: 0 }, spacing: { after: 60 } });
const H1 = (s, br = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: br, spacing: br ? undefined : { before: 480, after: 360 }, children: [new TextRun(s)] });
const H2 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(s)] });
const H3 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(s)] });

function caption(label, desc, keepNext = false) {
  return new Paragraph({ alignment: AlignmentType.CENTER, keepNext, spacing: { before: 60, after: 200 },
    children: [new TextRun({ text: label + ": ", font: FONT, size: 24, bold: true }), ...runs(desc, { size: 24, italics: true })] });
}
function fig(file, label, desc, widthPx = 600) {
  const buf = fs.readFileSync(file);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, line: 240, lineRule: LineRuleType.AUTO },
      children: [new ImageRun({ type: "png", data: buf, transformation: { width: widthPx, height: Math.round(widthPx * h / w) },
        altText: { title: label, description: desc.replace(/[*~]/g, ""), name: path.basename(file) } })] }),
    caption(label, desc),
  ];
}
function figSlot(label, desc, what) {
  const d = { style: BorderStyle.DASHED, size: 6, color: "999999" };
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 0 },
      border: { top: { ...d, space: 24 }, bottom: { ...d, space: 24 }, left: { ...d, space: 4 }, right: { ...d, space: 4 } },
      children: [new TextRun({ text: `[${what}]`, font: FONT, size: 24, color: TODO, italics: true })] }),
    caption(label, desc),
  ];
}
function table(label, desc, headers, rows, ratios, fs_ = 21) {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const widths = ratios.map((r) => Math.floor((CONTENT_W * r) / sum));
  widths[widths.length - 1] += CONTENT_W - widths.reduce((a, b) => a + b, 0);
  const bd = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
  const borders = { top: bd, bottom: bd, left: bd, right: bd };
  const cell = (text, i, head) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    shading: head ? { type: ShadingType.CLEAR, fill: "D9E2EC", color: "auto" } : undefined,
    margins: { top: 30, bottom: 30, left: 80, right: 80 },
    children: [new Paragraph({ spacing: { after: 0, line: 252, lineRule: LineRuleType.AUTO }, children: runs(text, { size: fs_, bold: head || undefined }) })],
  });
  return [
    caption(label, desc, true),
    new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: widths,
      rows: [new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => cell(h, i, true)) }),
        ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false)) }))] }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}
function code(lines) {
  return lines.map((l, i) => new Paragraph({
    shading: { type: ShadingType.CLEAR, fill: "F3F3F3", color: "auto" },
    spacing: { before: i === 0 ? 120 : 0, after: i === lines.length - 1 ? 160 : 0, line: 240, lineRule: LineRuleType.AUTO },
    indent: { left: 284 }, keepNext: i < lines.length - 1,
    children: [new TextRun({ text: l || " ", font: MONO, size: 19 })],
  }));
}

// ---------- số liệu ----------
const SUM = (() => {
  const lines = fs.readFileSync(path.join(RES, "summary.csv"), "utf8").trim().split(/\r?\n/);
  const head = lines[0].split(",");
  return lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((v, i) => [head[i], v])));
})();
const get = (exp, cfg, rules, mode) => SUM.find((r) => r.experiment === exp && r.config === cfg && r.rules === String(rules) && r.load_mode === mode);
const nf = (x, d = 0) => { const [i, f] = Number(x).toFixed(d).split("."); return i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (f ? "," + f : ""); };
const pm = (r, col, d = 1) => `${nf(r[col + "_mean"], d)} ± ${nf(r[col + "_std"], d)}`;
const cpuFixed = (r) => pm(r, "cpu_busy_pct") + (Number(r.sent_pps_mean) < 190000 ? ` (chỉ đạt ${nf(r.sent_pps_mean)} pps)` : "");
const CFGS = ["baseline", "xdp-native", "xdp-generic", "ipt-legacy-raw", "ipt-legacy-filter", "ipt-nft-raw", "ipt-nft-filter", "nft-set"];
const NOBASE = CFGS.filter((c) => c !== "baseline");
const RULES = [10, 100, 1000, 10000];
const RH = ["Cấu hình", "10 rule", "100 rule", "1 000 rule", "10 000 rule"];

const body = [];
const add = (...x) => body.push(...x.flat());

// ================= BÌA =================
const C = (s, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: runs(s, { bold: true, ...o }) });
add(
  C("ĐẠI HỌC BÁCH KHOA HÀ NỘI"), C("TRƯỜNG CÔNG NGHỆ THÔNG TIN VÀ TRUYỀN THÔNG"),
  new Paragraph({ spacing: { after: 1600 }, children: [] }),
  C("BÁO CÁO PROJECT GIỮA KỲ", { size: 32 }), C("Môn học: Mạng thế hệ mới", { bold: false }),
  new Paragraph({ spacing: { after: 400 }, children: [] }),
  C("ĐỀ TÀI", { size: 28 }),
  C("XDP FIREWALL CHỐNG DDoS: ĐẾM GÓI VÀ SO SÁNH HIỆU NĂNG VỚI IPTABLES/NFTABLES", { size: 30 }),
  C("(Đề tài số 2 — Data plane lập trình được với eBPF/XDP)", { bold: false, italics: true, size: 24 }),
  new Paragraph({ spacing: { after: 1400 }, children: [] }),
  ...[["Học viên thực hiện:", "[[Họ tên — MSHV]]"], ["Giảng viên hướng dẫn:", "[[Họ tên]]"],
      ["Mã nguồn:", "github.com/DucHuy03/Project-eBPF-XDP-The-next-generation-Network"], ["Video demo:", "[[link]]"]]
    .map(([k, v]) => new Paragraph({ indent: { left: 1700 }, spacing: { after: 100 }, children: [...runs("**" + k + "** "), ...runs(v)] })),
  new Paragraph({ spacing: { after: 1400 }, children: [] }),
  C("Hà Nội, 11/2026", { bold: false }),
);

// ================= GHI NHẬN AI + MỤC LỤC =================
add(
  H1("GHI NHẬN SỬ DỤNG CÔNG CỤ AI"),
  P("Theo sự cho phép của giảng viên, đề tài sử dụng trợ lý AI (Claude, Anthropic) trong toàn bộ quá trình thực hiện: viết mã nguồn, dựng môi trường lab, chạy benchmark và soạn bản nháp báo cáo này. Học viên chịu trách nhiệm kiểm tra, chỉnh sửa và chốt toàn bộ nội dung; mọi số liệu trong báo cáo được lấy từ các lần đo thực tế lưu trong thư mục ~results/20261124-200114~ của kho mã nguồn."),
  PL("[[Học viên chỉnh sửa hoặc xóa mục này theo yêu cầu của giảng viên.]]"),
  new Paragraph({ spacing: { after: 360 }, children: [] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: runs("**MỤC LỤC**", { size: 30 }) }),
  new TableOfContents("Mục lục", { hyperlink: true, headingStyleRange: "1-2" }),

);

// ================= CHƯƠNG 1 =================
add(H1("CHƯƠNG 1. GIỚI THIỆU"), H2("1.1. Bối cảnh và động lực"),
  P("Tấn công từ chối dịch vụ phân tán (DDoS) vẫn là một trong những mối đe dọa phổ biến nhất với hạ tầng mạng. Ở dạng tấn công theo lưu lượng (volumetric), kẻ tấn công gửi một số lượng rất lớn gói tin nhỏ, thường chỉ 64 byte, tới mục tiêu. Với loại tấn công này, nút cổ chai thường không phải băng thông đường truyền mà là số gói tin mỗi giây (pps) hệ thống phải xử lý: mỗi gói, dù cuối cùng bị loại bỏ, vẫn tiêu tốn một lượng thời gian CPU gần như cố định để nhận, phân tích và ra quyết định."),
  P("Trên Linux, giải pháp lọc gói truyền thống là netfilter, với hai công cụ cấu hình iptables và nftables. Netfilter hoạt động bên trong ngăn xếp mạng, tức là sau khi kernel đã cấp phát cấu trúc sk_buff cho gói và đưa gói qua một phần đường xử lý. Khi gói tấn công đến với tốc độ cao, chi phí cho các bước trước khi gói bị loại bỏ trở nên đáng kể. Ngoài ra, chuỗi rule của iptables được duyệt tuần tự, nên chi phí cho mỗi gói tăng theo số rule — một vấn đề lớn khi cần chặn hàng nghìn địa chỉ của một botnet."),
  P("Hướng tiếp cận của mạng thế hệ mới là *data plane lập trình được*: thay vì chỉ cấu hình một bộ chức năng cố định, người vận hành đưa logic xử lý gói của riêng mình vào đường dữ liệu. P4 làm điều này trên switch lập trình được [3]; eBPF/XDP làm điều này ngay trong kernel Linux, tại điểm sớm nhất sau driver card mạng [1]. Đề tài số 2 của môn học đặt ra yêu cầu xây dựng bộ lọc/đếm gói bằng eBPF/XDP và so sánh hiệu năng với iptables."),
  H2("1.2. Mục tiêu đề tài"),
  B("Tìm hiểu và trình bày kiến trúc, nguyên lý hoạt động của eBPF và XDP như một data plane lập trình được trong kernel Linux."),
  B("Xây dựng firewall XDP chặn theo địa chỉ/subnet nguồn và theo cặp (giao thức, port đích), đếm gói theo kết quả và theo từng rule, cho phép thêm/xóa rule khi đang chạy mà không phải nạp lại chương trình."),
  B("Cung cấp khả năng quan sát thời gian thực qua dòng lệnh và qua dashboard Grafana."),
  B("Dựng lab tái lập được bằng docker-compose với một lệnh duy nhất; mã nguồn lưu trên Git [9]."),
  B("So sánh định lượng với iptables (hai backend legacy và nft, hai vị trí raw và filter) và nftables set về chi phí CPU, khả năng mở rộng theo số rule và ảnh hưởng tới traffic hợp lệ."),
  B("Nêu rõ hạn chế của XDP và của môi trường thực nghiệm."),
  H2("1.3. Phạm vi"),
  P("Đề tài giới hạn ở traffic IPv4 chiều vào (ingress) trên một interface. Firewall hỗ trợ hai loại rule: chặn theo địa chỉ hoặc subnet nguồn (CIDR) và chặn theo giao thức TCP/UDP kết hợp port đích. Giới hạn tốc độ (rate limit), cân bằng tải L4, IPv6 và lọc có trạng thái nằm ngoài phạm vi. Toàn bộ thực nghiệm chạy trên WSL2 với các container Docker nối bằng cặp card mạng ảo veth, không dùng card mạng vật lý; ảnh hưởng của lựa chọn này tới kết quả được phân tích ở chương 4 và chương 5."),
);

// ================= CHƯƠNG 2 =================
add(H1("CHƯƠNG 2. CƠ SỞ LÝ THUYẾT", false), H2("2.1. Đường đi của gói tin trong nhân Linux và điểm nghẽn khi bị flood"),
  P("Hình 2.1 tóm tắt đường đi của một gói IPv4 từ lúc tới card mạng cho tới khi được chuyển tiếp. Card mạng ghi gói vào vùng nhớ vòng (ring buffer) trong RAM bằng DMA rồi phát ngắt. Kernel không xử lý gói ngay trong hàm ngắt mà lên lịch softirq NET_RX; trong softirq, driver lấy gói ra theo lô (cơ chế NAPI), và khi tải cao thì tắt ngắt, chuyển sang poll liên tục. Tiếp đó kernel cấp phát cấu trúc sk_buff (skb) để mô tả gói. skb chứa con trỏ tới dữ liệu cùng nhiều trường siêu dữ liệu mà các tầng sau sử dụng; việc cấp phát, khởi tạo và sau này giải phóng skb là một phần đáng kể trong chi phí xử lý mỗi gói. Sau đó gói đi qua GRO (gộp các gói TCP liên tiếp thành gói lớn), qua các hook của netfilter và bộ định tuyến."),
  fig(path.join(FIG, "f21_path.png"), "Hình 2.1", "Đường đi của gói trong kernel Linux và ba vị trí loại bỏ gói được so sánh trong đề tài", 620),
  P("*Điểm nghẽn khi bị flood.* Netfilter chỉ được gọi sau tất cả các bước trên, nên mỗi gói tấn công, dù cuối cùng bị loại, vẫn phải trả đủ chi phí ngắt, poll NAPI, cấp phát skb, GRO và kiểm tra header IP; rule ở bảng filter còn tốn thêm conntrack và tra bảng định tuyến. Chi phí này gần như cố định cho mỗi gói, nên khi bị flood gói nhỏ, CPU chủ yếu bận xử lý những gói rồi cũng bị bỏ đi."),
  P("*Các hướng giải quyết.* Có ba cách loại gói sớm hơn: (a) sửa kernel hoặc viết mô-đun kernel lọc trong driver — nhanh, nhưng một lỗi có thể làm treo máy và mã phải bảo trì theo từng phiên bản kernel; (b) vượt qua kernel (kernel bypass) như DPDK — nhanh nhất, nhưng card mạng bị tách khỏi ngăn xếp mạng của kernel; (c) XDP — chương trình eBPF chạy trong driver trước khi cấp phát skb, được verifier kiểm tra an toàn và JIT dịch sang mã máy (mục 2.3), thay được khi đang chạy, gói hợp lệ được trả về ngăn xếp mạng bằng XDP_PASS. Đề tài chọn cách (c)."),
  P("Đề tài so sánh ba vị trí loại bỏ gói, đánh số trên hình: (1) hook XDP trong driver, trước khi cấp phát skb; (2) bảng raw của PREROUTING, trước conntrack; (3) bảng filter của FORWARD, sau quyết định định tuyến. Gói bị loại càng sớm thì càng ít công việc bị lãng phí; tuy vậy, chương 4 sẽ cho thấy lợi thế của vị trí (1) chỉ thể hiện đầy đủ khi gói thực sự đến từ driver của card mạng. Với veth, gói tới interface đã là skb do phía gửi tạo ra từ trước, nên bước cấp phát skb không được tiết kiệm."),
  H2("2.2. Netfilter, iptables và nftables"),
  P("Netfilter là khung lọc gói của Linux [8], cung cấp năm hook trên đường đi của gói: PREROUTING, INPUT, FORWARD, OUTPUT và POSTROUTING. Tại mỗi hook, các bảng được gọi theo thứ tự ưu tiên; bảng raw có ưu tiên cao nhất và chạy trước theo dõi kết nối (conntrack), còn bảng filter là nơi đặt rule lọc thông thường. Một chain trong iptables là danh sách rule được so khớp lần lượt từ trên xuống; gói khớp rule nào trước thì áp dụng action của rule đó. Vì vậy khi rule cần khớp nằm ở cuối một chain N rule, mỗi gói phải qua N lần so khớp, chi phí tăng tuyến tính O(N)."),
  P("Lệnh iptables hiện có hai backend. *iptables-legacy* dùng mô-đun x_tables truyền thống; *iptables-nft* giữ nguyên cú pháp iptables nhưng chuyển rule thành chương trình của nf_tables. Cả hai đều giữ mô hình chain tuyến tính. nftables, với công cụ nft, có thêm kiểu dữ liệu *set*: tập địa chỉ được lưu trong cấu trúc có chỉ mục (bảng băm hoặc cây), nên một rule duy nhất dạng ~ip saddr @blk drop~ kiểm tra được hàng nghìn địa chỉ mà không duyệt tuần tự."),
  P("Đề tài đưa nftables set vào benchmark để tách hai yếu tố thường bị gộp làm một khi so sánh XDP với iptables: *vị trí hook* (gói bị loại sớm hay muộn) và *cấu trúc dữ liệu tra cứu* (duyệt tuần tự hay tra theo chỉ mục)."),
  H2("2.3. eBPF"), H3("2.3.1. Từ BPF cổ điển đến eBPF"),
  P("BPF (Berkeley Packet Filter) được McCanne và Jacobson đề xuất năm 1993 [2] như một máy ảo nhỏ trong kernel để lọc gói cho các công cụ bắt gói như tcpdump. Từ Linux 3.18 (2014), BPF được mở rộng thành eBPF: tập lệnh 64 bit với 11 thanh ghi, có thể gắn vào nhiều điểm trong kernel (mạng, truy vết, bảo mật) và trao đổi dữ liệu với user space qua các cấu trúc gọi là *map* [4], [5]."),
  H3("2.3.2. Kiến trúc và vòng đời chương trình eBPF"),
  P("Hình 2.2 mô tả vòng đời một chương trình eBPF. Mã nguồn viết bằng một tập con của C được clang biên dịch thành bytecode eBPF. Chương trình ở user space nạp bytecode vào kernel qua lời gọi hệ thống bpf(). Trước khi chấp nhận, *verifier* phân tích tĩnh mọi đường thực thi để chứng minh chương trình an toàn: mọi truy cập bộ nhớ nằm trong giới hạn, con trỏ lấy từ map được kiểm tra NULL trước khi dùng, vòng lặp có cận và chương trình luôn kết thúc, stack không vượt quá 512 byte [5]. Chương trình qua được verifier được bộ biên dịch JIT dịch sang mã máy, nên khi chạy có tốc độ gần với mã kernel gốc."),
  fig(path.join(FIG, "f22_life.png"), "Hình 2.2", "Vòng đời của chương trình eBPF trong đề tài", 620),
  P("Chương trình sau đó được gắn vào một hook. Đề tài dùng hook XDP, gắn qua đối tượng *bpf_link*: kernel từ chối gắn nếu interface đã có chương trình XDP khác, tránh ghi đè ngầm. Chương trình không giữ trạng thái giữa các lần chạy; mọi trạng thái nằm trong map. Đề tài dùng ba loại map: LPM_TRIE (tra tiền tố dài nhất, phù hợp cho địa chỉ và subnet), HASH (bảng băm, tra theo khóa chính xác) và PERCPU_ARRAY (mảng mà mỗi CPU có một bản riêng, dùng làm bộ đếm không cần khóa). Map và link có thể được *ghim* (pin) thành file trong hệ thống file bpffs (~/sys/fs/bpf~), nhờ đó chúng tồn tại sau khi tiến trình nạp kết thúc và các tiến trình khác có thể mở lại. Chương trình chỉ đọc header gói có định dạng cố định, không đọc struct nội bộ của kernel, nên không cần BTF/CO-RE."),
  H2("2.4. XDP — eXpress Data Path"),
  P("XDP [1] là hook eBPF đặt trong driver, được gọi cho mỗi gói ngay khi driver lấy gói khỏi ring buffer, trước khi cấp phát skb. Chương trình XDP nhận ngữ cảnh ~xdp_md~, trong đó ~data~ và ~data_end~ là con trỏ tới đầu và cuối dữ liệu gói. Mọi lần đọc dữ liệu gói phải được kiểm tra không vượt ~data_end~, nếu không verifier từ chối chương trình. Kết quả trả về là một action (Bảng 2.1)."),
  ...table("Bảng 2.1", "Các action của XDP", ["Action", "Ý nghĩa", "Dùng trong đề tài"], [
    ["XDP_ABORTED", "Loại bỏ gói và phát sự kiện lỗi để truy vết", "Không"],
    ["XDP_DROP", "Loại bỏ gói ngay tại driver", "Có: gói khớp rule"],
    ["XDP_PASS", "Cho gói đi tiếp vào ngăn xếp mạng bình thường", "Có: mọi gói còn lại"],
    ["XDP_TX", "Gửi gói ngược ra chính interface đã nhận", "Không"],
    ["XDP_REDIRECT", "Chuyển gói sang interface khác, CPU khác hoặc socket AF_XDP", "Không"],
  ], [2.6, 6, 2.6]),
  P("XDP có ba chế độ gắn. Chế độ native cần driver hỗ trợ và cho hiệu năng cao nhất trên CPU. Chế độ generic chạy được trên mọi interface nhưng được gọi sau khi skb đã được cấp phát, nên mất lợi thế chính của XDP và chủ yếu dùng để thử nghiệm. Chế độ offload chạy chương trình trên chính card mạng thông minh (SmartNIC). Driver veth mà Docker dùng hỗ trợ chế độ native, nhờ đó đề tài so sánh được cả native và generic."),
  H2("2.5. So sánh với giải pháp truyền thống và thương mại"),
  P("Bảng 2.2 so sánh XDP với các giải pháp lọc gói khác về mặt nguyên lý, gồm cả DPDK và thiết bị chống DDoS thương mại; chương 4 kiểm chứng một phần các nhận định này bằng số đo."),
  ...table("Bảng 2.2", "So sánh XDP với các giải pháp lọc gói khác",
    ["Tiêu chí", "iptables", "nftables", "XDP/eBPF", "DPDK / thiết bị thương mại"], [
    ["Vị trí xử lý", "Hook netfilter, sau cấp phát skb", "Hook netfilter, sau cấp phát skb", "Driver, trước cấp phát skb", "User space / phần cứng riêng"],
    ["Tra cứu rule", "Chain tuyến tính O(N)", "Chain hoặc set có chỉ mục", "Tự chọn (hash, LPM trie, …)", "Tùy cài đặt / TCAM"],
    ["Cập nhật khi chạy", "Có (legacy ghi lại cả bảng)", "Có, theo giao dịch", "Có, ghi trực tiếp vào map", "Có"],
    ["Lọc có trạng thái", "Có (conntrack)", "Có (conntrack)", "Không có sẵn, phải tự cài", "Có"],
    ["Lập trình", "Chỉ cấu hình rule", "Ngôn ngữ rule phong phú hơn", "Viết bằng C, bị verifier giới hạn", "Tự do (DPDK) / không (thương mại)"],
    ["Yêu cầu", "Không", "Không", "Native cần driver hỗ trợ", "NIC tương thích, CPU riêng / thiết bị riêng"],
    ["Vận hành, gỡ lỗi", "Quen thuộc", "Quen thuộc", "Khó hơn, cần hiểu kernel", "Phức tạp / phụ thuộc hãng"],
  ], [2, 2.3, 2.3, 2.5, 2.7], 19),
  H2("2.6. eBPF/XDP trong mạng thế hệ mới"),
  P("Cùng hướng với SDN và P4, eBPF/XDP tách logic xử lý gói khỏi chức năng cố định và cho phép thay đổi logic đó bằng phần mềm. Điểm khác là eBPF/XDP chạy trên CPU đa dụng, trong kernel Linux phổ biến, nên triển khai được trên máy chủ thông thường mà không cần switch lập trình được. eBPF/XDP đã được dùng trong nhiều hệ thống quy mô lớn: Cilium dùng eBPF làm data plane cho mạng Kubernetes [6]; Meta xây dựng bộ cân bằng tải L4 Katran trên XDP [10]; Cloudflare dùng XDP để loại bỏ traffic DDoS ở biên mạng [11]."),
);

// ================= CHƯƠNG 3 =================
add(H1("CHƯƠNG 3. THIẾT KẾ VÀ TRIỂN KHAI HỆ THỐNG", false),
  P("Hệ thống được đặc tả theo bốn user story: chặn tấn công, quan sát, so sánh hiệu năng, dựng lab và trình diễn; kết quả đối chiếu với các tiêu chí thành công được tổng hợp ở Bảng 4.6."),
  H2("3.1. Kiến trúc tổng thể"),
  P("Hình 3.1 thể hiện kiến trúc hệ thống. Thành phần trung tâm nằm trong *fw-node*, container đóng vai trò router giữa mạng ngoài và mạng trong, gồm hai nửa theo mô hình kinh điển của eBPF. *Data plane* là chương trình XDP chạy trong kernel cho từng gói: nó chỉ đọc header, tra bảng rule rồi trả về XDP_DROP hoặc XDP_PASS. *Control plane* là công cụ dòng lệnh ~xdpfw~ ở user space, viết bằng Go với thư viện cilium/ebpf [7]: nạp và gắn chương trình, ghi rule vào bảng, đọc bộ đếm. Mỗi lệnh xdpfw là một tiến trình ngắn, chạy xong là thoát."),
  fig(path.join(FIG, "f31_blocks.png"), "Hình 3.1", "Kiến trúc tổng thể của hệ thống", 620),
  P("Hai nửa này không gọi hàm của nhau mà chỉ chia sẻ bốn BPF map: control plane ghi rule vào map, data plane đọc rule và ghi bộ đếm, control plane đọc bộ đếm lên. Vì vậy, thêm hay xóa rule có hiệu lực ngay với gói tiếp theo mà không phải nạp lại chương trình. Phần giám sát gồm exporter (lệnh ~xdpfw serve~) chạy thường trực trong fw-node, Prometheus thu thập số liệu mỗi giây và Grafana hiển thị dashboard. Toàn bộ hệ thống được dựng bằng docker-compose."),
  H2("3.2. Data plane: chương trình XDP"),
  P("Chương trình ~bpf/xdp_fw.c~ (khoảng 190 dòng) xử lý mỗi gói theo lưu đồ ở Hình 3.2. Nguyên tắc thiết kế là *gói nào firewall không hiểu thì cho qua*: gói không phải IPv4 (ARP, IPv6) và gói có header hỏng đều được trả XDP_PASS để kernel xử lý như bình thường; gói hỏng chỉ được ghi nhận vào bộ đếm parse_err. Nhờ vậy firewall không bao giờ làm gián đoạn các traffic ngoài phạm vi của nó."),
  fig(path.join(FIG, "f32_flow.png"), "Hình 3.2", "Lưu đồ xử lý một gói trong hàm xdp_fw()", 255),
  P("Rule IP được kiểm tra trước khi xét giao thức: một địa chỉ đã bị chặn thì mọi gói từ địa chỉ đó đều bị loại, kể cả ICMP và các mảnh (fragment) IP. Rule port chỉ áp dụng cho TCP và UDP và chỉ với mảnh đầu tiên, vì các mảnh sau không mang header L4. Vị trí header L4 được tính từ trường ihl thay vì giả định 20 byte, để xử lý đúng gói có IP options. Đoạn mã dưới đây là phần tra rule IP:"),
  code([
    "struct lpm_v4_key k4 = { .prefixlen = 32, .addr = iph->saddr };",
    "__u32 *rule_id = bpf_map_lookup_elem(&blocked_src, &k4);",
    "if (rule_id) {                       /* verifier bắt buộc kiểm tra NULL */",
    "    count(&rule_hits, *rule_id, len);  /* bộ đếm theo rule */",
    "    return verdict(STAT_DROP_IP, len, XDP_DROP);",
    "}",
  ]),
  P("Khóa tra cứu dùng prefixlen = 32 cùng địa chỉ nguồn của gói; LPM trie trả về rule có tiền tố dài nhất chứa địa chỉ đó, nên một map dùng được cho cả địa chỉ đơn lẻ (/32) lẫn subnet (ví dụ /24). Địa chỉ và port được giữ nguyên thứ tự byte mạng như trong gói nên data plane không phải chuyển đổi; ngược lại, control plane phải dựng khóa sao cho các byte trong bộ nhớ trùng với byte trong gói. Bảng 3.1 liệt kê bốn map."),
  ...table("Bảng 3.1", "Các BPF map của firewall", ["Map", "Kiểu", "Khóa → giá trị", "Số phần tử", "Ghi / đọc"], [
    ["blocked_src", "LPM_TRIE", "{prefixlen, addr} → rule_id", "16 384", "CLI ghi; XDP đọc"],
    ["blocked_port", "HASH", "{proto, pad, dport} → rule_id", "1 024", "CLI ghi; XDP đọc"],
    ["stats", "PERCPU_ARRAY", "pass, drop_ip, drop_port, parse_err → {packets, bytes}", "4", "XDP ghi; CLI, exporter đọc"],
    ["rule_hits", "PERCPU_ARRAY", "rule_id → {packets, bytes}", "17 408", "XDP ghi; CLI, exporter đọc"],
  ], [2, 2.3, 4, 1.5, 2.6]),
  P("Hai map bộ đếm là loại per-CPU: mỗi CPU tăng bản sao của riêng nó nên không cần khóa và không tranh chấp bộ nhớ đệm giữa các nhân; khi đọc, user space cộng các bản sao lại. Mọi hàm phụ được khai báo ~__always_inline~ để verifier phân tích chương trình như một khối duy nhất."),
  H2("3.3. Control plane: công cụ xdpfw"),
  P("xdpfw là một file thực thi Go duy nhất. Công cụ bpf2go biên dịch xdp_fw.c thành bytecode lúc build và sinh các kiểu Go khớp từng byte với struct C của map; bytecode được nhúng vào file thực thi nên máy chạy không cần clang. Bảng 3.2 liệt kê các lệnh."),
  ...table("Bảng 3.2", "Các lệnh của xdpfw", ["Lệnh", "Chức năng"], [
    ["load / unload / status", "Nạp và gắn chương trình lên interface ở chế độ native hoặc generic; gỡ; xem trạng thái"],
    ["block-ip / unblock-ip", "Thêm/xóa rule chặn địa chỉ hoặc subnet nguồn; ~block-ip --file~ nạp hàng loạt từ file"],
    ["block-port / unblock-port", "Thêm/xóa rule chặn theo giao thức (tcp, udp) và port đích"],
    ["list / stats / flush", "Liệt kê rule kèm số gói đã khớp; xem bộ đếm theo kết quả; xóa toàn bộ rule và bộ đếm"],
    ["serve", "Chạy exporter Prometheus tại /metrics"],
  ], [3.5, 8]),
  P("Vì mỗi lệnh là một tiến trình riêng, lệnh load ghim bốn map và đối tượng bpf_link vào thư mục ~/sys/fs/bpf/xdpfw~. Khi tiến trình load kết thúc, kernel vẫn giữ chương trình và map nhờ các file ghim này; các lệnh sau mở lại map từ đó. Lệnh unload bỏ ghim link, và khi không còn tham chiếu nào, kernel tự gỡ chương trình khỏi interface. Thông tin phiên gắn (interface, chế độ, mã chương trình, thời điểm) được lưu ở ~/run/xdpfw/meta.json~ để lệnh status và exporter đọc lại."),
  P("Mỗi rule nhận một định danh rule_id làm chỉ số trong map rule_hits (rule IP: 0–16 383, rule port: 16 384–17 407); khi xóa rule, bộ đếm của định danh được đặt về 0 để rule sau dùng lại không thừa hưởng số liệu cũ. Đầu vào (CIDR, giao thức, port) được kiểm tra trước khi ghi vào map, và mỗi loại lỗi có mã thoát cố định (2: nhập sai, 3: chưa nạp, 4: rule trùng hoặc không tồn tại, 5: bảng đầy) để script kiểm thử và benchmark xử lý tự động."),
  H2("3.4. Giám sát: exporter, Prometheus và Grafana"),
  P("Lệnh xdpfw serve cài đặt một Collector của thư viện Prometheus. Mỗi khi Prometheus gửi yêu cầu GET /metrics (mỗi giây một lần), Collector mở các map đã ghim, đọc giá trị, trả kết quả rồi đóng map. Exporter không có luồng nền và không lưu đệm, nên luôn đúng kể cả khi firewall bị gỡ và nạp lại. Các metric chính gồm ~xdpfw_up~ (firewall có đang được nạp hay không), ~xdpfw_packets_total~ và ~xdpfw_bytes_total~ theo nhãn action, ~xdpfw_rule_packets_total~ theo từng rule và ~xdpfw_rules~ theo loại rule. Exporter chỉ lắng nghe trên mạng quản trị, tách khỏi đường đo."),
  P("Bộ đếm trong kernel chỉ tăng, nên Grafana dùng hàm rate() của PromQL để đổi thành số gói mỗi giây, ví dụ ~sum by (action) (rate(xdpfw_packets_total[5s]))~. Dashboard “XDP Firewall” được cấu hình sẵn qua cơ chế provisioning của Grafana, gồm trạng thái nạp, chế độ gắn, số rule, đồ thị gói/giây và byte/giây theo action, và bảng mười rule bị khớp nhiều nhất (Hình 3.3)."),
  figSlot("Hình 3.3", "Dashboard Grafana khi firewall đang chặn flood từ attacker", "Chèn ảnh chụp dashboard Grafana lúc chạy bước 3 của demo"),
  H2("3.5. Môi trường lab"),
  P("Lab gồm sáu container trên ba mạng Docker (Hình 3.4); client và attacker được ghim vào CPU 0–3, fw-node vào CPU 4–7. Client và attacker nằm ở mạng ngoài net_ext, server ở mạng trong net_int; fw-node nối cả hai và bật chuyển tiếp IPv4, nên mọi traffic từ client và attacker tới server đều phải đi qua fw-node. Chương trình XDP được gắn lên interface của fw-node thuộc net_ext; vì Docker không cố định tên interface, script khởi động tìm interface theo địa chỉ 10.10.1.254. Prometheus và Grafana nằm ở mạng quản trị net_mgmt và chỉ được mở ra địa chỉ 127.0.0.1 của máy chủ."),
  fig(path.join(FIG, "f35_topo.png"), "Hình 3.4", "Topology của lab", 620),
  P("Hai mạng net_ext và net_int được khai báo *internal* nên không có đường ra ngoài máy chủ, bảo đảm traffic tấn công chỉ nằm trong lab cô lập như đề yêu cầu. Docker bật br_netfilter khi tạo mạng, khiến iptables của máy chủ xử lý thêm mọi frame qua bridge và chặn traffic giữa hai mạng internal, nên ~make up~ tắt tham số này sau khi tạo mạng. Lệnh ~make up~ nạp mô-đun kernel, build image, khởi động container và chờ tới khi web, Prometheus, Grafana đều sẵn sàng; trên máy thử nghiệm, từ một bản clone mới nó hoàn tất trong khoảng 40–55 giây khi image đã có sẵn. ~make down~ dỡ toàn bộ lab."),
  H2("3.6. Kiểm thử"),
  P("Hệ thống được kiểm thử ở ba tầng (Bảng 3.3). Tầng giữa dùng cơ chế BPF_PROG_TEST_RUN của kernel: test dựng gói bằng tay, đưa vào chương trình XDP thật đã qua verifier rồi kiểm tra action trả về và bộ đếm, không cần interface hay lab. Tầng cuối chạy trên lab và kiểm tra các tiêu chí của đặc tả: attacker bị chặn trong khi client vẫn truy cập được; rule có hiệu lực ngay và sau khi gỡ, attacker kết nối lại được sau 113 ms; bộ đếm drop_ip tăng đúng 1 000 sau 1 000 gói ping của attacker; giá trị trên /metrics khớp với CLI; mã thoát đúng với các đầu vào sai."),
  ...table("Bảng 3.3", "Kết quả kiểm thử", ["Tầng", "Công cụ", "Phạm vi", "Kết quả"], [
    ["Unit", "go test (internal/parse)", "CIDR, giao thức, port hợp lệ và không hợp lệ", "Đạt"],
    ["Chương trình BPF", "go test -tags bpftest (BPF_PROG_TEST_RUN)", "9 hàm test: IPv4, IPv6, ARP, gói cụt, IP options, ICMP, fragment, bộ đếm", "Đạt"],
    ["Chức năng trên lab", "tests/functional.sh", "26 kiểm tra theo kịch bản US1, US2", "26/26 đạt"],
  ], [2.2, 3.4, 4.6, 1.5]),
);

// ================= CHƯƠNG 4 =================
add(H1("CHƯƠNG 4. THỰC NGHIỆM VÀ ĐÁNH GIÁ", false), H2("4.1. Môi trường thực nghiệm"),
  P("Mọi phép đo chạy trên một máy tính xách tay với WSL2 (Bảng 4.1). Phiên bản công cụ, tham số kernel và mã image được script benchmark ghi tự động vào file ~env.txt~ trong thư mục kết quả. CPU nền khi không có tải là 2,2/800."),
  ...table("Bảng 4.1", "Môi trường đo", ["Thành phần", "Giá trị"], [
    ["CPU", "Intel Core i5-10300H @ 2,50 GHz, 8 vCPU cấp cho WSL2"], ["RAM (WSL2)", "8 GB"],
    ["Kernel", "6.18.40.1-microsoft-standard-WSL2"], ["Giao diện mạng", "veth (bridge của Docker)"],
    ["Công cụ", "clang 18.1.3; Go 1.23.4; bpftool 7.5.0; iptables 1.8.9 (legacy, nft); nftables 1.0.6; trafgen 0.6.8; Docker 29.10.0"],
  ], [2.5, 9]),
  H2("4.2. Phương pháp đo"),
  P("Bảng 4.2 liệt kê tám cấu hình được so sánh. Mọi cấu hình lọc cài cùng một danh sách rule chặn theo địa chỉ nguồn; baseline không lọc, làm mốc cho chi phí chuyển tiếp gói."),
  ...table("Bảng 4.2", "Tám cấu hình so sánh", ["Cấu hình", "Cài đặt", "Hook", "Tra cứu"], [
    ["baseline", "Không lọc", "—", "—"],
    ["xdp-native", "xdpfw load --mode native", "XDP (driver)", "LPM trie"],
    ["xdp-generic", "xdpfw load --mode generic", "XDP (generic)", "LPM trie"],
    ["ipt-legacy-raw", "iptables-legacy, bảng raw", "PREROUTING", "Chain tuyến tính"],
    ["ipt-legacy-filter", "iptables-legacy, bảng filter", "FORWARD", "Chain tuyến tính"],
    ["ipt-nft-raw", "iptables-nft, bảng raw", "PREROUTING", "Chain tuyến tính"],
    ["ipt-nft-filter", "iptables-nft, bảng filter", "FORWARD", "Chain tuyến tính"],
    ["nft-set", "nft set + chain ưu tiên raw", "PREROUTING", "Set có chỉ mục"],
  ], [2.6, 4, 2.4, 2.4]),
  P("Tải tấn công do trafgen sinh từ attacker: gói UDP 64 byte (Ethernet 14 + IPv4 20 + UDP 8 + 18 byte dữ liệu), một luồng, từ 10.10.1.66 tới cổng 9999 của server. Mỗi phép đo dùng một trong hai chế độ tải: không giới hạn tốc độ (*max*) hoặc cố định 200 000 gói/s (*fixed*)."),
  P("Một đặc điểm của veth quyết định cách đo. Khi container gửi gói qua veth, phần xử lý nhận ở đầu bên kia, gồm cả chương trình XDP và netfilter của fw-node, được thực hiện trên CPU của *bên gửi*, tức CPU của attacker, chứ không phải CPU đã ghim cho fw-node. Đo CPU riêng của fw-node vì vậy sẽ bỏ sót phần lớn chi phí lọc. Đề tài dùng các chỉ số bổ trợ nhau:"),
  B("**pps tối đa với một luồng gửi** (chế độ max): luồng gửi duy nhất vừa gửi vừa làm phần nhận và lọc, nên cấu hình lọc càng rẻ thì số gói/giây đạt được càng cao."),
  B("**CPU toàn hệ thống ở tải cố định** (chế độ fixed): tổng %sys + %irq + %soft của cả 8 CPU đo bằng mpstat, thang 0–800 (800 nghĩa là 8 CPU bận hoàn toàn). Chỉ số này không phụ thuộc gói được xử lý trên CPU nào."),
  B("**Thời gian chạy chương trình XDP mỗi gói** (ns/gói), đọc từ thống kê bpf_stats của kernel."),
  P("Số gói tới fw-node lấy từ bộ đếm rx_packets của interface, đọc trong cùng một lệnh với bộ đếm drop để tỉ lệ không bị lệch. Mỗi lần đo gồm 5 giây khởi động và 25 giây đo; mỗi điểm lặp 3 lần, vòng lặp lần đo đặt ngoài cùng để biến động theo thời gian chia đều cho mọi cấu hình; giữa các lần đo, mọi rule được gỡ sạch. Ở Đo 2, N rule gồm N − 1 địa chỉ ngẫu nhiên không khớp (seed cố định) và địa chỉ attacker ở cuối — trường hợp xấu nhất cho chain tuyến tính. Tổng cộng 264 lần đo, khoảng 2 giờ 25 phút."),
  H2("4.3. Đo 1 — Chi phí loại bỏ gói với 1 rule"),
  fig(path.join(RES, "drop_cost.png"), "Hình 4.1", "Chi phí loại bỏ gói với 1 rule: pps tối đa với một luồng gửi (trái) và CPU toàn hệ thống ở 200 000 gói/s (phải)", 600),
  ...table("Bảng 4.3", "Chi phí loại bỏ gói với 1 rule (trung bình ± độ lệch chuẩn, 3 lần đo)",
    ["Cấu hình", "pps tối đa, 1 luồng gửi", "CPU /800 ở 200 000 pps", "Gói bị loại ở 200 000 pps (pps)"],
    CFGS.map((c) => { const mx = get("drop_cost", c, 1, "max"), fx = get("drop_cost", c, 1, "fixed");
      return [c, pm(mx, "sent_pps", 0), cpuFixed(fx), nf(fx.dropped_pps_mean)]; }), [2.6, 3, 3, 2.6]),
  P("Hình 4.1 và Bảng 4.3 trình bày kết quả. Ở tải 200 000 gói/s, mọi cấu hình lọc đều loại bỏ toàn bộ gói tấn công và giảm mạnh CPU so với baseline (81,1/800), vì gói bị loại không còn phải định tuyến và chuyển tiếp tới server. Hai chế độ XDP tốn khoảng 31,5/800. Tuy nhiên XDP *không* phải cấu hình rẻ nhất: ipt-legacy-raw chỉ tốn 27,8/800 và đạt pps tối đa cao nhất (khoảng 788 000 gói/s so với khoảng 685 000 của XDP native). Các cấu hình đặt rule ở bảng filter tốn nhiều nhất (44,3 và 52,6/800), vì gói chỉ bị loại sau conntrack và quyết định định tuyến. Backend nft tốn hơn legacy ở cả hai vị trí. nft-set có CPU tương đương ipt-nft-raw ở tải cố định (37,1 so với 37,9/800) vì cùng vị trí hook, nhưng pps tối đa thấp hơn (khoảng 580 000 so với 768 000): với một rule, tra một set có chi phí cố định cao hơn một phép so sánh địa chỉ đơn lẻ."),
  P("Việc XDP không vượt trội được giải thích bằng Hình 2.1. Lợi thế chính của XDP là loại bỏ gói *trước khi cấp phát skb*. Trên veth, gói tới fw-node vốn đã là một skb do bên gửi cấp phát, nên lợi thế này không tồn tại. Hơn nữa, để chạy XDP native, driver veth phải chuyển skb sang dạng xdp_buff và có thể phải sao chép lại gói để có đủ khoảng trống đầu gói (headroom) mà XDP yêu cầu, một chi phí mà bảng raw không có. Trên card mạng vật lý có driver hỗ trợ XDP, kết quả được kỳ vọng khác; đây là hạn chế quan trọng nhất của môi trường thực nghiệm."),
  P("Riêng baseline có độ lệch chuẩn lớn (± 16,0) và tốc độ gửi thực tế khoảng 219 000 gói/s do trafgen không giữ đúng tốc độ khi phía nhận tốn nhiều CPU, nên chỉ dùng làm mốc tham khảo."),
  H2("4.4. Đo 2 — Mở rộng theo số rule"),
  fig(path.join(RES, "rule_scaling.png"), "Hình 4.2", "Mở rộng theo số rule (rule khớp đặt cuối): pps tối đa, CPU ở 200 000 gói/s và thời gian chạy chương trình XDP mỗi gói", 620),
  ...table("Bảng 4.4", "CPU /800 ở tải 200 000 gói/s theo số rule (trung bình ± độ lệch chuẩn)", RH,
    NOBASE.map((c) => [c, ...RULES.map((n) => cpuFixed(get("rule_scaling", c, n, "fixed")))]), [2.4, 2.2, 2.2, 2.6, 2.6]),
  P("Đây là phép đo cho thấy khác biệt rõ nhất (Hình 4.2, Bảng 4.4). Với cả bốn cấu hình iptables, pps tối đa giảm nhanh khi số rule tăng: từ khoảng 400 000–590 000 gói/s ở 10 rule xuống còn khoảng 16 000–19 000 gói/s ở 10 000 rule, tức giảm khoảng 25–30 lần. Từ 1 000 rule trở lên, các cấu hình này không còn xử lý kịp tải 200 000 gói/s (chỉ đạt 113 000–162 000 gói/s ở 1 000 rule) và CPU bão hòa ở khoảng 100/800, tương đương một nhân bận hoàn toàn — chính là nhân chạy luồng gửi. Nguyên nhân là mỗi gói phải được so khớp với toàn bộ N − 1 rule không khớp trước khi tới rule của attacker ở cuối chain."),
  P("Ngược lại, XDP và nft-set gần như không đổi. pps tối đa của XDP native chỉ giảm khoảng 7% (535 000 → 500 000 gói/s), của nft-set khoảng 3%. CPU ở tải cố định của XDP native tăng từ 41,8 lên 48,6/800 (+16%), XDP generic từ 42,6 lên 48,1/800 (+13%); nft-set tăng khoảng 2%. Thời gian chạy chương trình XDP tăng từ khoảng 69 lên 149 ns/gói (biểu đồ bên phải của Hình 4.2), và ngay ở 10 rule CPU của XDP đã cao hơn so với 1 rule ở Đo 1 (41,8 so với 31,5/800): LPM trie không phải cấu trúc O(1) — khi có nhiều tiền tố, mỗi lần tra phải đi qua nhiều nút hơn, với nhiều lần truy cập bộ nhớ khó dự đoán hơn. Dù vậy, mức tăng này rất nhỏ so với sự suy giảm của chain tuyến tính."),
  P("Kết hợp với Đo 1, kết quả tách được hai yếu tố nêu ở mục 2.2: trên veth, vị trí hook chỉ tạo khác biệt nhỏ, còn cấu trúc dữ liệu tra cứu quyết định khả năng mở rộng — nft-set chạy ở hook netfilter như iptables nhưng mở rộng tốt không kém XDP."),
  H2("4.5. Đo 3 — Ảnh hưởng tới traffic hợp lệ"),
  fig(path.join(RES, "legit_impact.png"), "Hình 4.3", "Traffic hợp lệ của client: throughput TCP (iperf3) và RTT p99 (ping), khi không có và có flood 200 000 gói/s", 600),
  ...table("Bảng 4.5", "Traffic hợp lệ của client (trung bình 3 lần đo)",
    ["Cấu hình", "Throughput TCP, không flood (Mbit/s)", "Throughput TCP, có flood (Mbit/s)", "RTT p99 không flood (ms)", "RTT p99 có flood (ms)"],
    CFGS.map((c) => { const a = get("legit_impact", c, 1, "none"), b = get("legit_impact", c, 1, "fixed");
      return [c, nf(a.legit_mbps_mean), nf(b.legit_mbps_mean), nf(a.rtt_p99_ms_mean, 3), nf(b.rtt_p99_ms_mean, 3)]; }), [2.6, 2.4, 2.4, 1.9, 1.9]),
  P("Hình 4.3 và Bảng 4.5 trình bày kết quả. Ở mức flood 200 000 gói/s, traffic hợp lệ của client gần như không bị ảnh hưởng ở mọi cấu hình: RTT p99 đều dưới 0,4 ms, và throughput TCP của các cấu hình netfilter chỉ giảm khoảng 4–6% so với khi không có flood (baseline giảm khoảng 7%). Mức tải này mới chiếm một phần nhỏ năng lực của máy 8 CPU nên chưa gây nghẽn; muốn thấy rõ tác động lên người dùng hợp lệ cần tải lớn hơn nhiều hoặc phần cứng yếu hơn."),
  P("Kết quả đáng chú ý nhất là bản thân XDP làm giảm throughput TCP ngay cả khi không có flood: XDP native chỉ đạt khoảng 3,9 Gbit/s, XDP generic khoảng 13,3 Gbit/s, trong khi các cấu hình khác đạt khoảng 31–32 Gbit/s. Nguyên nhân nằm ở veth: chương trình XDP chỉ xử lý được gói nằm trong một bộ đệm, nên khi gắn XDP native, kernel tắt tính năng chia đoạn TCP (GSO/TSO) ở đầu bên kia của cặp veth và dòng TCP phải đi dưới dạng các gói cỡ MTU, số gói tăng nhiều lần; với XDP generic, các gói lớn phải được tuyến tính hóa trước khi chạy chương trình. Đây là chi phí của XDP trên veth mà người triển khai cần biết; trên card mạng vật lý, ảnh hưởng này phụ thuộc driver và cần được kiểm chứng riêng."),
  H2("4.6. Kịch bản demo"),
  P("Kịch bản demo (~docs/demo-script.md~, khoảng 10 phút) đi qua các bước: giới thiệu topology và traffic hợp lệ; attacker phát flood 200 000 gói/s; nạp XDP chặn attacker và quan sát số gói bị loại, CPU giảm trên ~lab/demo.sh watch~ và Grafana trong khi client vẫn tải được trang web; thêm/xóa rule khi flood đang diễn ra; so sánh iptables với XDP ở 10 000 rule. lab/demo.sh dùng lại đúng các hàm cấu hình của benchmark nên số liệu demo nhất quán với báo cáo. Video demo: [[link]]."),
  figSlot("Hình 4.4", "Lệnh lab/demo.sh watch trước và sau khi nạp XDP chặn attacker", "Chèn ảnh chụp màn hình bước 3 của demo"),
  H2("4.7. Thảo luận"),
  P("Câu hỏi đặt ra ban đầu là XDP có rẻ hơn iptables/nftables trong việc chống flood hay không. Trên môi trường veth, câu trả lời có hai mặt. Với ít rule, XDP không rẻ hơn bảng raw của netfilter, vì lợi thế loại bỏ gói trước khi cấp phát skb không tồn tại khi gói đến từ veth. Khi số rule lớn — tình huống thực tế khi chặn một botnet gồm hàng nghìn địa chỉ — XDP vượt xa iptables nhờ cấu trúc tra cứu, nhưng nftables set cũng đạt được điều đó. Nhận định “XDP nhanh hơn iptables” vì vậy cần được hiểu đúng: lợi thế đến từ hai nguồn khác nhau, và môi trường thực nghiệm này chỉ thể hiện được một trong hai. Bảng 4.6 đối chiếu kết quả với các tiêu chí thành công trong đặc tả."),
  ...table("Bảng 4.6", "Đối chiếu tiêu chí thành công", ["Tiêu chí", "Mục tiêu", "Kết quả", "Đạt"], [
    ["SC-001", "100% gói attacker bị loại, 0 gói client bị loại nhầm", "Test chức năng: 1 000/1 000 gói attacker bị loại; client không mất gói", "Đạt"],
    ["SC-002", "Rule có hiệu lực ≤ 1 s, client không mất gói", "113 ms; ping liên tục của client 0% mất gói", "Đạt"],
    ["SC-003", "Bộ đếm drop sai lệch 0", "drop_ip tăng đúng 1 000 / 1 000 gói", "Đạt"],
    ["SC-004", "Dashboard phản ánh thay đổi ≤ 5 s", "Thu thập và làm mới mỗi 1 s", "Đạt"],
    ["SC-005", "Dựng lab từ repo sạch ≤ 5 phút", "40–55 s (image có sẵn)", "Đạt"],
    ["SC-006", "Đủ 100% tổ hợp, ≥ 3 lần/điểm, ≤ 2 giờ", "88/88 tổ hợp, 264 lần đo; khoảng 2 giờ 25 phút (có thể rút ngắn bằng cách giảm thời gian mỗi lần đo)", "Chưa đạt (thời gian)"],
    ["SC-007", "CPU XDP native < ipt-legacy-filter, chênh lệch > độ lệch chuẩn", "31,5 ± 1,4 so với 44,3 ± 5,3 /800", "Đạt"],
    ["SC-008", "CPU firewall thay đổi ≤ 20% khi rule 10 → 10 000", "native +16%, generic +13%", "Đạt"],
    ["SC-009", "Demo ≤ 10 phút", "[[điền thời gian sau khi tập demo]]", "[[ ]]"],
  ], [1.4, 4, 4.2, 1.8]),
);

// ================= CHƯƠNG 5 =================
add(H1("CHƯƠNG 5. HẠN CHẾ VÀ HƯỚNG PHÁT TRIỂN", false), H2("5.1. Hạn chế của XDP"),
  B("Chỉ xử lý chiều vào; lọc chiều ra cần dùng hook TC (traffic control)."),
  B("Không có theo dõi kết nối sẵn có, nên lọc có trạng thái phải tự cài đặt bằng map."),
  B("Verifier giới hạn độ phức tạp của chương trình (stack 512 byte, vòng lặp phải có cận, giới hạn số lệnh được phân tích); gỡ lỗi khó hơn so với iptables."),
  B("Chế độ native cần driver hỗ trợ; chế độ generic chạy được mọi nơi nhưng mất lợi thế hiệu năng."),
  B("Trên veth, gắn XDP làm mất GSO/TSO, giảm throughput TCP hợp lệ khoảng 8 lần ở chế độ native."),
  H2("5.2. Hạn chế của môi trường thực nghiệm và của hệ thống"),
  B("Card mạng ảo veth trên WSL2: gói tới đã là skb, nên ưu thế chính của XDP không xuất hiện. Số liệu chỉ có giá trị so sánh tương đối giữa các cấu hình, không đại diện cho hiệu năng trên card mạng vật lý."),
  B("Bên gửi và bên nhận dùng chung một máy, phần xử lý nhận chạy trên CPU bên gửi, nên phải đo CPU toàn hệ thống; chỉ số này chịu nhiễu từ tiến trình nền."),
  B("trafgen không giữ chính xác tốc độ đặt trước khi chi phí phía nhận thay đổi, làm tăng độ lệch chuẩn ở một số điểm đo (baseline, ipt-nft-raw)."),
  B("Chỉ thử một luồng tấn công từ một địa chỉ nguồn; flood từ nhiều địa chỉ, phân tán trên nhiều CPU chưa được thử."),
  B("Chưa hỗ trợ IPv6, lọc có trạng thái và giới hạn tốc độ."),
  B("Rule chỉ tồn tại trong map của kernel: gỡ firewall hoặc khởi động lại máy làm mất toàn bộ rule; chưa có cơ chế lưu và nạp lại cấu hình."),
  H2("5.3. Hướng phát triển"),
  B("Giới hạn tốc độ theo địa chỉ nguồn bằng token bucket trên map LRU_HASH, để chống flood từ các địa chỉ chưa biết trước."),
  B("Bổ sung IPv6 (LPM trie với khóa 128 bit) và lọc chiều ra bằng TC-BPF."),
  B("Lặp lại phép đo trên card mạng vật lý hoặc máy ảo có driver hỗ trợ XDP native (ví dụ hv_netvsc trên Hyper-V) để kiểm chứng lợi thế trước khi cấp phát skb."),
  B("Thử XDP_REDIRECT và AF_XDP, hoặc mở rộng thành bộ cân bằng tải L4."),
  B("Tích hợp với hệ thống của nhóm khác, ví dụ gửi metric và sự kiện chặn về Grafana hoặc Wazuh dùng chung."),
);

// ================= CHƯƠNG 6 =================
add(H1("CHƯƠNG 6. KẾT LUẬN", false),
  P("Đề tài đã xây dựng một firewall XDP chống flood trên kernel Linux: chương trình XDP chặn theo địa chỉ/subnet nguồn và theo port đích, đếm gói theo kết quả và theo từng rule; công cụ xdpfw cho phép thay đổi rule khi đang chạy mà không gián đoạn; số liệu được hiển thị thời gian thực trên Grafana. Toàn bộ lab được dựng lại bằng một lệnh từ kho mã nguồn, và hệ thống được kiểm thử ở ba tầng."),
  P("Benchmark tám cấu hình cho thấy: (1) khi số rule lớn, XDP với LPM trie giữ hiệu năng gần như không đổi trong khi pps tối đa của iptables giảm khoảng 25–30 lần; (2) nftables set đạt khả năng mở rộng tương tự, cho thấy lợi thế này đến từ cấu trúc tra cứu; (3) trên veth, ưu thế về vị trí hook của XDP không xuất hiện và XDP còn làm giảm throughput TCP hợp lệ. Bài học chính về phương pháp là kết quả đo hiệu năng phụ thuộc mạnh vào môi trường: trên hạ tầng ảo hóa, cần hiểu đường đi của gói trong kernel để chọn đúng chỉ số đo và diễn giải kết quả một cách trung thực. Bước tiếp theo quan trọng nhất là lặp lại phép đo trên card mạng có hỗ trợ XDP native."),
);

// ================= TÀI LIỆU THAM KHẢO =================
add(H1("TÀI LIỆU THAM KHẢO", false));
[
  "T. Høiland-Jørgensen, J. D. Brouer, D. Borkmann, J. Fastabend, T. Herbert, D. Ahern, and D. Miller, “The eXpress Data Path: Fast Programmable Packet Processing in the Operating System Kernel,” in *Proc. ACM CoNEXT*, 2018.",
  "S. McCanne and V. Jacobson, “The BSD Packet Filter: A New Architecture for User-level Packet Capture,” in *Proc. USENIX Winter Conference*, 1993.",
  "P. Bosshart et al., “P4: Programming Protocol-Independent Packet Processors,” *ACM SIGCOMM Computer Communication Review*, vol. 44, no. 3, 2014.",
  "B. Gregg, *BPF Performance Tools*. Addison-Wesley, 2019.",
  "The Linux Kernel documentation, “BPF Documentation.” [Online]. Available: https://docs.kernel.org/bpf/",
  "Cilium Authors, “BPF and XDP Reference Guide.” [Online]. Available: https://docs.cilium.io/",
  "cilium/ebpf — Pure-Go library to read, modify and load eBPF programs. [Online]. Available: https://github.com/cilium/ebpf",
  "The netfilter.org project. [Online]. Available: https://www.netfilter.org/ ; nftables wiki: https://wiki.nftables.org/",
  "Mã nguồn đề tài. [Online]. Available: https://github.com/DucHuy03/Project-eBPF-XDP-The-next-generation-Network",
  "Katran — A high performance layer 4 load balancer. [Online]. Available: https://github.com/facebookincubator/katran",
  "A. Fabre, “L4Drop: XDP DDoS Mitigations,” Cloudflare Blog, 2018. [Online]. Available: https://blog.cloudflare.com/l4drop-xdp-ebpf-based-ddos-mitigations/",
].forEach((r, i) => body.push(new Paragraph({ indent: { left: 567, hanging: 567 }, spacing: { after: 80 }, children: [new TextRun({ text: `[${i + 1}]\t`, font: FONT, size: SZ }), ...runs(r)] })));

// ---------- document ----------
const doc = new Document({
  creator: "", title: "Báo cáo project giữa kỳ — XDP firewall",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: SZ }, paragraph: { spacing: { line: 312, lineRule: LineRuleType.AUTO, after: 120 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: "000000" },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 360 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 27, bold: true, color: "000000" },
        paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, italics: true, color: "000000" },
        paragraph: { spacing: { before: 160, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [{ reference: "bullet", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 300 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(OUT, b); console.log("wrote", OUT, b.length, "bytes"); });
