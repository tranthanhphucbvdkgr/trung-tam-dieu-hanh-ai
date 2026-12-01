/* QUYỀN SỬ DỤNG BẰNG KEY CÓ THỜI HẠN
   - Chủ sở hữu (Trần Thanh Phúc) giữ khóa bí mật ECDSA P-256 để ký cấp Key. Khóa bí mật KHÔNG nằm trong mã nguồn.
   - Ứng dụng chỉ chứa khóa công khai dưới đây để kiểm tra chữ ký, hạn dùng và mã thiết bị.
   - Key gắn với một trình duyệt (mã thiết bị) nên không dùng chung được.
   - Thu hồi Key trước hạn: thêm mã Key vào tệp revoked.json trên GitHub. */
const LICENSE_PUBLIC_JWK = { kty: "EC", crv: "P-256", x: "HG2DN9BhHSEbKMajs9FrX0XHeG52HFZehXdQzVL0zhU", y: "VN_tmgOuy73tLrtkyoEVeJZ2KOpVvS9QmhWrW8Gii00" };

const b64u = {
  enc(u8) { let s = ""; u8 = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8); for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  dec(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); },
  encStr(str) { return this.enc(new TextEncoder().encode(str)); },
  decStr(s) { return new TextDecoder().decode(this.dec(s)); },
};

