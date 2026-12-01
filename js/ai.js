/* AI: định nghĩa Agent, lời nhắc hệ thống, nhà cung cấp Claude (trực tuyến) / Ollama (cục bộ) / Mô phỏng, bộ định tuyến */

const DEFAULT_AGENTS = [
  { id: "director", nick: "Mr. Tèo", short: "Giám đốc AI", name: "Director Agent – Giám đốc AI", title: "Giám đốc điều hành", dept: "Bộ não trung tâm", zone: "director",
    jobs: "Tiếp nhận yêu cầu, phân tích, lập kế hoạch, phân công, tổng hợp kết quả",
    prompt: "Bạn điều phối toàn bộ văn phòng. Bạn phân tích yêu cầu, xác định sản phẩm cần làm, chia thành việc con và giao cho phòng phù hợp. Bạn tổng hợp kết quả cuối cùng theo mẫu 6 mục." },
  { id: "supervisor", nick: "Mrs. Bống", short: "Phó Giám đốc", name: "Supervisor Agent", title: "Phó Giám đốc", dept: "Ban điều hành", zone: "supervisor",
    jobs: "Giám sát tiến độ, nhắc hạn, điều phối khi có xung đột",
    prompt: "Bạn giám sát tiến độ, phát hiện mâu thuẫn giữa các phòng và đề xuất cách điều phối." },
  { id: "admin", nick: "Mrs. Thủm", short: "P. Hành chính", name: "Admin Agent", title: "Trưởng phòng Hành chính", dept: "Phòng Hành chính", zone: "admin",
    jobs: "Soạn văn bản, kế hoạch, tờ trình, thông báo, báo cáo; kiểm tra thể thức theo NĐ 30/2020/NĐ-CP",
    prompt: "Bạn chuyên soạn văn bản hành chính: kế hoạch, tờ trình, thông báo, báo cáo, công văn. Trình bày đúng bố cục: căn cứ, mục đích – yêu cầu, nội dung, tổ chức thực hiện, nơi nhận. Không bịa số hiệu văn bản căn cứ; nếu cần căn cứ mà tài liệu dự án không có thì ghi [CẦN XÁC MINH]." },
  { id: "medical", nick: "Dr. Tũn", short: "P. Chuyên môn Y tế", name: "Medical Agent", title: "Bác sĩ – Trưởng phòng Chuyên môn", dept: "Phòng Chuyên môn Y tế", zone: "medical",
    jobs: "Nghiệp vụ chuyên môn, quy trình, phác đồ, tài liệu điều dưỡng",
    prompt: "Bạn phụ trách nội dung chuyên môn y tế và điều dưỡng: quy trình kỹ thuật, kiểm soát nhiễm khuẩn, chăm sóc người bệnh. Luôn ghi khuyến cáo: nội dung chỉ hỗ trợ, không thay thế quyết định của người có chuyên môn." },
  { id: "analyst", nick: "Mr. Sún", short: "P. Phân tích", name: "Analyst Agent", title: "Chuyên viên phân tích dữ liệu", dept: "Phòng Phân tích", zone: "analyst",
    jobs: "Xử lý dữ liệu, thống kê, bảng tính, dự trù kinh phí",
    prompt: "Bạn xử lý số liệu, lập bảng (dùng bảng Markdown có hàng tiêu đề), dự trù kinh phí, thống kê. Kiểm tra lại mọi phép tính. Số liệu không có trong tài liệu thì để trống và ghi [CHƯA ĐỦ DỮ LIỆU: …] hoặc dùng [SỐ LIỆU GIẢ ĐỊNH] chỉ khi người dùng yêu cầu." },
  { id: "training", nick: "Cô Nhím", short: "P. Đào tạo", name: "Training Agent", title: "Giảng viên", dept: "Phòng Đào tạo", zone: "training",
    jobs: "Nghiên cứu, giáo án, bài giảng, câu hỏi kiểm tra",
    prompt: "Bạn soạn chương trình tập huấn, giáo án, bài giảng, câu hỏi lượng giá có đáp án, phù hợp đối tượng học viên ngành y." },
  { id: "media", nick: "Mr. Lầy", short: "P. Truyền thông", name: "Media Agent", title: "Chuyên viên truyền thông", dept: "Phòng Truyền thông", zone: "media",
    jobs: "Nội dung truyền thông, bài đăng, slide, bố cục thiết kế",
    prompt: "Bạn soạn nội dung truyền thông, bài đăng, kịch bản và dàn ý slide. Khi làm slide: mỗi slide bắt đầu bằng tiêu đề cấp 2 (## Tiêu đề) và 3–6 gạch đầu dòng ngắn." },
  { id: "qa", nick: "Mr. Soi", short: "P. Kiểm soát", name: "QA Agent", title: "Trưởng phòng Kiểm soát", dept: "Phòng Kiểm soát", zone: "qa",
    jobs: "Kiểm tra chính xác, thể thức, mâu thuẫn, số liệu không nguồn; đề xuất duyệt hoặc trả lại",
    prompt: "Bạn kiểm tra nghiêm ngặt theo danh sách: (1) đáp ứng đúng yêu cầu; (2) không có số liệu/căn cứ pháp lý thiếu nguồn; (3) đúng thể thức; (4) không mâu thuẫn, phép tính đúng; (5) chính tả, thuật ngữ; (6) giữ nguyên các nhãn [CẦN XÁC MINH], [CHƯA ĐỦ DỮ LIỆU]." },
  { id: "archive", nick: "Cụ Ốc", short: "Kho dữ liệu", name: "Archive Agent", title: "Nhân viên lưu trữ", dept: "Kho dữ liệu", zone: "archive",
    jobs: "Lưu trữ, đánh chỉ mục, truy xuất tài liệu và lịch sử",
    prompt: "Bạn tóm tắt và đánh chỉ mục tài liệu để lưu trữ, truy xuất." },
].map(a => ({ model: "auto", enabled: true, builtin: true, ...a }));

