/* Lõi: lưu trữ IndexedDB, bảo mật (băm mật khẩu, mã hóa khóa API), ZIP, đọc tài liệu, xuất Word/Excel/PowerPoint/PDF */

// ================= LƯU TRỮ =================
const DB = {
  db: null,
  stores: ["kv", "users", "projects", "docs", "tasks", "audit", "backups", "images"],
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("ttdh", 2); // v2: thêm kho hình ảnh
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const s of this.stores) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, s === "kv" ? undefined : { keyPath: "id" });
      };
      r.onsuccess = () => { this.db = r.result; this.db.onversionchange = () => this.db.close(); res(); };
      r.onerror = () => rej(r.error);
    });
  },
  _tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const tx = this.db.transaction(store, mode);
      const st = tx.objectStore(store);
      const req = fn(st);
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
    });
  },
  get(store, id) { return this._tx(store, "readonly", s => s.get(id)); },
  all(store) { return this._tx(store, "readonly", s => s.getAll()); },
  put(store, obj, key) { return this._tx(store, "readwrite", s => key !== undefined ? s.put(obj, key) : s.put(obj)); },
  del(store, id) { return this._tx(store, "readwrite", s => s.delete(id)); },
  clear(store) { return this._tx(store, "readwrite", s => s.clear()); },
  kget(k, def) { return this.get("kv", k).then(v => v === undefined ? def : v); },
  kset(k, v) { return this.put("kv", v, k); },
};

const uid = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const xesc = s => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmtTime = ts => ts ? new Date(ts).toLocaleString(LANG === "vi" ? "vi-VN" : "en-GB", { hour12: false }) : "";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
// Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu
const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

// ================= BẢO MẬT =================
const Sec = {
  ITER: 210000,
  async hash(pw, saltB64) {
    const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: this.ITER }, key, 256);
    return { salt: b64(salt), hash: b64(bits), algo: "PBKDF2-SHA256-" + this.ITER };
  },
  async verify(pw, rec) {
    if (!rec || !rec.salt) return false;
    const h = await this.hash(pw, rec.salt);
    // so sánh thời gian hằng
    let d = h.hash.length ^ rec.hash.length;
    for (let i = 0; i < Math.min(h.hash.length, rec.hash.length); i++) d |= h.hash.charCodeAt(i) ^ rec.hash.charCodeAt(i);
    return d === 0;
  },
  strong: pw => pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw),
  recoveryCode() {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const r = crypto.getRandomValues(new Uint8Array(12));
    let s = ""; r.forEach((v, i) => { s += abc[v % abc.length]; if (i === 3 || i === 7) s += "-"; });
    return s;
  },
  // Khóa thiết bị AES-GCM không xuất được, lưu trong IndexedDB (tương tự DPAPI: chỉ hồ sơ này giải mã được)
  async deviceKey() {
    let k = await DB.kget("deviceKey");
    if (!k) {
      k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      await DB.kset("deviceKey", k);
    }
    return k;
  },
  async encrypt(text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.deviceKey(), new TextEncoder().encode(text));
    return { iv: b64(iv), ct: b64(ct) };
  },
  async decrypt(o) {
    if (!o) return "";
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, await this.deviceKey(), unb64(o.ct));
      return new TextDecoder().decode(pt);
    } catch { return ""; }
  },
};

// ================= PHÁT HIỆN DỮ LIỆU ĐỊNH DANH NGƯỜI BỆNH =================
const PII = {
  rules: [
    { k: "CCCD/CMND", re: /\b\d{12}\b|\b\d{9}\b(?=\s*(?:cmnd|cccd))/gi },
    { k: "BHYT", re: /\b[A-Z]{2}\d{1}\d{2}\d{10}\b|\b[A-Z]{2}\d{13}\b/g },
    { k: "SĐT", re: /(?:\+84|\b0)(?:3|5|7|8|9)\d{8}\b/g },
    { k: "Họ tên", re: /(?:bệnh nhân|người bệnh|họ (?:và )?tên|BN|patient(?: name)?)\s*[:\-]?\s*(?:Ông|Bà|Anh|Chị|Cháu|Mr\.?|Mrs\.?|Ms\.?)?\s*([A-ZÀ-Ỹ][a-zà-ỹ]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]+){1,4})/g },
    { k: "Địa chỉ", re: /(?:địa chỉ|trú tại|thường trú|address)\s*[:\-]\s*[^\n,;]{6,80}/gi },
    { k: "Mã BN/HSBA", re: /(?:mã (?:bệnh nhân|BN|hồ sơ|HSBA|bệnh án)|số bệnh án)\s*[:\-]?\s*[A-Z0-9\-\/]{4,}/gi },
  ],
  scan(text) {
    const found = [];
    for (const r of this.rules) { const m = String(text).match(r.re); if (m) found.push({ k: r.k, n: m.length, ex: m[0].slice(0, 40) }); }
    return found;
  },
  mask(text) {
    let s = String(text), i = 0;
    for (const r of this.rules) s = s.replace(r.re, () => `[ẨN-${r.k.toUpperCase().replace(/[^A-ZĐ]/g, "")}-${++i}]`);
    return s;
  },
};

