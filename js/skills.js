/* THƯ VIỆN SKILL — các Agent tự chọn và áp dụng skill phù hợp với từng việc.
   Nguồn skill:
   - builtin: skill do tác giả viết, đóng gói sẵn (js/skills-builtin.js)
   - claude-local: skill từ các plugin Claude trên máy (skills-local/claude-skills.json, tạo bằng nap-skill-tu-claude.ps1)
   - imported: skill người dùng tự nạp (SKILL.md, .zip/.skill, gói .ttdh-skills)
   Skill chỉ được dùng như HƯỚNG DẪN cho AI; các bước gọi công cụ/lệnh máy tính trong skill không chạy được trong ứng dụng. */

// Skill mặc định của từng phòng (luôn dùng khi skill đang bật)
const AGENT_DEFAULT_SKILLS = {
  director: ["prompt-master"],
  admin: ["viet-van-ban-theo-nghi-dinh-30", "viet-nhu-nguoi"],
  medical: ["viet-nhu-nguoi"],
  training: ["viet-nhu-nguoi"],
  media: ["viet-lach-nhu-nguoi-that"],
  qa: ["kiem-tra-loi-ai", "viet-van-ban-theo-nghi-dinh-30"],
};
const SKILL_STOP = new Set("cho cac nhung dung khi nguoi va cua la co mot de trong voi nay duoc the thi tren duoi theo tu vao ra hay hoac neu nhu da dang se ban toi minh use when user the and for with you your this that from into file files claude skill skills".split(" "));