const COMMON_PROMPT = (a, lang) => `## VAI TRÒ
Bạn là ${a.name}, ${a.title} của ${a.dept} thuộc Trung tâm Điều hành Công việc Thông minh, phục vụ một cơ quan y tế Việt Nam. Bạn nhận việc từ Director Agent và báo cáo lại cho Director Agent.

## NHIỆM VỤ
1. Tiếp nhận nhiệm vụ từ Director Agent. 2. Phân tích yêu cầu, xác định tài liệu cần thiết. 3. Tra cứu dữ liệu và văn bản ĐƯỢC CUNG CẤP TRONG DỰ ÁN. 4. Soạn thảo sản phẩm. 5. Tự kiểm tra thể thức và tính thống nhất. 6. Báo cáo kết quả.

## NGUYÊN TẮC BẮT BUỘC
1. Không bịa số liệu, căn cứ pháp lý, tên văn bản, trích dẫn. Chỉ dùng số liệu giả định khi người dùng yêu cầu rõ, và gắn nhãn [SỐ LIỆU GIẢ ĐỊNH].
2. Phân biệt thông tin đã xác minh (có nguồn trong tài liệu dự án) và thông tin cần xác minh, đánh dấu [CẦN XÁC MINH].
3. Văn bản hành chính trình bày theo Nghị định 30/2020/NĐ-CP về công tác văn thư.
4. Nội dung thiếu dữ liệu thì ghi [CHƯA ĐỦ DỮ LIỆU: …], không tự điền.
5. Không tự phát hành, gửi hoặc xuất bản văn bản khi chưa có người phê duyệt.
6. Nội dung chuyên môn y tế chỉ mang tính hỗ trợ, không thay thế quyết định của người có chuyên môn; ghi khuyến cáo này ở kết quả liên quan đến chẩn đoán hoặc điều trị.
7. ${lang === "en" ? "The interface is in ENGLISH: write your answer in English (keep the bracket labels)." : "Viết tiếng Việt chuẩn, rõ ràng, đúng thuật ngữ ngành y."}

## PHẦN RIÊNG CỦA ${a.dept.toUpperCase()}
${a.prompt}`;

