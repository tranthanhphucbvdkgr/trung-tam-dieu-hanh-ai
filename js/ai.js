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
8. THỰC HIỆN TRỰC TIẾP YÊU CẦU: viết ra chính sản phẩm người dùng cần nhận (bài viết, văn bản, câu trả lời, bảng tính, giáo án, câu hỏi, nội dung slide…) với nội dung đầy đủ, cụ thể, dùng được ngay. KHÔNG thay sản phẩm bằng kế hoạch thực hiện, dàn ý, đề cương, hướng dẫn cách làm hay lời mô tả "sẽ làm gì" — trừ khi người dùng yêu cầu đúng loại đó.
9. BÁM SÁT YÊU CẦU: đáp ứng từng ý trong câu lệnh của người dùng; giữ đúng loại văn bản, chủ đề, đối tượng, độ dài, giọng văn, định dạng được nêu. Không tự đổi sang loại sản phẩm khác, không thêm phần người dùng không hỏi.

## PHẦN RIÊNG CỦA ${a.dept.toUpperCase()}
${a.prompt}`;

/* NHÀ CUNG CẤP AI TRỰC TUYẾN
   Gói trả phí dùng trên web của hãng (ChatGPT Plus, Gemini app, Claude Pro) KHÔNG cho ứng dụng khác dùng chung.
   Ứng dụng dùng KHÓA API của chính tài khoản người dùng (đăng nhập trang của hãng để tạo khóa),
   hoặc đăng nhập trực tiếp bằng tài khoản OpenRouter (OAuth PKCE). Gemini, Groq, OpenRouter (model ":free") có hạn mức miễn phí. */
const CLOUD = {
  puter: { name: "Đăng nhập tài khoản – ChatGPT · Claude · Gemini (qua Puter)", short: "Puter", icon: "🔓", free: true, login: true, keyUrl: "https://puter.com", def: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1", "gpt-5-mini", "claude-sonnet-4", "claude-3-5-sonnet", "gemini-2.5-flash", "gemini-2.0-flash", "deepseek-chat"],
    note: { vi: "Không cần khóa API: bấm Đăng nhập, tạo/đăng nhập tài khoản Puter miễn phí là dùng được các model ChatGPT, Claude, Gemini. Mỗi tài khoản có hạn mức dùng miễn phí do Puter cấp.", en: "No API key: sign in with a free Puter account to use ChatGPT, Claude and Gemini models within Puter's free allowance." } },
  web: { name: "Dùng trang ChatGPT / Claude / Gemini đang đăng nhập (sao chép – dán)", short: "Web", icon: "🌐", free: true, manual: true, keyUrl: "https://chatgpt.com", def: "", models: [],
    note: { vi: "Dùng chính tài khoản ChatGPT, Claude, Gemini (kể cả gói Plus/Pro) trên trang của hãng: ứng dụng soạn sẵn MỘT câu lệnh đầy đủ, bạn bấm mở trang AI, dán câu lệnh, rồi chép câu trả lời dán lại vào ứng dụng.", en: "Use your own ChatGPT/Claude/Gemini web account: the app prepares one full prompt, you paste it on the AI site and paste the answer back." } },
  gemini: { name: "Google Gemini", short: "Gemini", icon: "✨", free: true, keyUrl: "https://aistudio.google.com/apikey", ph: "AIza…", def: "gemini-2.5-flash", models: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    note: { vi: "Miễn phí trong hạn mức của Google AI Studio (giới hạn số lượt/phút và /ngày theo từng model). Đăng nhập tài khoản Google → Create API key.", en: "Free within Google AI Studio limits. Sign in with Google → Create API key." } },
  groq: { name: "Groq (Llama, Qwen…)", short: "Groq", icon: "⚡", free: true, keyUrl: "https://console.groq.com/keys", ph: "gsk_…", def: "llama-3.3-70b-versatile", base: "https://api.groq.com/openai/v1", models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    note: { vi: "Miễn phí trong hạn mức (rất nhanh). Đăng nhập GroqCloud → Create API Key.", en: "Free tier, very fast. Sign in to GroqCloud → Create API Key." } },
  openrouter: { name: "OpenRouter (nhiều model)", short: "OpenRouter", icon: "🔀", free: true, oauth: true, keyUrl: "https://openrouter.ai/settings/keys", ph: "sk-or-…", def: "", base: "https://openrouter.ai/api/v1", models: [],
    note: { vi: "Một tài khoản dùng được nhiều model (DeepSeek, Llama, Gemini, Qwen…). Model có đuôi “:free” là miễn phí trong hạn mức/ngày. Có thể đăng nhập trực tiếp bằng tài khoản, không cần chép khóa.", en: "One account, many models. Models ending in “:free” are free within daily limits. Supports direct account sign-in." } },
  openai: { name: "OpenAI (ChatGPT)", short: "ChatGPT", icon: "🟢", free: false, keyUrl: "https://platform.openai.com/api-keys", ph: "sk-…", def: "gpt-4o-mini", base: "https://api.openai.com/v1", models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
    note: { vi: "API tính phí theo lượng dùng (tách biệt với gói ChatGPT Plus). Đăng nhập platform.openai.com → API keys.", en: "Pay-as-you-go API (separate from ChatGPT Plus). Sign in to platform.openai.com → API keys." } },
  claude: { name: "Anthropic Claude", short: "Claude", icon: "☁️", free: false, keyUrl: "https://console.anthropic.com/settings/keys", ph: "sk-ant-…", def: "claude-sonnet-5-5", models: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-2", "claude-haiku-5-5"],
    note: { vi: "API tính phí theo lượng dùng (tách biệt với gói Claude Pro). Đăng nhập console.anthropic.com → API keys.", en: "Pay-as-you-go API (separate from Claude Pro). Sign in to console.anthropic.com → API keys." } },
};
const CLOUD_IDS = Object.keys(CLOUD);

const AI = {
  cfg: { mode: "auto", cloud: "puter", fallback: true, models: Object.fromEntries(CLOUD_IDS.map(p => [p, CLOUD[p].def])), ollamaUrl: "http://localhost:11434", ollamaModel: "qwen2.5:3b", tokenLimit: 2000000 },
  keys: {}, keyScope: {}, user: "",
  ollamaOk: null,
  get key() { return this.keys.claude || ""; },
  keyName(p, user) { return (p === "claude" ? "claudeKey" : "aiKey_" + p) + (user ? "@" + user : ""); },
  // user: tên đăng nhập — khóa riêng của người dùng được ưu tiên, nếu không có thì dùng khóa chung do Quản trị cài
  async load(user) {
    const s = await DB.kget("aiCfg", {});
    this.cfg = { ...this.cfg, ...s, models: { ...this.cfg.models, ...(s.models || {}) } };
    if (s.claudeModel && !(s.models || {}).claude) this.cfg.models.claude = s.claudeModel;
    if (!s.cloud && (await DB.kget("claudeKey"))) this.cfg.cloud = "claude"; // giữ thói quen cũ
    this.user = user && user !== OWNER_USER ? user : "";
    for (const p of CLOUD_IDS) {
      const own = this.user ? await Sec.decrypt(await DB.kget(this.keyName(p, this.user))) : "";
      const glob = await Sec.decrypt(await DB.kget(this.keyName(p)));
      this.keys[p] = own || glob || ""; this.keyScope[p] = own ? "own" : glob ? "global" : "";
    }
    await IMG.loadKey();
  },
  async save() { await DB.kset("aiCfg", this.cfg); },
  async setKey(p, k) {
    k = (k || "").trim();
    await DB.kset(this.keyName(p, this.user), k ? await Sec.encrypt(k) : null);
    await this.load(this.user || undefined);
  },
  hasCloud() { return CLOUD_IDS.some(p => this.keys[p]); },
  cloudOrder(pref) {
    // chế độ sao chép – dán chỉ dùng khi được chọn làm nơi ưu tiên, không dùng làm dự phòng
    const o = [...new Set([pref, this.cfg.cloud, ...CLOUD_IDS])].filter(p => p && CLOUD[p] && this.keys[p]).filter((p, i) => p !== "web" || i === 0);
    return this.cfg.fallback === false ? o.slice(0, 1) : o;
  },
  isManual() { return this.cloudOrder()[0] === "web"; },
  // ---- Puter.js: đăng nhập tài khoản, không cần khóa API ----
  loadPuter() {
    if (window.puter) return Promise.resolve();
    return this._pl || (this._pl = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "https://js.puter.com/v2/";
      s.onload = () => res(); s.onerror = () => { this._pl = null; rej(new Error(LANG === "vi" ? "Không tải được Puter (kiểm tra mạng)." : "Could not load Puter.")); };
      document.head.appendChild(s);
    }));
  },
  async loginPuter() {
    await this.loadPuter();
    if (!puter.auth.isSignedIn()) await puter.auth.signIn();
    let u = null; try { u = await puter.auth.getUser(); } catch { }
    await this.setKey("puter", "session:" + ((u && u.username) || "puter"));
    return u;
  },
  async logoutPuter() { try { if (window.puter) puter.auth.signOut(); } catch { } await this.setKey("puter", ""); },
  // ---- Sao chép – dán qua trang web AI ----
  manualAsk(system, user) {
    const vi = LANG === "vi";
    const prompt = `${system}\n\n=====\n\n${user}`;
    return new Promise((res, rej) => {
      const sites = [["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/new"], ["Gemini", "https://gemini.google.com/app"]];
      const m = modal(`<h3>🌐 ${vi ? "Gửi câu lệnh cho AI trên trang web" : "Send the prompt to a web AI"}</h3>
        <p class="small">${vi ? "<b>Bước 1:</b> bấm một nút dưới đây — câu lệnh được tự sao chép và trang AI mở ra (đăng nhập tài khoản của bạn nếu cần). <b>Bước 2:</b> dán (Ctrl+V) vào ô chat và gửi. <b>Bước 3:</b> chép toàn bộ câu trả lời, dán vào ô bên dưới rồi bấm Xong." : "Click a button (prompt is copied), paste it in the chat, then paste the answer below."}</p>
        <div class="row">${sites.map(([n, u]) => `<button class="btn gold" data-site="${u}">📋 ${vi ? "Chép & mở" : "Copy & open"} ${n} ↗</button>`).join("")}<button class="btn" id="mn_copy">📋 ${vi ? "Chỉ sao chép" : "Copy only"}</button></div>
        <details class="mt"><summary class="small muted">${vi ? "Xem câu lệnh" : "Show prompt"} (${prompt.length.toLocaleString()} ${vi ? "ký tự" : "chars"})</summary><textarea class="inp" rows="6" readonly style="font-size:.8em">${esc(prompt)}</textarea></details>
        <label class="f">${vi ? "Dán câu trả lời của AI vào đây" : "Paste the AI's answer here"}</label><textarea class="inp" id="mn_ans" rows="10"></textarea>
        <div class="actions"><button class="btn" id="mn_cancel">${t("cancel")}</button><button class="btn primary" id="mn_ok">✔ ${vi ? "Xong" : "Done"}</button></div>`, { wide: true });
      const copy = () => navigator.clipboard.writeText(prompt).then(() => toast(vi ? "Đã sao chép câu lệnh — dán vào ô chat của AI." : "Prompt copied.", "ok")).catch(() => { });
      $$("[data-site]", m.el).forEach(b => b.onclick = () => { copy(); window.open(b.dataset.site, "_blank", "noopener"); });
      $("#mn_copy", m.el).onclick = copy;
      $("#mn_cancel", m.el).onclick = () => { m.close(); const e = new Error(vi ? "Đã hủy bước sao chép – dán." : "Cancelled."); e.cancel = true; rej(e); };
      $("#mn_ok", m.el).onclick = () => { const a = $("#mn_ans", m.el).value.trim(); if (!a) return toast(vi ? "Chưa dán câu trả lời." : "No answer pasted.", "warn"); m.close(); res(a); };
    });
  },
  online: () => navigator.onLine,

  async usage() { const m = new Date().toISOString().slice(0, 7); const u = await DB.kget("usage", {}); return u[m] || { in: 0, out: 0, calls: 0 }; },
  async addUsage(inT, outT) {
    const m = new Date().toISOString().slice(0, 7); const u = await DB.kget("usage", {});
    u[m] = u[m] || { in: 0, out: 0, calls: 0 }; u[m].in += inT || 0; u[m].out += outT || 0; u[m].calls++;
    await DB.kset("usage", u);
  },

  // ---- AI trực tuyến: thử nhà cung cấp chính, hết lượt miễn phí / lỗi thì tự chuyển nhà cung cấp kế tiếp ----
  async cloud(system, user, maxTokens = 4096, signal, pref) {
    const vi = LANG === "vi";
    const order = this.cloudOrder(pref);
    if (!order.length) throw new Error(vi ? "Chưa đăng nhập / nhập khóa nhà cung cấp AI trực tuyến nào (Cài đặt → AI)." : "No online AI provider configured.");
    const u = await this.usage();
    if (this.cfg.tokenLimit && u.in + u.out > this.cfg.tokenLimit) throw new Error(vi ? "Đã vượt giới hạn token tháng này." : "Monthly token limit reached.");
    let last;
    for (let i = 0; i < order.length; i++) {
      try {
        const r = await this.callP(order[i], system, user, maxTokens, signal);
        await this.addUsage(r.tin, r.tout);
        return r;
      } catch (e) {
        if (e.name === "AbortError" || e.cancel) throw e;
        last = e;
        if (i < order.length - 1 && typeof toast === "function") toast(`${e.message.slice(0, 160)} → ${vi ? "chuyển sang" : "switching to"} ${CLOUD[order[i + 1]].short}`, "warn", 7000);
      }
    }
    throw last;
  },
  async claude(system, user, maxTokens, signal) { return this.cloud(system, user, maxTokens, signal, "claude"); },
  model(p) { return (this.cfg.models[p] || CLOUD[p].def || "").trim(); },
  apiErr(p, status, msg) {
    const vi = LANG === "vi";
    const hint = status === 429 ? (vi ? " (hết lượt miễn phí hoặc vượt giới hạn tốc độ — thử lại sau)" : " (free quota / rate limit reached)")
      : status === 401 || status === 403 || (status === 400 && /api.?key/i.test(msg)) ? (vi ? " (khóa sai, hết hạn hoặc chưa được cấp quyền)" : " (invalid key)")
      : status === 402 ? (vi ? " (tài khoản hết tín dụng — chọn model miễn phí)" : " (no credits — choose a free model)") : "";
    const e = new Error(`${CLOUD[p].short} ${status}: ${String(msg || "").slice(0, 200)}${hint}`); e.status = status; return e;
  },
  async callP(p, system, user, maxTokens = 4096, signal) {
    try { return await this.callP0(p, system, user, maxTokens, signal); }
    catch (e) {
      if (e.name === "AbortError" || e.cancel || e.status !== undefined) throw e;
      // lỗi mạng / CORS: trình duyệt không cho đọc phản hồi
      throw this.apiErr(p, 0, LANG === "vi" ? "không kết nối được (mất mạng, khóa sai, hoặc nhà cung cấp chặn truy cập trực tiếp từ trình duyệt" + (p === "openai" ? " — có thể dùng model GPT qua OpenRouter" : "") + ")" : "connection failed (offline, invalid key, or browser access blocked)");
    }
  },
  async callP0(p, system, user, maxTokens = 4096, signal) {
    const key = this.keys[p];
    let model = this.model(p);
    if (p === "web") {
      const text = await this.manualAsk(system, user);
      return { text, model: "Web AI (sao chép – dán)", tin: 0, tout: 0 };
    }
    if (p === "puter") {
      await this.loadPuter();
      if (!puter.auth.isSignedIn()) throw this.apiErr(p, 401, LANG === "vi" ? "chưa đăng nhập tài khoản" : "not signed in");
      let resp;
      try { resp = await puter.ai.chat([{ role: "system", content: system }, { role: "user", content: user }], { model, max_tokens: maxTokens }); }
      catch (e) { const er = e && (e.error || e); throw this.apiErr(p, /fund|quota|limit|credit/i.test(JSON.stringify(er)) ? 429 : 500, (er && (er.message || er.code)) || String(e)); }
      let text = resp && resp.message ? resp.message.content : resp;
      if (Array.isArray(text)) text = text.map(x => x.text || "").join("");
      text = String(text || "");
      if (!text) throw this.apiErr(p, 200, "empty");
      return { text, model: "Puter · " + model, tin: resp?.usage?.input_tokens || resp?.usage?.prompt_tokens || 0, tout: resp?.usage?.output_tokens || resp?.usage?.completion_tokens || 0 };
    }
    if (p === "openrouter" && !model) { model = (await this.listModels("openrouter"))[0] || "openrouter/auto"; this.cfg.models.openrouter = model; await this.save(); }
    if (p === "claude") {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal,
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw this.apiErr(p, r.status, j.error && j.error.message || r.statusText);
      return { text: (j.content || []).filter(b => b.type === "text").map(b => b.text).join("\n"), model: "Claude · " + model, tin: j.usage?.input_tokens || 0, tout: j.usage?.output_tokens || 0 };
    }
    if (p === "gemini") {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST", signal, headers: { "x-goog-api-key": key, "content-type": "application/json" },
        // model "thinking" tính cả token suy nghĩ vào giới hạn đầu ra → để rộng
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { temperature: 0.4, maxOutputTokens: Math.max(maxTokens * 2, 8192) } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw this.apiErr(p, r.status, j.error && j.error.message || r.statusText);
      const c = (j.candidates || [])[0] || {};
      const text = ((c.content || {}).parts || []).filter(x => x.text && !x.thought).map(x => x.text).join("");
      if (!text) throw this.apiErr(p, 200, (j.promptFeedback && j.promptFeedback.blockReason) || c.finishReason || "empty");
      return { text, model: "Gemini · " + model, tin: j.usageMetadata?.promptTokenCount || 0, tout: j.usageMetadata?.candidatesTokenCount || 0 };
    }
    // OpenAI / Groq / OpenRouter: cùng chuẩn chat/completions
    const body = { model, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
    if (p === "openai") body.max_completion_tokens = Math.max(maxTokens * 2, 4096); else { body.max_tokens = maxTokens; body.temperature = 0.4; }
    const headers = { authorization: "Bearer " + key, "content-type": "application/json" };
    if (p === "openrouter") { headers["HTTP-Referer"] = location.origin; headers["X-Title"] = "Trung tam Dieu hanh Cong viec Thong minh"; }
    const r = await fetch(CLOUD[p].base + "/chat/completions", { method: "POST", signal, headers, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw this.apiErr(p, r.ok ? (j.error.code || 500) : r.status, j.error && (j.error.message || j.error) || r.statusText);
    const text = ((j.choices || [])[0] || {}).message?.content || "";
    if (!text) throw this.apiErr(p, 200, "empty");
    return { text, model: CLOUD[p].short + " · " + (j.model || model), tin: j.usage?.prompt_tokens || 0, tout: j.usage?.completion_tokens || 0 };
  },
  // Danh sách model của tài khoản (OpenRouter: chỉ model miễn phí)
  async listModels(p) {
    const key = this.keys[p];
    if (p === "web") return [];
    if (p === "puter") {
      await this.loadPuter();
      try { const l = await puter.ai.listModels(); const ids = (l || []).map(m => typeof m === "string" ? m : m.id).filter(Boolean); if (ids.length) return ids; } catch { }
      return CLOUD.puter.models;
    }
    if (p === "gemini") {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
      const j = await r.json(); if (!r.ok) throw this.apiErr(p, r.status, j.error && j.error.message);
      return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent") && /gemini/.test(m.name) && !/embedding|image|tts|audio|live/.test(m.name)).map(m => m.name.replace(/^models\//, ""));
    }
    if (p === "claude") {
      const r = await fetch("https://api.anthropic.com/v1/models?limit=100", { headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } });
      const j = await r.json(); if (!r.ok) throw this.apiErr(p, r.status, j.error && j.error.message);
      return (j.data || []).map(m => m.id);
    }
    const r = await fetch(CLOUD[p].base + "/models", p === "openrouter" ? {} : { headers: { authorization: "Bearer " + key } });
    const j = await r.json(); if (!r.ok) throw this.apiErr(p, r.status, j.error && j.error.message);
    let d = j.data || [];
    if (p === "openrouter") {
      // chỉ model văn bản miễn phí; ưu tiên các dòng model mạnh, ngữ cảnh dài
      const good = /deepseek|llama-3\.3|llama-4|qwen|gemini|gemma|gpt-oss|mistral|kimi|glm|nemotron/;
      d = d.filter(m => m.pricing && +m.pricing.prompt === 0 && +m.pricing.completion === 0 && !/toolcall|guard|embed/.test(m.id)
        && (!m.architecture || ((m.architecture.output_modalities || ["text"]).join() === "text" && (m.architecture.input_modalities || ["text"]).includes("text"))))
        .sort((a, b) => (good.test(b.id) - good.test(a.id)) || ((b.context_length || 0) - (a.context_length || 0)));
    }
    if (p === "openai") d = d.filter(m => /^(gpt|o\d|chatgpt)/.test(m.id) && !/audio|realtime|tts|transcribe|image|search|embedding|instruct/.test(m.id));
    if (p === "groq") d = d.filter(m => !/whisper|tts|guard|playai/.test(m.id));
    return d.map(m => m.id);
  },
  // Đăng nhập bằng tài khoản OpenRouter (OAuth PKCE) — không cần chép khóa
  async loginOpenRouter() {
    const v = b64u.enc(crypto.getRandomValues(new Uint8Array(32)));
    const ch = b64u.enc(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
    const cb = location.origin + location.pathname.replace(/index\.html$/, "") + "?orcb=1";
    const url = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(cb)}&code_challenge=${ch}&code_challenge_method=S256`;
    return new Promise((res, rej) => {
      const bc = new BroadcastChannel("ttdh-or");
      const w = window.open(url, "or_login", "width=560,height=760");
      if (!w) { bc.close(); return rej(new Error(LANG === "vi" ? "Trình duyệt chặn cửa sổ bật lên — hãy cho phép rồi thử lại." : "Popup blocked.")); }
      const timer = setTimeout(() => { bc.close(); rej(new Error("timeout")); }, 10 * 60000);
      bc.onmessage = async ev => {
        if (!ev.data || !ev.data.code) return;
        clearTimeout(timer); bc.close();
        try {
          const r = await fetch("https://openrouter.ai/api/v1/auth/keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: ev.data.code, code_verifier: v, code_challenge_method: "S256" }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.key) throw this.apiErr("openrouter", r.status, j.error && j.error.message || "no key");
          await this.setKey("openrouter", j.key);
          res(true);
        } catch (e) { rej(e); }
      };
    });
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
  async testCloud(p) {
    const r = await this.callP(p, "Trả lời ngắn gọn.", "Chào bạn, hãy trả lời đúng một từ: OK", 30);
    return r.model + " → " + r.text;
  },

  // ---- Bộ định tuyến: chọn nhà cung cấp ----
  // trả về "cloud" | "local" | "sim"
  route(agent, { pii = false, force } = {}) {
    if (force) return force;
    const m = this.cfg.mode;
    if (m === "sim") return "sim";
    const pref = agent && agent.model && agent.model !== "auto" ? agent.model : null;
    const canC = this.hasCloud() && this.online();
    if (m === "offline") return this.ollamaOk === false ? "sim" : "local";
    if (m === "online") return canC ? "cloud" : (this.ollamaOk ? "local" : "sim");
    // Tự động: có mạng + không nhạy cảm → AI trực tuyến; mất mạng hoặc có dữ liệu định danh → cục bộ
    if (pref === "local" && this.ollamaOk) return "local";
    if (pii && this.ollamaOk) return "local";
    if (canC) return "cloud";
    if (this.ollamaOk) return "local";
    return "sim";
  },
  async call(provider, system, user, maxTokens, signal, agent) {
    if (provider === "cloud" || provider === "claude") return this.cloud(system, user, maxTokens, signal, agent && CLOUD[agent.model] ? agent.model : null);
    if (provider === "local") return this.ollama(system, user, maxTokens, signal);
    return null; // mô phỏng do bộ điều phối tự xử lý
  },
  statusKind() {
    const m = this.cfg.mode;
    if (m === "sim") return "sim";
    if (m === "online") return this.online() && this.hasCloud() ? "on" : "off";
    if (m === "offline") return "off";
    return this.online() && this.hasCloud() ? "on" : (this.ollamaOk ? "off" : "sim");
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
    if (/slide|truyen thong|bai dang|poster|trinh chieu|powerpoint|facebook|bthob|loi chuc|cau chuyen|kich ban|slogan|khau hieu/.test(r)) d.push("media");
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
    // Mô phỏng chỉ có khung mẫu cho kế hoạch tập huấn; yêu cầu khác thì nói rõ là chưa có AI để làm thật
    const isPlan = /ke hoach|tap huan|dao tao/.test(fold(req));
    if (!isPlan) return (vi ? `> [CHẾ ĐỘ MÔ PHỎNG — chưa kết nối AI nên chưa thể thực hiện thật yêu cầu: “${req}”]\n\n# ${title}\n\n[CHƯA ĐỦ DỮ LIỆU: cần kết nối AI để viết nội dung. Vào Cài đặt → AI, bấm “Đăng nhập” (tài khoản Puter / ChatGPT / Claude / Gemini) rồi chạy lại nhiệm vụ.]`
      : `> [SIMULATION MODE — no AI connected]\n\n# ${title}\n\n[Connect an AI account in Settings → AI and run again.]`) + `\n\n### GHI CHÚ CHO GIÁM ĐỐC\n- ${vi ? "Chưa có AI." : "No AI."}`;
    const body = T[dept] || `## ${agentShort(dept)}\n- ${req}\n- [CHƯA ĐỦ DỮ LIỆU]`;
    return (vi ? "> [CHẾ ĐỘ MÔ PHỎNG — chưa kết nối AI. Nội dung là khung mẫu để chạy thử.]\n\n" : "> [SIMULATION MODE — no AI connected. Template content for demo.]\n\n") + body + `\n\n### GHI CHÚ CHO GIÁM ĐỐC\n- ${vi ? "Đã hoàn thành phần việc; cần bổ sung số liệu thực tế." : "Done; actual data needed."}`;
  },
};
// ================= TẠO HÌNH ẢNH =================
// Thứ tự tự động: tài khoản Puter (đã đăng nhập) → Gemini (khóa API) → OpenAI (khóa API) → Pollinations (miễn phí, không cần tài khoản)
const IMG = {
  sources: {
    puter: { vi: "🔓 Tài khoản AI (Puter)", en: "AI account (Puter)" },
    gemini: { vi: "✨ Gemini (khóa API)", en: "Gemini (API key)" },
    openai: { vi: "🟢 OpenAI (khóa API)", en: "OpenAI (API key)" },
    free: { vi: "🌸 Pollinations (khóa miễn phí)", en: "Pollinations (free key)" },
  },
  polKey: "",
  async loadKey() { this.polKey = (await Sec.decrypt(await DB.kget("aiKey_pollinations"))) || ""; },
  async setPolKey(k) { k = (k || "").trim(); await DB.kset("aiKey_pollinations", k ? await Sec.encrypt(k) : null); this.polKey = k; },
  available() { return Object.keys(this.sources).filter(s => s === "free" ? !!this.polKey : !!AI.keys[s]); },
  sizes: { square: [1024, 1024], wide: [1344, 768], tall: [768, 1344] },
  async toBlob(src) { const r = await fetch(src); if (!r.ok) throw new Error("HTTP " + r.status); const b = await r.blob(); if (!/^image\//.test(b.type)) throw new Error(LANG === "vi" ? "Máy chủ không trả về hình ảnh." : "Not an image."); return b; },
  b64Blob(b64, type = "image/png") { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Blob([u8], { type }); },
  async gen(prompt, { size = "square", source = "auto" } = {}) {
    const order = source === "auto" ? this.available() : [source];
    let last;
    for (const s of order) {
      try { const blob = await this.one(s, prompt, size); return { blob, source: s }; }
      catch (e) { last = e; console.warn("IMG", s, e); if (source === "auto" && typeof toast === "function") toast(`${this.sources[s][LANG === "vi" ? "vi" : "en"]}: ${String(e.message || e).slice(0, 120)}`, "warn", 5000); }
    }
    throw last || new Error(LANG === "vi" ? "Chưa có nguồn tạo ảnh — mở mục 🔑 Nguồn tạo ảnh để đăng nhập tài khoản AI hoặc nhập khóa." : "No image source configured.");
  },
  async one(s, prompt, size) {
    const [w, h] = this.sizes[size] || this.sizes.square;
    if (s === "puter") {
      await AI.loadPuter();
      if (!puter.auth.isSignedIn()) throw new Error(LANG === "vi" ? "chưa đăng nhập" : "not signed in");
      let img;
      try { img = await puter.ai.txt2img(prompt); } catch (e) { throw new Error((e && (e.message || (e.error && e.error.message))) || String(e)); }
      return this.toBlob(img.src || img);
    }
    if (s === "gemini") {
      const model = AI.cfg.imgGemini || "gemini-2.5-flash-image";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "x-goog-api-key": AI.keys.gemini, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt + (size === "wide" ? " (khổ ngang 16:9)" : size === "tall" ? " (khổ dọc 9:16)" : "") }] }], generationConfig: { responseModalities: ["IMAGE", "TEXT"] } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error("Gemini " + r.status + ": " + (j.error && j.error.message || ""));
      const part = (((j.candidates || [])[0] || {}).content || {}).parts?.find(p => p.inlineData);
      if (!part) throw new Error(LANG === "vi" ? "Gemini không trả về ảnh." : "No image returned.");
      return this.b64Blob(part.inlineData.data, part.inlineData.mimeType);
    }
    if (s === "openai") {
      const r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: "Bearer " + AI.keys.openai, "content-type": "application/json" },
        body: JSON.stringify({ model: AI.cfg.imgOpenai || "gpt-image-1", prompt, size: size === "wide" ? "1536x1024" : size === "tall" ? "1024x1536" : "1024x1024", n: 1 }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error("OpenAI " + r.status + ": " + (j.error && j.error.message || ""));
      const d = (j.data || [])[0] || {};
      return d.b64_json ? this.b64Blob(d.b64_json) : this.toBlob(d.url);
    }
    // Pollinations: khóa miễn phí lấy tại enter.pollinations.ai (đăng nhập tài khoản)
    if (!this.polKey) throw new Error(LANG === "vi" ? "chưa có khóa Pollinations" : "no Pollinations key");
    const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt.slice(0, 1500))}?width=${w}&height=${h}&nologo=true&seed=${(Math.random() * 1e6) | 0}`;
    const r = await fetch(url, { headers: { authorization: "Bearer " + this.polKey } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error("Pollinations " + r.status + ": " + ((j.error && j.error.message) || "").slice(0, 160)); }
    const b = await r.blob(); if (!/^image\//.test(b.type)) throw new Error(LANG === "vi" ? "Máy chủ không trả về hình ảnh." : "Not an image.");
    return b;
  },
  // Dùng AI văn bản viết lại mô tả thành câu lệnh vẽ tiếng Anh chi tiết (ảnh đẹp và đúng ý hơn)
  async enhance(desc, style) {
    if (!AI.hasCloud() || AI.isManual() || !navigator.onLine) return desc + (style ? ", " + style : "");
    try {
      const r = await AI.cloud("You write prompts for image generators. Reply with ONE English prompt only (max 90 words), no quotes, no explanation. Keep every requested element; any text that must appear in the image stays in its original language inside double quotes.", `Description: ${desc}\nStyle: ${style || "auto"}`, 300);
      return (r.text || "").trim().replace(/^["']|["']$/g, "") || desc;
    } catch { return desc + (style ? ", " + style : ""); }
  },
};

function agentShort(id) { const a = (window.APP && APP.agents || DEFAULT_AGENTS).find(x => x.id === id); return a ? a.short : id; }
// Tên hiển thị vui: "Mr. Tèo (Giám đốc AI)" — chỉ dùng trên giao diện, không đưa vào văn bản
function agentLabel(id) { const a = (window.APP && APP.agents || DEFAULT_AGENTS).find(x => x.id === id); return a ? (a.nick ? `${a.nick} (${a.short})` : a.short) : id; }