// ================= ZIP (đọc + ghi) =================
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

const Zip = {
  // Ghi ZIP kiểu "store" (không nén) — Office đọc được hoàn toàn
  make(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    const d = new Date();
    const dtime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const ddate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [name, content] of files) {
      const data = typeof content === "string" ? enc.encode(content) : content;
      const nm = enc.encode(name);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dtime, true); lh.setUint16(12, ddate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nm, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dtime, true); ch.setUint16(14, ddate, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nm.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nm);
      offset += 30 + nm.length + data.length;
    }
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)]);
  },
  async inflate(u8) {
    const ds = new DecompressionStream("deflate-raw");
    return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer());
  },
  async read(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("not zip");
    const n = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    const out = {};
    const dec = new TextDecoder();
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const raw = u8.subarray(ds, ds + csize);
      out[name] = { method, raw };
      p += 46 + nlen + xlen + clen;
    }
    return {
      names: Object.keys(out),
      async text(name) {
        const f = out[name]; if (!f) return null;
        const d = f.method === 0 ? f.raw : await Zip.inflate(f.raw);
        return dec.decode(d);
      },
    };
  },
};

// ================= ĐỌC TÀI LIỆU ĐẦU VÀO =================
const Reader = {
  xmlText(xml, paraTag, textTag) {
    const out = [];
    const paras = xml.split(new RegExp(`</${paraTag}>`));
    for (const p of paras) {
      const ts = [...p.matchAll(new RegExp(`<${textTag}(?: [^>]*)?>([^<]*)</${textTag}>`, "g"))].map(m => m[1]);
      if (p.includes("<w:tab/>")) { /* giữ đơn giản */ }
      const line = ts.join("");
      if (line.trim()) out.push(line);
    }
    const ta = document.createElement("textarea");
    return out.map(l => { ta.innerHTML = l; return ta.value; }).join("\n");
  },
  async docx(buf) {
    const z = await Zip.read(buf);
    const xml = await z.text("word/document.xml");
    // Bảng: thay ô bằng dấu |
    const x2 = xml.replace(/<\/w:tc>/g, "<w:r><w:t> | </w:t></w:r></w:tc>");
    return this.xmlText(x2, "w:p", "w:t");
  },
  async pptx(buf) {
    const z = await Zip.read(buf);
    const slides = z.names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    const out = [];
    for (const s of slides) out.push(`--- Slide ${s.match(/\d+/)[0]} ---\n` + this.xmlText(await z.text(s), "a:p", "a:t"));
    return out.join("\n\n");
  },
  async xlsx(buf) {
    const z = await Zip.read(buf);
    const ssx = await z.text("xl/sharedStrings.xml");
    const ta = document.createElement("textarea");
    const dec = s => { ta.innerHTML = s; return ta.value; };
    const ss = ssx ? [...ssx.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => dec([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x => x[1]).join(""))) : [];
    const sheets = z.names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort();
    const out = [];
    for (const sh of sheets) {
      const xml = await z.text(sh);
      out.push(`--- ${sh.replace("xl/worksheets/", "")} ---`);
      for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
        const cells = [...row[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(c => {
          const tt = /t="(\w+)"/.exec(c[1]); const v = /<v>([^<]*)<\/v>/.exec(c[2] || ""); const is = /<t[^>]*>([^<]*)<\/t>/.exec(c[2] || "");
          if (tt && tt[1] === "s" && v) return ss[+v[1]] ?? "";
          if (tt && tt[1] === "inlineStr" && is) return dec(is[1]);
          return v ? v[1] : "";
        });
        out.push("| " + cells.join(" | ") + " |");
      }
    }
    return out.join("\n");
  },
  async pdf(buf) {
    // Trích chữ cơ bản từ PDF (luồng FlateDecode, toán tử Tj/TJ). Không thay thế OCR.
    const u8 = new Uint8Array(buf);
    const s = new TextDecoder("latin1").decode(u8);
    const texts = [];
    const re = /stream\r?\n/g;
    let m;
    while ((m = re.exec(s))) {
      const start = m.index + m[0].length;
      const end = s.indexOf("endstream", start);
      if (end < 0) break;
      const dict = s.slice(Math.max(0, m.index - 400), m.index);
      let data = u8.subarray(start, end);
      try {
        if (/FlateDecode/.test(dict.slice(dict.lastIndexOf("<<")))) {
          const ds = new DecompressionStream("deflate");
          data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
        }
      } catch { continue; }
      const c = new TextDecoder("latin1").decode(data);
      if (!/T[Jj]/.test(c)) continue;
      let line = "";
      for (const op of c.matchAll(/\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^)\\]|\\.)*)\)\s*(?:Tj|'|")|(T\*|Td|TD|ET)/g)) {
        if (op[3]) { if (op[3] !== "Td" || line.length > 0) { if (line.trim()) texts.push(line); line = ""; } continue; }
        const str = op[1] !== undefined ? [...op[1].matchAll(/\(((?:[^)\\]|\\.)*)\)/g)].map(x => x[1]).join("") : op[2];
        line += str.replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\([nrtbf()\\])/g, (_, ch) => ({ n: "\n", r: "", t: "\t", b: "", f: "" }[ch] ?? ch));
      }
      if (line.trim()) texts.push(line);
    }
    let txt = texts.join("\n");
    try { txt = decodeURIComponent(escape(txt)); } catch { /* không phải UTF-8 */ }
    return txt;
  },
  async read(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const buf = await file.arrayBuffer();
    let text = "", warn = "";
    if (["txt", "md", "csv", "json", "html", "htm", "xml"].includes(ext)) text = new TextDecoder().decode(buf);
    else if (ext === "docx") text = await this.docx(buf);
    else if (ext === "xlsx") text = await this.xlsx(buf);
    else if (ext === "pptx") text = await this.pptx(buf);
    else if (ext === "pdf") { text = await this.pdf(buf); warn = t("pdfWarn"); }
    else if (["doc", "xls", "ppt"].includes(ext)) { warn = LANG === "vi" ? "Định dạng cũ (.doc/.xls/.ppt): hãy lưu lại thành .docx/.xlsx/.pptx rồi đưa vào." : "Legacy format: please re-save as .docx/.xlsx/.pptx."; }
    else if (["png", "jpg", "jpeg"].includes(ext)) { warn = LANG === "vi" ? "Ảnh được lưu kèm. Trích chữ (OCR) cần AI trực tuyến hoặc dán nội dung thủ công." : "Image stored. OCR needs online AI or manual text."; }
    else warn = t("readFail");
    return { text: text.replace(/\u0000/g, "").trim(), warn, ext, size: file.size };
  },
};