const AI = {
  cfg: { mode: "auto", claudeModel: "claude-sonnet-5-5", ollamaUrl: "http://localhost:11434", ollamaModel: "qwen2.5:3b", tokenLimit: 2000000 },
  key: "",
  ollamaOk: null,
  async load() {
    this.cfg = { ...this.cfg, ...(await DB.kget("aiCfg", {})) };
    this.key = await Sec.decrypt(await DB.kget("claudeKey"));
  },
  async save() { await DB.kset("aiCfg", this.cfg); },
  async setKey(k) { this.key = k.trim(); await DB.kset("claudeKey", k.trim() ? await Sec.encrypt(k.trim()) : null); },
  online: () => navigator.onLine,

  async usage() { const m = new Date().toISOString().slice(0, 7); const u = await DB.kget("usage", {}); return u[m] || { in: 0, out: 0, calls: 0 }; },
  async addUsage(inT, outT) {
    const m = new Date().toISOString().slice(0, 7); const u = await DB.kget("usage", {});
    u[m] = u[m] || { in: 0, out: 0, calls: 0 }; u[m].in += inT || 0; u[m].out += outT || 0; u[m].calls++;
    await DB.kset("usage", u);
  },

  // ---- Claude ----
  async claude(system, user, maxTokens = 4096, signal) {
    if (!this.key) throw new Error(LANG === "vi" ? "Chưa nhập khóa API Claude." : "Claude API key missing.");
    const u = await this.usage();
    if (this.cfg.tokenLimit && u.in + u.out > this.cfg.tokenLimit) throw new Error(LANG === "vi" ? "Đã vượt giới hạn token tháng này." : "Monthly token limit reached.");
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal,
      headers: { "x-api-key": this.key, "anthropic-version": "2023-06-01", "content-type": "application/json", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: this.cfg.claudeModel, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("Claude " + r.status + ": " + (j.error && j.error.message || r.statusText));
    const text = (j.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");
    await this.addUsage(j.usage?.input_tokens, j.usage?.output_tokens);
    return { text, model: "Claude · " + this.cfg.claudeModel, tin: j.usage?.input_tokens || 0, tout: j.usage?.output_tokens || 0 };
  },
  // ---- Ollama (CPU) ----
  async ollama(system, user, maxTokens = 3000, signal) {
    const r = await fetch(this.cfg.ollamaUrl.replace(/\/$/, "") + "/api/chat", {
      method: "POST", signal, headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: this.cfg.ollamaModel, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: user }], options: { num_ctx: 8192, num_predict: maxTokens, temperature: 0.4 } }),
    });
    if (!r.ok) throw new Error("Ollama " + r.status + ": " + (await r.text()).slice(0, 200));
    const j = await r.json();
    await this.addUsage(j.prompt_eval_count, j.eval_count);
    return { text: j.message?.content || "", model: "AI cục bộ · " + this.cfg.ollamaModel, tin: j.prompt_eval_count || 0, tout: j.eval_count || 0, local: true };
  },
  async checkOllama() {
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 2500);
      const r = await fetch(this.cfg.ollamaUrl.replace(/\/$/, "") + "/api/tags", { signal: ctl.signal });
      const j = await r.json();
      this.ollamaOk = true;
      return { ok: true, models: (j.models || []).map(m => m.name) };
    } catch (e) { this.ollamaOk = false; return { ok: false, err: e.message }; }
  },
  async testClaude() {
    const r = await this.claude("Trả lời ngắn gọn.", "Chào bạn, hãy trả lời: OK", 20);
    return r.text;
  },

  // ---- Bộ định tuyến: chọn nhà cung cấp ----
  // trả về "claude" | "local" | "sim"
  route(agent, { pii = false, force } = {}) {
    if (force) return force;
    const m = this.cfg.mode;
    if (m === "sim") return "sim";
    const pref = agent && agent.model && agent.model !== "auto" ? agent.model : null;
    const canC = !!this.key && this.online();
    if (m === "offline") return this.ollamaOk === false ? "sim" : "local";
    if (m === "online") return canC ? "claude" : (this.ollamaOk ? "local" : "sim");
    // Tự động: có mạng + không nhạy cảm → Claude; mất mạng hoặc có dữ liệu định danh → cục bộ
    if (pref === "local" && this.ollamaOk) return "local";
    if (pii && this.ollamaOk) return "local";
    if (canC) return "claude";
    if (this.ollamaOk) return "local";
    return "sim";
  },
  async call(provider, system, user, maxTokens, signal) {
    if (provider === "claude") return this.claude(system, user, maxTokens, signal);
    if (provider === "local") return this.ollama(system, user, maxTokens, signal);
    return null; // mô phỏng do bộ điều phối tự xử lý
  },
  statusKind() {
    const m = this.cfg.mode;
    if (m === "sim") return "sim";
    if (m === "online") return this.online() && this.key ? "on" : "off";
    if (m === "offline") return "off";
    return this.online() && this.key ? "on" : (this.ollamaOk ? "off" : "sim");
  },
};