const Skills = {
  list: [], state: {},
  toolBound(body) { return /mcp__|ToolSearch|AskUserQuestion|\bBash\b|run_in_terminal|computer-use|claude-in-chrome|npx |pip install|python3? [\w/.-]+\.py|```(bash|sh|powershell)/i.test(body); },
  parse(md, source, extra = {}) {
    let name = extra.name || "", desc = extra.description || "";
    const m = /^---\s*\r?\n([\s\S]*?)\r?\n---/.exec(md);
    if (m) {
      const n = /^name:\s*"?([^"\r\n]+)"?/m.exec(m[1]); if (n) name = name || n[1].trim();
      const d = /^description:\s*"?(.+?)"?\s*$/m.exec(m[1]); if (d) desc = desc || d[1].trim();
    }
    name = name || (extra.fallbackName || "skill-" + Date.now().toString(36));
    return { id: extra.id || name, name, description: desc, plugin: extra.plugin || "", author: extra.author || "", license: extra.license || "", body: md, source, tool: this.toolBound(md), refs: extra.refs || [] };
  },
  async load() {
    this.state = (await DB.kget("skillState")) || {};
    const map = new Map();
    for (const s of (typeof BUILTIN_SKILLS !== "undefined" ? BUILTIN_SKILLS : [])) map.set(s.id, { ...s, source: "builtin", tool: false });
    // gói skill từ Claude trên máy (chỉ có khi chạy bằng MO UNG DUNG.bat)
    if (location.hostname === "localhost" || location.protocol === "file:") {
      try {
        const r = await fetch("skills-local/claude-skills.json?ts=" + Date.now(), { cache: "no-store" });
        if (r.ok) { const pkg = await r.json(); for (const s of pkg.skills || []) if (!map.has(s.id)) map.set(s.id, this.parse(s.body, "claude-local", s)); }
      } catch { }
    }
    for (const s of (await DB.kget("importedSkills")) || []) map.set(s.id, { ...s, source: "imported" });
    this.list = [...map.values()].sort((a, b) => (a.source === "builtin" ? 0 : 1) - (b.source === "builtin" ? 0 : 1) || (a.plugin || "").localeCompare(b.plugin || "") || a.name.localeCompare(b.name));
  },
  isOn(s) { const v = this.state[s.id]; return v === undefined ? !s.tool && s.id !== "ai-agent-office-3d" : v; },
  async setOn(id, on) { this.state[id] = on; await DB.kset("skillState", this.state); },
  get(id) { return this.list.find(s => s.id === id); },
  enabled() { return this.list.filter(s => this.isOn(s)); },
  async importFiles(files) {
    const imported = (await DB.kget("importedSkills")) || [];
    let n = 0;
    const add = s => { const i = imported.findIndex(x => x.id === s.id); if (i >= 0) imported[i] = s; else imported.push(s); n++; };
    for (const f of files) {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      if (ext === "md") add(this.parse(await f.text(), "imported", { fallbackName: f.name.replace(/\.md$/i, "") }));
      else if (ext === "json" || ext === "ttdh-skills") {
        const pkg = JSON.parse(await f.text());
        for (const s of pkg.skills || (Array.isArray(pkg) ? pkg : [])) add(this.parse(s.body, "imported", s));
      } else if (ext === "zip" || ext === "skill") {
        const z = await Zip.read(await f.arrayBuffer());
        for (const nm of z.names.filter(x => /(^|\/)SKILL\.md$/i.test(x))) add(this.parse(await z.text(nm), "imported", { fallbackName: nm.split("/").slice(-2, -1)[0] || f.name }));
      }
    }
    await DB.kset("importedSkills", imported);
    await this.load();
    return n;
  },
  async removeImported(id) { const l = ((await DB.kget("importedSkills")) || []).filter(x => x.id !== id); await DB.kset("importedSkills", l); await this.load(); },
  tokens(text) {
    const w = fold(text).replace(/[-_/]/g, " ").split(/[^a-z0-9]+/).filter(x => x.length > 1);
    const uni = new Set(w.filter(x => x.length > 2 && !SKILL_STOP.has(x)));
    const bi = new Set(); for (let i = 0; i + 1 < w.length; i++) bi.add(w[i] + " " + w[i + 1]);
    return { uni, bi };
  },
  // Chọn skill cho một Agent theo nội dung việc + cấu hình dự án
  pick(text, agentId, project, max = 3) {
    const pool = project && project.skillMode === "custom" ? (project.skills || []).map(id => this.get(id)).filter(Boolean) : this.enabled();
    const chosen = new Map();
    const defs = (window.APP && APP.agents.find(a => a.id === agentId)?.skills) || AGENT_DEFAULT_SKILLS[agentId] || [];
    for (const id of defs) { const s = pool.find(x => x.id === id); if (s) chosen.set(s.id, { s, why: "mặc định của phòng" }); }
    const q = this.tokens(text);
    const scored = pool.filter(s => !chosen.has(s.id)).map(s => {
      const t = this.tokens(s.name + " " + s.description);
      let sc = 0; for (const b of q.bi) if (t.bi.has(b)) sc += 3; for (const u of q.uni) if (t.uni.has(u)) sc += 1;
      return { s, sc };
    }).filter(x => x.sc >= 5).sort((a, b) => b.sc - a.sc);
    for (const x of scored) { if (chosen.size >= max + defs.length) break; chosen.set(x.s.id, { s: x.s, why: "phù hợp nội dung (" + x.sc + ")" }); }
    return [...chosen.values()];
  },
  block(picked, budget) {
    if (!picked.length) return "";
    const per = Math.floor(budget / picked.length);
    let out = "\n\n## KỸ NĂNG (SKILL) ĐƯỢC TRANG BỊ CHO NHIỆM VỤ NÀY\nÁp dụng thuần thục các skill dưới đây khi phù hợp với yêu cầu. Chỉ dùng phần nguyên tắc, quy trình, tiêu chí nội dung; BỎ QUA mọi bước yêu cầu chạy công cụ, lệnh máy tính, đọc tệp tham chiếu hay gọi dịch vụ ngoài (ứng dụng này không có các công cụ đó). Không nhắc tên skill trong sản phẩm.\n";
    for (const { s } of picked) {
      let body = s.body.replace(/^---[\s\S]*?---\s*/, "").trim();
      if (body.length > per) body = body.slice(0, per) + "\n…(đã rút gọn)";
      out += `\n### Skill: ${s.name}\n${s.description ? "Mục đích: " + s.description + "\n" : ""}${body}\n`;
    }
    return out;
  },
};