const License = {
  pub: null, ownerKey: null, info: null, revoked: [],
  async pubKey() { return this.pub || (this.pub = await crypto.subtle.importKey("jwk", LICENSE_PUBLIC_JWK, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])); },
  async deviceId() {
    let d = await DB.kget("deviceId");
    if (!d) { const r = crypto.getRandomValues(new Uint8Array(9)); d = "TB-" + b64u.enc(r).toUpperCase().replace(/[^A-Z0-9]/g, "X").slice(0, 12); await DB.kset("deviceId", d); }
    return d;
  },
  // Mã yêu cầu người dùng gửi cho chủ sở hữu
  async requestCode(info) {
    const p = { t: "req", n: info.name, u: info.username || "", o: info.unit || "", c: info.contact || "", d: await this.deviceId(), ts: Date.now() };
    return "YC-" + b64u.encStr(JSON.stringify(p));
  },
  parseRequest(code) {
    try { const p = JSON.parse(b64u.decStr(code.trim().replace(/^YC-/, ""))); if (p.t !== "req" || !p.d) throw 0; return p; } catch { return null; }
  },
  // Kiểm tra một Key: chữ ký, mã thiết bị, hạn dùng, danh sách thu hồi
  async verify(key) {
    const vi = LANG === "vi";
    try {
      const m = /^TTDH-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(key || "").trim().replace(/\s+/g, ""));
      if (!m) return { ok: false, err: vi ? "Key không đúng định dạng." : "Invalid key format." };
      const good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await this.pubKey(), b64u.dec(m[2]), new TextEncoder().encode(m[1]));
      if (!good) return { ok: false, err: vi ? "Key không hợp lệ (sai chữ ký)." : "Invalid key signature." };
      const p = JSON.parse(b64u.decStr(m[1]));
      // Mã tài khoản do Quản trị tạo (t = "acct") không gắn thiết bị; Key xin bằng mã yêu cầu thì gắn thiết bị
      if (p.t !== "acct" && p.d !== (await this.deviceId())) return { ok: false, err: vi ? "Key này cấp cho thiết bị khác, không dùng được trên trình duyệt này." : "This key belongs to another device." };
      if (this.revoked.includes(p.k)) return { ok: false, err: vi ? "Key đã bị thu hồi. Liên hệ Quản trị." : "Key revoked." , p };
      const now = await this.now();
      if (now > p.exp) return { ok: false, expired: true, err: (vi ? "Key đã hết hạn ngày " : "Key expired on ") + new Date(p.exp).toLocaleDateString(vi ? "vi-VN" : "en-GB"), p };
      return { ok: true, p };
    } catch (e) { return { ok: false, err: (vi ? "Key không hợp lệ: " : "Invalid key: ") + e.message }; }
  },
  // Thời gian chống chỉnh lùi đồng hồ: lấy max(giờ máy, giờ máy chủ GitHub, lần thấy gần nhất)
  async now() {
    const last = (await DB.kget("licLastSeen")) || 0;
    let t = Date.now();
    if (this.serverTime) t = Math.max(t, this.serverTime + (performance.now() - this.serverAt));
    t = Math.max(t, last);
    await DB.kset("licLastSeen", t);
    return t;
  },
  async refreshRemote() {
    if (!navigator.onLine || location.protocol === "file:") return;
    try {
      const r = await fetch("revoked.json?ts=" + Date.now(), { cache: "no-store" });
      const dh = r.headers.get("date");
      if (dh && location.hostname.endsWith("github.io")) { this.serverTime = new Date(dh).getTime(); this.serverAt = performance.now(); }
      if (r.ok) { const j = await r.json(); this.revoked = Array.isArray(j) ? j.map(x => typeof x === "string" ? x : x.k) : []; }
    } catch { }
  },
  // Kiểm tra trạng thái của trình duyệt này
  async check() {
    await this.refreshRemote();
    if (await this.loadOwner()) { this.info = { ok: true, owner: true, p: { n: "Chủ sở hữu – Trần Thanh Phúc", exp: Infinity } }; return this.info; }
    const key = await DB.kget("licenseKey");
    if (!key) return (this.info = { ok: false, none: true });
    return (this.info = await this.verify(key));
  },
  async activate(key) {
    const r = await this.verify(key);
    if (r.ok) { await DB.kset("licenseKey", key.trim().replace(/\s+/g, "")); this.info = r; }
    return r;
  },
  daysLeft() { if (!this.info || !this.info.ok || this.info.owner) return Infinity; return Math.ceil((this.info.p.exp - Date.now()) / 86400000); },

  // ---------- CHỦ SỞ HỮU ----------
  async loadOwner() {
    if (this.ownerKey) return true;
    const k = await DB.kget("ownerSigningKey");
    if (k) { this.ownerKey = k; return true; }
    return false;
  },
  async importOwnerFile(file) {
    const j = JSON.parse(await file.text());
    if (j.type !== "TTDH-OWNER-SIGNING-KEY" || !j.privateJwk) throw new Error(LANG === "vi" ? "Không phải tệp khóa ký." : "Not a signing key file.");
    const jwk = { ...j.privateJwk }; delete jwk.key_ops; delete jwk.ext;
    const priv = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    // xác nhận khóa bí mật khớp với khóa công khai trong ứng dụng
    const test = new TextEncoder().encode("ttdh-test-" + Date.now());
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, priv, test);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await this.pubKey(), sig, test))) throw new Error(LANG === "vi" ? "Khóa ký không khớp với ứng dụng này." : "Key does not match this app.");
    await DB.kset("ownerSigningKey", priv); // lưu dạng không xuất được
    this.ownerKey = priv;
    return true;
  },
  async removeOwner() { await DB.kset("ownerSigningKey", null); this.ownerKey = null; },
  // Mã tài khoản: Quản trị tạo sẵn tài khoản (tên đăng nhập + mật khẩu đã băm), dùng được trên mọi máy
  async issueAccount({ username, name, unit, role, pw, mustChange, days, note }) {
    if (!this.ownerKey) throw new Error("no owner key");
    const now = Date.now();
    const r = ["approver", "user", "viewer"].includes(role) ? role : "user";
    const p = { v: 1, t: "acct", k: "A" + b64u.enc(crypto.getRandomValues(new Uint8Array(6))).toUpperCase(), n: name, u: username, o: unit || "", r, h: { salt: pw.salt, hash: pw.hash, algo: pw.algo }, mc: mustChange ? 1 : 0, iat: now, exp: days ? now + days * 86400000 : now + 100 * 365 * 86400000 };
    const body = b64u.encStr(JSON.stringify(p));
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.ownerKey, new TextEncoder().encode(body));
    const key = "TTDH-" + body + "." + b64u.enc(sig);
    const log = (await DB.kget("issuedKeys")) || [];
    log.unshift({ k: p.k, t: "acct", n: name, u: username, o: unit || "", d: "(mọi thiết bị)", r, iat: now, exp: p.exp, c: "", note: note || (days ? "" : "Không thời hạn"), revoked: false });
    await DB.kset("issuedKeys", log);
    return { key, p };
  },
  async issue({ name, username, unit, contact, device, days, role, note }) {
    if (!this.ownerKey) throw new Error("no owner key");
    const now = Date.now();
    // Key chỉ cấp các vai trò thường — không bao giờ cấp quyền Quản trị
    const r = ["approver", "user", "viewer"].includes(role) ? role : "user";
    const p = { v: 1, k: "K" + b64u.enc(crypto.getRandomValues(new Uint8Array(6))).toUpperCase(), n: name, u: username, o: unit || "", d: device, r, iat: now, exp: now + days * 86400000 };
    const body = b64u.encStr(JSON.stringify(p));
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.ownerKey, new TextEncoder().encode(body));
    const key = "TTDH-" + body + "." + b64u.enc(sig);
    const log = (await DB.kget("issuedKeys")) || [];
    log.unshift({ ...p, c: contact || "", note: note || "", revoked: false });
    await DB.kset("issuedKeys", log);
    return { key, p };
  },
};