// ================= PHÂN TÍCH MARKDOWN ĐƠN GIẢN =================
function mdBlocks(md) {
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:\-|]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim()));
        i++;
      }
      i--;
      if (rows.length) blocks.push({ type: "table", rows });
      continue;
    }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) blocks.push({ type: "h", level: m[1].length, text: m[2] });
    else if ((m = /^\s*[-*•+]\s+(.*)$/.exec(l))) blocks.push({ type: "li", text: m[1] });
    else if ((m = /^\s*(\d+[.)])\s+(.*)$/.exec(l))) blocks.push({ type: "p", text: m[1] + " " + m[2] });
    else if (/^\s*(---+|\*\*\*+)\s*$/.test(l)) blocks.push({ type: "hr" });
    else if ((m = /^\s*>\s?(.*)$/.exec(l))) { if (m[1].trim()) blocks.push({ type: "quote", text: m[1].trim() }); }
    else if (l.trim()) blocks.push({ type: "p", text: l.trim() });
  }
  return blocks;
}
function inlineRuns(text) { // trả về [{t, b, i}]
  const out = [];
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|__([^_]+)__)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index) });
    if (m[2] || m[4]) out.push({ t: m[2] || m[4], b: 1 }); else out.push({ t: m[3], i: 1 });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ t: text.slice(last) });
  return out;
}
function mdToHtml(md) {
  const inl = s => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>")
    .replace(/\[((?:CẦN XÁC MINH|CHƯA ĐỦ DỮ LIỆU|SỐ LIỆU GIẢ ĐỊNH|NEEDS VERIFICATION|INSUFFICIENT DATA|ASSUMED DATA)[^\]]*)\]/g, '<span class="tag-warn">[$1]</span>');
  let h = "", inList = false;
  for (const b of mdBlocks(md)) {
    if (b.type !== "li" && inList) { h += "</ul>"; inList = false; }
    if (b.type === "h") h += `<h${Math.min(b.level + 1, 4)}>${inl(b.text)}</h${Math.min(b.level + 1, 4)}>`;
    else if (b.type === "li") { if (!inList) { h += "<ul>"; inList = true; } h += `<li>${inl(b.text)}</li>`; }
    else if (b.type === "table") h += "<table>" + b.rows.map((r, i) => "<tr>" + r.map(c => i === 0 ? `<th>${inl(c)}</th>` : `<td>${inl(c)}</td>`).join("") + "</tr>").join("") + "</table>";
    else if (b.type === "hr") h += "<hr>";
    else if (b.type === "quote") h += `<p class="muted"><i>${inl(b.text)}</i></p>`;
    else h += `<p>${inl(b.text)}</p>`;
  }
  if (inList) h += "</ul>";
  return h;
}