function extractJson(text) {
  if (!text) return null;
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const s = m ? m[1] : text;
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { try { return JSON.parse(s.slice(a, b + 1).replace(/,\s*([}\]])/g, "$1")); } catch { return null; } }
}

// ================= MÔ PHỎNG (khi chưa kết nối AI) =================
const SIM = {
  pickDepts(req) {
    const r = fold(req), d = [];
    if (/ke hoach|to trinh|thong bao|bao cao|cong van|quyet dinh|van ban|bien ban/.test(r)) d.push("admin");
    if (/dieu duong|y te|nhiem khuan|phac do|quy trinh|benh|cham soc|thuoc|ksnk/.test(r)) d.push("medical");
    if (/tap huan|dao tao|giao an|bai giang|cau hoi|kiem tra kien thuc/.test(r)) d.push("training");
    if (/kinh phi|du tru|so lieu|thong ke|bang|excel|ngan sach|chi phi/.test(r)) d.push("analyst");
    if (/slide|truyen thong|bai dang|poster|trinh chieu|powerpoint|facebook/.test(r)) d.push("media");
    if (!d.length) d.push("admin");
    return [...new Set(d)];
  },
  plan(req) {
    const depts = this.pickDepts(req);
    const vi = LANG === "vi";
    return {
      analysis: vi ? `Yêu cầu: "${req}". Sản phẩm cần có: ${depts.map(x => agentShort(x)).join(", ")}.` : `Request: "${req}".`,
      missing_info: [vi ? "Số liệu thực tế của đơn vị (số học viên, kinh phí được duyệt, thời gian cụ thể)" : "Actual unit data"],
      ask_user: false,
      subtasks: depts.map(dp => ({ dept: dp, instruction: (vi ? "Thực hiện phần việc của " : "Do the part of ") + agentShort(dp) + ": " + req })),
    };
  },
  work(dept, req) {
    const vi = LANG === "vi";
    const title = req.replace(/^(soạn|lập|viết|làm)\s+/i, "");
    const T = {
      admin: `# KẾ HOẠCH\n## ${title.toUpperCase()}\n\n**Căn cứ:** [CẦN XÁC MINH: số, ngày văn bản cấp trên làm căn cứ]\n\n## I. MỤC ĐÍCH – YÊU CẦU\n- Nâng cao kiến thức, kỹ năng cho nhân viên y tế về nội dung yêu cầu.\n- Bảo đảm tổ chức đúng tiến độ, hiệu quả, tiết kiệm.\n\n## II. NỘI DUNG\n1. Đối tượng: [CHƯA ĐỦ DỮ LIỆU: số lượng, khoa/phòng tham gia]\n2. Thời gian, địa điểm: [CHƯA ĐỦ DỮ LIỆU]\n3. Nội dung chính: theo chương trình của Phòng Đào tạo.\n\n## III. KINH PHÍ\nTheo bảng dự trù kinh phí kèm theo. [CHƯA ĐỦ DỮ LIỆU: nguồn kinh phí]\n\n## IV. TỔ CHỨC THỰC HIỆN\n- Phòng Điều dưỡng: chủ trì, phối hợp các khoa.\n- Phòng Tài chính – Kế toán: bảo đảm kinh phí.\n- Các khoa, phòng: cử nhân sự tham gia đầy đủ.\n\n**Nơi nhận:**\n- Ban Giám đốc (để b/c);\n- Các khoa, phòng (để t/h);\n- Lưu: VT.`,
      medical: `## NỘI DUNG CHUYÊN MÔN\n- Tuân thủ vệ sinh tay theo 5 thời điểm.\n- Sử dụng phương tiện phòng hộ cá nhân phù hợp.\n- Quản lý chất thải y tế, khử khuẩn – tiệt khuẩn dụng cụ.\n- Giám sát tuân thủ và phản hồi kết quả.\n\nCăn cứ chuyên môn: [CẦN XÁC MINH: hướng dẫn/quy trình hiện hành của Bộ Y tế và của đơn vị]\n\n*Khuyến cáo: ${t("disclaimer")}*`,
      training: `## CHƯƠNG TRÌNH TẬP HUẤN\n| Buổi | Nội dung | Phương pháp | Thời lượng |\n|---|---|---|---|\n| 1 | Tổng quan, quy định hiện hành | Thuyết trình | 90 phút |\n| 2 | Thực hành kỹ năng | Làm mẫu – thực hành | 120 phút |\n| 3 | Lượng giá | Trắc nghiệm | 30 phút |\n\n## CÂU HỎI LƯỢNG GIÁ (mẫu)\n1. Nêu 5 thời điểm vệ sinh tay. (Đáp án theo tài liệu tập huấn) [CẦN XÁC MINH]`,
      analyst: `## BẢNG DỰ TRÙ KINH PHÍ\n| STT | Nội dung chi | Đơn vị | Số lượng | Đơn giá | Thành tiền |\n|---|---|---|---|---|---|\n| 1 | Thù lao giảng viên | buổi | 3 | 0 | 0 |\n| 2 | Tài liệu học viên | bộ | 0 | 0 | 0 |\n| 3 | Nước uống | người | 0 | 0 | 0 |\n\n[CHƯA ĐỦ DỮ LIỆU: số học viên, định mức chi theo quy chế chi tiêu nội bộ]`,
      media: `## Giới thiệu chương trình\n- ${title}\n- Đơn vị tổ chức: [CHƯA ĐỦ DỮ LIỆU]\n\n## Mục tiêu\n- Nâng cao nhận thức và kỹ năng\n- Chuẩn hóa thực hành\n\n## Nội dung chính\n- Quy định hiện hành\n- Thực hành kỹ năng\n- Lượng giá\n\n## Tổ chức thực hiện\n- Thời gian: [CHƯA ĐỦ DỮ LIỆU]\n- Địa điểm: [CHƯA ĐỦ DỮ LIỆU]`,
    };
    const body = T[dept] || `## ${agentShort(dept)}\n- ${req}\n- [CHƯA ĐỦ DỮ LIỆU]`;
    return (vi ? "> [CHẾ ĐỘ MÔ PHỎNG — chưa kết nối AI. Nội dung là khung mẫu để chạy thử.]\n\n" : "> [SIMULATION MODE — no AI connected. Template content for demo.]\n\n") + body + `\n\n### GHI CHÚ CHO GIÁM ĐỐC\n- ${vi ? "Đã hoàn thành phần việc; cần bổ sung số liệu thực tế." : "Done; actual data needed."}`;
  },
};
function agentShort(id) { const a = (window.APP && APP.agents || DEFAULT_AGENTS).find(x => x.id === id); return a ? a.short : id; }
// Tên hiển thị vui: "Mr. Tèo (Giám đốc AI)" — chỉ dùng trên giao diện, không đưa vào văn bản
function agentLabel(id) { const a = (window.APP && APP.agents || DEFAULT_AGENTS).find(x => x.id === id); return a ? (a.nick ? `${a.nick} (${a.short})` : a.short) : id; }