// ================= XUẤT TÀI LIỆU =================
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const Exporter = {
  coreXml(meta) {
    const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xesc(meta.title)}</dc:title><dc:creator>${xesc(meta.author)}</dc:creator>${meta.tags ? `<cp:keywords>${xesc(meta.tags)}</cp:keywords>` : ""}${meta.comments ? `<dc:description>${xesc(meta.comments)}</dc:description>` : ""}<cp:lastModifiedBy>${xesc(meta.author)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
  },
  appXml(meta) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>TRUNG TAM DIEU HANH CONG VIEC THONG MINH</Application><Company>${xesc(meta.company)}</Company></Properties>`;
  },
  rootRels(main) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="${main}"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${NS_REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  },
  ctCommon: `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>`,

  // ---------- WORD: khổ A4, Times New Roman 14, lề theo NĐ 30/2020 (trên 20, dưới 20, trái 30, phải 15 mm) ----------
  docx(md, meta) {
    const run = (r, extra = "") => `<w:r><w:rPr>${r.b ? "<w:b/>" : ""}${r.i ? "<w:i/>" : ""}${extra}</w:rPr><w:t xml:space="preserve">${xesc(r.t)}</w:t></w:r>`;
    const para = (text, { align = "both", b = false, i = false, sz = 0, after = 120, indent = 0, hang = 0, before = 0, runs = null } = {}) => {
      const rr = runs || inlineRuns(text);
      const ex = (sz ? `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` : "");
      return `<w:p><w:pPr><w:spacing w:before="${before}" w:after="${after}" w:line="300" w:lineRule="auto"/>${indent || hang ? `<w:ind w:left="${indent}" w:hanging="${hang}"/>` : ""}<w:jc w:val="${align}"/></w:pPr>${rr.map(r => run({ ...r, b: r.b || b, i: r.i || i }, ex)).join("")}</w:p>`;
    };
    let body = "";
    if (meta.adminForm) {
      const cell = (w, inner) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${inner}</w:tc>`;
      const today = new Date();
      const left = para((meta.parentOrg || "[CƠ QUAN CHỦ QUẢN]").toUpperCase(), { align: "center", after: 0, sz: 26 })
        + para((meta.company || "[TÊN ĐƠN VỊ]").toUpperCase(), { align: "center", b: true, after: 120, sz: 26 })
        + para(`Số:      /${meta.docCode || "KH"}-${meta.unitCode || "..."}`, { align: "center", after: 0, sz: 26 });
      const right = para("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { align: "center", b: true, after: 0, sz: 26 })
        + para("Độc lập - Tự do - Hạnh phúc", { align: "center", b: true, after: 120, sz: 28 })
        + para(`${meta.place || "........"}, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`, { align: "center", i: true, after: 0, sz: 28 });
      body += `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="3800"/><w:gridCol w:w="5560"/></w:tblGrid><w:tr>${cell(3800, left)}${cell(5560, right)}</w:tr></w:tbl>`;
      body += para("", { after: 120 });
    }
    let first = true;
    for (const b of mdBlocks(md)) {
      if (b.type === "h") {
        if (first && b.level <= 2) body += para(b.text.toUpperCase().replace(/\*\*/g, ""), { align: "center", b: true, sz: 28, after: 240, before: 120 });
        else body += para(b.text.replace(/\*\*/g, ""), { align: "left", b: true, after: 120, before: 120 });
      } else if (b.type === "li") body += para("", { runs: [{ t: "- " }, ...inlineRuns(b.text)], indent: 567, hang: 283 });
      else if (b.type === "table") {
        const cols = Math.max(...b.rows.map(r => r.length));
        const w = Math.floor(9360 / cols);
        body += `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>`
          + b.rows.map((r, ri) => `<w:tr>${Array.from({ length: cols }, (_, ci) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${para(r[ci] || "", { align: ri === 0 ? "center" : "left", b: ri === 0, after: 0, sz: 26 })}</w:tc>`).join("")}</w:tr>`).join("")
          + `</w:tbl>` + para("", { after: 0 });
      } else if (b.type === "hr") body += para("", { after: 60 });
      else if (b.type === "quote") body += para(b.text, { i: true, sz: 24 });
      else body += para(b.text, { indent: 0 });
      if (b.type !== "hr") first = false;
    }
    if (meta.draft) body = para("BẢN NHÁP – CHƯA PHÊ DUYỆT", { align: "right", i: true, sz: 22 }) + body;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${NS_REL}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${this.ctCommon}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`;
    return Zip.make([["[Content_Types].xml", ct], ["_rels/.rels", this.rootRels("word/document.xml")], ["docProps/core.xml", this.coreXml(meta)], ["docProps/app.xml", this.appXml(meta)], ["word/document.xml", doc], ["word/styles.xml", styles], ["word/_rels/document.xml.rels", docRels]]);
  },

  // ---------- EXCEL: mỗi bảng markdown thành một trang tính, tự thêm dòng TỔNG bằng công thức SUM ----------
  xlsx(md, meta) {
    let tables = mdBlocks(md).filter(b => b.type === "table").map(b => b.rows);
    if (!tables.length) tables = [[["Nội dung"], ...String(md).split("\n").filter(Boolean).map(l => [l])]];
    const colName = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    const num = v => { const s = String(v).replace(/\s/g, ""); if (!/^-?[\d.,]+%?$/.test(s) || !/\d/.test(s)) return null; let n = s.replace(/%$/, ""); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n)) n = n.replace(/,/g, ""); else n = n.replace(",", "."); const f = parseFloat(n); return isNaN(f) ? null : (s.endsWith("%") ? f / 100 : f); };
    const sheets = tables.map((rows, ti) => {
      const cols = Math.max(...rows.map(r => r.length));
      let x = "";
      rows.forEach((r, ri) => {
        x += `<row r="${ri + 1}">`;
        for (let ci = 0; ci < cols; ci++) {
          const v = (r[ci] ?? "").replace(/\*\*/g, ""), ref = colName(ci) + (ri + 1);
          const n = ri > 0 ? num(v) : null;
          x += n !== null ? `<c r="${ref}" s="2"><v>${n}</v></c>` : `<c r="${ref}" t="inlineStr" s="${ri === 0 ? 1 : 2}"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
        }
        x += "</row>";
      });
      const numericCols = [];
      for (let ci = 1; ci < cols; ci++) if (rows.length > 2 && rows.slice(1).every(r => num(r[ci] ?? "") !== null)) numericCols.push(ci);
      if (numericCols.length) {
        const rr = rows.length + 1;
        x += `<row r="${rr}"><c r="A${rr}" t="inlineStr" s="3"><is><t>TỔNG CỘNG</t></is></c>`;
        for (let ci = 1; ci < cols; ci++) { const L = colName(ci); x += numericCols.includes(ci) ? `<c r="${L}${rr}" s="3"><f>SUM(${L}2:${L}${rows.length})</f></c>` : `<c r="${L}${rr}" s="3"/>`; }
        x += "</row>";
      }
      const widths = Array.from({ length: cols }, (_, ci) => Math.min(60, Math.max(10, ...rows.map(r => String(r[ci] ?? "").length + 2))));
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${NS_REL}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${x}</sheetData></worksheet>`;
    });
    const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${NS_REL}"><sheets>${sheets.map((_, i) => `<sheet name="Bang ${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Times New Roman"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Times New Roman"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B2A6B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${this.ctCommon}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`;
    return Zip.make([["[Content_Types].xml", ct], ["_rels/.rels", this.rootRels("xl/workbook.xml")], ["docProps/core.xml", this.coreXml(meta)], ["docProps/app.xml", this.appXml(meta)], ["xl/workbook.xml", wb], ["xl/_rels/workbook.xml.rels", wbRels], ["xl/styles.xml", styles], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s])]);
  },

  // ---------- POWERPOINT: mỗi đề mục thành một slide, nền xanh navy, tiêu đề vàng ----------
  pptx(md, meta) {
    const blocks = mdBlocks(md).filter(b => b.type !== "quote");
    const slides = [];
    let cur = null;
    for (const b of blocks) {
      if (b.type === "h") { cur = { title: b.text.replace(/\*\*/g, ""), items: [] }; slides.push(cur); continue; }
      if (!cur) { cur = { title: meta.title, items: [] }; slides.push(cur); }
      if (b.type === "table") b.rows.forEach(r => cur.items.push(r.join("  |  ")));
      else if (b.type !== "hr") cur.items.push(b.text.replace(/\*\*/g, ""));
    }
    // chia slide dài
    const final = [{ title: meta.title, items: [meta.author, meta.company].filter(Boolean), cover: true }];
    for (const s of slides) for (let i = 0; i < Math.max(1, s.items.length); i += 7) final.push({ title: s.title + (i ? " (tiếp)" : ""), items: s.items.slice(i, i + 7) });
    const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + NS_REL + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const grp = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
    const rpr = (sz, color, b) => `<a:rPr lang="vi-VN" sz="${sz}"${b ? ' b="1"' : ""} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr>`;
    const box = (id, name, x, y, cx, cy, parasXml, fill) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill ? `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>` : "<a:noFill/>"}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="t"><a:normAutofit/></a:bodyPr><a:lstStyle/>${parasXml}</p:txBody></p:sp>`;
    const slideXml = s => {
      let sp = "";
      if (s.cover) {
        sp += box(2, "Title", 609600, 2209800, 10972800, 1400000, `<a:p><a:pPr algn="ctr"/><a:r>${rpr(4000, "FFD23F", 1)}<a:t>${xesc(s.title)}</a:t></a:r></a:p>`);
        sp += box(3, "Sub", 609600, 3700000, 10972800, 1200000, s.items.map(i => `<a:p><a:pPr algn="ctr"/><a:r>${rpr(2000, "D6E4FF")}<a:t>${xesc(i)}</a:t></a:r></a:p>`).join("") || "<a:p/>");
      } else {
        sp += box(2, "Bar", 0, 0, 12192000, 1100000, `<a:p><a:r>${rpr(3000, "FFD23F", 1)}<a:t>${xesc(s.title)}</a:t></a:r></a:p>`, "0B2A6B");
        const ps = s.items.length ? s.items.map(i => `<a:p><a:pPr marL="342900" indent="-342900"><a:buClr><a:srgbClr val="38CFFF"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/></a:pPr>${inlineRuns(i).map(r => `<a:r>${rpr(2200, "FFFFFF", r.b)}<a:t>${xesc(r.t)}</a:t></a:r>`).join("")}</a:p>`).join("") : "<a:p/>";
        sp += box(3, "Body", 609600, 1400000, 10972800, 4900000, ps);
        sp += box(4, "Foot", 609600, 6350000, 10972800, 380000, `<a:p><a:pPr algn="r"/><a:r>${rpr(1100, "9FB4E0")}<a:t>${xesc(meta.author || "")}</a:t></a:r></a:p>`);
      }
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld ${A}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="0B1F4D"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${grp}${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    };
    const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="TTDH"><a:themeElements><a:clrScheme name="TTDH"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="0B1F4D"/></a:dk2><a:lt2><a:srgbClr val="EEF3FC"/></a:lt2><a:accent1><a:srgbClr val="38CFFF"/></a:accent1><a:accent2><a:srgbClr val="FFD23F"/></a:accent2><a:accent3><a:srgbClr val="3DDC97"/></a:accent3><a:accent4><a:srgbClr val="FF7070"/></a:accent4><a:accent5><a:srgbClr val="B59BFF"/></a:accent5><a:accent6><a:srgbClr val="FFB84D"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="TTDH"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="TTDH"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
    const master = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster ${A}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg2"/></p:bgRef></p:bg><p:spTree>${grp}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2000"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`;
    const layout = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout ${A} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${grp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
    const rel = (items) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${NS_REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;
    const pres = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation ${A} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${final.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:defaultTextStyle></p:presentation>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${this.ctCommon}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${final.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`;
    const files = [["[Content_Types].xml", ct], ["_rels/.rels", this.rootRels("ppt/presentation.xml")], ["docProps/core.xml", this.coreXml(meta)], ["docProps/app.xml", this.appXml(meta)],
      ["ppt/presentation.xml", pres],
      ["ppt/_rels/presentation.xml.rels", rel([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ...final.map((_, i) => [`rId${i + 3}`, "slide", `slides/slide${i + 1}.xml`])])],
      ["ppt/slideMasters/slideMaster1.xml", master], ["ppt/slideMasters/_rels/slideMaster1.xml.rels", rel([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]])],
      ["ppt/slideLayouts/slideLayout1.xml", layout], ["ppt/slideLayouts/_rels/slideLayout1.xml.rels", rel([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]])],
      ["ppt/theme/theme1.xml", theme]];
    final.forEach((s, i) => { files.push([`ppt/slides/slide${i + 1}.xml`, slideXml(s)], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rel([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]])]); });
    return Zip.make(files);
  },

  // ---------- PDF: mở bản in khổ A4, chọn "Lưu dưới dạng PDF" ----------
  pdf(md, meta) {
    const w = window.open("", "_blank");
    if (!w) return false;
    const header = meta.adminForm ? `<table class="hd"><tr><td>${esc((meta.parentOrg || "[CƠ QUAN CHỦ QUẢN]").toUpperCase())}<br><b>${esc((meta.company || "[TÊN ĐƠN VỊ]").toUpperCase())}</b><br>Số:&nbsp;&nbsp;&nbsp;&nbsp;/${esc(meta.docCode || "KH")}-...</td><td><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b>Độc lập - Tự do - Hạnh phúc</b><br><i>........, ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}</i></td></tr></table>` : "";
    w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(meta.title)}</title><meta name="author" content="${esc(meta.author)}"><style>@page{size:A4;margin:20mm 15mm 20mm 30mm}body{font-family:"Times New Roman",serif;font-size:14pt;line-height:1.35;text-align:justify;color:#000}h2{text-align:center;font-size:14pt;text-transform:uppercase}h3,h4{font-size:14pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #000;padding:3px 6px;font-size:13pt}.hd td{border:0;text-align:center;vertical-align:top;font-size:13pt}.draft{text-align:right;font-style:italic;color:#900}</style></head><body>${meta.draft ? '<div class="draft">BẢN NHÁP – CHƯA PHÊ DUYỆT</div>' : ""}${header}${mdToHtml(md)}<script>setTimeout(()=>print(),400)<\/script></body></html>`);
    w.document.close();
    return true;
  },
};

function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const safeName = s => fold(s).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "tai-lieu";

async function gzipJson(obj) {
  const cs = new CompressionStream("gzip");
  return new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(cs)).blob();
}
async function gunzipJson(file) {
  const ds = new DecompressionStream("gzip");
  const txt = await new Response(file.stream().pipeThrough(ds)).text();
  return JSON.parse(txt);
}
