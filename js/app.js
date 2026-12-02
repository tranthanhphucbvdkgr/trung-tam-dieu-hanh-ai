/* ỨNG DỤNG CHÍNH: đăng nhập, phân quyền, giao diện, dự án, bộ điều phối Agent, xuất tài liệu, bảng điều hành, kho dữ liệu, cài đặt */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const APP = window.APP = {
  user: null, agents: [], page: "office", projectId: null, notifs: [],
  ui: { theme: "dark", fontSize: 15, eco: false, introEvery: true, idleMin: 30, sound: false },
  lastActive: Date.now(), attachments: [],
};
const ROLE_RANK = { viewer: 0, user: 1, approver: 2, admin: 3 };
const can = r => APP.user && ROLE_RANK[APP.user.role] >= ROLE_RANK[r];

// ================= TIỆN ÍCH GIAO DIỆN =================
function toast(msg, kind = "info", ms = 4200) {
  const d = document.createElement("div");
  d.className = "toast " + kind; d.textContent = msg;
  $("#toasts").appendChild(d); setTimeout(() => d.remove(), ms);
}
function modal(html, { wide = false, onClose } = {}) {
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = `<div class="card modal ${wide ? "wide" : ""}">${html}</div>`;
  $("#modalRoot").appendChild(bg);
  const close = () => { bg.remove(); onClose && onClose(); };
  bg.addEventListener("mousedown", e => { if (e.target === bg) close(); });
  bg.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  $$("[data-close]", bg).forEach(b => b.onclick = close);
  const first = $("input,textarea,select", bg); if (first) setTimeout(() => first.focus(), 50);
  return { el: bg, close };
}
function choice(title, desc, opts) {
  return new Promise(res => {
    const m = modal(`<h3>${esc(title)}</h3><div>${desc}</div><div class="actions">${opts.map((o, i) => `<button class="btn ${o.cls || ""}" data-i="${i}">${esc(o.label)}</button>`).join("")}</div>`, { onClose: () => res(null) });
    $$("[data-i]", m.el).forEach(b => b.onclick = () => { const v = opts[+b.dataset.i].value; m.el.remove(); res(v); });
  });
}
const confirmDlg = (txt) => choice("⚠", esc(txt), [{ label: t("cancel"), value: false }, { label: "OK", value: true, cls: "primary" }]);
function pwField(id, ph = "") {
  return `<div class="pw-wrap"><input class="inp" type="password" id="${id}" autocomplete="new-password" placeholder="${esc(ph)}"><button type="button" title="${t("show")}" onclick="const i=this.previousElementSibling;i.type=i.type==='password'?'text':'password';this.textContent=i.type==='password'?'👁':'🙈'">👁</button></div>`;
}
function langSwitch() { return `<span class="lang-sw"><button class="${LANG === "vi" ? "on" : ""}" onclick="setLang('vi')">VI</button><button class="${LANG === "en" ? "on" : ""}" onclick="setLang('en')">EN</button></span>`; }
function applyStatic() { $$("[data-t]").forEach(e => e.textContent = t(e.dataset.t)); }
const stBadge = s => { const cls = { NEW: "b-new", RECEIVED: "b-new", ANALYZING: "b-run", ASSIGNING: "b-run", WORKING: "b-run", SYNTH: "b-run", QA: "b-qa", RETURNED: "b-err", AWAITING: "b-wait", DONE: "b-ok", REJECTED: "b-err", ERROR: "b-err", PAUSED: "b-pause", ASKING: "b-wait" }[s] || ""; return `<span class="badge ${cls}">${t("st_" + s)}</span>`; };
async function audit(action, detail = "") { await DB.put("audit", { id: uid("a"), ts: Date.now(), user: APP.user ? APP.user.username : "-", action, detail: String(detail).slice(0, 300) }); }
function notify(text, kind = "info", taskId) { APP.notifs.unshift({ ts: Date.now(), text, kind, taskId, read: false }); APP.notifs = APP.notifs.slice(0, 40); renderBell(); }

// ================= KHỞI ĐỘNG =================
// Cửa sổ bật lên quay về sau khi đăng nhập OpenRouter: gửi mã cho cửa sổ chính rồi tự đóng
const OR_CALLBACK = (() => {
  const q = new URLSearchParams(location.search);
  if (!q.has("orcb")) return false;
  try { new BroadcastChannel("ttdh-or").postMessage({ code: q.get("code") || "" }); } catch { }
  document.body.innerHTML = `<div style="font:600 18px 'Segoe UI',sans-serif;color:#fff;background:#0b1630;height:100vh;display:grid;place-items:center;text-align:center">${q.get("code") ? "✔ Đã đăng nhập OpenRouter.<br>Cửa sổ này sẽ tự đóng…" : "Đăng nhập chưa hoàn tất. Bạn có thể đóng cửa sổ này."}</div>`;
  setTimeout(() => window.close(), 1200);
  return true;
})();
async function boot() {
  if (OR_CALLBACK) return;
  await DB.open();
  APP.ui = { ...APP.ui, ...(await DB.kget("ui", {})) };
  applyUi();
  setLang(LANG);
  applyStatic();
  await AI.load();
  AI.checkOllama().then(updateStatus);
  APP.agents = await DB.kget("agents", null) || DEFAULT_AGENTS.map(a => ({ ...a }));
  for (const a of APP.agents) { if (!Array.isArray(a.skills)) a.skills = [...(AGENT_DEFAULT_SKILLS[a.id] || [])]; if (a.nick === undefined) a.nick = (DEFAULT_AGENTS.find(d => d.id === a.id) || {}).nick || ""; }
  await Skills.load();
  syncAgentsToOffice();
  Office.setEco(APP.ui.eco); Office.setSound(APP.ui.sound);
  window.addEventListener("langchange", () => { applyStatic(); syncAgentsToOffice(); if (APP.user) renderShell(); else renderAuth(APP.authView || "login"); });
  window.addEventListener("online", () => { toast(t("netBack"), "ok"); updateStatus(); Orch.netBack(); });
  window.addEventListener("offline", () => { toast(t("netLost"), "warn"); updateStatus(); });
  ["mousemove", "keydown", "click", "wheel"].forEach(e => window.addEventListener(e, () => APP.lastActive = Date.now(), { passive: true }));
  setInterval(checkIdle, 20000);
  setInterval(() => AI.checkOllama().then(updateStatus), 60000);
  document.addEventListener("keydown", e => {
    if (APP.page !== "office" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === "q" || e.key === "Q") Office.rotate(-1);
    if (e.key === "e" || e.key === "E") Office.rotate(1);
  });
  const seen = sessionStorage.getItem("introSeen");
  if (APP.ui.introEvery || !(await DB.kget("introOnce"))) { if (!seen) return showIntro(); }
  startApp();
}
function applyUi() {
  document.body.classList.toggle("light", APP.ui.theme === "light");
  document.documentElement.style.setProperty("--fs", APP.ui.fontSize + "px");
}
function syncAgentsToOffice() {
  const map = {};
  for (const a of APP.agents) map[a.id] = { name: a.name, short: a.short, nick: a.nick, title: a.title, zone: a.zone };
  Office.setAgents(map);
}

// ================= VIDEO GIỚI THIỆU =================
function showIntro() {
  const box = $("#intro"), v = $("#introVideo");
  box.classList.remove("hidden");
  $("#introStart").classList.remove("hidden"); v.classList.add("hidden"); v.currentTime = 0;
  const done = () => { v.pause(); box.classList.add("hidden"); sessionStorage.setItem("introSeen", "1"); DB.kset("introOnce", true); if (!APP.user) startApp(); };
  $("#introSkip").onclick = done;
  v.onended = done;
  v.onerror = done;
  $("#introGo").onclick = async () => {
    $("#introStart").classList.add("hidden"); v.classList.remove("hidden");
    v.muted = false;
    try { await v.play(); } catch { v.muted = true; try { await v.play(); $("#introUnmute").classList.remove("hidden"); } catch { done(); } }
  };
  $("#introUnmute").onclick = () => { v.muted = false; $("#introUnmute").classList.add("hidden"); };
}

// ================= ĐĂNG NHẬP & THIẾT LẬP =================
// Mặc định: dùng ngay không cần đăng nhập. Chỉ Quản trị đăng nhập (trong Cài đặt) để đổi cài đặt.
// Quản trị có thể bật lại "Bắt buộc đăng nhập" (Cài đặt → Giao diện) để dùng hệ thống tài khoản + Key.
const GUEST = () => ({ id: "khach", username: "khach", displayName: LANG === "vi" ? "Người dùng" : "User", unit: "", role: "approver", guest: true });
async function startApp() {
  if (!(await DB.get("users", OWNER_USER))) await seedDefaultAdmin();
  await enforceRoles();
  if (APP.ui.requireLogin) return startAuth();
  enterApp(GUEST());
}
// Mở màn hình đăng nhập Quản trị từ Cài đặt
function adminLogin() {
  $("#app").classList.add("hidden");
  $("#authScreen").classList.remove("hidden");
  Office.attach($("#authBg"), false); Office.start();
  localStorage.setItem("ttdh.lastUser", OWNER_USER);
  renderAuth("login");
}
function backToGuest() { APP.user = null; startApp(); }
async function startAuth() {
  $("#authScreen").classList.remove("hidden");
  Office.attach($("#authBg"), false); Office.start();
  if (!(await DB.get("users", OWNER_USER))) await seedDefaultAdmin();
  await enforceRoles();
  // Luôn vào màn hình ĐĂNG NHẬP trước. Kích hoạt Key chỉ cần khi chưa có tài khoản trên máy này.
  const lic = await License.check();
  // Người dùng có Key: tạo tài khoản thường (vai trò do chủ sở hữu chọn khi cấp Key)
  if (lic.ok && !lic.owner && lic.p) {
    const un = keyUsername(lic.p);
    const ex = await DB.get("users", un);
    // Mã tài khoản do Quản trị tạo: tài khoản có sẵn mật khẩu, tạo luôn trên máy này
    if (!ex && lic.p.t === "acct" && lic.p.h) {
      await DB.put("users", { id: un, username: un, displayName: lic.p.n, unit: lic.p.o || "", role: safeRole(lic.p.r, un), status: "active", pw: { ...lic.p.h }, mustChange: !!lic.p.mc, failCount: 0, lockUntil: 0, createdAt: Date.now(), licenseKeyId: lic.p.k });
      await DB.put("audit", { id: uid("a"), ts: Date.now(), user: un, action: "account_code", detail: "Tạo tài khoản từ Mã tài khoản " + lic.p.k });
      localStorage.setItem("ttdh.lastUser", un);
      return renderAuth("login");
    }
    if (!ex) return renderAuth("createacc", { p: lic.p, username: un });
    const r = safeRole(lic.p.r, un);
    if (ex.role !== r || ex.status !== "active") { ex.role = r; ex.status = "active"; await DB.put("users", ex); }
  }
  renderAuth("login");
}
// Tài khoản Quản trị mặc định của tác giả. Mã nguồn chỉ chứa chuỗi băm PBKDF2, không chứa mật khẩu.
// Lần đăng nhập đầu trên mỗi trình duyệt bắt buộc đổi mật khẩu; sau đó đổi bất kỳ lúc nào trong "Tài khoản của tôi".
const DEFAULT_ADMIN = { username: "tranthanhphucbvdkgr", displayName: "Trần Thanh Phúc", pw: { salt: "+Vi1XUGMLU8gEq4XAgWkXg==", hash: "dpMT2i82U4Sh2Wa6vwvMIXrFDocwfBZZsqAeQ1YlQDo=", algo: "PBKDF2-SHA256-210000" } };
// Chỉ DUY NHẤT tài khoản của tác giả được làm Quản trị. Mọi tài khoản khác bị hạ về vai trò thường.
const OWNER_USER = DEFAULT_ADMIN.username;
const safeRole = (role, username) => username === OWNER_USER ? "admin" : (["approver", "user", "viewer"].includes(role) ? role : "user");
const keyUsername = p => (p.u && /^[a-z0-9._-]{3,40}$/.test(p.u) ? p.u : fold(p.n || "nguoidung").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 30) || "nguoidung");
async function enforceRoles() {
  for (const u of await DB.all("users")) {
    const r = safeRole(u.role, u.username);
    if (r !== u.role) { u.role = r; await DB.put("users", u); }
  }
}
async function seedDefaultAdmin() {
  const u = DEFAULT_ADMIN.username;
  await DB.put("users", { id: u, username: u, displayName: DEFAULT_ADMIN.displayName, unit: "", role: "admin", status: "active", pw: { ...DEFAULT_ADMIN.pw }, mustChange: true, failCount: 0, lockUntil: 0, createdAt: Date.now(), isDefault: true });
  await DB.put("audit", { id: uid("a"), ts: Date.now(), user: u, action: "seed_admin", detail: "Tạo tài khoản Quản trị mặc định" });
}
// Kiểm tra Key định kỳ khi đang dùng
// Quản trị và tài khoản do Quản trị tạo ngay trên máy này không cần Key
const needsKey = u => u && !u.guest && u.username !== OWNER_USER && !(u.createdBy === OWNER_USER && !u.licenseKeyId);
setInterval(async () => {
  if (!APP.user || !needsKey(APP.user)) return;
  const lic = await License.check();
  if (!lic.ok) { await logout(lic.err || ""); }
}, 5 * 60000);
function licPill() {
  const i = License.info;
  if (APP.user && APP.user.username === OWNER_USER && !(i && i.owner)) return `<span class="status-pill" onclick="go('settings','users')">👑 ${LANG === "vi" ? "Quản trị" : "Admin"}</span>`;
  if (!i || !i.ok || (APP.user && !needsKey(APP.user) && !i.owner)) return "";
  if (i.owner) return `<span class="status-pill" title="${LANG === "vi" ? "Chủ sở hữu" : "Owner"}" onclick="go('settings','issue')">👑 ${LANG === "vi" ? "Chủ sở hữu" : "Owner"}</span>`;
  const d = License.daysLeft();
  if (d > 36000) return `<span class="status-pill" onclick="go('settings','account')">🔑 ${LANG === "vi" ? "Không thời hạn" : "No expiry"}</span>`;
  return `<span class="status-pill" style="${d <= 7 ? "border-color:#ffb84d;color:#ffd38a" : ""}" title="Key ${esc(i.p.k)}" onclick="go('settings','account')">🔑 ${LANG === "vi" ? "Key còn " + d + " ngày" : d + " days left"}</span>`;
}
async function renderLicense(box, lic) {
  const vi = LANG === "vi";
  const dev = await License.deviceId();
  const saved = (await DB.kget("licReqInfo")) || {};
  box.innerHTML = authHead() + `<h3>🔐 ${vi ? "Kích hoạt quyền sử dụng" : "Activate access"}</h3>
    ${lic && lic.err ? `<div class="msg err">${esc(lic.err)}${lic.expired ? "<br>" + (vi ? "Hãy gửi lại mã yêu cầu để được gia hạn. Dữ liệu của bạn vẫn được giữ nguyên." : "Send a new request to renew. Your data is kept.") : ""}</div>` : ""}
    <p class="small muted">${vi ? "Ứng dụng chỉ sử dụng được khi có <b>Key do tác giả Trần Thanh Phúc phê duyệt và cấp</b>. Key có thời hạn và chỉ dùng được trên trình duyệt này." : "This app requires a time-limited key approved and issued by the author, Tran Thanh Phuc. The key only works in this browser."}</p>
    <b>${vi ? "Bước 1 – Gửi yêu cầu cấp Key" : "Step 1 – Request a key"}</b>
    <label class="f">${t("displayName")} *</label><input class="inp" id="lr_name" value="${esc(saved.name || "")}">
    <label class="f">${vi ? "Tên đăng nhập mong muốn *" : "Desired username *"} <span class="small muted">(a-z, 0-9, . _ -)</span></label><input class="inp" id="lr_user" value="${esc(saved.username || "")}" placeholder="vd: nguyenvana">
    <label class="f">${t("unit")}</label><input class="inp" id="lr_unit" value="${esc(saved.unit || "")}">
    <label class="f">${vi ? "Số điện thoại / Email liên hệ" : "Phone / email"}</label><input class="inp" id="lr_contact" value="${esc(saved.contact || "")}">
    <button class="btn mt" id="lr_go" style="width:100%">📨 ${vi ? "Tạo mã yêu cầu" : "Create request code"}</button>
    <div id="lr_out"></div>
    <div class="mt"><b>${vi ? "Bước 2 – Nhập Key được cấp" : "Step 2 – Enter your key"}</b></div>
    <textarea class="inp mt" id="lk_key" rows="3" placeholder="TTDH-…" style="font-family:Consolas,monospace;font-size:.85em"></textarea>
    <button class="btn primary mt" id="lk_go" style="width:100%">🔓 ${vi ? "Kích hoạt" : "Activate"}</button>
    <div id="lk_msg"></div>
    <div class="small mt"><a href="#" id="lr_back">‹ ${vi ? "Đã có tài khoản? Quay lại đăng nhập" : "Have an account? Back to sign in"}</a></div>
    <p class="small muted mt">${vi ? "Mã thiết bị" : "Device ID"}: <code>${dev}</code></p>
    <div class="small"><a href="#" id="lo_link">👑 ${vi ? "Tôi là chủ sở hữu – nạp tệp khóa ký" : "I am the owner – load signing key"}</a><input type="file" id="lo_file" accept=".json" hidden></div>`;
  $("#lr_go").onclick = async () => {
    const info = { name: $("#lr_name").value.trim(), username: $("#lr_user").value.trim().toLowerCase(), unit: $("#lr_unit").value.trim(), contact: $("#lr_contact").value.trim() };
    if (!info.name) return $("#lr_out").innerHTML = `<div class="msg err">${t("displayName")}?</div>`;
    if (!/^[a-z0-9._-]{3,40}$/.test(info.username) || info.username === OWNER_USER) return $("#lr_out").innerHTML = `<div class="msg err">${vi ? "Tên đăng nhập không hợp lệ hoặc đã được dùng (3–40 ký tự a-z, 0-9, . _ -)." : "Invalid or reserved username."}</div>`;
    await DB.kset("licReqInfo", info);
    const code = await License.requestCode(info);
    $("#lr_out").innerHTML = `<textarea class="inp mt" id="lr_code" rows="3" readonly style="font-family:Consolas,monospace;font-size:.8em">${code}</textarea>
      <div class="row mt"><button class="btn sm gold" id="lr_copy">📋 ${vi ? "Sao chép mã" : "Copy"}</button><span class="small muted">${vi ? "Gửi mã này cho Quản trị (Trần Thanh Phúc) qua Zalo / Email để được duyệt." : "Send this code to the administrator."}</span></div>`;
    $("#lr_copy").onclick = () => { navigator.clipboard.writeText(code).then(() => toast(vi ? "Đã sao chép." : "Copied.", "ok")).catch(() => { $("#lr_code").select(); }); };
  };
  $("#lk_go").onclick = async () => {
    const r = await License.activate($("#lk_key").value);
    if (!r.ok) return $("#lk_msg").innerHTML = `<div class="msg err">${esc(r.err)}</div>`;
    toast((vi ? "Đã kích hoạt. Hạn dùng đến " : "Activated until ") + new Date(r.p.exp).toLocaleDateString(vi ? "vi-VN" : "en-GB"), "ok", 7000);
    await DB.put("audit", { id: uid("a"), ts: Date.now(), user: "-", action: "license_activate", detail: r.p.k + " → " + new Date(r.p.exp).toISOString() });
    startAuth();
  };
  $("#lr_back").onclick = e => { e.preventDefault(); renderAuth("login"); };
  $("#lo_link").onclick = e => { e.preventDefault(); $("#lo_file").click(); };
  $("#lo_file").onchange = async e => {
    try { await License.importOwnerFile(e.target.files[0]); toast(vi ? "Đã nạp khóa ký. Chế độ Chủ sở hữu." : "Owner key loaded.", "ok"); startAuth(); }
    catch (er) { $("#lk_msg").innerHTML = `<div class="msg err">${esc(er.message)}</div>`; }
  };
}
function authHead() {
  return `<div class="auth-lang">${langSwitch()}</div><div class="auth-head"><img src="assets/logo-512.png" alt="logo"><div class="app-title">${t("appName")}</div><div class="author">${t("author")}</div></div>`;
}
function renderAuth(view, extra = {}) {
  APP.authView = view;
  const box = $("#authBox");
  if (view === "license") return renderLicense(box, extra.err !== undefined || extra.none ? extra : License.info);
  if (view === "createacc") {
    const vi = LANG === "vi", p = extra.p;
    box.innerHTML = authHead() + `<div class="msg ok">✅ ${vi ? "Key hợp lệ, hạn dùng đến" : "Key valid until"} <b>${new Date(p.exp).toLocaleDateString(vi ? "vi-VN" : "en-GB")}</b></div>
      <h3>${vi ? "Tạo mật khẩu cho tài khoản của bạn" : "Set your password"}</h3>
      <label class="f">${t("username")}</label><input class="inp" value="${esc(extra.username)}" disabled>
      <label class="f">${t("displayName")}</label><input class="inp" value="${esc(p.n)}" disabled>
      <label class="f">${t("role")}</label><input class="inp" value="${esc(t("r_" + safeRole(p.r, extra.username)))}" disabled>
      <label class="f">${t("password")}</label>${pwField("ca_pw")}<label class="f">${t("confirmPw")}</label>${pwField("ca_pw2")}
      <p class="small muted">${t("pwRule")}</p><button class="btn primary" style="width:100%" id="ca_go">${vi ? "Tạo tài khoản" : "Create account"}</button><div id="ca_msg"></div>`;
    $("#ca_go").onclick = async () => {
      const msg = m => $("#ca_msg").innerHTML = `<div class="msg err">${esc(m)}</div>`;
      const pw = $("#ca_pw").value;
      if (!Sec.strong(pw)) return msg(t("pwWeak"));
      if (pw !== $("#ca_pw2").value) return msg(t("pwMismatch"));
      await DB.put("users", { id: extra.username, username: extra.username, displayName: p.n, unit: p.o || "", role: safeRole(p.r, extra.username), status: "active", pw: await Sec.hash(pw), mustChange: false, failCount: 0, lockUntil: 0, createdAt: Date.now(), licenseKeyId: p.k });
      await DB.put("audit", { id: uid("a"), ts: Date.now(), user: extra.username, action: "license_account", detail: "Tạo tài khoản theo Key " + p.k });
      localStorage.setItem("ttdh.lastUser", extra.username);
      renderAuth("login");
    };
    return;
  }
  if (view === "setup") {
    box.innerHTML = authHead() + `<h3>${t("setupTitle")}</h3><p class="muted small">${t("setupDesc")}</p>
      <label class="f">${t("username")}</label><input class="inp" id="su_user" value="tranthanhphucbvdkgr">
      <label class="f">${t("displayName")}</label><input class="inp" id="su_name" value="Trần Thanh Phúc">
      <label class="f">${t("unit")}</label><input class="inp" id="su_unit" placeholder="VD: Bệnh viện Đa khoa…">
      <label class="f">${t("password")}</label>${pwField("su_pw")}
      <label class="f">${t("confirmPw")}</label>${pwField("su_pw2")}
      <p class="small muted">${t("pwRule")}</p>
      <button class="btn primary" style="width:100%" id="su_go">${t("createAdmin")}</button><div id="su_msg"></div>`;
    $("#su_go").onclick = async () => {
      const u = $("#su_user").value.trim(), pw = $("#su_pw").value, pw2 = $("#su_pw2").value;
      const msg = (m, k = "err") => $("#su_msg").innerHTML = `<div class="msg ${k}">${esc(m)}</div>`;
      if (!u) return msg(t("username") + "?");
      if (!Sec.strong(pw)) return msg(t("pwWeak") + " " + t("pwRule"));
      if (pw !== pw2) return msg(t("pwMismatch"));
      $("#su_go").disabled = true;
      const code = Sec.recoveryCode();
      await DB.put("users", { id: u, username: u, displayName: $("#su_name").value.trim() || u, unit: $("#su_unit").value.trim(), role: "admin", status: "active", pw: await Sec.hash(pw), mustChange: false, failCount: 0, lockUntil: 0, createdAt: Date.now() });
      await DB.kset("recovery", { user: u, ...(await Sec.hash(code.replace(/-/g, ""))) });
      APP.user = { username: u }; await audit("setup", "Tạo tài khoản Quản trị"); APP.user = null;
      renderAuth("recovery", { code });
    };
  } else if (view === "recovery") {
    box.innerHTML = authHead() + `<h3>${t("recoveryTitle")}</h3><p class="muted">${t("recoveryDesc")}</p><div class="code-box">${extra.code}</div><button class="btn primary" style="width:100%" id="rc_ok">${t("savedIt")}</button>`;
    $("#rc_ok").onclick = () => extra.user ? enterApp(extra.user) : renderAuth("login");
  } else if (view === "login") {
    const open = !APP.ui.requireLogin;
    box.innerHTML = authHead() + (open ? `<div class="msg info">🔐 ${LANG === "vi" ? "Đăng nhập Quản trị để thay đổi cài đặt. Người dùng không cần đăng nhập." : "Administrator sign-in for settings. Users do not need to sign in."}</div>` : "") + `
      <label class="f">${t("username")}</label><input class="inp" id="li_user" autocomplete="username" value="${esc(localStorage.getItem("ttdh.lastUser") || DEFAULT_ADMIN.username)}">
      <label class="f">${t("password")}</label>${pwField("li_pw")}
      <button class="btn primary mt" style="width:100%" id="li_go">${t("login")}</button>
      <div id="li_msg"></div>
      <div class="row mt small" style="justify-content:space-between">${open ? `<a href="#" id="li_back">← ${LANG === "vi" ? "Quay lại sử dụng (không cần đăng nhập)" : "Back to the app (no sign-in)"}</a>` : `<a href="#" id="li_act">🔐 ${LANG === "vi" ? "Chưa có tài khoản? Kích hoạt Key / Mã tài khoản" : "No account? Activate a key"}</a>`}<a href="#" id="li_forgot">${t("forgot")}</a></div>
      ${open ? "" : `<p class="small muted">${LANG === "vi" ? "Tài khoản người dùng được tạo theo Key do Quản trị cấp. Chỉ tài khoản của tác giả có quyền Quản trị." : "User accounts come from keys issued by the administrator. Only the author's account is an administrator."}</p>`}`;
    $("#li_pw").setAttribute("autocomplete", "current-password");
    const go = () => doLogin($("#li_user").value.trim(), $("#li_pw").value);
    $("#li_go").onclick = go;
    $("#li_pw").onkeydown = e => { if (e.key === "Enter") go(); };
    if ($("#li_act")) $("#li_act").onclick = e => { e.preventDefault(); renderAuth("license", { none: true }); };
    if ($("#li_back")) $("#li_back").onclick = e => { e.preventDefault(); backToGuest(); };
    $("#li_forgot").onclick = e => { e.preventDefault(); renderAuth("forgot"); };
    setTimeout(() => ($("#li_user").value ? $("#li_pw") : $("#li_user")).focus(), 50);
  } else if (view === "register") {
    box.innerHTML = authHead() + `<h3>${t("requestAccount")}</h3>
      <label class="f">${t("username")}</label><input class="inp" id="rg_user">
      <label class="f">${t("displayName")}</label><input class="inp" id="rg_name">
      <label class="f">${t("unit")}</label><input class="inp" id="rg_unit">
      <label class="f">${t("password")}</label>${pwField("rg_pw")}<p class="small muted">${t("pwRule")}</p>
      <div class="row"><button class="btn ghost" onclick="renderAuth('login')">${t("back")}</button><button class="btn primary grow" id="rg_go">${t("requestAccount")}</button></div><div id="rg_msg"></div>`;
    $("#rg_go").onclick = async () => {
      const u = $("#rg_user").value.trim().toLowerCase(), pw = $("#rg_pw").value;
      const msg = (m, k = "err") => $("#rg_msg").innerHTML = `<div class="msg ${k}">${esc(m)}</div>`;
      if (!/^[a-z0-9._-]{3,40}$/.test(u)) return msg(t("username") + ": a-z, 0-9, . _ -");
      if (await DB.get("users", u)) return msg(t("userExists"));
      if (!Sec.strong(pw)) return msg(t("pwWeak"));
      await DB.put("users", { id: u, username: u, displayName: $("#rg_name").value.trim() || u, unit: $("#rg_unit").value.trim(), role: "user", status: "pending", pw: await Sec.hash(pw), mustChange: false, failCount: 0, lockUntil: 0, createdAt: Date.now() });
      await DB.put("audit", { id: uid("a"), ts: Date.now(), user: u, action: "register", detail: "Yêu cầu cấp tài khoản" });
      msg(t("regSent"), "ok"); $("#rg_go").disabled = true;
    };
  } else if (view === "forgot") {
    box.innerHTML = authHead() + `<h3>${t("forgot")}</h3>
      <label class="f">${t("username")} (Quản trị)</label><input class="inp" id="fg_user" value="tranthanhphucbvdkgr">
      <label class="f">${t("recoveryCode")}</label><input class="inp" id="fg_code" placeholder="XXXX-XXXX-XXXX" style="text-transform:uppercase">
      <label class="f">${t("newPw")}</label>${pwField("fg_pw")}<p class="small muted">${t("pwRule")}</p>
      <div class="row"><button class="btn ghost" onclick="renderAuth('login')">${t("back")}</button><button class="btn primary grow" id="fg_go">${t("resetPw")}</button></div><div id="fg_msg"></div>`;
    $("#fg_go").onclick = async () => {
      const msg = (m, k = "err") => $("#fg_msg").innerHTML = `<div class="msg ${k}">${esc(m)}</div>`;
      const rec = await DB.kget("recovery"), u = $("#fg_user").value.trim();
      const code = $("#fg_code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!rec || rec.user !== u || !(await Sec.verify(code, rec))) return msg(t("badCode"));
      if (!Sec.strong($("#fg_pw").value)) return msg(t("pwWeak"));
      const user = await DB.get("users", u);
      user.pw = await Sec.hash($("#fg_pw").value); user.failCount = 0; user.lockUntil = 0; user.status = "active";
      await DB.put("users", user);
      const nc = Sec.recoveryCode();
      await DB.kset("recovery", { user: u, ...(await Sec.hash(nc.replace(/-/g, ""))) });
      await DB.put("audit", { id: uid("a"), ts: Date.now(), user: u, action: "recover", detail: "Đặt lại mật khẩu bằng mã khôi phục" });
      renderAuth("recovery", { code: nc });
    };
  } else if (view === "mustchange") {
    box.innerHTML = authHead() + `<div class="msg info">${t("mustChange")}</div>
      <label class="f">${t("newPw")}</label>${pwField("mc_pw")}<label class="f">${t("confirmPw")}</label>${pwField("mc_pw2")}
      <p class="small muted">${t("pwRule")}</p><button class="btn primary" style="width:100%" id="mc_go">${t("changePw")}</button><div id="mc_msg"></div>`;
    $("#mc_go").onclick = async () => {
      const msg = m => $("#mc_msg").innerHTML = `<div class="msg err">${esc(m)}</div>`;
      const pw = $("#mc_pw").value;
      if (!Sec.strong(pw)) return msg(t("pwWeak"));
      if (pw !== $("#mc_pw2").value) return msg(t("pwMismatch"));
      const u = await DB.get("users", APP.user.username);
      if (await Sec.verify(pw, u.pw)) return msg(LANG === "vi" ? "Mật khẩu mới phải khác mật khẩu hiện tại." : "New password must differ from the current one.");
      u.pw = await Sec.hash(pw); u.mustChange = false; delete u.isDefault; await DB.put("users", u);
      await audit("change_pw", "Đổi mật khẩu lần đầu");
      if (u.role === "admin" && !(await DB.kget("recovery"))) {
        const code = Sec.recoveryCode();
        await DB.kset("recovery", { user: u.username, ...(await Sec.hash(code.replace(/-/g, ""))) });
        return renderAuth("recovery", { code, user: u });
      }
      enterApp(u);
    };
  }
}
async function doLogin(username, pw) {
  const msg = (m) => $("#li_msg").innerHTML = `<div class="msg err">${esc(m)}</div>`;
  const u = await DB.get("users", username);
  if (!u) { await sleep(400); return msg(t("badLogin")); }
  if (u.lockUntil > Date.now()) return msg(t("locked", { m: Math.ceil((u.lockUntil - Date.now()) / 60000) }));
  if (!(await Sec.verify(pw, u.pw))) {
    u.failCount = (u.failCount || 0) + 1;
    if (u.failCount >= 5) { u.lockUntil = Date.now() + 5 * 60000; u.failCount = 0; await DB.put("users", u); await DB.put("audit", { id: uid("a"), ts: Date.now(), user: username, action: "lock", detail: "Khóa 5 phút do sai mật khẩu 5 lần" }); return msg(t("locked", { m: 5 })); }
    await DB.put("users", u);
    await DB.put("audit", { id: uid("a"), ts: Date.now(), user: username, action: "login_fail", detail: "" });
    return msg(t("badLogin") + " " + t("triesLeft", { n: 5 - u.failCount }));
  }
  if (u.status === "pending") return msg(t("pending"));
  if (u.status === "disabled") return msg(t("disabled"));
  // Người dùng thường phải còn Key hợp lệ; Quản trị đăng nhập đúng là vào được
  if (needsKey(u)) {
    const lic = await License.check();
    if (!lic.ok) return renderAuth("license", { ...lic, err: lic.err || (LANG === "vi" ? "Tài khoản này cần Key hoặc Mã tài khoản còn hiệu lực. Liên hệ Quản trị." : "A valid key is required.") });
  }
  u.role = safeRole(u.role, u.username);
  u.failCount = 0; u.lockUntil = 0; u.lastLogin = Date.now(); await DB.put("users", u);
  localStorage.setItem("ttdh.lastUser", u.username);
  APP.user = u; await audit("login", "");
  if (u.mustChange) return renderAuth("mustchange");
  enterApp(u);
}
async function enterApp(u) {
  APP.user = u; APP.lastActive = Date.now();
  await AI.load(u.guest ? undefined : u.username);
  $("#app").innerHTML = "";
  $("#authScreen").classList.add("hidden");
  $("#app").classList.remove("hidden");
  APP.projectId = (await DB.kget("lastProject")) || null;
  if (u.role === "admin") { const pend = (await DB.all("users")).filter(x => x.status === "pending"); if (pend.length) notify((LANG === "vi" ? "Có " : "") + pend.length + (LANG === "vi" ? " yêu cầu cấp tài khoản chờ duyệt." : " account request(s) pending."), "warn"); }
  autoBackup();
  go("office");
  const dl = License.daysLeft();
  if (needsKey(u) && dl <= 7) notify((LANG === "vi" ? `Key sử dụng còn ${dl} ngày. Hãy gửi yêu cầu gia hạn cho Quản trị.` : `Your key expires in ${dl} day(s).`), "warn");
}
async function logout(reason) {
  if (APP.user) await audit("logout", reason || "");
  APP.user = null; await AI.load();
  $("#app").classList.add("hidden"); $("#app").innerHTML = "";
  startApp();
  if (reason) setTimeout(() => toast(reason, "warn", 8000), 300);
}
function checkIdle() {
  if (!APP.user || APP.user.guest) return;
  if (Date.now() - APP.lastActive > (APP.ui.idleMin || 30) * 60000) logout(t("autoLogout"));
}

// ================= KHUNG ỨNG DỤNG =================
const PAGES = [["office", "🏢"], ["projects", "📁"], ["dashboard", "📊"], ["archive", "🗄️"], ["org", "🧩"], ["settings", "⚙️"]];
function renderShell() {
  const u = APP.user;
  $("#app").innerHTML = `
  <header class="topbar">
    <img class="logo" src="assets/logo-128.png" alt="logo" title="${esc(t("author"))}" onclick="go('settings','about')">
    <div class="brand"><div class="name">${t("appName")}</div><div class="sub">${t("author")}</div></div>
    <div class="tools">
      ${licPill()}
      <span class="status-pill" id="statusPill" onclick="go('settings','ai')" style="cursor:pointer"><span class="dot" id="statusDot"></span><span id="statusTxt"></span></span>
      ${langSwitch()}
      <span class="bell"><button class="btn icon" id="bellBtn" title="${t("notifications")}">🔔</button><span class="cnt hidden" id="bellCnt"></span></span>
      <span class="user-menu"><button class="btn" id="userBtn">👤 ${esc(u.displayName)} ▾</button></span>
    </div>
  </header>
  <div class="main">
    <nav class="sidenav">${PAGES.map(([p, ic]) => `<button data-p="${p}" class="${APP.page === p ? "on" : ""}"><span class="ic">${ic}</span><span class="lbl">${t(p)}</span></button>`).join("")}
      <div class="foot">${esc(u.displayName)}<br>${t("r_" + u.role)}<br><br>© Trần Thanh Phúc</div></nav>
    <section id="page" class="page"></section>
  </div>`;
  $$(".sidenav button").forEach(b => b.onclick = () => go(b.dataset.p));
  $("#bellBtn").onclick = showNotifs;
  $("#userBtn").onclick = e => { e.stopPropagation(); userMenu(); };
  updateStatus(); renderBell();
  renderPage();
}
function go(page, sub) {
  APP.page = page; APP.sub = sub;
  if (!$("#page")) return renderShell();
  $$(".sidenav button").forEach(b => b.classList.toggle("on", b.dataset.p === page));
  renderPage();
}
function renderPage() {
  const el = $("#page");
  el.className = "page" + (APP.page === "office" ? " office" : "");
  ({ office: pgOffice, projects: pgProjects, dashboard: pgDashboard, archive: pgArchive, org: pgOrg, settings: pgSettings }[APP.page] || pgOffice)(el);
}
function updateStatus() {
  const d = $("#statusDot"), tx = $("#statusTxt"); if (!d) return;
  const k = AI.statusKind();
  d.className = "dot " + k;
  const cp = AI.cloudOrder()[0];
  tx.textContent = (k === "on" ? t("online") + (cp ? " · " + CLOUD[cp].short : "") : k === "off" ? t("offline") : t("simulate")) + (AI.cfg.mode === "auto" ? " · " + t("auto") : "");
}
function renderBell() {
  const c = $("#bellCnt"); if (!c) return;
  const n = APP.notifs.filter(x => !x.read).length;
  c.textContent = n; c.classList.toggle("hidden", !n);
}
function showNotifs() {
  APP.notifs.forEach(n => n.read = true); renderBell();
  modal(`<h3>🔔 ${t("notifications")}</h3>${APP.notifs.length ? APP.notifs.map(n => `<div class="msg ${n.kind === "err" ? "err" : n.kind === "ok" ? "ok" : "info"}"><span class="small muted">${fmtTime(n.ts)}</span><br>${esc(n.text)} ${n.taskId ? `<a href="#" onclick="openTask('${n.taskId}');return false">${t("viewResult")}</a>` : ""}</div>`).join("") : `<p class="muted">${t("noNotif")}</p>`}<div class="actions"><button class="btn" data-close>${t("close")}</button></div>`);
}
function userMenu() {
  const host = $(".user-menu");
  if ($(".dropdown", host)) return $(".dropdown", host).remove();
  const d = document.createElement("div");
  d.className = "dropdown";
  const g = APP.user.guest, vi = LANG === "vi";
  d.innerHTML = g ? `<div class="head"><b>${esc(APP.user.displayName)}</b><br><span class="small muted">${vi ? "Không cần đăng nhập" : "No sign-in needed"}</span></div>
    <button data-a="admin">🔐 ${vi ? "Đăng nhập Quản trị" : "Administrator sign-in"}</button>
    <button data-a="ai">🤖 ${vi ? "Đăng nhập tài khoản AI" : "Sign in to an AI account"}</button>`
    : `<div class="head"><b>${esc(APP.user.displayName)}</b><br><span class="small muted">${esc(APP.user.username)} · ${t("r_" + APP.user.role)}</span></div>
    <button data-a="acc">🔑 ${t("myAccount")} / ${t("changePw")}</button>
    <button data-a="theme">${APP.ui.theme === "dark" ? "☀️ " + t("light") : "🌙 " + t("dark")}</button>
    <button data-a="out">🚪 ${APP.ui.requireLogin ? t("logout") : (vi ? "Thoát Quản trị" : "Leave admin mode")}</button>`;
  host.appendChild(d);
  d.onclick = e => {
    const a = e.target.closest("button")?.dataset.a; d.remove();
    if (a === "acc") go("settings", "account");
    if (a === "theme") { APP.ui.theme = APP.ui.theme === "dark" ? "light" : "dark"; DB.kset("ui", APP.ui); applyUi(); }
    if (a === "out") logout();
    if (a === "admin") adminLogin();
    if (a === "ai") go("settings", "ai");
  };
  setTimeout(() => document.addEventListener("click", () => d.remove(), { once: true }), 0);
}

// ================= TRANG VĂN PHÒNG =================
async function pgOffice(el) {
  const projects = (await DB.all("projects")).sort((a, b) => b.updatedAt - a.updatedAt);
  if (APP.projectId && !projects.find(p => p.id === APP.projectId)) APP.projectId = null;
  el.innerHTML = `
  <div class="office-left">
    <div class="stage" id="stage">
      <canvas id="officeCanvas"></canvas>
      <div class="stage-ctl">
        <button class="btn sm" id="oc_reset" title="${t("resetView")}">🎯 ${t("resetView")}</button>
        <button class="btn sm" id="oc_rl" title="${t("rotate")} (Q)">⟲</button>
        <button class="btn sm" id="oc_rr" title="${t("rotate")} (E)">⟳</button>
        <button class="btn sm" id="oc_zi" title="${t("zoomIn")}">＋</button>
        <button class="btn sm" id="oc_zo" title="${t("zoomOut")}">－</button>
        <button class="btn sm ${APP.ui.eco ? "gold" : ""}" id="oc_eco">🍃 ${t("eco")}</button>
        <button class="btn sm ${APP.ui.sound ? "gold" : ""}" id="oc_snd">${APP.ui.sound ? "🔊" : "🔇"} ${t("sound")}</button>
      </div>
      <div class="fps" id="fpsTag"></div>
      <div class="stage-legend">${t("legend")}</div>
      <div id="infoCard"></div>
    </div>
    <div class="progressbar" id="progress"></div>
  </div>
  <aside class="chat" id="chatPane">
    <div class="chat-head">
      <div class="row"><b style="color:var(--gold)">💬 ${t("assignTitle")}</b></div>
      <div class="row mt" style="margin-top:8px"><select class="inp" id="projSel" style="flex:1"><option value="">${t("noProject")}</option>${projects.map(p => `<option value="${p.id}" ${p.id === APP.projectId ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
      <button class="btn icon" title="${t("edit")}" id="editProjBtn">✏️</button><button class="btn icon" title="${t("newProject")}" id="newProjBtn">＋</button></div>
    </div>
    <div class="chat-body" id="chatBody"></div>
    <div class="chat-foot" id="chatFoot">
      <div class="attach-list" id="attachList"></div>
      <textarea class="inp" id="reqInput" rows="3" placeholder="${esc(t("reqPlaceholder"))}"></textarea>
      <div class="row" style="margin-top:8px">
        <label class="btn sm" title="${t("attach")}">📎 ${t("attach")}<input type="file" id="fileInp" multiple hidden accept=".docx,.pdf,.xlsx,.pptx,.txt,.md,.csv,.doc,.xls,.png,.jpg,.jpeg"></label>
        <button class="btn sm" id="imgBtn" title="${LANG === "vi" ? "Tạo hình ảnh bằng AI" : "Create an image"}">🎨 ${LANG === "vi" ? "Tạo hình ảnh" : "Image"}</button>
        <span class="grow"></span>
        <button class="btn primary" id="sendBtn">🚀 ${t("send")}</button>
      </div>
    </div>
  </aside>`;
  Office.attach($("#officeCanvas")); Office.start();
  Office.onPick(showInfoCard);
  $("#oc_reset").onclick = () => Office.reset();
  $("#oc_rl").onclick = () => Office.rotate(-1);
  $("#oc_rr").onclick = () => Office.rotate(1);
  $("#oc_zi").onclick = () => Office.zoomBy(1.15);
  $("#oc_zo").onclick = () => Office.zoomBy(1 / 1.15);
  $("#oc_eco").onclick = () => { APP.ui.eco = !APP.ui.eco; Office.setEco(APP.ui.eco); DB.kset("ui", APP.ui); $("#oc_eco").classList.toggle("gold", APP.ui.eco); };
  $("#oc_snd").onclick = () => { APP.ui.sound = !APP.ui.sound; Office.setSound(APP.ui.sound); DB.kset("ui", APP.ui); $("#oc_snd").innerHTML = (APP.ui.sound ? "🔊 " : "🔇 ") + t("sound"); $("#oc_snd").classList.toggle("gold", APP.ui.sound); };
  $("#projSel").onchange = e => { APP.projectId = e.target.value || null; DB.kset("lastProject", APP.projectId); renderChat(); };
  $("#editProjBtn").onclick = async () => { if (!APP.projectId) return toast(t("needProject"), "warn"); projectForm(await DB.get("projects", APP.projectId), () => renderPage()); };
  $("#newProjBtn").onclick = () => projectForm(null, p => { APP.projectId = p.id; DB.kset("lastProject", p.id); renderPage(); });
  $("#fileInp").onchange = e => addAttachments([...e.target.files]);
  $("#sendBtn").onclick = submitRequest;
  $("#imgBtn").onclick = () => imageStudio({ prompt: $("#reqInput").value.trim() });
  $("#reqInput").onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submitRequest(); };
  const pane = $("#chatPane");
  pane.addEventListener("dragover", e => { e.preventDefault(); pane.classList.add("drop-hi"); });
  pane.addEventListener("dragleave", () => pane.classList.remove("drop-hi"));
  pane.addEventListener("drop", e => { e.preventDefault(); pane.classList.remove("drop-hi"); addAttachments([...e.dataTransfer.files]); });
  if (!can("user")) { $("#reqInput").disabled = true; $("#sendBtn").disabled = true; $("#reqInput").placeholder = t("viewOnly"); }
  renderAttach(); renderChat(); renderProgress();
}
function showInfoCard(info) {
  const host = $("#infoCard"); if (!host) return;
  let html = "";
  if (info.type === "char") {
    const c = info.c, a = APP.agents.find(x => x.id === c.dept);
    html = `<b style="color:var(--gold)">${esc(a && (c.head || c.boss || c.id === "sup") ? (a.nick ? a.nick + " – " : "") + a.name : (LANG === "vi" ? c.vi : c.en))}</b><div class="small muted">${esc(a ? a.title + " · " + a.dept : (LANG === "vi" ? c.vi : c.en))}</div>
      <div class="mt small"><b>${t("agentInfo")}:</b> ${esc(c.activity || t("idle"))}</div>
      ${c.history.length ? `<div class="mt small"><b>${t("recent")}:</b><ul style="margin:4px 0;padding-left:18px">${c.history.map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
      ${c.pet ? "" : `<button class="btn sm mt" onclick="Office.tummy('${c.id}');this.closest('.info-card').remove()">😖 ${LANG === "vi" ? "Cho đau bụng!" : "Tummy ache!"}</button>`}`;
  } else {
    const z = info.z, a = APP.agents.find(x => x.zone === z.id);
    const people = Office.chars.filter(c => Math.floor(c.x) >= z.x && c.x < z.x + z.w && c.y >= z.y && c.y < z.y + z.d);
    html = `<b style="color:var(--gold)">${esc(LANG === "vi" ? z.vi : z.en)}</b>${a ? `<div class="small muted">${esc(a.name)}</div><div class="small mt">${esc(a.jobs)}</div>` : ""}
      <div class="small mt">${z.light > 0.3 ? "💡 " + t("running") : "🌙 " + t("idle")} · 👥 ${people.length}</div>`;
  }
  const x = Math.min(info.x + 12, $("#stage").clientWidth - 300), y = Math.min(info.y + 12, $("#stage").clientHeight - 220);
  host.innerHTML = `<div class="card info-card" style="left:${x}px;top:${y}px"><button class="x" onclick="this.parentElement.remove()">✕</button>${html}</div>`;
}
// ================= XƯỞNG HÌNH ẢNH =================
const IMG_STYLES = () => LANG === "vi"
  ? [["", "Tự động"], ["photorealistic photo, natural light, high detail", "Ảnh chụp thật"], ["flat vector illustration, clean shapes, soft colors", "Minh họa phẳng"], ["cute chibi cartoon style, pastel colors", "Hoạt hình Chibi"], ["health communication poster, bold title area, clear layout", "Poster truyền thông y tế"], ["clean infographic, icons, simple charts, white background", "Infographic"], ["3D render, soft lighting, isometric", "3D isometric"], ["watercolor painting", "Màu nước"]]
  : [["", "Auto"], ["photorealistic photo", "Photo"], ["flat vector illustration", "Flat illustration"], ["cute chibi cartoon", "Chibi cartoon"], ["health poster", "Health poster"], ["infographic", "Infographic"], ["3D isometric render", "3D isometric"], ["watercolor", "Watercolor"]];
function imageStudio(opts = {}) {
  const vi = LANG === "vi";
  const srcs = IMG.available();
  const m = modal(`<h3>🎨 ${vi ? "Tạo hình ảnh bằng AI" : "Create an image"}</h3>
    <label class="f">${vi ? "Mô tả hình ảnh cần tạo" : "Describe the image"}</label>
    <textarea class="inp" id="im_p" rows="3" placeholder="${vi ? "VD: Poster tuyên truyền rửa tay 5 thời điểm, điều dưỡng mặc áo blouse trắng đang rửa tay, nền xanh dương nhạt" : "e.g. A nurse washing hands, light blue background"}">${esc(opts.prompt || "")}</textarea>
    <div class="row">
      <div class="grow"><label class="f">${vi ? "Phong cách" : "Style"}</label><select class="inp" id="im_st">${IMG_STYLES().map(([v, l]) => `<option value="${esc(v)}">${l}</option>`).join("")}</select></div>
      <div class="grow"><label class="f">${vi ? "Khổ ảnh" : "Size"}</label><select class="inp" id="im_sz"><option value="square">${vi ? "Vuông 1:1" : "Square"}</option><option value="wide">${vi ? "Ngang 16:9 (slide, banner)" : "Wide 16:9"}</option><option value="tall">${vi ? "Dọc 9:16 (poster, điện thoại)" : "Tall 9:16"}</option></select></div>
      <div class="grow"><label class="f">${vi ? "Dùng nguồn" : "Source"}</label><select class="inp" id="im_src"><option value="auto">${vi ? "Tự động" : "Auto"}</option>${srcs.map(s => `<option value="${s}">${IMG.sources[s][vi ? "vi" : "en"]}</option>`).join("")}</select></div>
    </div>
    <details class="mt" ${srcs.length ? "" : "open"}><summary class="small"><b>🔑 ${vi ? "Nguồn tạo ảnh" : "Image sources"}</b> ${srcs.length ? `<span class="muted">(${vi ? "đang có" : "ready"}: ${srcs.map(s => IMG.sources[s][vi ? "vi" : "en"]).join(", ")})</span>` : `<span style="color:var(--amber)">${vi ? "— chưa có, hãy kết nối một nguồn" : "— none yet"}</span>`}</summary>
      <div class="card mt" style="padding:10px">
        <div class="row">${AI.keys.puter ? `<span class="small">✔ ${vi ? "Đã đăng nhập tài khoản AI (Puter)" : "Signed in (Puter)"}</span>` : `<button class="btn gold sm" id="im_puter">🔓 ${vi ? "Đăng nhập tài khoản AI (Puter) — tạo ảnh không cần khóa" : "Sign in (Puter)"}</button>`}</div>
        <div class="row mt"><span class="small">🌸 ${vi ? "Hoặc khóa Pollinations miễn phí" : "Or a free Pollinations key"} (<a href="https://enter.pollinations.ai" target="_blank" rel="noopener">${vi ? "đăng nhập & lấy khóa" : "get a key"} ↗</a>):</span>${pwField("im_pk", IMG.polKey ? "•••••••• (" + (vi ? "đã lưu" : "saved") + ")" : "pk_… / sk_…")}<button class="btn sm" id="im_pks">💾</button></div>
        <p class="small muted">${vi ? "Đã có khóa Gemini hoặc OpenAI ở Cài đặt → AI thì cũng tạo ảnh được." : "Gemini/OpenAI keys from Settings → AI also work."}</p>
      </div></details>
    <label class="row small mt"><input type="checkbox" id="im_en" ${AI.hasCloud() && !AI.isManual() ? "checked" : "disabled"}> ${vi ? "Nhờ AI viết lại mô tả chi tiết (tiếng Anh) để ảnh đẹp, đúng ý hơn" : "Let AI enhance the prompt"}</label>
    <p class="small muted">${vi ? "⚠ Không đưa thông tin định danh người bệnh vào mô tả — mô tả được gửi tới dịch vụ tạo ảnh trực tuyến. AI vẽ chữ tiếng Việt thường chưa chuẩn: nên thêm chữ sau bằng PowerPoint/Canva." : "Do not include patient identifiers."}</p>
    <div id="im_out" class="center mt" style="min-height:60px"></div>
    <div class="actions"><button class="btn" data-close>${t("close")}</button><button class="btn" id="im_dl" disabled>⬇ ${vi ? "Tải ảnh PNG" : "Download PNG"}</button><button class="btn" id="im_sv" disabled>💾 ${vi ? "Lưu vào dự án" : "Save to project"}</button><button class="btn primary" id="im_go">🎨 ${vi ? "Tạo ảnh" : "Generate"}</button></div>`, { wide: true });
  let cur = null;
  const out = $("#im_out", m.el);
  if (!window.puter) AI.loadPuter().catch(() => { });
  const reopen = () => { const p = $("#im_p", m.el).value; m.close(); imageStudio({ prompt: p }); };
  if ($("#im_puter", m.el)) $("#im_puter", m.el).onclick = async () => { try { await AI.loginPuter(); toast(vi ? "Đã đăng nhập tài khoản AI." : "Signed in.", "ok"); updateStatus(); reopen(); } catch (e) { toast((e && e.message) || (vi ? "Chưa đăng nhập (cửa sổ bị đóng/chặn)." : "Sign-in cancelled."), "warn"); } };
  $("#im_pks", m.el).onclick = async () => { const k = $("#im_pk", m.el).value.trim(); if (!k) return; await IMG.setPolKey(k); await audit("img_key_set", "pollinations"); toast(vi ? "Đã lưu khóa Pollinations." : "Key saved.", "ok"); reopen(); };
  $("#im_go", m.el).onclick = async () => {
    const desc = $("#im_p", m.el).value.trim(); if (!desc) return toast(vi ? "Nhập mô tả hình ảnh." : "Enter a description.", "warn");
    if (PII.scan(desc).length) return toast(vi ? "Mô tả có thông tin định danh người bệnh — hãy bỏ đi trước khi tạo ảnh." : "Remove patient identifiers first.", "err", 7000);
    const go = $("#im_go", m.el); go.disabled = true;
    out.innerHTML = `<div class="muted">⏳ ${vi ? "Mr. Lầy đang vẽ… (10–60 giây)" : "Drawing… (10–60 s)"}</div>`;
    Office.emit("dept_start", { dept: "media" }); Office.emit("working", { dept: "media", text: vi ? "Vẽ hình ảnh" : "Drawing" });
    try {
      const style = $("#im_st", m.el).value;
      const prompt = $("#im_en", m.el).checked ? await IMG.enhance(desc, style) : desc + (style ? ", " + style : "");
      const r = await IMG.gen(prompt, { size: $("#im_sz", m.el).value, source: $("#im_src", m.el).value });
      cur = { id: uid("i"), projectId: APP.projectId || null, desc, prompt, source: r.source, size: $("#im_sz", m.el).value, blob: r.blob, ts: Date.now(), by: APP.user.displayName };

      const url = URL.createObjectURL(r.blob);
      out.innerHTML = `<img src="${url}" style="max-width:100%;max-height:52vh;border-radius:10px;box-shadow:0 4px 20px rgba(0,0,0,.35)"><div class="small muted mt">${esc(IMG.sources[r.source][vi ? "vi" : "en"])}${prompt !== desc ? ` · <span title="${esc(prompt)}">${vi ? "mô tả đã được AI viết lại" : "enhanced prompt"}</span>` : ""}</div>`;
      $("#im_dl", m.el).disabled = false; $("#im_sv", m.el).disabled = false;
      await audit("image_create", desc.slice(0, 120));
      Office.emit("dept_done", { dept: "media" });
    } catch (e) { out.innerHTML = `<div class="msg err">✖ ${esc(e.message || String(e))}</div>`; Office.emit("error", { dept: "media", msg: e.message }); }
    go.disabled = false; go.textContent = "🔁 " + (vi ? "Tạo lại" : "Regenerate");
    setTimeout(() => { if (!Orch.current) Office.emit("idle"); }, 4000);
  };
  $("#im_dl", m.el).onclick = () => cur && downloadImage(cur);
  $("#im_sv", m.el).onclick = async () => { if (!cur) return; await DB.put("images", cur); touchProject(cur.projectId); toast(vi ? "Đã lưu ảnh vào dự án (xem ở Dự án / Kho dữ liệu)." : "Saved.", "ok"); $("#im_sv", m.el).disabled = true; };
}
// Xuất ảnh PNG (chuyển định dạng nếu nguồn trả về JPEG/WebP)
async function downloadImage(im) {
  const name = safeName((im.desc || "hinh-anh").slice(0, 50)) + ".png";
  let blob = im.blob;
  if (blob.type !== "image/png") {
    try { const bmp = await createImageBitmap(blob); const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height; cv.getContext("2d").drawImage(bmp, 0, 0); blob = await new Promise(r => cv.toBlob(r, "image/png")); } catch { }
  }
  downloadBlob(blob, name);
  audit("image_export", name);
}
const blobToDataUrl = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
const dataUrlToBlob = async u => (await fetch(u)).blob();
function viewImage(im) {
  const url = URL.createObjectURL(im.blob), vi = LANG === "vi";
  const m = modal(`<h3>🖼 ${esc(im.desc.slice(0, 80))}</h3><div class="center"><img src="${url}" style="max-width:100%;max-height:65vh;border-radius:10px"></div>
    <p class="small muted">${fmtTime(im.ts)} · ${esc(im.by || "")} · ${esc((IMG.sources[im.source] || {})[vi ? "vi" : "en"] || im.source)}</p>
    <div class="actions"><button class="btn" data-close>${t("close")}</button><button class="btn danger" id="vi_del">🗑 ${t("del")}</button><button class="btn primary" id="vi_dl">⬇ ${vi ? "Tải PNG" : "Download"}</button></div>`, { wide: true });
  $("#vi_dl", m.el).onclick = () => downloadImage(im);
  $("#vi_del", m.el).onclick = async () => { if (!(await confirmDlg(vi ? "Xóa vĩnh viễn hình ảnh này?" : "Delete this image?"))) return; await DB.del("images", im.id); await audit("image_delete", im.desc.slice(0, 80)); m.close(); renderPage(); };
}
async function addAttachments(files) {
  if (!APP.projectId) return toast(t("needProject"), "warn");
  for (const f of files) {
    try {
      const r = await Reader.read(f);
      const doc = { id: uid("d"), projectId: APP.projectId, name: f.name, ext: r.ext, size: r.size, text: r.text, warn: r.warn, addedAt: Date.now(), addedBy: APP.user.username };
      await DB.put("docs", doc);
      APP.attachments.push(doc);
      toast(`${t("readOk")}: ${f.name} (${r.text.length.toLocaleString()} ${t("chars")})${r.warn ? " — " + r.warn : ""}`, r.warn ? "warn" : "ok", 6000);
    } catch (e) { toast(t("readFail") + ": " + f.name + " – " + e.message, "err"); }
  }
  touchProject(APP.projectId);
  renderAttach();
}
function renderAttach() {
  const el = $("#attachList"); if (!el) return;
  el.innerHTML = APP.attachments.filter(d => d.projectId === APP.projectId).map(d => `<span class="chip">📄 ${esc(d.name)} <button onclick="APP.attachments=APP.attachments.filter(x=>x.id!=='${d.id}');renderAttach()">✕</button></span>`).join("");
}
async function submitRequest() {
  const txt = $("#reqInput").value.trim();
  if (!txt) return;
  if (!can("user")) return toast(t("noPerm"), "err");
  if (!APP.projectId) return toast(t("needProject"), "warn");
  // trả lời câu hỏi bổ sung của Giám đốc AI
  const asking = (await DB.all("tasks")).find(x => x.projectId === APP.projectId && x.status === "ASKING");
  // Yêu cầu tạo hình ảnh → mở Xưởng hình ảnh với mô tả có sẵn
  if (!asking && /^(hãy\s+)?(tạo|vẽ|thiết kế|làm)\s+(một\s+|1\s+|cho tôi\s+)*(bức\s+|tấm\s+|cái\s+)?(hình|ảnh|tranh|poster|áp phích|banner|logo|minh họa|minh hoạ|infographic)/i.test(txt)) { $("#reqInput").value = ""; return imageStudio({ prompt: txt }); }
  $("#reqInput").value = "";
  if (asking) { Orch.answer(asking.id, txt); return; }
  const task = await Orch.create(txt, APP.projectId, APP.attachments.filter(d => d.projectId === APP.projectId).map(d => d.id));
  APP.attachments = APP.attachments.filter(d => d.projectId !== APP.projectId);
  renderAttach();
  Orch.enqueue(task.id);
}
async function renderChat() {
  const el = $("#chatBody"); if (!el) return;
  if (!APP.projectId) { el.innerHTML = `<div class="bubble sys">${t("welcomeChat")}</div><div class="bubble sys">⚠ ${t("needProject")}</div>`; return; }
  const tasks = (await DB.all("tasks")).filter(x => x.projectId === APP.projectId).sort((a, b) => a.createdAt - b.createdAt).slice(-8);
  let h = `<div class="bubble sys">${t("welcomeChat")}</div>`;
  for (const tk of tasks) {
    h += `<div class="bubble user"><div class="who">${esc(tk.createdByName || tk.createdBy)} · ${fmtTime(tk.createdAt)}</div>${esc(tk.request)}</div>`;
    h += `<div class="bubble agent"><div class="who">🧑‍💼 ${esc(agentLabel("director"))} · ${tk.code} ${stBadge(tk.status)}</div>${stepsHtml(tk)}`;
    for (const l of (tk.log || []).filter(l => l.kind === "msg")) h += `<div class="small mt"><b>${esc(l.who)}:</b> ${esc(l.text)}</div>`;
    if (tk.status === "ASKING" && tk.question) h += `<div class="msg info">❓ ${esc(tk.question)}<br><span class="small">${LANG === "vi" ? "Nhập câu trả lời vào ô bên dưới." : "Type your answer below."}</span></div>`;
    if (tk.status === "ERROR") h += `<div class="msg err">⚠ ${esc(tk.error || "")}</div>`;
    h += `<div class="row mt">`;
    if (["AWAITING", "DONE", "REJECTED"].includes(tk.status) || tk.document) h += `<button class="btn sm primary" onclick="openTask('${tk.id}')">📄 ${t("viewResult")}</button>`;
    if (Orch.isActive(tk) && can("user")) h += tk.status === "PAUSED" ? `<button class="btn sm" onclick="Orch.resume('${tk.id}')">▶ ${t("resume")}</button>` : `<button class="btn sm" onclick="Orch.pause('${tk.id}')">⏸ ${t("pause")}</button>`;
    if (Orch.isActive(tk) && can("user")) h += `<button class="btn sm danger" onclick="Orch.cancel('${tk.id}')">✕ ${t("cancel")}</button>`;
    if (tk.status === "ERROR" && can("user")) h += `<button class="btn sm gold" onclick="Orch.retry('${tk.id}')">↻ ${t("retry")}</button>`;
    const sk = [...new Set(Object.values(tk.skillsUsed || {}).flat())];
    h += `</div>${tk.providers && tk.providers.length ? `<div class="small muted mt">${t("modelUsed")}: ${esc(tk.providers.join(", "))}</div>` : ""}${sk.length ? `<div class="small muted">🧠 Skill: ${esc(sk.join(", "))}</div>` : ""}</div>`;
  }
  el.innerHTML = h;
  el.scrollTop = el.scrollHeight;
}
const STEP_ORDER = ["RECEIVED", "ANALYZING", "ASSIGNING", "WORKING", "QA", "SYNTH", "AWAITING", "DONE"];
function stepsHtml(tk) {
  const curIdx = STEP_ORDER.indexOf(tk.status === "PAUSED" ? tk.pausedAt : tk.status === "RETURNED" ? "WORKING" : tk.status === "ASKING" ? "ANALYZING" : tk.status === "REJECTED" ? "AWAITING" : tk.status === "ERROR" ? tk.errorAt : tk.status);
  let h = `<ul class="steps">`;
  STEP_ORDER.forEach((s, i) => {
    let cls = i < curIdx || tk.status === "DONE" ? "done" : i === curIdx ? (tk.status === "ERROR" ? "fail" : "cur") : "";
    let label = t("st_" + s);
    if (s === "WORKING" && tk.subtasks) label += ": " + tk.subtasks.map(st => `${agentLabel(st.dept)}${st.status === "done" ? " ✓" : st.status === "working" ? " …" : ""}`).join(", ");
    if (s === "QA" && tk.returns) label += ` (${LANG === "vi" ? "trả lại" : "returned"} ${tk.returns}×)`;
    h += `<li class="${cls}">${esc(label)}</li>`;
  });
  return h + "</ul>";
}
const PCT = { NEW: 2, RECEIVED: 8, ANALYZING: 18, ASSIGNING: 28, WORKING: 55, RETURNED: 50, QA: 78, SYNTH: 88, AWAITING: 95, DONE: 100, REJECTED: 95 };
async function renderProgress() {
  const el = $("#progress"); if (!el) return;
  const tk = Orch.current ? await DB.get("tasks", Orch.current) : null;
  if (!tk) { el.innerHTML = `<span>🌙 ${t("idleOffice")}</span><span class="muted small">${Orch.queue.length ? (LANG === "vi" ? "Hàng đợi: " : "Queue: ") + Orch.queue.length : ""}</span>`; return; }
  const cur = tk.subtasks && tk.subtasks.find(s => s.status === "working");
  const pct = tk.status === "WORKING" && tk.subtasks ? 30 + Math.round(45 * tk.subtasks.filter(s => s.status === "done").length / tk.subtasks.length) : (PCT[tk.status] ?? PCT[tk.pausedAt] ?? 0);
  el.innerHTML = `<b>${tk.code}</b> ${stBadge(tk.status)} <span class="small">${cur ? "🏢 " + esc(agentLabel(cur.dept)) : ""}</span><div class="pbar"><i style="width:${pct}%"></i></div><b>${pct}%</b><span class="muted small">${Orch.queue.length ? (LANG === "vi" ? "Chờ: " : "Queue: ") + Orch.queue.length : ""}</span>`;
}
function refreshTaskViews() { if (APP.page === "office") { renderChat(); renderProgress(); } else if (APP.page === "projects" && APP.sub) renderPage(); }

// ================= BỘ ĐIỀU PHỐI AGENT =================
const Orch = {
  queue: [], current: null, ctl: {}, netWaiters: [],
  isActive: tk => !["AWAITING", "DONE", "REJECTED", "ERROR", "ASKING", "NEW"].includes(tk.status) || Orch.queue.includes(tk.id),
  async create(request, projectId, docIds) {
    const d = new Date();
    const all = await DB.all("tasks");
    const code = `NV-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${String(all.length + 1).padStart(3, "0")}`;
    const tk = { id: uid("t"), code, projectId, request, docIds, status: "NEW", createdBy: APP.user.username, createdByName: APP.user.displayName, createdAt: Date.now(), updatedAt: Date.now(), log: [], providers: [], tokens: { in: 0, out: 0 }, returns: 0, versions: [], answers: [] };
    await DB.put("tasks", tk); await audit("task_create", code + ": " + request);
    touchProject(projectId);
    refreshTaskViews();
    return tk;
  },
  enqueue(id) { if (!this.queue.includes(id)) this.queue.push(id); this.pump(); refreshTaskViews(); },
  async pump() {
    if (this.current || !this.queue.length) return;
    const id = this.queue.shift();
    this.current = id;
    try { await this.run(id); } catch (e) { console.error(e); }
    this.current = null;
    if (!this.queue.length && !Office.isBusy()) { /* văn phòng tự về trạng thái rảnh */ }
    refreshTaskViews();
    this.pump();
  },
  async save(tk, patch = {}) { Object.assign(tk, patch, { updatedAt: Date.now() }); await DB.put("tasks", tk); refreshTaskViews(); },
  log(tk, who, text, kind = "msg") { tk.log.push({ ts: Date.now(), who, text, kind }); },
  async gate(tk) {
    const c = this.ctl[tk.id];
    if (c && c.cancel) throw new Error("__cancel");
    while (c && c.paused) { await sleep(400); if (c.cancel) throw new Error("__cancel"); }
  },
  async liveTask(id) { return this.live && this.live.id === id ? this.live : DB.get("tasks", id); },
  async pause(id) { (this.ctl[id] = this.ctl[id] || {}).paused = true; const tk = await this.liveTask(id); await this.save(tk, { pausedAt: tk.status, status: "PAUSED" }); Office.emit("paused"); },
  async resume(id) { const c = this.ctl[id]; if (c) c.paused = false; const tk = await this.liveTask(id); await this.save(tk, { status: tk.pausedAt || "WORKING" }); Office.emit("resumed"); },
  async cancel(id) {
    (this.ctl[id] = this.ctl[id] || {}).cancel = true;
    if (this.ctl[id].abort) this.ctl[id].abort.abort();
    this.queue = this.queue.filter(x => x !== id);
    const tk = await this.liveTask(id);
    await this.save(tk, { status: "ERROR", error: LANG === "vi" ? "Đã hủy theo yêu cầu người dùng." : "Cancelled by user.", errorAt: tk.status });
  },
  retry(id) { delete this.ctl[id]; this.enqueue(id); },
  async answer(id, text) {
    const tk = await DB.get("tasks", id);
    tk.answers.push(text); this.log(tk, APP.user.displayName, text);
    await this.save(tk, { status: "NEW", question: "" });
    this.enqueue(id);
  },
  netBack() { this.netWaiters.splice(0).forEach(r => r()); },

  // ---- Lấy ngữ cảnh tài liệu dự án (tìm theo từ khóa, không phân biệt dấu) ----
  async context(tk, query, maxChars) {
    const docs = (await DB.all("docs")).filter(d => d.projectId === tk.projectId && d.text);
    if (!docs.length) return "";
    const q = [...new Set(fold(query).split(/[^a-z0-9]+/).filter(w => w.length > 2))];
    const chunks = [];
    for (const d of docs) {
      const prio = (tk.docIds || []).includes(d.id) ? 2 : 0;
      for (let i = 0; i < d.text.length; i += 1500) {
        const c = d.text.slice(i, i + 1600), f = fold(c);
        let s = prio; for (const w of q) if (f.includes(w)) s += 1;
        chunks.push({ s, c, name: d.name, i });
      }
    }
    chunks.sort((a, b) => b.s - a.s || a.i - b.i);
    let out = "", n = 0;
    // Biểu mẫu của dự án luôn được đưa vào trước
    for (const d of docs.filter(d => d.isTemplate)) {
      const c = d.text.slice(0, Math.min(6000, Math.floor(maxChars / 2)));
      if (n + c.length > maxChars) break;
      out += `\n[BIỂU MẪU BẮT BUỘC: ${d.name}] — trình bày sản phẩm theo đúng bố cục, đề mục, thể thức của biểu mẫu này\n${c}\n`; n += c.length;
    }
    for (let i = chunks.length - 1; i >= 0; i--) if (docs.find(d => d.name === chunks[i].name && d.isTemplate)) chunks.splice(i, 1);
    for (const ch of chunks) { if (n + ch.c.length > maxChars) break; out += `\n[Nguồn: ${ch.name}]\n${ch.c}\n`; n += ch.c.length; }
    return out;
  },
  agent(id) { return APP.agents.find(a => a.id === id) || DEFAULT_AGENTS.find(a => a.id === id); },

  // ---- Gọi AI có xử lý mất mạng ----
  async ai(tk, agentId, user, maxTokens, extraSkills = []) {
    const a = this.agent(agentId);
    let prov = AI.route(a, { pii: tk.pii === "local", force: tk.force });
    if (prov === "cloud" && !navigator.onLine) {
      const ch = await choice("📡 " + t("offline"), esc(t("netAsk")), [{ label: t("waitNet"), value: "wait" }, { label: t("useLocal"), value: "local", cls: "primary" }]);
      if (ch === "local") { tk.force = "local"; prov = "local"; }
      else { await new Promise(r => this.netWaiters.push(r)); }
    }
    // Hướng dẫn dự án + Skill phù hợp (giống Projects trên Claude)
    const project = await DB.get("projects", tk.projectId);
    const isLocal = prov === "local" || (prov === "cloud" && AI.isManual()); // AI cục bộ và chế độ sao chép – dán: câu lệnh gọn
    let picked = Skills.pick(tk.request + "\n" + String(user).slice(0, 2500), agentId, project, isLocal ? 1 : 3);
    // skill do Giám đốc AI chỉ định cho việc này được ưu tiên
    const assigned = extraSkills.map(id => Skills.get(id)).filter(s => s && (Skills.isOn(s) || (project && project.skillMode === "custom" && (project.skills || []).includes(s.id))));
    if (assigned.length) picked = [...assigned.map(s => ({ s, why: "Giám đốc giao" })), ...picked.filter(x => !assigned.includes(x.s))];
    picked = picked.slice(0, isLocal ? 2 : 5);
    tk.skillsUsed = tk.skillsUsed || {};
    tk.skillsUsed[agentId] = picked.map(x => x.s.name);
    if (prov === "sim") return { text: null, model: t("simulate"), sim: true };
    let sys = COMMON_PROMPT(a, LANG);
    if (project && project.instructions && project.instructions.trim()) sys += `\n\n## HƯỚNG DẪN RIÊNG CỦA DỰ ÁN "${project.name}" (bắt buộc tuân theo)\n${project.instructions.trim()}`;
    sys += Skills.block(picked, isLocal ? 2400 : 14000);
    if (isLocal) sys += "\n\nLUÔN viết ra sản phẩm hoàn chỉnh ngay; chỗ thiếu dữ liệu thì ghi [CHƯA ĐỦ DỮ LIỆU: …], KHÔNG hỏi lại người dùng.";
    let u = user;
    if (tk.pii === "mask") u = PII.mask(u);
    const ctl = new AbortController(); (this.ctl[tk.id] = this.ctl[tk.id] || {}).abort = ctl;
    const r = await AI.call(prov, sys, u, maxTokens || (prov === "local" ? 2500 : 6000), ctl.signal, a);
    tk.tokens.in += r.tin; tk.tokens.out += r.tout;
    if (!tk.providers.includes(r.model)) tk.providers.push(r.model);
    return r;
  },

  // ---- Chạy một nhiệm vụ qua máy trạng thái ----
  async run(id) {
    const tk = await DB.get("tasks", id);
    this.live = tk;
    this.ctl[id] = this.ctl[id] || {};
    const vi = LANG === "vi";
    const project = await DB.get("projects", tk.projectId);
    const agentsList = APP.agents.filter(a => a.enabled && !["director", "qa", "archive"].includes(a.id));
    try {
      // KIỂM TRA DỮ LIỆU ĐỊNH DANH (trước khi gửi lên Claude)
      if (!tk.pii) {
        const sample = tk.request + "\n" + (await this.context(tk, tk.request, 30000));
        const found = PII.scan(sample);
        const prov = AI.route(this.agent("director"));
        if (found.length && prov === "cloud") {
          const list = found.map(f => `<li><b>${esc(f.k)}</b> × ${f.n}</li>`).join("");
          const auto = AI.cfg.mode === "auto" && AI.ollamaOk;
          const ch = auto ? "local" : await choice("🛡 " + t("piiTitle"), `<p>${t("piiDesc")}</p><ul>${list}</ul>`, [{ label: t("cancel"), value: null }, { label: t("piiSend"), value: "send" }, ...(AI.ollamaOk ? [{ label: t("piiLocal"), value: "local" }] : []), { label: t("piiMask"), value: "mask", cls: "primary" }]);
          if (!ch) { await this.save(tk, { status: "ERROR", error: vi ? "Đã hủy do có dữ liệu định danh." : "Cancelled (identifiers).", errorAt: "RECEIVED" }); return; }
          tk.pii = ch; if (ch === "local") tk.force = "local";
          if (auto) toast(vi ? "Phát hiện dữ liệu định danh → tự chuyển xử lý ngoại tuyến." : "Identifiers found → processing offline.", "warn", 6000);
          await audit("pii", tk.code + ": " + ch + " (" + found.map(f => f.k).join(", ") + ")");
        } else tk.pii = "none";
      }
      // TIẾP NHẬN
      await this.save(tk, { status: "RECEIVED", startedAt: tk.startedAt || Date.now(), error: "" });
      Office.emit("task_new", { id: tk.code });
      this.log(tk, agentLabel("director"), (vi ? "Đã tiếp nhận nhiệm vụ " : "Task received ") + tk.code, "sys");
      await sleep(1800); await this.gate(tk);

      // Sao chép – dán qua trang web AI: chỉ một câu lệnh
      if (AI.isManual() && AI.route(this.agent("director"), { force: tk.force }) === "cloud") return await this.singleShot(tk, project);

      // PHÂN TÍCH + PHÂN CÔNG
      if (!tk.plan || tk.answers.length > (tk.planAnswers || 0)) {
        await this.save(tk, { status: "ANALYZING" });
        Office.emit("analyzing");
        const ctx = await this.context(tk, tk.request, AI.route(this.agent("director")) === "local" ? 5000 : 14000);
        const deptList = agentsList.map(a => `- ${a.id}: ${a.dept} — ${a.jobs}`).join("\n");
        // Danh mục skill để Giám đốc AI giao cho từng phòng (chỉ khi dùng Claude — AI cục bộ có ngữ cảnh ngắn)
        const pool = project && project.skillMode === "custom" ? (project.skills || []).map(id => Skills.get(id)).filter(Boolean) : Skills.enabled();
        const catalog = AI.route(this.agent("director"), { force: tk.force }) === "cloud" && pool.length ? "\n\nDANH MỤC SKILL (id — mô tả). Với mỗi việc con, chọn 0–3 skill phù hợp nhất và ghi vào \"skills\":\n" + pool.map(s => `- ${s.id} — ${(s.description || "").slice(0, 160)}`).join("\n") : "";
        const u = `YÊU CẦU CỦA NGƯỜI DÙNG:\n${tk.request}\n\n${tk.answers.length ? "THÔNG TIN BỔ SUNG TỪ NGƯỜI DÙNG:\n" + tk.answers.join("\n") + "\n\n" : ""}DỰ ÁN: ${project ? project.name + " – " + (project.desc || "") + " – Đơn vị: " + (project.unit || "") : ""}\n\nTRÍCH TÀI LIỆU DỰ ÁN:\n${ctx || "(không có tài liệu)"}\n\nCÁC PHÒNG CÓ THỂ GIAO VIỆC:\n${deptList}${catalog}\n\nHãy phân tích yêu cầu và phân công để THỰC HIỆN yêu cầu (không phải lập kế hoạch cho người dùng). Trả về DUY NHẤT một JSON:\n{"analysis":"…","deliverable":"<mô tả chính xác sản phẩm cuối người dùng muốn nhận, VD: 'bài phát biểu khai mạc hội nghị, khoảng 600 từ'>","product_type":"…","missing_info":["…"],"ask_user":false,"question":"","subtasks":[{"dept":"<id phòng>","instruction":"<chỉ đạo cụ thể: viết nội dung gì, gồm những ý nào>","skills":["<id skill>"]}]}\nQuy tắc: (1) Sản phẩm cuối phải ĐÚNG loại người dùng yêu cầu: hỏi gì trả lời nấy, yêu cầu viết bài thì viết bài, yêu cầu bảng thì lập bảng; CHỈ làm kế hoạch khi người dùng yêu cầu kế hoạch. (2) Việc con đầu tiên giao cho phòng phù hợp nhất để VIẾT TRỌN sản phẩm chính; chỉ thêm phòng khác khi yêu cầu thật sự có phần riêng (bảng kinh phí, nội dung slide, bộ câu hỏi…). Yêu cầu đơn giản → 1 việc con. (3) Chỉ đạo phải nêu rõ phòng cần VIẾT RA nội dung hoàn chỉnh và chép lại đủ các ý, định dạng, độ dài trong yêu cầu. (4) Tối đa 5 việc con, sắp theo thứ tự thực hiện. (5) Chỉ đặt ask_user=true khi thiếu thông tin then chốt khiến không thể bắt đầu (thiếu số liệu thì KHÔNG hỏi mà để các phòng gắn nhãn [CHƯA ĐỦ DỮ LIỆU]).`;
        const r = await this.ai(tk, "director", u, 1500);
        await this.gate(tk);
        let plan = r.sim ? SIM.plan(tk.request) : extractJson(r.text);
        if (!plan || !Array.isArray(plan.subtasks)) plan = { ...SIM.plan(tk.request), analysis: (r.text || "").slice(0, 600) };
        plan.subtasks = plan.subtasks.filter(s => this.agent(s.dept)).slice(0, 5);
        if (!plan.subtasks.length) plan.subtasks = SIM.plan(tk.request).subtasks;
        if (plan.ask_user && plan.question && tk.answers.length < 2) {
          this.log(tk, agentLabel("director"), plan.question);
          await this.save(tk, { status: "ASKING", question: plan.question });
          Office.emit("awaiting");
          notify(`${tk.code}: ${plan.question}`, "warn", tk.id);
          return;
        }
        tk.plan = plan; tk.planAnswers = tk.answers.length;
        tk.subtasks = plan.subtasks.map(s => ({ dept: s.dept, instruction: s.instruction, skills: Array.isArray(s.skills) ? s.skills.filter(id => Skills.get(id)).slice(0, 3) : [], status: "pending", output: "", note: "", rejects: 0 }));
        this.log(tk, agentLabel("director"), (vi ? "Phân tích: " : "Analysis: ") + (plan.analysis || ""));
        if (plan.missing_info && plan.missing_info.length) this.log(tk, agentLabel("director"), (vi ? "Thông tin còn thiếu: " : "Missing info: ") + plan.missing_info.join("; "));
        await this.save(tk, { status: "ASSIGNING" });
        // ước tính chi phí token
        if (AI.route(this.agent("admin"), { force: tk.force }) === "cloud") {
          const est = Math.round((ctx.length + 4000) / 3 * (tk.subtasks.length + 2));
          if (est > 40000) {
            const ok = await choice("💰 " + t("costTitle"), esc(t("costDesc", { n: est.toLocaleString() })), [{ label: t("cancel"), value: false }, { label: "OK", value: true, cls: "primary" }]);
            if (!ok) { await this.save(tk, { status: "ERROR", error: vi ? "Người dùng không đồng ý chi phí." : "Cost not approved.", errorAt: "ASSIGNING" }); return; }
          }
        }
        // Họp giao ban: tất cả nhân viên AI vào phòng họp, rồi mới về chỗ bắt đầu làm việc
        this.log(tk, agentLabel("director"), vi ? "Họp giao ban toàn văn phòng trước khi làm việc." : "Kick-off meeting with all staff.", "sys");
        Office.emit("meeting_all");
        await sleep(13000); await this.gate(tk);
        Office.emit("meeting_end");
        Office.emit("assign", { depts: [...new Set(tk.subtasks.map(s => s.dept))] });
        await sleep(2500 + tk.subtasks.length * 2200); await this.gate(tk);
      }

      // ĐANG XỬ LÝ + KIỂM SOÁT (trả lại tối đa 2 lần)
      let qaFeedback = tk.feedback ? { dept: null, reason: tk.feedback } : null;
      for (let round = 0; round < 4; round++) {
        await this.save(tk, { status: "WORKING" });
        for (let i = 0; i < tk.subtasks.length; i++) {
          const st = tk.subtasks[i];
          if (st.status === "done" && !(qaFeedback && (qaFeedback.dept === st.dept || !qaFeedback.dept))) continue;
          await this.gate(tk);
          st.status = "working"; await this.save(tk);
          Office.emit("dept_start", { dept: st.dept });
          await sleep(1200);
          Office.emit("working", { dept: st.dept, text: st.instruction.slice(0, 80) });
          const a = this.agent(st.dept);
          const ctx = await this.context(tk, tk.request + " " + st.instruction, AI.route(a, { force: tk.force }) === "local" ? 4500 : 16000);
          const prev = tk.subtasks.filter((s, j) => j !== i && s.output).map(s => `--- Kết quả của ${agentShort(s.dept)} ---\n${s.output.slice(0, 3000)}`).join("\n\n");
          const u = `NHIỆM VỤ ${tk.code} — YÊU CẦU GỐC CỦA NGƯỜI DÙNG:\n${tk.request}\n${tk.answers.length ? "\nTHÔNG TIN BỔ SUNG: " + tk.answers.join(" | ") : ""}${tk.plan && tk.plan.deliverable ? "\n\nSẢN PHẨM CUỐI NGƯỜI DÙNG CẦN NHẬN: " + tk.plan.deliverable : ""}\n\nCHỈ ĐẠO CỦA GIÁM ĐỐC CHO ${a.dept.toUpperCase()}:\n${st.instruction}\n\nDỰ ÁN: ${project ? project.name + " – Đơn vị: " + (project.unit || "[CHƯA ĐỦ DỮ LIỆU]") : ""}\n\nTÀI LIỆU DỰ ÁN (chỉ được dùng nguồn này làm căn cứ):\n${ctx || "(Dự án chưa có tài liệu đầu vào)"}\n\n${prev ? "KẾT QUẢ CÁC PHÒNG KHÁC (để thống nhất):\n" + prev + "\n\n" : ""}${qaFeedback && (!qaFeedback.dept || qaFeedback.dept === st.dept) ? "YÊU CẦU SỬA (từ Phòng Kiểm soát/Người phê duyệt):\n" + qaFeedback.reason + "\nBản trước của bạn:\n" + (st.output || "").slice(0, 5000) + "\n\n" : ""}Hãy VIẾT NGAY nội dung hoàn chỉnh của phần việc được giao — chính là sản phẩm người dùng sẽ dùng (không viết kế hoạch thực hiện, không mô tả cách làm, không hỏi lại), bám sát từng ý của yêu cầu gốc. Trình bày bằng Markdown (tiêu đề #, ##; bảng Markdown khi có số liệu). Sau sản phẩm, thêm mục "### GHI CHÚ CHO GIÁM ĐỐC" liệt kê vấn đề cần quyết định và thông tin cần xác minh.`;
          const r = await this.ai(tk, st.dept, u, undefined, st.skills || []);
          await this.gate(tk);
          if (r.sim) await sleep(2500);
          const out = r.sim ? SIM.work(st.dept, tk.request) : r.text;
          const k = out.search(/#{2,4}\s*GHI CHÚ CHO GIÁM ĐỐC|#{2,4}\s*NOTES FOR THE DIRECTOR/i);
          st.output = k >= 0 ? out.slice(0, k).trim() : out.trim();
          st.note = k >= 0 ? out.slice(k).replace(/^#+.*\n/, "").trim() : "";
          st.status = "done"; st.provider = r.model;
          this.log(tk, agentLabel(st.dept), (vi ? "Đã hoàn thành phần việc" : "Completed") + (r.model ? " (" + r.model + ")" : ""), "sys");
          await this.save(tk);
          Office.emit("dept_done", { dept: st.dept });
          const next = tk.subtasks[i + 1];
          if (next && next.dept !== st.dept) { Office.emit("handoff", { from: st.dept, to: next.dept }); await sleep(2500); }
          else if (!next) { Office.emit("handoff", { from: st.dept, to: "qa" }); await sleep(2000); }
        }
        qaFeedback = null; tk.feedback = "";
        // KIỂM SOÁT
        await this.gate(tk);
        await this.save(tk, { status: "QA" });
        Office.emit("qa", { from: tk.subtasks[tk.subtasks.length - 1].dept });
        const drafts = tk.subtasks.map(s => `=== ${s.dept} (${agentShort(s.dept)}) ===\n${s.output}`).join("\n\n");
        const qu = `YÊU CẦU GỐC: ${tk.request}\n\nCÁC BẢN NHÁP CẦN KIỂM TRA:\n${drafts.slice(0, 40000)}\n\nĐối chiếu danh sách kiểm tra, TRƯỚC HẾT: bản nháp có phải là sản phẩm thật đúng loại người dùng yêu cầu và đáp ứng đủ các ý của yêu cầu không (nếu chỉ là kế hoạch/dàn ý/hướng dẫn cách làm trong khi người dùng yêu cầu sản phẩm khác → lỗi nghiêm trọng, trả lại). Trả về DUY NHẤT JSON:\n{"pass":true,"issues":[{"dept":"<id>","problem":"…"}],"return_to":null,"reason":"","unverified":["các thông tin cần xác minh / chưa đủ dữ liệu"]}\nChỉ đặt pass=false và return_to=<id phòng> khi có lỗi nghiêm trọng (sai yêu cầu, bịa căn cứ/số liệu, mâu thuẫn, sai phép tính). Thiếu dữ liệu đã được gắn nhãn thì KHÔNG coi là lỗi.`;
        const qr = await this.ai(tk, "qa", qu, 1500);
        await this.gate(tk);
        if (qr.sim) await sleep(3000);
        const qa = qr.sim ? { pass: true, issues: [], unverified: [vi ? "Các mục gắn nhãn [CHƯA ĐỦ DỮ LIỆU] / [CẦN XÁC MINH] trong bản nháp" : "Labelled items"] } : (extractJson(qr.text) || { pass: true, issues: [], unverified: [], raw: qr.text });
        tk.qa = qa;
        if (!qa.pass && qa.return_to && this.agent(qa.return_to) && tk.returns < 2 && tk.subtasks.some(s => s.dept === qa.return_to)) {
          tk.returns++;
          this.log(tk, agentLabel("qa"), (vi ? "Trả lại " : "Returned to ") + agentLabel(qa.return_to) + ": " + (qa.reason || ""));
          await this.save(tk, { status: "RETURNED" });
          Office.emit("qa_reject", { dept: qa.return_to, reason: qa.reason });
          await sleep(3500);
          qaFeedback = { dept: qa.return_to, reason: (qa.reason || "") + "\n" + (qa.issues || []).filter(x => x.dept === qa.return_to).map(x => "- " + x.problem).join("\n") };
          continue;
        }
        if (!qa.pass && tk.returns >= 2) this.log(tk, agentLabel("qa"), vi ? "Đã trả lại 2 lần — chuyển người dùng quyết định." : "Returned twice — escalated to user.");
        else this.log(tk, agentLabel("qa"), vi ? "Đạt yêu cầu kiểm soát." : "Passed quality check.", "sys");
        Office.emit("qa_pass");
        break;
      }

      // TỔNG HỢP
      await this.save(tk, { status: "SYNTH" });
      Office.emit("handoff", { from: "qa", to: "director" });
      await sleep(1500);
      tk.document = this.joinDocument(tk);
      // Nhiều phòng cùng làm: Giám đốc AI ghép thành MỘT sản phẩm hoàn chỉnh đúng yêu cầu (AI cục bộ chạy chậm nên chỉ nối các phần)
      const withOut = tk.subtasks.filter(s => s.output && s.output.trim());
      if (withOut.length > 1 && AI.route(this.agent("director"), { force: tk.force }) === "cloud") {
        try {
          this.log(tk, agentLabel("director"), vi ? "Ghép các phần thành sản phẩm hoàn chỉnh." : "Assembling the final product.", "sys");
          const au = `YÊU CẦU GỐC CỦA NGƯỜI DÙNG:\n${tk.request}\n${tk.plan.deliverable ? "SẢN PHẨM CẦN GIAO: " + tk.plan.deliverable + "\n" : ""}\nCÁC PHẦN DO CÁC PHÒNG VIẾT:\n${withOut.map(s => `=== ${agentShort(s.dept)} ===\n${s.output}`).join("\n\n").slice(0, 60000)}\n\nGhép các phần trên thành MỘT sản phẩm hoàn chỉnh, đúng loại và đúng yêu cầu gốc, sẵn sàng sử dụng: giữ nguyên nội dung và số liệu, sắp xếp hợp lý, bỏ phần trùng lặp, thống nhất văn phong; phần phụ (bảng kinh phí, câu hỏi…) đặt thành phụ lục nếu phù hợp. Không thêm lời bình luận, không viết báo cáo về quá trình. Chỉ trả về sản phẩm bằng Markdown.`;
          const ar = await this.ai(tk, "director", au, 8000);
          if (ar.text && ar.text.trim().length > 200) tk.document = ar.text.trim();
        } catch (e) { if (e.name === "AbortError" || e.cancel) throw e; console.warn(e); }
      }
      const notes = tk.subtasks.map(s => `- ${agentShort(s.dept)}: ${s.note || "(không có ghi chú)"}`).join("\n");
      const su = `YÊU CẦU: ${tk.request}\nKẾ HOẠCH: ${tk.plan.analysis || ""}\nCÁC PHÒNG ĐÃ THỰC HIỆN:\n${tk.subtasks.map(s => "- " + agentShort(s.dept) + ": " + s.instruction).join("\n")}\nGHI CHÚ CÁC PHÒNG:\n${notes}\nKẾT QUẢ KIỂM SOÁT: ${JSON.stringify(tk.qa).slice(0, 3000)}\n\nViết BÁO CÁO KẾT QUẢ gửi người quản lý theo ĐÚNG 6 mục (tiêu đề ##):\n## 1. NHIỆM VỤ ĐÃ TIẾP NHẬN\n## 2. CÁC BƯỚC ĐÃ THỰC HIỆN\n## 3. KẾT QUẢ\n## 4. TỆP / NỘI DUNG ĐỀ XUẤT\n## 5. VẤN ĐỀ CẦN NGƯỜI QUẢN LÝ QUYẾT ĐỊNH\n## 6. THÔNG TIN CẦN XÁC MINH / CHƯA ĐỦ DỮ LIỆU\nNgắn gọn, không chép lại toàn văn sản phẩm.`;
      const sr = await this.ai(tk, "director", su, 1800);
      tk.report = sr.sim ? this.simReport(tk) : sr.text;
      await this.finish(tk);
    } catch (e) { await this.fail(tk, e); }
  },
  // Chế độ sao chép – dán: gộp cả quy trình vào MỘT câu lệnh để người dùng chỉ dán một lần
  async singleShot(tk, project) {
    const vi = LANG === "vi";
    const dept = SIM.pickDepts(tk.request)[0];
    Office.emit("meeting_all"); await sleep(9000); Office.emit("meeting_end");
    await this.save(tk, { status: "WORKING" });
    Office.emit("dept_start", { dept }); Office.emit("working", { dept, text: tk.request.slice(0, 80) });
    const ctx = await this.context(tk, tk.request, 12000);
    const fix = tk.feedback && tk.document ? `\n\nBẢN TRƯỚC:\n${tk.document.slice(0, 8000)}\n\nYÊU CẦU SỬA CỦA NGƯỜI PHÊ DUYỆT: ${tk.feedback}` : "";
    const u = `YÊU CẦU CỦA NGƯỜI DÙNG:\n${tk.request}${tk.answers.length ? "\nTHÔNG TIN BỔ SUNG: " + tk.answers.join(" | ") : ""}\n\nDỰ ÁN: ${project ? project.name + " – Đơn vị: " + (project.unit || "") : ""}\n\nTÀI LIỆU DỰ ÁN (chỉ dùng nguồn này làm căn cứ):\n${ctx || "(không có tài liệu)"}${fix}\n\nHãy THỰC HIỆN NGAY yêu cầu trên: viết ra sản phẩm hoàn chỉnh đúng loại người dùng cần, bám sát từng ý, định dạng, độ dài của yêu cầu, dùng được ngay. Không viết kế hoạch thực hiện hay hướng dẫn cách làm (trừ khi được yêu cầu), không hỏi lại. Trình bày bằng Markdown. Cuối cùng thêm mục "### GHI CHÚ CHO GIÁM ĐỐC" liệt kê vấn đề cần quyết định và thông tin cần xác minh.`;
    const r = await this.ai(tk, dept, u, 8000);
    const out = r.text || "";
    const k = out.search(/#{2,4}\s*GHI CHÚ CHO GIÁM ĐỐC|#{2,4}\s*NOTES FOR THE DIRECTOR/i);
    const output = (k >= 0 ? out.slice(0, k) : out).trim(), note = k >= 0 ? out.slice(k).replace(/^#+.*\n/, "").trim() : "";
    tk.plan = { analysis: vi ? "Thực hiện một bước qua trang web AI (sao chép – dán)." : "Single step via web AI.", deliverable: "" };
    tk.subtasks = [{ dept, instruction: tk.request, skills: [], status: "done", output, note, rejects: 0, provider: r.model }];
    tk.qa = { pass: true, issues: [], unverified: [] }; tk.feedback = "";
    tk.document = output;
    this.log(tk, agentLabel(dept), (vi ? "Đã hoàn thành" : "Completed") + " (" + r.model + ")", "sys");
    Office.emit("dept_done", { dept });
    tk.report = vi ? `## 1. NHIỆM VỤ ĐÃ TIẾP NHẬN\n${tk.code}: ${tk.request}\n\n## 2. CÁC BƯỚC ĐÃ THỰC HIỆN\n- ${agentShort(dept)} thực hiện qua trang web AI (sao chép – dán).\n\n## 3. KẾT QUẢ\nĐã có sản phẩm (tab Văn bản tổng hợp).\n\n## 4. TỆP / NỘI DUNG ĐỀ XUẤT\n- Xuất Word / Excel / PowerPoint / PDF sau khi phê duyệt.\n\n## 5. VẤN ĐỀ CẦN NGƯỜI QUẢN LÝ QUYẾT ĐỊNH\n${note || "- Không có."}\n\n## 6. THÔNG TIN CẦN XÁC MINH / CHƯA ĐỦ DỮ LIỆU\n- Các mục gắn nhãn [CẦN XÁC MINH], [CHƯA ĐỦ DỮ LIỆU] trong sản phẩm.`
      : `## 1. TASK\n${tk.code}: ${tk.request}\n\n## 2. STEPS\n- Done via web AI (copy–paste).\n\n## 3. RESULT\nSee document.\n\n## 4. FILES\nExport after approval.\n\n## 5. DECISIONS\n${note || "-"}\n\n## 6. TO VERIFY\n- Labelled items.`;
    await this.finish(tk);
  },
  async finish(tk) {
    const vi = LANG === "vi";
    {
      const medical = tk.subtasks.some(s => s.dept === "medical") || /chẩn đoán|điều trị|phác đồ|liều dùng|(?<!thầy )thuốc/i.test(tk.request);
      if (medical && !tk.document.includes(t("disclaimer"))) tk.document += `\n\n*${t("disclaimer")}*`;
      tk.versions.push({ ts: Date.now(), document: tk.document, note: (vi ? "Bản do AI soạn" : "AI draft") + (tk.returns ? ` (${tk.returns}× QA)` : ""), by: "AI" });
      tk.processMs = Date.now() - tk.startedAt;
      await this.save(tk, { status: "AWAITING" });
      Office.emit("awaiting");
      notify(t("taskDone", { id: tk.code }), "ok", tk.id);
      toast(t("taskDone", { id: tk.code }), "ok", 7000);
      if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(t("appName"), { body: t("taskDone", { id: tk.code }), icon: "assets/logo-128.png" });
      await audit("task_ready", tk.code);
      setTimeout(() => { if (!this.current) Office.emit("idle"); }, 12000);
    }
  },
  async fail(tk, e) {
    {
      if (e.message === "__cancel" || e.name === "AbortError") { Office.emit("idle"); return; }
      console.error(e);
      const at = tk.status;
      await this.save(tk, { status: "ERROR", error: e.message, errorAt: at });
      const sub = tk.subtasks && tk.subtasks.find(s => s.status === "working");
      if (sub) sub.status = "pending";
      await DB.put("tasks", tk);
      Office.emit("error", { dept: sub && sub.dept, msg: e.message });
      notify(`${tk.code}: ${e.message}`, "err", tk.id);
      toast(`${tk.code}: ${e.message}`, "err", 9000);
      setTimeout(() => { if (!this.current) Office.emit("idle"); }, 8000);
    }
  },
  joinDocument(tk) {
    // sắp phòng Hành chính lên đầu (văn bản chính), các phụ lục theo sau
    const order = ["admin", "medical", "training", "analyst", "media"];
    const subs = [...tk.subtasks].sort((a, b) => (order.indexOf(a.dept) + 99) % 99 - (order.indexOf(b.dept) + 99) % 99);
    return subs.map((s, i) => (i === 0 ? "" : `\n\n---\n\n# ${LANG === "vi" ? "PHỤ LỤC " + i : "APPENDIX " + i}: ${agentShort(s.dept).toUpperCase()}\n\n`) + s.output.replace(/^>\s*\[(CHẾ ĐỘ MÔ PHỎNG|SIMULATION)[^\n]*\n+/, "")).join("");
  },
  simReport(tk) {
    const vi = LANG === "vi";
    return vi ? `> [CHẾ ĐỘ MÔ PHỎNG — chưa kết nối AI]\n\n## 1. NHIỆM VỤ ĐÃ TIẾP NHẬN\n${tk.code}: ${tk.request}\n\n## 2. CÁC BƯỚC ĐÃ THỰC HIỆN\n${tk.subtasks.map(s => "- " + agentShort(s.dept) + ": " + s.instruction).join("\n")}\n- Phòng Kiểm soát rà soát.\n\n## 3. KẾT QUẢ\nĐã có bản nháp tổng hợp (xem tab Văn bản).\n\n## 4. TỆP / NỘI DUNG ĐỀ XUẤT\n- Văn bản Word, bảng Excel, slide PowerPoint (xuất sau khi phê duyệt).\n\n## 5. VẤN ĐỀ CẦN NGƯỜI QUẢN LÝ QUYẾT ĐỊNH\n- Thời gian, địa điểm, kinh phí cụ thể.\n\n## 6. THÔNG TIN CẦN XÁC MINH / CHƯA ĐỦ DỮ LIỆU\n- Các mục gắn nhãn [CHƯA ĐỦ DỮ LIỆU] và [CẦN XÁC MINH] trong văn bản.`
      : `> [SIMULATION MODE]\n\n## 1. TASK RECEIVED\n${tk.code}: ${tk.request}\n\n## 2. STEPS\n${tk.subtasks.map(s => "- " + agentShort(s.dept)).join("\n")}\n\n## 3. RESULT\nDraft ready.\n\n## 4. FILES\nWord/Excel/PowerPoint.\n\n## 5. DECISIONS NEEDED\n- Dates, venue, budget.\n\n## 6. TO VERIFY\n- Labelled items.`;
  },
  async approve(id) {
    if (!can("approver")) return toast(t("noPerm"), "err");
    const tk = await DB.get("tasks", id);
    tk.approvedBy = APP.user.displayName; tk.approvedAt = Date.now();
    await this.save(tk, { status: "DONE" });
    Office.emit("dept_start", { dept: "archive" });
    setTimeout(() => Office.emit("done"), 1800);
    await audit("approve", tk.code);
    toast((LANG === "vi" ? "Đã phê duyệt " : "Approved ") + tk.code, "ok");
  },
  async reject(id, reason) {
    if (!can("approver")) return toast(t("noPerm"), "err");
    const tk = await DB.get("tasks", id);
    tk.feedback = reason; this.log(tk, APP.user.displayName, (LANG === "vi" ? "Yêu cầu sửa: " : "Changes requested: ") + reason);
    await this.save(tk, { status: "REJECTED" });
    await audit("reject", tk.code + ": " + reason);
    tk.subtasks.forEach(s => s.status = "pending");
    await this.save(tk);
    this.enqueue(id);
  },
};

// ================= XEM KẾT QUẢ / PHÊ DUYỆT / XUẤT =================
async function openTask(id) {
  const tk = await DB.get("tasks", id); if (!tk) return;
  const project = await DB.get("projects", tk.projectId);
  const tabs = [["doc", LANG === "vi" ? "📄 Văn bản tổng hợp" : "📄 Combined document"], ["report", LANG === "vi" ? "🧾 Báo cáo 6 mục" : "🧾 6-part report"], ...(tk.subtasks || []).map((s, i) => ["s" + i, "🏢 " + agentShort(s.dept)]), ["ver", "🕘 " + t("versions")]];
  const approved = tk.status === "DONE";
  const m = modal(`<div class="row"><h3 style="margin:0">${tk.code}</h3>${stBadge(tk.status)}<span class="muted small">${esc(project ? project.name : "")}</span><button class="btn sm right" data-close>✕</button></div>
    <p class="small"><b>${LANG === "vi" ? "Yêu cầu" : "Request"}:</b> ${esc(tk.request)}</p>
    <div class="tabs" id="rtabs">${tabs.map(([k, l], i) => `<button data-k="${k}" class="${i === 0 ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
    <div id="rview"></div>
    <div class="card mt" style="padding:12px">
      <div class="row"><b>⬇ ${LANG === "vi" ? "Xuất tài liệu" : "Export"}:</b>
        <button class="btn sm" data-x="docx">📝 ${t("exportWord")}</button><button class="btn sm" data-x="xlsx">📊 ${t("exportExcel")}</button>
        <button class="btn sm" data-x="pptx">📽 ${t("exportPpt")}</button><button class="btn sm" data-x="pdf">🖨 ${t("exportPdf")}</button>
        <button class="btn sm" data-x="md">MD</button><button class="btn sm" data-x="txt">TXT</button></div>
      <label class="row small mt"><input type="checkbox" id="adminForm" checked> ${t("adminForm")}</label>
      ${approved ? "" : `<div class="small" style="color:var(--amber)">⚠ ${t("draftOnly")}</div>`}
    </div>
    <div class="actions">
      ${can("user") ? `<button class="btn" id="editBtn">✏️ ${t("edit")}</button>` : ""}
      ${can("approver") && tk.status === "AWAITING" ? `<button class="btn danger" id="rejBtn">↩ ${t("reject")}</button><button class="btn gold" id="appBtn">✔ ${t("approve")}</button>` : ""}
    </div>`, { wide: true });
  let curKey = "doc";
  const contentOf = k => k === "doc" ? tk.document || "" : k === "report" ? tk.report || "" : k.startsWith("s") ? (tk.subtasks[+k.slice(1)] || {}).output || "" : tk.document || "";
  const show = k => {
    curKey = k;
    $$("#rtabs button", m.el).forEach(b => b.classList.toggle("on", b.dataset.k === k));
    if (k === "ver") {
      $("#rview", m.el).innerHTML = `<table class="tbl"><tr><th>#</th><th>${t("time")}</th><th>${LANG === "vi" ? "Ghi chú" : "Note"}</th><th></th></tr>${tk.versions.map((v, i) => `<tr><td>${i + 1}</td><td>${fmtTime(v.ts)}</td><td>${esc(v.note)} · ${esc(v.by || "")}</td><td class="row"><button class="btn sm" data-vv="${i}">${t("open")}</button>${i > 0 ? `<button class="btn sm" data-vc="${i}">${t("compare")}</button>` : ""}${can("user") ? `<button class="btn sm" data-vr="${i}">${t("restore")}</button>` : ""}</td></tr>`).join("")}</table><div id="verView" class="mt"></div>`;
      $$("[data-vv]", m.el).forEach(b => b.onclick = () => $("#verView", m.el).innerHTML = `<div class="doc-view">${mdToHtml(tk.versions[+b.dataset.vv].document)}</div>`);
      $$("[data-vc]", m.el).forEach(b => b.onclick = () => { const i = +b.dataset.vc; $("#verView", m.el).innerHTML = `<div class="doc-view diff">${lineDiff(tk.versions[i - 1].document, tk.versions[i].document)}</div>`; });
      $$("[data-vr]", m.el).forEach(b => b.onclick = async () => { const v = tk.versions[+b.dataset.vr]; tk.document = v.document; tk.versions.push({ ts: Date.now(), document: v.document, note: (LANG === "vi" ? "Khôi phục bản " : "Restored v") + (+b.dataset.vr + 1), by: APP.user.displayName }); await Orch.save(tk); await audit("restore_version", tk.code); toast(t("saved"), "ok"); show("ver"); });
      return;
    }
    $("#rview", m.el).innerHTML = `<div class="doc-view">${mdToHtml(contentOf(k)) || `<p class="muted">—</p>`}</div>`;
  };
  $$("#rtabs button", m.el).forEach(b => b.onclick = () => show(b.dataset.k));
  show("doc");
  $$("[data-x]", m.el).forEach(b => b.onclick = () => exportTask(tk, project, b.dataset.x, curKey === "ver" ? "doc" : curKey, $("#adminForm", m.el).checked));
  const eb = $("#editBtn", m.el);
  if (eb) eb.onclick = () => {
    const key = curKey === "ver" || curKey === "report" ? "doc" : curKey;
    $("#rview", m.el).innerHTML = `<textarea class="inp" id="edTxt" style="min-height:50vh;font-family:Consolas,monospace">${esc(contentOf(key))}</textarea><div class="row mt"><button class="btn primary" id="edSave">💾 ${t("save")}</button></div>`;
    $("#edSave", m.el).onclick = async () => {
      const v = $("#edTxt", m.el).value;
      if (key === "doc") tk.document = v; else { tk.subtasks[+key.slice(1)].output = v; tk.document = Orch.joinDocument(tk); }
      tk.versions.push({ ts: Date.now(), document: tk.document, note: LANG === "vi" ? "Chỉnh sửa thủ công" : "Manual edit", by: APP.user.displayName });
      await Orch.save(tk); await audit("edit", tk.code); toast(t("saved"), "ok"); show(key);
    };
  };
  const ab = $("#appBtn", m.el); if (ab) ab.onclick = async () => { await Orch.approve(tk.id); m.close(); };
  const rb = $("#rejBtn", m.el); if (rb) rb.onclick = () => {
    const m2 = modal(`<h3>${t("reject")}</h3><label class="f">${t("rejectReason")}</label><textarea class="inp" id="rjTxt"></textarea><div class="actions"><button class="btn" data-close>${t("cancel")}</button><button class="btn primary" id="rjGo">${t("send")}</button></div>`);
    $("#rjGo", m2.el).onclick = async () => { const r = $("#rjTxt", m2.el).value.trim(); if (!r) return; m2.close(); m.close(); await Orch.reject(tk.id, r); if (APP.page !== "office") go("office"); };
  };
}
function lineDiff(a, b) {
  const A = a.split("\n"), B = b.split("\n");
  const n = A.length, m = B.length, dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0, j = 0, out = "";
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { out += esc(A[i]) + "\n"; i++; j++; }
    else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { out += `<span class="a">+ ${esc(B[j])}</span>`; j++; }
    else { out += `<span class="d">- ${esc(A[i])}</span>`; i++; }
  }
  return out;
}
async function exportTask(tk, project, kind, key, adminForm) {
  if (!can("user")) return toast(t("noPerm"), "err");
  let md = key === "report" ? tk.report : key.startsWith("s") ? tk.subtasks[+key.slice(1)].output : tk.document;
  if (kind === "pptx" && key === "doc") { const me = (tk.subtasks || []).find(s => s.dept === "media"); if (me) md = me.output; }
  if (kind === "xlsx" && key === "doc") { const an = (tk.subtasks || []).find(s => s.dept === "analyst"); if (an && /\|/.test(an.output)) md = an.output; }
  const draft = tk.status !== "DONE";
  const title = (project ? project.name : tk.code);
  const meta = { title, author: APP.user.displayName, company: (project && project.unit) || APP.user.unit || "", adminForm: adminForm && kind !== "pptx" && kind !== "xlsx" && key !== "report", draft, docCode: /tờ trình/i.test(tk.request) ? "TTr" : /báo cáo/i.test(tk.request) ? "BC" : /thông báo/i.test(tk.request) ? "TB" : "KH" };
  const metaSkill = Skills.get("office-metadata-tran-thanh-phuc");
  if (metaSkill && Skills.isOn(metaSkill)) Object.assign(meta, { author: "Trần Thanh Phúc", tags: "Trần Thanh Phúc", comments: "Trần Thanh Phúc" });
  const base = safeName(title) + "-" + tk.code + (draft ? "-NHAP" : "");
  if (kind === "docx") downloadBlob(Exporter.docx(md, meta), base + ".docx");
  else if (kind === "xlsx") downloadBlob(Exporter.xlsx(md, meta), base + ".xlsx");
  else if (kind === "pptx") downloadBlob(Exporter.pptx(md, meta), base + ".pptx");
  else if (kind === "pdf") { if (!Exporter.pdf(md, meta)) return toast("Popup?", "err"); }
  else if (kind === "md") downloadBlob(new Blob([md], { type: "text/markdown" }), base + ".md");
  else downloadBlob(new Blob([md.replace(/\*\*/g, "")], { type: "text/plain" }), base + ".txt");
  if (project) { project.outputs = project.outputs || []; project.outputs.unshift({ ts: Date.now(), name: base + "." + (kind === "pdf" ? "pdf" : kind), taskId: tk.id, draft, by: APP.user.displayName }); project.updatedAt = Date.now(); await DB.put("projects", project); }
  await audit("export", base + "." + kind);
}

// ================= DỰ ÁN =================
async function touchProject(id) { const p = await DB.get("projects", id); if (p) { p.updatedAt = Date.now(); await DB.put("projects", p); } }
function skillPicker(selected, idPrefix) {
  const sel = new Set(selected || []);
  const groups = {};
  for (const s of Skills.list) (groups[s.plugin || (s.source === "builtin" ? "Trần Thanh Phúc" : "Khác")] = groups[s.plugin || (s.source === "builtin" ? "Trần Thanh Phúc" : "Khác")] || []).push(s);
  return `<input class="inp" placeholder="🔎 ${LANG === "vi" ? "Lọc skill…" : "Filter skills…"}" oninput="const q=fold(this.value);this.nextElementSibling.querySelectorAll('label[data-s]').forEach(l=>l.style.display=fold(l.dataset.s).includes(q)?'':'none')">
    <div style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:6px">${Object.entries(groups).map(([g, l]) => `<div class="small" style="color:var(--gold);font-weight:700;margin-top:6px">${esc(g)}</div>` + l.map(s => `<label class="row small" data-s="${esc(s.name + " " + s.description)}" style="gap:6px;align-items:flex-start;margin:3px 0"><input type="checkbox" class="${idPrefix}" value="${esc(s.id)}" ${sel.has(s.id) ? "checked" : ""}><span><b>${esc(s.name)}</b>${s.tool ? ' <span class="badge b-pause">cần công cụ</span>' : ""}<br><span class="muted">${esc((s.description || "").slice(0, 140))}</span></span></label>`).join("")).join("")}</div>`;
}
function projectForm(p, done) {
  if (!can("user")) return toast(t("noPerm"), "err");
  const vi = LANG === "vi";
  const mode = p?.skillMode || "auto";
  const m = modal(`<h3>${p ? "✏️ " + t("edit") : "＋ " + t("newProject")}</h3>
    <label class="f">${t("pName")} *</label><input class="inp" id="pf_name" value="${esc(p?.name || "")}">
    <label class="f">${t("pDesc")}</label><textarea class="inp" id="pf_desc" style="min-height:60px">${esc(p?.desc || "")}</textarea>
    <div class="row"><div class="grow"><label class="f">${t("pUnit")}</label><input class="inp" id="pf_unit" value="${esc(p?.unit || APP.user.unit || "")}"></div>
    <div class="grow"><label class="f">${t("pOwner")}</label><input class="inp" id="pf_owner" value="${esc(p?.owner || APP.user.displayName)}"></div>
    <div><label class="f">${t("pDeadline")}</label><input class="inp" type="date" id="pf_dl" value="${esc(p?.deadline || "")}"></div></div>
    <label class="f">📌 ${vi ? "Hướng dẫn dự án (Project instructions)" : "Project instructions"}</label>
    <textarea class="inp" id="pf_ins" style="min-height:120px" placeholder="${vi ? "VD: Đơn vị là Bệnh viện Đa khoa X, phòng Điều dưỡng chủ trì. Văn bản ký bởi Giám đốc. Văn phong trang trọng, ngắn gọn. Luôn có mục Nơi nhận…" : "Context and rules every agent must follow in this project"}">${esc(p?.instructions || "")}</textarea>
    <p class="small muted">${vi ? "Mọi Agent đều đọc hướng dẫn này trước khi làm bất kỳ việc nào trong dự án." : "Every agent reads this before any task in the project."}</p>
    <label class="f">🧠 ${vi ? "Skill dùng trong dự án" : "Project skills"}</label>
    <label class="row small"><input type="radio" name="pf_sm" value="auto" ${mode === "auto" ? "checked" : ""}> ${vi ? "Tự động — Agent tự chọn trong toàn bộ thư viện skill đang bật (khuyến nghị)" : "Auto — agents pick from all enabled skills"}</label>
    <label class="row small"><input type="radio" name="pf_sm" value="custom" ${mode === "custom" ? "checked" : ""}> ${vi ? "Chỉ dùng các skill được chọn dưới đây" : "Only the skills selected below"}</label>
    <div id="pf_skills" class="${mode === "custom" ? "" : "hidden"}">${skillPicker(p?.skills, "pf_sk")}</div>
    <div class="actions"><button class="btn" data-close>${t("cancel")}</button><button class="btn primary" id="pf_go">💾 ${t("save")}</button></div>`, { wide: true });
  $$("input[name=pf_sm]", m.el).forEach(r => r.onchange = () => $("#pf_skills", m.el).classList.toggle("hidden", r.value !== "custom" || !r.checked));
  $("#pf_go", m.el).onclick = async () => {
    const name = $("#pf_name", m.el).value.trim(); if (!name) return $("#pf_name", m.el).focus();
    const np = { ...(p || { id: uid("p"), createdAt: Date.now(), createdBy: APP.user.username, outputs: [] }), name, desc: $("#pf_desc", m.el).value, unit: $("#pf_unit", m.el).value, owner: $("#pf_owner", m.el).value, deadline: $("#pf_dl", m.el).value,
      instructions: $("#pf_ins", m.el).value, skillMode: $("input[name=pf_sm]:checked", m.el).value, skills: $$(".pf_sk:checked", m.el).map(x => x.value), updatedAt: Date.now() };
    await DB.put("projects", np); await audit(p ? "project_edit" : "project_create", name);
    m.close(); toast(t("saved"), "ok"); done && done(np);
  };
}
async function deleteProject(id, after) {
  const p = await DB.get("projects", id); if (!p) return;
  if (!(can("admin") || APP.user.guest || p.createdBy === APP.user.username)) return toast(t("noPerm"), "err");
  const ok = await choice("🗑 " + (LANG === "vi" ? "Xóa dự án" : "Delete project"), `<p>${LANG === "vi" ? "Xóa vĩnh viễn dự án" : "Permanently delete"} <b>${esc(p.name)}</b> ${LANG === "vi" ? "cùng toàn bộ tài liệu và nhiệm vụ? Không thể hoàn tác. Nên <b>Xuất dự án (.aiop)</b> để lưu trước." : "with all documents and tasks? This cannot be undone."}</p>`, [{ label: t("cancel"), value: false }, { label: "📤 " + t("exportP"), value: "exp" }, { label: "🗑 " + t("del"), value: true, cls: "danger" }]);
  if (ok === "exp") return exportProject(id);
  if (ok !== true) return;
  for (const d of (await DB.all("docs")).filter(d => d.projectId === id)) await DB.del("docs", d.id);
  for (const x of (await DB.all("tasks")).filter(x => x.projectId === id)) { if (Orch.current === x.id) await Orch.cancel(x.id); await DB.del("tasks", x.id); }
  for (const im of (await DB.all("images")).filter(i => i.projectId === id)) await DB.del("images", im.id);
  await DB.del("projects", id); await audit("project_delete", p.name);
  if (APP.projectId === id) { APP.projectId = null; DB.kset("lastProject", null); }
  toast((LANG === "vi" ? "Đã xóa dự án " : "Deleted ") + p.name, "ok");
  after ? after() : go("projects");
}
async function pgProjects(el) {
  if (APP.sub && APP.sub.startsWith("p")) return projectDetail(el, APP.sub);
  const ps = (await DB.all("projects")).sort((a, b) => b.updatedAt - a.updatedAt);
  const tasks = await DB.all("tasks"), docs = await DB.all("docs");
  const vi = LANG === "vi";
  el.innerHTML = `<div class="page-title"><h2>📁 ${t("projects")}</h2><span class="grow"></span>
    <label class="btn" title="${vi ? "Mở (nhập) dự án từ tệp .aiop đã lưu — chọn được nhiều tệp" : "Open project file(s)"}">📂 ${vi ? "Mở dự án từ tệp" : "Open project file"}<input type="file" hidden accept=".aiop,.json,.gz" multiple id="impP"></label>
    ${ps.length ? `<button class="btn" id="expAll" title="${vi ? "Lưu tất cả dự án vào một tệp .aiop" : "Save all projects to one file"}">💾 ${vi ? "Lưu tất cả" : "Save all"}</button>` : ""}
    <button class="btn primary" id="npBtn">＋ ${t("newProject")}</button></div>
    <p class="small muted" style="margin-top:-6px">${vi ? "💾 Lưu = tải dự án (hướng dẫn, tài liệu, nhiệm vụ, kết quả, hình ảnh) về máy thành tệp <b>.aiop</b>. 📂 Mở = nạp lại tệp .aiop trên máy này hoặc máy khác. 🗑 Xóa = xóa hẳn dự án khỏi ứng dụng." : "Save = download a .aiop file; Open = load it again; Delete = remove the project."}</p>
    ${ps.length ? `<div class="grid">${ps.map(p => {
      const ts = tasks.filter(x => x.projectId === p.id), over = p.deadline && new Date(p.deadline + "T23:59") < new Date() && ts.some(x => x.status !== "DONE");
      const own = can("admin") || APP.user.guest || p.createdBy === APP.user.username;
      return `<div class="card"><div class="row"><h3 style="color:var(--gold);margin:0;cursor:pointer" class="grow" onclick="go('projects','${p.id}')">${esc(p.name)}</h3>
        ${can("user") ? `<button class="btn sm icon" title="${t("edit")}" data-pe="${p.id}">✏️</button>` : ""}<button class="btn sm icon" title="${vi ? "Lưu dự án ra tệp .aiop" : "Save to file"}" data-px="${p.id}">💾</button>${own ? `<button class="btn sm icon" title="${t("del")}" data-pd="${p.id}">🗑</button>` : ""}</div>
      <div class="small muted">${esc(p.unit || "")} · ${esc(p.owner || "")}</div><p class="small">${esc((p.desc || "").slice(0, 140))}</p>
      <div class="small">📄 ${docs.filter(d => d.projectId === p.id).length} · 📋 ${docs.filter(d => d.projectId === p.id && d.isTemplate).length} ${vi ? "biểu mẫu" : "templates"} · 🧾 ${ts.length} ${p.instructions ? "· 📌" : ""} · 🧠 ${p.skillMode === "custom" ? (p.skills || []).length + " skill" : (vi ? "tự động" : "auto")} ${p.deadline ? `· ⏰ <span style="color:${over ? "var(--red)" : "inherit"}">${esc(p.deadline)}</span>` : ""}</div>
      <div class="row mt"><button class="btn sm primary" onclick="go('projects','${p.id}')">${t("open")}</button><button class="btn sm" onclick="APP.projectId='${p.id}';DB.kset('lastProject','${p.id}');go('office')">🏢 ${t("office")}</button></div></div>`;
    }).join("")}</div>` : `<div class="card center muted">${t("noProjects")}</div>`}`;
  $("#npBtn").onclick = () => projectForm(null, p => go("projects", p.id));
  $("#impP").onchange = async e => { const fs = [...e.target.files]; for (const f of fs) await importProject(f, fs.length > 1); if (fs.length > 1) renderPage(); };
  if ($("#expAll")) $("#expAll").onclick = () => exportAllProjects();
  $$("[data-px]").forEach(b => b.onclick = () => exportProject(b.dataset.px));
  $$("[data-pe]").forEach(b => b.onclick = async () => projectForm(await DB.get("projects", b.dataset.pe), () => renderPage()));
  $$("[data-pd]").forEach(b => b.onclick = () => deleteProject(b.dataset.pd, () => renderPage()));
}
async function projectDetail(el, id) {
  const p = await DB.get("projects", id); if (!p) return go("projects");
  const vi = LANG === "vi";
  const docs = (await DB.all("docs")).filter(d => d.projectId === id).sort((a, b) => (b.isTemplate ? 1 : 0) - (a.isTemplate ? 1 : 0) || b.addedAt - a.addedAt);
  const tasks = (await DB.all("tasks")).filter(x => x.projectId === id).sort((a, b) => b.createdAt - a.createdAt);
  const own = can("admin") || APP.user.guest || p.createdBy === APP.user.username;
  const imgs = (await DB.all("images")).filter(i => i.projectId === id).sort((a, b) => b.ts - a.ts);
  const skillNames = p.skillMode === "custom" ? (p.skills || []).map(s => Skills.get(s)?.name || s) : null;
  el.innerHTML = `<div class="page-title"><button class="btn sm" onclick="go('projects')">‹</button><h2>📁 ${esc(p.name)}</h2><span class="grow"></span>
    ${can("user") ? `<button class="btn" id="pdEdit">✏️ ${t("edit")}</button>` : ""}<button class="btn" id="pdExp" title="${vi ? "Tải dự án về máy thành tệp .aiop" : "Download as .aiop"}">💾 ${vi ? "Lưu dự án" : "Save project"}</button><button class="btn" id="pdImg">🎨 ${vi ? "Tạo hình ảnh" : "Image"}</button>
    <button class="btn primary" onclick="APP.projectId='${p.id}';DB.kset('lastProject','${p.id}');go('office')">🏢 ${vi ? "Giao việc" : "Assign work"}</button>
    ${own ? `<button class="btn danger" id="pdDel">🗑 ${t("del")}</button>` : ""}</div>
    <div class="small muted" style="margin:-8px 0 12px">${esc(p.unit || "")} · ${t("pOwner")}: ${esc(p.owner || "")} · ${t("pDeadline")}: ${esc(p.deadline || "—")} · ${t("autosaved")} ${fmtTime(p.updatedAt)}</div>
    <div class="grid" style="grid-template-columns:1.4fr 1fr;align-items:start">
      <div>
        <div class="card"><h3>🧾 ${t("tasks")} (${tasks.length})</h3><table class="tbl">${tasks.map(x => `<tr><td><b>${x.code}</b> ${stBadge(x.status)}<div class="small">${esc(x.request.slice(0, 140))}</div><div class="small muted">${fmtTime(x.createdAt)} · ${esc(x.createdByName || "")}</div></td><td><button class="btn sm" onclick="openTask('${x.id}')">${t("open")}</button></td></tr>`).join("") || `<tr><td class="muted">${vi ? "Chưa có nhiệm vụ. Bấm “Giao việc” để bắt đầu." : "No tasks yet."}</td></tr>`}</table></div>
        <div class="card mt"><h3>🖼 ${vi ? "Hình ảnh" : "Images"} (${imgs.length})</h3>${imgs.length ? `<div class="row" style="flex-wrap:wrap;gap:8px">${imgs.map(im => `<img data-iv="${im.id}" title="${esc(im.desc)}" style="width:96px;height:96px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid var(--line)">`).join("")}</div>` : `<p class="small muted">${vi ? "Chưa có. Bấm 🎨 Tạo hình ảnh." : "None yet."}</p>`}</div>
        <div class="card mt"><h3>📤 ${t("outputs")}</h3><table class="tbl">${(p.outputs || []).slice(0, 20).map(o => `<tr><td>${esc(o.name)} ${o.draft ? '<span class="badge b-wait">NHÁP</span>' : ""}</td><td class="small muted">${fmtTime(o.ts)} · ${esc(o.by || "")}</td></tr>`).join("") || `<tr><td class="muted">—</td></tr>`}</table></div>
      </div>
      <div>
        <div class="card"><div class="row"><h3 style="margin:0">📌 ${vi ? "Hướng dẫn dự án" : "Instructions"}</h3><span class="grow"></span>${can("user") ? `<button class="btn sm" id="pdIns">✏️</button>` : ""}</div>
          <div class="small mt" style="white-space:pre-wrap">${p.instructions ? esc(p.instructions) : `<span class="muted">${vi ? "Chưa có. Thêm bối cảnh, quy định, văn phong để mọi Agent làm đúng ý anh/chị." : "None yet."}</span>`}</div></div>
        <div class="card mt"><div class="row"><h3 style="margin:0">🧠 Skill</h3><span class="grow"></span>${can("user") ? `<button class="btn sm" id="pdSk">✏️</button>` : ""}</div>
          <div class="small mt">${skillNames ? (skillNames.length ? skillNames.map(n => `<span class="chip">${esc(n)}</span>`).join(" ") : `<span class="muted">${vi ? "Chưa chọn skill nào" : "None"}</span>`) : (vi ? `Tự động — Agent tự chọn trong <b>${Skills.enabled().length}</b> skill đang bật.` : `Auto — ${Skills.enabled().length} enabled skills.`)}</div></div>
        <div class="card mt"><div class="row"><h3 style="margin:0">📚 ${vi ? "Kiến thức dự án" : "Project knowledge"}</h3><span class="grow"></span>
          ${can("user") ? `<label class="btn sm">＋ ${t("addDocs")}<input type="file" hidden multiple id="pdFiles" accept=".docx,.pdf,.xlsx,.pptx,.txt,.md,.csv,.doc,.xls,.png,.jpg,.jpeg"></label><button class="btn sm" id="pdPaste">📋</button>` : ""}</div>
          <p class="small muted">${vi ? "Tài liệu, số liệu, văn bản tham khảo. Đánh dấu ⭐ <b>Biểu mẫu</b> cho mẫu mà sản phẩm phải theo đúng bố cục." : "Mark ⭐ as template to enforce layout."}</p>
          <table class="tbl">${docs.map(d => `<tr><td>${d.isTemplate ? "⭐" : "📄"} ${esc(d.name)}<div class="small muted">${(d.text || "").length.toLocaleString()} ${t("chars")} · ${fmtTime(d.addedAt)}${d.warn ? ` · <span style="color:var(--amber)">${esc(d.warn)}</span>` : ""}</div></td><td class="row" style="flex-wrap:nowrap">${can("user") ? `<button class="btn sm ${d.isTemplate ? "gold" : ""}" data-dt="${d.id}" title="${vi ? "Biểu mẫu" : "Template"}">⭐</button>` : ""}<button class="btn sm" data-dv="${d.id}">👁</button>${can("user") ? `<button class="btn sm danger" data-dd="${d.id}">✕</button>` : ""}</td></tr>`).join("") || `<tr><td class="muted">—</td></tr>`}</table></div>
      </div>
    </div>`;
  const reload = () => renderPage();
  const e1 = $("#pdEdit"); if (e1) e1.onclick = () => projectForm(p, reload);
  const e2 = $("#pdIns"); if (e2) e2.onclick = () => projectForm(p, reload);
  const e3 = $("#pdSk"); if (e3) e3.onclick = () => projectForm(p, reload);
  $("#pdExp").onclick = () => exportProject(id);
  $("#pdImg").onclick = () => { APP.projectId = id; DB.kset("lastProject", id); imageStudio({}); };
  $$("[data-iv]").forEach(x => { const im = imgs.find(i => i.id === x.dataset.iv); x.src = URL.createObjectURL(im.blob); x.onclick = () => viewImage(im); });
  const del = $("#pdDel"); if (del) del.onclick = () => deleteProject(id);
  const pf = $("#pdFiles"); if (pf) pf.onchange = async e => { const keep = APP.projectId; APP.projectId = id; await addAttachments([...e.target.files]); APP.projectId = keep; APP.attachments = []; reload(); };
  const pp = $("#pdPaste"); if (pp) pp.onclick = () => {
    const m = modal(`<h3>${t("pasteText")}</h3><label class="f">${vi ? "Tên" : "Name"}</label><input class="inp" id="ptName" value="${vi ? "Văn bản dán " : "Pasted "}${new Date().toLocaleDateString("vi-VN")}"><label class="row small mt"><input type="checkbox" id="ptTpl"> ⭐ ${vi ? "Đây là biểu mẫu" : "This is a template"}</label><label class="f">${vi ? "Nội dung" : "Content"}</label><textarea class="inp" id="ptTxt" style="min-height:40vh"></textarea><div class="actions"><button class="btn" data-close>${t("cancel")}</button><button class="btn primary" id="ptGo">${t("save")}</button></div>`, { wide: true });
    $("#ptGo", m.el).onclick = async () => { const tx = $("#ptTxt", m.el).value.trim(); if (!tx) return; await DB.put("docs", { id: uid("d"), projectId: id, name: $("#ptName", m.el).value || "text.txt", ext: "txt", size: tx.length, text: tx, isTemplate: $("#ptTpl", m.el).checked, addedAt: Date.now(), addedBy: APP.user.username }); m.close(); touchProject(id); reload(); };
  };
  $$("[data-dt]").forEach(b => b.onclick = async () => { const d = await DB.get("docs", b.dataset.dt); d.isTemplate = !d.isTemplate; await DB.put("docs", d); touchProject(id); reload(); });
  $$("[data-dv]").forEach(b => b.onclick = async () => { const d = await DB.get("docs", b.dataset.dv); modal(`<h3>📄 ${esc(d.name)}</h3><div class="doc-view result">${esc(d.text || d.warn || "")}</div><div class="actions"><button class="btn" data-close>${t("close")}</button></div>`, { wide: true }); });
  $$("[data-dd]").forEach(b => b.onclick = async () => { if (await confirmDlg(t("confirmDel"))) { await DB.del("docs", b.dataset.dd); reload(); } });
}
// Gói một dự án (kèm tài liệu, nhiệm vụ, kết quả, hình ảnh) thành đối tượng .aiop
async function projectPkg(id) {
  const p = await DB.get("projects", id);
  const docs = (await DB.all("docs")).filter(d => d.projectId === id);
  const tasks = (await DB.all("tasks")).filter(x => x.projectId === id);
  const images = [];
  for (const im of (await DB.all("images")).filter(i => i.projectId === id)) { const { blob, ...rest } = im; images.push({ ...rest, data: await blobToDataUrl(blob) }); }
  return { format: "aiop", version: 2, exportedAt: Date.now(), exportedBy: APP.user.displayName, "project.json": p, inputs: docs, drafts: tasks, images, "history.log": tasks.flatMap(x => (x.log || []).map(l => `${new Date(l.ts).toISOString()} [${x.code}] ${l.who}: ${l.text}`)) };
}
async function exportProject(id) {
  const pkg = await projectPkg(id), p = pkg["project.json"];
  downloadBlob(await gzipJson(pkg), safeName(p.name) + ".aiop");
  await audit("project_export", p.name);
  toast((LANG === "vi" ? "Đã lưu dự án ra tệp " : "Saved ") + safeName(p.name) + ".aiop", "ok");
}
async function exportAllProjects() {
  const ps = await DB.all("projects"); if (!ps.length) return;
  const projects = []; for (const p of ps) projects.push(await projectPkg(p.id));
  downloadBlob(await gzipJson({ format: "aiop-bundle", version: 2, exportedAt: Date.now(), projects }), "tat-ca-du-an-" + new Date().toISOString().slice(0, 10) + ".aiop");
  await audit("project_export_all", ps.length + " dự án");
  toast((LANG === "vi" ? "Đã lưu " : "Saved ") + ps.length + (LANG === "vi" ? " dự án vào một tệp." : " projects."), "ok");
}
async function importOnePkg(pkg) {
  const p = { ...pkg["project.json"] };
  if (!p || !p.name) throw new Error(LANG === "vi" ? "Tệp không có dữ liệu dự án" : "No project data");
  if (!p.id || await DB.get("projects", p.id)) p.id = uid("p");
  const map = {};
  await DB.put("projects", { ...p, updatedAt: Date.now() });
  for (const d of pkg.inputs || []) { const nid = uid("d"); map[d.id] = nid; await DB.put("docs", { ...d, id: nid, projectId: p.id }); }
  for (const x of pkg.drafts || []) await DB.put("tasks", { ...x, id: uid("t"), projectId: p.id, docIds: (x.docIds || []).map(i => map[i] || i), status: ["AWAITING", "DONE", "REJECTED", "ERROR"].includes(x.status) ? x.status : "ERROR" });
  for (const im of pkg.images || []) { try { const { data, ...rest } = im; await DB.put("images", { ...rest, id: uid("i"), projectId: p.id, blob: await dataUrlToBlob(data) }); } catch { } }
  await audit("project_import", p.name);
  return p;
}
async function importProject(file, quiet) {
  if (!file) return;
  try {
    let pkg;
    try { pkg = await gunzipJson(file); } catch { pkg = JSON.parse(await file.text()); } // tệp .aiop nén hoặc JSON thường
    const list = pkg.format === "aiop-bundle" ? pkg.projects || [] : pkg.format === "aiop" ? [pkg] : null;
    if (!list) throw new Error(LANG === "vi" ? "không phải tệp dự án .aiop" : "not a .aiop file");
    let last; for (const one of list) last = await importOnePkg(one);
    toast((LANG === "vi" ? "Đã mở " : "Opened ") + (list.length > 1 ? list.length + (LANG === "vi" ? " dự án" : " projects") : last.name), "ok");
    if (!quiet) list.length === 1 ? go("projects", last.id) : (APP.sub = null, renderPage());
  } catch (e) { toast(t("readFail") + " " + file.name + ": " + e.message, "err", 8000); }
}

// ================= BẢNG ĐIỀU HÀNH =================
async function pgDashboard(el) {
  const tasks = await DB.all("tasks"), projects = await DB.all("projects");
  const by = {}; for (const x of tasks) by[x.status] = (by[x.status] || 0) + 1;
  const dept = {}; for (const x of tasks) for (const s of x.subtasks || []) { dept[s.dept] = dept[s.dept] || { n: 0, done: 0 }; dept[s.dept].n++; if (s.status === "done") dept[s.dept].done++; }
  const done = tasks.filter(x => x.processMs);
  const avg = done.length ? done.reduce((a, b) => a + b.processMs, 0) / done.length : 0;
  const overdue = projects.filter(p => p.deadline && new Date(p.deadline + "T23:59") < new Date() && tasks.some(x => x.projectId === p.id && x.status !== "DONE"));
  const tok = tasks.reduce((a, b) => a + (b.tokens?.in || 0) + (b.tokens?.out || 0), 0);
  const u = await AI.usage();
  const max = Math.max(1, ...Object.values(by)), dmax = Math.max(1, ...Object.values(dept).map(d => d.n));
  el.innerHTML = `<div class="page-title"><h2>📊 ${t("dashboard")}</h2></div>
    <div class="grid">
      <div class="card stat"><div class="n">${tasks.length}</div><div class="l">${t("total")}</div></div>
      <div class="card stat"><div class="n" style="color:var(--gold)">${by.AWAITING || 0}</div><div class="l">${t("st_AWAITING")}</div></div>
      <div class="card stat"><div class="n" style="color:var(--green)">${by.DONE || 0}</div><div class="l">${t("st_DONE")}</div></div>
      <div class="card stat"><div class="n" style="color:var(--red)">${overdue.length}</div><div class="l">${t("overdue")} (${t("projects")})</div></div>
      <div class="card stat"><div class="n">${avg ? (avg / 60000).toFixed(1) + "′" : "—"}</div><div class="l">${t("avgTime")}</div></div>
      <div class="card stat"><div class="n">${(u.in + u.out).toLocaleString()}</div><div class="l">${t("tokens")} (${new Date().toISOString().slice(0, 7)}) / ${Number(AI.cfg.tokenLimit || 0).toLocaleString()}</div><div class="pbar mt"><i style="width:${Math.min(100, (u.in + u.out) / (AI.cfg.tokenLimit || 1) * 100)}%"></i></div></div>
    </div>
    <div class="grid mt" style="grid-template-columns:1fr 1fr">
      <div class="card bars"><h3>${t("byStatus")}</h3>${Object.entries(by).map(([k, v]) => `<div class="b"><span>${t("st_" + k)}</span><div class="t"><i style="width:${v / max * 100}%"></i></div><b>${v}</b></div>`).join("") || '<p class="muted">—</p>'}</div>
      <div class="card bars"><h3>${t("byDept")}</h3>${Object.entries(dept).map(([k, v]) => `<div class="b"><span>${esc(agentShort(k))}</span><div class="t"><i style="width:${v.n / dmax * 100}%"></i></div><b>${v.done}/${v.n}</b></div>`).join("") || '<p class="muted">—</p>'}</div>
    </div>
    <div class="card mt"><h3>⏰ ${t("overdue")}</h3>${overdue.map(p => `<div>• <a href="#" onclick="go('projects','${p.id}');return false">${esc(p.name)}</a> — ${esc(p.deadline)}</div>`).join("") || '<p class="muted">—</p>'}
    <p class="small muted mt">${LANG === "vi" ? "Tổng token theo nhiệm vụ" : "Tokens across tasks"}: ${tok.toLocaleString()}</p></div>`;
}

// ================= KHO DỮ LIỆU =================
async function pgArchive(el) {
  const projects = await DB.all("projects");
  const vi = LANG === "vi", del = can("user");
  el.innerHTML = `<div class="page-title"><h2>🗄️ ${t("archive")}</h2></div>
    <div class="card"><div class="row"><input class="inp grow" id="arQ" placeholder="${esc(t("searchPh"))}" style="flex:3">
      <select class="inp" id="arK" style="flex:1"><option value="">${vi ? "Loại: tất cả" : "Type: all"}</option><option value="task">🧾 ${vi ? "Kết quả nhiệm vụ" : "Task results"}</option><option value="img">🖼 ${vi ? "Hình ảnh" : "Images"}</option><option value="doc">📄 ${vi ? "Tài liệu" : "Documents"}</option></select>
      <select class="inp" id="arP" style="flex:1"><option value="">${t("project")}: ${t("all")}</option>${projects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
      <select class="inp" id="arD" style="flex:1"><option value="">${t("dept")}: ${t("all")}</option>${APP.agents.map(a => `<option value="${a.id}">${esc(a.short)}</option>`).join("")}</select>
      <select class="inp" id="arS" style="flex:1"><option value="">${t("status")}: ${t("all")}</option>${["AWAITING", "DONE", "REJECTED", "ERROR"].map(s => `<option value="${s}">${t("st_" + s)}</option>`).join("")}</select>
      <input class="inp" type="date" id="arF" style="flex:1" title="${t("time")}"></div></div>
    <div id="arRes" class="mt"></div>`;
  let shown = [];
  const run = async () => {
    const q = fold($("#arQ").value).split(/\s+/).filter(Boolean);
    const K = $("#arK").value, P = $("#arP").value, D = $("#arD").value, S = $("#arS").value, Fd = $("#arF").value ? new Date($("#arF").value).getTime() : 0;
    const tasks = await DB.all("tasks"), docs = await DB.all("docs"), images = await DB.all("images");
    const pn = id => (projects.find(p => p.id === id) || {}).name || (vi ? "(không thuộc dự án)" : "(no project)");
    const ck = key => del ? `<td style="width:28px"><input type="checkbox" data-ck="${key}"></td>` : "";
    const rm = key => del ? `<button class="btn sm danger" data-rm="${key}" title="${t("del")}">🗑</button>` : "";
    const res = [];
    const score = (txt) => { if (!q.length) return 1; const f = fold(txt); let s = 0; for (const w of q) { const c = f.split(w).length - 1; if (!c) return 0; s += c; } return s; };
    const snip = txt => { const f = fold(txt); const i = q.length ? f.indexOf(q[0]) : 0; return esc(txt.slice(Math.max(0, i - 80), i + 200)); };
    if (!K || K === "task") for (const x of tasks) {
      if ((P && x.projectId !== P) || (S && x.status !== S) || (D && !(x.subtasks || []).some(s => s.dept === D)) || x.createdAt < Fd) continue;
      const txt = x.request + "\n" + (x.document || "") + "\n" + (x.report || "");
      const s = score(txt), key = "task:" + x.id;
      if (s) res.push({ s, ts: x.createdAt, key, h: `<tr>${ck(key)}<td>🧾 <b>${x.code}</b> ${stBadge(x.status)}<div class="small">${esc(x.request)}</div><div class="small muted">${snip(txt)}…</div></td><td class="small muted">${esc(pn(x.projectId))}<br>${fmtTime(x.createdAt)}<br>${esc(x.createdByName || "")}</td><td class="row" style="flex-wrap:nowrap"><button class="btn sm" onclick="openTask('${x.id}')">${t("open")}</button>${rm(key)}</td></tr>` });
    }
    if ((!K || K === "img") && !D && !S) for (const im of images) {
      if ((P && im.projectId !== P) || im.ts < Fd) continue;
      const s = score((im.desc || "") + "\n" + (im.prompt || "")), key = "img:" + im.id;
      if (s) res.push({ s, ts: im.ts, key, h: `<tr>${ck(key)}<td class="row" style="flex-wrap:nowrap;align-items:flex-start"><img data-th="${im.id}" style="width:64px;height:64px;object-fit:cover;border-radius:6px;cursor:pointer"><div>🖼 <b>${esc((im.desc || "").slice(0, 120))}</b><div class="small muted">${esc((IMG.sources[im.source] || {})[vi ? "vi" : "en"] || im.source || "")}</div></div></td><td class="small muted">${esc(pn(im.projectId))}<br>${fmtTime(im.ts)}<br>${esc(im.by || "")}</td><td class="row" style="flex-wrap:nowrap"><button class="btn sm" data-imdl="${im.id}">⬇ PNG</button>${rm(key)}</td></tr>` });
    }
    if ((!K || K === "doc") && !D && !S) for (const d of docs) {
      if ((P && d.projectId !== P) || d.addedAt < Fd) continue;
      const s = score(d.name + "\n" + (d.text || "")), key = "doc:" + d.id;
      if (s) res.push({ s, ts: d.addedAt, key, h: `<tr>${ck(key)}<td>📄 <b>${esc(d.name)}</b><div class="small muted">${snip(d.text || "")}…</div></td><td class="small muted">${esc(pn(d.projectId))}<br>${fmtTime(d.addedAt)}</td><td class="row" style="flex-wrap:nowrap"><button class="btn sm" onclick="go('projects','${d.projectId}')">${t("open")}</button>${rm(key)}</td></tr>` });
    }
    res.sort((a, b) => b.s - a.s || b.ts - a.ts);
    shown = res.slice(0, 200);
    $("#arRes").innerHTML = `<div class="card"><div class="row"><span class="small muted">${res.length} ${vi ? "kết quả" : "results"}${res.length > 200 ? (vi ? " (hiện 200 mục đầu)" : " (first 200 shown)") : ""}</span><span class="grow"></span>
      ${del && shown.length ? `<label class="small row"><input type="checkbox" id="arAll"> ${vi ? "Chọn tất cả" : "Select all"}</label><button class="btn sm danger" id="arDelSel" disabled>🗑 ${vi ? "Xóa mục đã chọn" : "Delete selected"}</button><button class="btn sm danger" id="arDelAll">🗑 ${vi ? "Xóa tất cả mục đang hiển thị" : "Delete all shown"}</button>` : ""}</div>
      <table class="tbl">${shown.map(r => r.h).join("")}</table></div>`;
    $$("[data-th]").forEach(x => { const im = images.find(i => i.id === x.dataset.th); x.src = URL.createObjectURL(im.blob); x.onclick = () => viewImage(im); });
    $$("[data-imdl]").forEach(x => x.onclick = () => downloadImage(images.find(i => i.id === x.dataset.imdl)));
    $$("[data-rm]").forEach(x => x.onclick = () => removeArchiveItems([x.dataset.rm], run));
    const sel = () => $$("[data-ck]").filter(c => c.checked).map(c => c.dataset.ck);
    const upd = () => { const b = $("#arDelSel"); if (b) { const n = sel().length; b.disabled = !n; b.textContent = "🗑 " + (vi ? `Xóa mục đã chọn (${n})` : `Delete selected (${n})`); } };
    $$("[data-ck]").forEach(c => c.onchange = upd);
    if ($("#arAll")) $("#arAll").onchange = e => { $$("[data-ck]").forEach(c => c.checked = e.target.checked); upd(); };
    if ($("#arDelSel")) $("#arDelSel").onclick = () => removeArchiveItems(sel(), run);
    if ($("#arDelAll")) $("#arDelAll").onclick = () => removeArchiveItems(shown.map(r => r.key), run);
  };
  $$("#arQ,#arK,#arP,#arD,#arS,#arF").forEach(e => e.oninput = run);
  run();
}
// Xóa kết quả nhiệm vụ / hình ảnh / tài liệu trong Kho dữ liệu
async function removeArchiveItems(keys, after) {
  const vi = LANG === "vi";
  if (!keys.length) return;
  const n = { task: 0, img: 0, doc: 0 }; keys.forEach(k => n[k.split(":")[0]]++);
  const desc = [n.task && `${n.task} ${vi ? "kết quả nhiệm vụ" : "task result(s)"}`, n.img && `${n.img} ${vi ? "hình ảnh" : "image(s)"}`, n.doc && `${n.doc} ${vi ? "tài liệu" : "document(s)"}`].filter(Boolean).join(", ");
  const ok = await choice("🗑 " + (vi ? "Xóa dữ liệu" : "Delete data"), `<p>${vi ? "Xóa vĩnh viễn" : "Permanently delete"} <b>${desc}</b>? ${vi ? "Không thể hoàn tác. Muốn giữ bản sao, hãy <b>💾 Lưu dự án</b> trước." : "This cannot be undone."}</p>`, [{ label: t("cancel"), value: false }, { label: "🗑 " + t("del"), value: true, cls: "danger" }]);
  if (!ok) return;
  for (const k of keys) {
    const [kind, id] = k.split(":");
    if (kind === "task") {
      if (Orch.current === id || Orch.queue.includes(id)) await Orch.cancel(id);
      const tk = await DB.get("tasks", id);
      if (tk && tk.projectId) { const p = await DB.get("projects", tk.projectId); if (p && p.outputs) { p.outputs = p.outputs.filter(o => o.taskId !== id); await DB.put("projects", p); } }
      await DB.del("tasks", id);
    } else if (kind === "img") await DB.del("images", id);
    else if (kind === "doc") await DB.del("docs", id);
  }
  await audit("archive_delete", desc);
  toast((vi ? "Đã xóa " : "Deleted ") + desc, "ok");
  refreshTaskViews(); after && after();
}

// ================= SƠ ĐỒ TỔ CHỨC =================
function pgOrg(el) {
  const A = APP.agents.filter(a => a.enabled);
  const node = (a, boss) => `<div class="card node ${boss ? "boss" : ""}"><canvas width="160" height="150" data-por="${a.id}" style="width:80px;height:75px"></canvas><div><b style="color:var(--gold);font-size:1.1em">${esc(a.nick || a.short)}</b></div>${a.nick ? `<div class="small"><b>${esc(a.short)}</b></div>` : ""}<div class="small">${esc(a.title)}</div><div class="small muted">${esc(a.jobs)}</div><div class="small mt">⚙ ${a.model === "auto" ? t("auto") : CLOUD[a.model] ? CLOUD[a.model].short : t("offline")}</div></div>`;
  const lv1 = A.filter(a => a.id === "director"), lv2 = A.filter(a => a.id === "supervisor"), lv4 = A.filter(a => ["qa", "archive"].includes(a.id));
  const lv3 = A.filter(a => !["director", "supervisor", "qa", "archive"].includes(a.id));
  el.innerHTML = `<div class="page-title"><h2>🧩 ${t("org")}</h2><span class="grow"></span>${can("admin") ? `<button class="btn" onclick="go('settings','staff')">✏️ ${t("tabStaff")}</button>` : ""}</div>
    <div class="org"><div class="lvl">${lv1.map(a => node(a, true)).join("")}</div><div style="font-size:24px;color:var(--gold)">▼</div><div class="lvl">${lv2.map(a => node(a)).join("")}</div><div style="font-size:24px;color:var(--gold)">▼</div><div class="lvl">${lv3.map(a => node(a)).join("")}</div><div style="font-size:24px;color:var(--gold)">▼</div><div class="lvl">${lv4.map(a => node(a)).join("")}</div></div>`;
  $$("[data-por]").forEach(c => Office.portrait(c, c.dataset.por));
}

// ================= CÀI ĐẶT =================
async function pgSettings(el) {
  const tabs = [["ai", t("tabAI"), "user"], ["skills", "🧠 Skill", "admin"], ["staff", t("tabStaff"), "admin"], ["users", t("tabUsers"), "admin"], ["ui", t("tabUI"), "admin"], ...(APP.user.guest ? [] : [["account", t("myAccount"), "viewer"]]), ["log", t("tabLog"), "admin"], ["backup", t("tabBackup"), "admin"], ["about", t("tabAbout"), "viewer"], ...(License.ownerKey ? [["issue", "👑 " + (LANG === "vi" ? "Cấp Key" : "Issue keys"), "admin"]] : [])].filter(x => can(x[2]));
  let cur = APP.sub && tabs.find(x => x[0] === APP.sub) ? APP.sub : tabs[0][0];
  const vi = LANG === "vi";
  const adm = can("admin") ? `<span class="badge b-ok">👑 ${vi ? "Đang ở chế độ Quản trị" : "Admin mode"}</span>` : `<button class="btn gold" id="setAdminLogin">🔐 ${vi ? "Đăng nhập Quản trị để thay đổi toàn bộ cài đặt" : "Administrator sign-in for all settings"}</button>`;
  el.innerHTML = `<div class="page-title row" style="justify-content:space-between"><h2>⚙️ ${t("settings")}</h2>${adm}</div><div class="tabs">${tabs.map(([k, l]) => `<button data-k="${k}" class="${k === cur ? "on" : ""}">${esc(l)}</button>`).join("")}</div><div id="setBody"></div>`;
  $$(".tabs button", el).forEach(b => b.onclick = () => { APP.sub = b.dataset.k; pgSettings(el); });
  if ($("#setAdminLogin")) $("#setAdminLogin").onclick = adminLogin;
  const body = $("#setBody");
  ({ ai: setAI, skills: setSkills, staff: setStaff, users: setUsers, ui: setUI, account: setAccount, log: setLog, backup: setBackup, about: setAbout, issue: setIssue }[cur])(body);
}
// ---------- THƯ VIỆN SKILL ----------
function setSkills(b) {
  const vi = LANG === "vi", edit = can("admin");
  const src = s => s.source === "builtin" ? `<span class="badge b-ok">${vi ? "Của tác giả" : "Author"}</span>` : s.source === "claude-local" ? `<span class="badge b-new">Claude (${vi ? "máy này" : "local"})</span>` : `<span class="badge b-wait">${vi ? "Đã nạp" : "Imported"}</span>`;
  const on = Skills.enabled().length;
  b.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">🧠 ${vi ? "Thư viện Skill" : "Skill library"}</h3><span class="muted small">${Skills.list.length} skill · ${on} ${vi ? "đang bật" : "enabled"}</span><span class="grow"></span>
      ${edit ? `<label class="btn sm primary">📥 ${vi ? "Nạp skill" : "Import"} (.md / .zip / .skill / .ttdh-skills)<input type="file" hidden multiple id="skImp" accept=".md,.zip,.skill,.json,.ttdh-skills"></label>` : ""}</div>
    <p class="small muted">${vi ? "Các Agent tự chọn skill phù hợp với từng việc (theo tên và mô tả skill) rồi áp dụng như hướng dẫn chuyên môn. Skill đánh dấu <b>cần công cụ</b> viết cho Claude có công cụ máy tính/kết nối ngoài nên mặc định tắt; bật lên thì Agent chỉ dùng phần nguyên tắc. Plugin có kết nối (MCP) như Notion, Gmail… không chạy được trong ứng dụng." : "Agents auto-pick relevant skills. Tool-bound skills are off by default."}</p>
    <p class="small muted">${vi ? "Nạp toàn bộ skill Claude trên máy: chạy <code>nap-skill-tu-claude.ps1</code> trong thư mục ứng dụng. Bản chạy bằng <b>MO UNG DUNG.bat</b> tự nạp; bản web thì bấm <b>Nạp skill</b> và chọn tệp <code>skill-claude-cua-toi.ttdh-skills</code> trên Desktop." : ""}</p>
    <input class="inp" id="skQ" placeholder="🔎 ${vi ? "Tìm skill…" : "Search…"}"></div>
  <div class="card mt"><table class="tbl" id="skTbl">${Skills.list.map(s => `<tr data-s="${esc(fold(s.name + " " + s.description + " " + (s.plugin || "")))}"><td style="width:40px"><input type="checkbox" data-on="${esc(s.id)}" ${Skills.isOn(s) ? "checked" : ""} ${edit ? "" : "disabled"}></td>
    <td><b>${esc(s.name)}</b> ${src(s)} ${s.tool ? `<span class="badge b-pause">${vi ? "cần công cụ" : "tool-bound"}</span>` : ""}<div class="small muted">${esc(s.plugin || "")}${s.author ? " · " + esc(s.author) : ""}</div><div class="small">${esc((s.description || "").slice(0, 260))}</div></td>
    <td class="row" style="flex-wrap:nowrap"><button class="btn sm" data-view="${esc(s.id)}">👁</button>${edit && s.source === "imported" ? `<button class="btn sm danger" data-rm="${esc(s.id)}">✕</button>` : ""}</td></tr>`).join("")}</table></div>`;
  $("#skQ").oninput = e => { const q = fold(e.target.value); $$("#skTbl tr").forEach(r => r.style.display = r.dataset.s.includes(q) ? "" : "none"); };
  $$("[data-on]", b).forEach(c => c.onchange = async () => { await Skills.setOn(c.dataset.on, c.checked); await audit("skill_toggle", c.dataset.on + "=" + c.checked); });
  $$("[data-view]", b).forEach(x => x.onclick = () => { const s = Skills.get(x.dataset.view); modal(`<h3>🧠 ${esc(s.name)}</h3><p class="small muted">${esc(s.description)}</p>${s.refs && s.refs.length ? `<p class="small muted">${vi ? "Tệp tham chiếu (không nạp):" : "References:"} ${esc(s.refs.join(", "))}</p>` : ""}<div class="doc-view">${mdToHtml(s.body.replace(/^---[\s\S]*?---\s*/, ""))}</div><div class="actions"><button class="btn" data-close>${t("close")}</button></div>`, { wide: true }); });
  $$("[data-rm]", b).forEach(x => x.onclick = async () => { await Skills.removeImported(x.dataset.rm); setSkills(b); });
  const imp = $("#skImp"); if (imp) imp.onchange = async e => { try { const n = await Skills.importFiles([...e.target.files]); await audit("skill_import", n + " skill"); toast((vi ? "Đã nạp " : "Imported ") + n + " skill.", "ok"); setSkills(b); } catch (er) { toast(t("readFail") + ": " + er.message, "err"); } };
}
// ---------- CẤP KEY (chỉ chủ sở hữu đã nạp khóa ký) ----------
async function setIssue(b) {
  const vi = LANG === "vi";
  const log = (await DB.kget("issuedKeys")) || [];
  const now = Date.now();
  b.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr">
    <div class="card"><h3>👑 ${vi ? "Phê duyệt & cấp Key" : "Approve & issue key"}</h3>
      <label class="f">${vi ? "Dán mã yêu cầu (YC-…) người dùng gửi" : "Paste request code (YC-…)"}</label>
      <textarea class="inp" id="is_req" rows="3" style="font-family:Consolas,monospace;font-size:.85em"></textarea>
      <div id="is_info" class="small mt"></div>
      <div class="row"><div class="grow"><label class="f">${vi ? "Thời hạn" : "Duration"}</label><select class="inp" id="is_days">${[[7, "7 ngày"], [30, "1 tháng"], [90, "3 tháng"], [180, "6 tháng"], [365, "1 năm"], [730, "2 năm"]].map(([d, l]) => `<option value="${d}" ${d === 30 ? "selected" : ""}>${vi ? l : d + " days"}</option>`).join("")}<option value="custom">${vi ? "Đến ngày…" : "Until date…"}</option></select></div>
      <div class="grow hidden" id="is_dwrap"><label class="f">${vi ? "Hết hạn ngày" : "Expires on"}</label><input class="inp" type="date" id="is_date"></div></div>
      <label class="f">${vi ? "Vai trò cấp cho người dùng" : "Role"}</label><select class="inp" id="is_role">${["user", "approver", "viewer"].map(r => `<option value="${r}">${t("r_" + r)}</option>`).join("")}</select>
      <p class="small muted">${vi ? "Không thể cấp quyền Quản trị — chỉ tài khoản tác giả là Quản trị." : "Admin role cannot be issued."}</p>
      <label class="f">${vi ? "Ghi chú" : "Note"}</label><input class="inp" id="is_note">
      <button class="btn gold mt" id="is_go" style="width:100%">✔ ${vi ? "Phê duyệt & tạo Key" : "Approve & create key"}</button>
      <div id="is_out"></div></div>
    <div class="card"><h3>📜 ${vi ? "Hướng dẫn" : "How it works"}</h3><ol class="small" style="padding-left:18px">
      <li>${vi ? "Người dùng mở trang web, điền họ tên, bấm <b>Tạo mã yêu cầu</b> và gửi mã cho anh/chị." : "User creates a request code and sends it to you."}</li>
      <li>${vi ? "Dán mã vào ô bên trái, chọn thời hạn, bấm <b>Phê duyệt & tạo Key</b>." : "Paste it, choose a duration, create the key."}</li>
      <li>${vi ? "Gửi Key lại cho người dùng. Key chỉ dùng được trên đúng trình duyệt đã tạo mã yêu cầu." : "Send the key back; it only works in that browser."}</li>
      <li>${vi ? "Hết hạn: ứng dụng tự khóa, dữ liệu của họ vẫn giữ. Gia hạn bằng cách cấp Key mới." : "On expiry the app locks; issue a new key to renew."}</li>
      <li>${vi ? "Thu hồi trước hạn: bấm <b>Thu hồi</b>, tải <code>revoked.json</code> và tải lên kho GitHub thay tệp cũ." : "To revoke early: mark revoked, download revoked.json and upload it to GitHub."}</li></ol>
      <p class="small muted">${vi ? "Khóa ký chỉ nằm trên trình duyệt này. Giữ tệp khoa-ky-cap-key.json cẩn thận; mất tệp thì phải phát hành bản ứng dụng mới." : "The signing key stays in this browser. Keep the key file safe."}</p>
      <button class="btn sm danger" id="is_rm">${vi ? "Gỡ khóa ký khỏi trình duyệt này" : "Remove signing key from this browser"}</button></div>
  </div>
  <div class="card mt"><div class="row"><h3 style="margin:0">🗂 ${vi ? "Key đã cấp" : "Issued keys"} (${log.length})</h3><span class="grow"></span><button class="btn sm" id="is_rev">⬇ revoked.json</button></div>
  <table class="tbl mt"><tr><th>${vi ? "Người dùng" : "User"}</th><th>${vi ? "Thiết bị" : "Device"}</th><th>${vi ? "Cấp ngày" : "Issued"}</th><th>${vi ? "Hết hạn" : "Expires"}</th><th>${t("status")}</th><th></th></tr>
  ${log.map((x, i) => `<tr><td><b>${esc(x.n)}</b> <code class="small">${esc(x.u || "")}</code> <span class="badge b-new">${t("r_" + (x.r || "user"))}</span><div class="small muted">${esc(x.o)} ${x.c ? "· " + esc(x.c) : ""} ${x.note ? "· " + esc(x.note) : ""}</div></td><td class="small"><code>${esc(x.d)}</code><br><code>${esc(x.k)}</code></td><td class="small">${fmtTime(x.iat)}</td><td class="small">${new Date(x.exp).toLocaleDateString(vi ? "vi-VN" : "en-GB")}</td>
    <td>${x.revoked ? `<span class="badge b-err">${vi ? "Đã thu hồi" : "Revoked"}</span>` : x.exp < now ? `<span class="badge b-pause">${vi ? "Hết hạn" : "Expired"}</span>` : `<span class="badge b-ok">${vi ? "Còn " + Math.ceil((x.exp - now) / 86400000) + " ngày" : "Active"}</span>`}</td>
    <td><button class="btn sm ${x.revoked ? "" : "danger"}" data-rv="${i}">${x.revoked ? (vi ? "Bỏ thu hồi" : "Unrevoke") : (vi ? "Thu hồi" : "Revoke")}</button></td></tr>`).join("") || `<tr><td class="muted">—</td></tr>`}</table></div>`;
  const parse = () => { const p = License.parseRequest($("#is_req").value); $("#is_info").innerHTML = p ? `✅ <b>${esc(p.n)}</b> (${vi ? "tên đăng nhập" : "username"}: <code>${esc(keyUsername(p))}</code>) · ${esc(p.o)} · ${esc(p.c)}<br>${vi ? "Thiết bị" : "Device"}: <code>${esc(p.d)}</code> · ${vi ? "gửi lúc" : "sent"} ${fmtTime(p.ts)}` : ($("#is_req").value.trim() ? `<span style="color:var(--red)">${vi ? "Mã yêu cầu không hợp lệ." : "Invalid request code."}</span>` : ""); return p; };
  $("#is_req").oninput = parse;
  $("#is_days").onchange = e => $("#is_dwrap").classList.toggle("hidden", e.target.value !== "custom");
  $("#is_go").onclick = async () => {
    const p = parse(); if (!p) return;
    let days = $("#is_days").value;
    if (days === "custom") { const d = $("#is_date").value; if (!d) return; days = (new Date(d + "T23:59:59").getTime() - Date.now()) / 86400000; if (days <= 0) return toast(vi ? "Ngày hết hạn phải sau hôm nay." : "Date must be in the future.", "err"); }
    if (keyUsername(p) === OWNER_USER) return toast(vi ? "Không cấp Key cho tên đăng nhập của Quản trị." : "Reserved username.", "err");
    const { key, p: kp } = await License.issue({ name: p.n, username: keyUsername(p), unit: p.o, contact: p.c, device: p.d, days: +days, role: $("#is_role").value, note: $("#is_note").value });
    await audit("license_issue", `${kp.k} → ${p.n} (${p.d}) đến ${new Date(kp.exp).toISOString().slice(0, 10)}`);
    $("#is_out").innerHTML = `<div class="msg ok">${vi ? "Đã cấp Key cho" : "Key issued to"} <b>${esc(p.n)}</b>, ${vi ? "hạn đến" : "valid until"} <b>${new Date(kp.exp).toLocaleDateString(vi ? "vi-VN" : "en-GB")}</b></div><textarea class="inp mt" rows="4" readonly id="is_key" style="font-family:Consolas,monospace;font-size:.8em">${key}</textarea><button class="btn sm gold mt" id="is_copy">📋 ${vi ? "Sao chép Key" : "Copy key"}</button>`;
    $("#is_copy").onclick = () => navigator.clipboard.writeText(key).then(() => toast(vi ? "Đã sao chép Key." : "Copied.", "ok"));
    setTimeout(() => { const keep = $("#is_out").innerHTML; setIssue(b).then(() => { $("#is_out").innerHTML = keep; $("#is_copy").onclick = () => navigator.clipboard.writeText(key).then(() => toast(vi ? "Đã sao chép Key." : "Copied.", "ok")); }); }, 50);
  };
  $$("[data-rv]", b).forEach(x => x.onclick = async () => { const l = (await DB.kget("issuedKeys")) || []; const k = l[+x.dataset.rv]; k.revoked = !k.revoked; await DB.kset("issuedKeys", l); await audit(k.revoked ? "license_revoke" : "license_unrevoke", k.k + " " + k.n); toast(vi ? "Nhớ tải revoked.json và cập nhật lên GitHub." : "Download revoked.json and update GitHub.", "warn", 7000); setIssue(b); });
  $("#is_rev").onclick = async () => { const l = (await DB.kget("issuedKeys")) || []; downloadBlob(new Blob([JSON.stringify(l.filter(x => x.revoked).map(x => ({ k: x.k, n: x.n })), null, 2)], { type: "application/json" }), "revoked.json"); };
  $("#is_rm").onclick = async () => { if (!(await confirmDlg(vi ? "Gỡ khóa ký khỏi trình duyệt này? Bạn sẽ cần nạp lại tệp khóa ký để cấp Key." : "Remove signing key?"))) return; await License.removeOwner(); location.reload(); };
}
async function setAI(b) {
  const vi = LANG === "vi", admin = can("admin");
  const c = AI.cfg, ol = admin ? await AI.checkOllama() : { ok: false, models: [] };
  const saved = p => AI.keyScope[p] === "own" ? (vi ? "đã lưu – khóa của bạn" : "saved – yours") : AI.keyScope[p] === "global" ? (vi ? "đang dùng khóa chung do Quản trị cài" : "using admin's shared key") : "";
  const order = AI.cloudOrder();
  const star = p => AI.keys[p] && order[0] !== p ? `<button class="btn sm" data-first="${p}">⭐ ${vi ? "Dùng nơi này trước" : "Use first"}</button>` : AI.keys[p] && order[0] === p ? `<span class="badge b-ok">⭐ ${vi ? "Đang dùng trước tiên" : "Used first"}</span>` : "";
  const card = p => { const P = CLOUD[p];
    if (P.manual) return `<div class="card" data-prov="${p}" style="border-color:var(--gold)">
      <h3>${P.icon} ${esc(P.name)} ${AI.keys[p] ? `<span class="badge b-new">● ${vi ? "Đang bật" : "On"}</span>` : ""}</h3>
      <p class="small muted">${esc(P.note[vi ? "vi" : "en"])}</p>
      <div class="row">${AI.keys[p] ? `<button class="btn danger" data-web="off">${vi ? "Tắt chế độ này" : "Turn off"}</button>` : `<button class="btn gold" data-web="on">🌐 ${vi ? "Bật — dùng tài khoản ChatGPT / Claude / Gemini của tôi" : "Turn on"}</button>`}${star(p)}</div>
      <div class="row mt small"><a href="https://chatgpt.com" target="_blank" rel="noopener">ChatGPT ↗</a> · <a href="https://claude.ai" target="_blank" rel="noopener">Claude ↗</a> · <a href="https://gemini.google.com" target="_blank" rel="noopener">Gemini ↗</a> <span class="muted">${vi ? "(đăng nhập sẵn tài khoản trên trình duyệt này)" : "(sign in there first)"}</span></div></div>`;
    if (P.login) return `<div class="card" data-prov="${p}" style="border-color:var(--gold)">
      <h3>${P.icon} ${esc(P.name)} <span class="badge b-ok">${vi ? "Miễn phí trong hạn mức" : "Free tier"}</span>${AI.keys[p] ? ` <span class="badge b-new">● ${vi ? "Đã đăng nhập" : "Signed in"}</span>` : ""}</h3>
      <p class="small muted">${esc(P.note[vi ? "vi" : "en"])}</p>
      <div class="row">${AI.keys[p] ? `<span class="small">👤 ${esc(AI.keys[p].replace(/^session:/, ""))}</span><button class="btn sm" data-puter="out">${vi ? "Đăng xuất" : "Sign out"}</button>` : `<button class="btn gold" data-puter="in" style="font-size:1.05em">🔓 ${vi ? "Đăng nhập tài khoản AI" : "Sign in"}</button>`}${star(p)}</div>
      <label class="f">${vi ? "Mô hình (ChatGPT / Claude / Gemini…)" : "Model"}</label>
      <div class="row"><input class="inp grow" id="m_${p}" list="dl_${p}" value="${esc(c.models[p] || "")}" placeholder="${P.def}"><button class="btn sm" data-list="${p}" title="${vi ? "Tải danh sách model" : "Load models"}">📋</button></div>
      <datalist id="dl_${p}">${P.models.map(m => `<option value="${m}">`).join("")}</datalist>
      <div class="row mt"><button class="btn" data-test="${p}">🔌 ${t("testConn")}</button></div>
      <div class="small mt" id="r_${p}"></div></div>`;
    return `<div class="card" data-prov="${p}">
      <h3>${P.icon} ${esc(P.name)} ${P.free ? `<span class="badge b-ok">${vi ? "Miễn phí trong hạn mức" : "Free tier"}</span>` : `<span class="badge b-wait">${vi ? "Trả phí theo lượng dùng" : "Paid"}</span>`}${AI.keys[p] ? ` <span class="badge b-new">● ${vi ? "Đã kết nối" : "Connected"}</span>` : ""}</h3>
      <p class="small muted">${esc(P.note[vi ? "vi" : "en"])}</p>
      <div class="row">${P.oauth ? `<button class="btn gold" data-oauth="${p}">🔐 ${vi ? "Đăng nhập bằng tài khoản " + P.short : "Sign in with " + P.short}</button>` : ""}
        <a class="btn" href="${P.keyUrl}" target="_blank" rel="noopener">🔑 ${vi ? "Đăng nhập & tạo khóa API" : "Sign in & create API key"} ↗</a></div>
      <label class="f">${vi ? "Khóa API" : "API key"}</label>${pwField("k_" + p, AI.keys[p] ? "•••••••• (" + saved(p) + ")" : P.ph)}
      <label class="f">${vi ? "Mô hình" : "Model"}</label>
      <div class="row"><input class="inp grow" id="m_${p}" list="dl_${p}" value="${esc(c.models[p] || "")}" placeholder="${P.def || (vi ? "tự chọn model miễn phí" : "auto-pick free model")}"><button class="btn sm" data-list="${p}" title="${vi ? "Tải danh sách model của tài khoản" : "Load models"}">📋</button></div>
      <datalist id="dl_${p}">${P.models.map(m => `<option value="${m}">`).join("")}</datalist>
      <div class="row mt"><button class="btn" data-test="${p}">🔌 ${t("testConn")}</button>${star(p)}${AI.keyScope[p] === "own" || ((admin || APP.user.guest) && AI.keyScope[p] === "global") ? `<button class="btn sm danger" data-del="${p}">🗑 ${vi ? "Xóa khóa" : "Remove key"}</button>` : ""}</div>
      <div class="small mt" id="r_${p}"></div></div>`; };
  if (!window.puter) AI.loadPuter().catch(() => { }); // tải sẵn để nút Đăng nhập mở cửa sổ ngay
  b.innerHTML = `<div class="msg info">${vi
      ? "💡 <b>Cách nhanh nhất — chỉ cần đăng nhập tài khoản:</b><br>① <b>🔓 Đăng nhập tài khoản AI</b> (thẻ đầu tiên): đăng nhập một lần là dùng được các model ChatGPT, Claude, Gemini, không cần khóa API.<br>② <b>🌐 Dùng trang ChatGPT / Claude / Gemini</b> bạn đang đăng nhập (kể cả gói Plus/Pro): ứng dụng soạn sẵn câu lệnh, bạn dán vào trang AI rồi dán câu trả lời lại.<br>③ Hoặc dùng <b>khóa API</b> (Gemini, Groq, OpenRouter có hạn mức miễn phí). Khi một nơi hết lượt, ứng dụng tự chuyển sang nơi kế tiếp đã kết nối."
      : "💡 Quickest: ① Sign in to an AI account (first card) to use ChatGPT, Claude and Gemini models without an API key. ② Use the ChatGPT / Claude / Gemini website you are signed in to (copy–paste). ③ Or use API keys."}
      ${admin || APP.user.guest ? "" : `<br>🔒 ${vi ? "Khóa bạn nhập chỉ dùng cho tài khoản của bạn trên trình duyệt này." : "Keys you enter are used only by your account in this browser."}`}</div>
    ${order.length ? `<p class="small">${vi ? "Thứ tự sử dụng hiện tại" : "Current order"}: <b>${order.map(p => CLOUD[p].short).join(" → ")}</b></p>` : ""}
    <div class="grid mt" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">
    ${admin ? `<div class="card"><h3>🧠 ${t("aiMode")}</h3>
      ${[["auto", t("modeAuto")], ["online", t("modeOnline")], ["offline", t("modeOffline")], ["sim", t("modeSim")]].map(([v, l]) => `<label class="row" style="margin:6px 0"><input type="radio" name="aimode" value="${v}" ${c.mode === v ? "checked" : ""}> ${l}</label>`).join("")}
      <label class="f">${vi ? "Nhà cung cấp trực tuyến ưu tiên" : "Preferred online provider"}</label>
      <select class="inp" id="ai_cloud">${CLOUD_IDS.map(p => `<option value="${p}" ${c.cloud === p ? "selected" : ""}>${CLOUD[p].icon} ${esc(CLOUD[p].name)}</option>`).join("")}</select>
      <label class="row" style="margin:8px 0"><input type="checkbox" id="ai_fb" ${c.fallback !== false ? "checked" : ""}> ${vi ? "Hết lượt / lỗi → tự chuyển nhà cung cấp khác đã kết nối" : "On quota/error, switch to another connected provider"}</label>
      <label class="f">${t("tokenLimit")}</label><input class="inp" type="number" id="ai_lim" value="${c.tokenLimit}">
      <p class="small muted">${vi ? "Tự động: có mạng và nội dung không nhạy cảm → AI trực tuyến; mất mạng hoặc có dữ liệu định danh người bệnh → AI cục bộ." : "Auto: online & non-sensitive → online AI; offline or patient identifiers → local AI."}</p></div>` : ""}
    ${CLOUD_IDS.map(card).join("")}
    ${admin ? `<div class="card"><h3>💻 ${t("modeOffline")}</h3>
      <label class="f">${t("ollamaUrl")}</label><input class="inp" id="ai_ourl" value="${esc(c.ollamaUrl)}">
      <label class="f">${t("ollamaModel")}</label>${ol.ok && ol.models.length ? `<select class="inp" id="ai_omodel">${ol.models.map(m => `<option ${m === c.ollamaModel ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>` : `<input class="inp" id="ai_omodel" value="${esc(c.ollamaModel)}">`}
      <div class="mt small">${ol.ok ? `<span style="color:var(--green)">● ${t("connOk")}</span> — ${ol.models.length} model` : `<span style="color:var(--amber)">● ${t("connFail")}</span>`}</div>
      <p class="small muted">${t("ollamaHint")}<br>RAM: ${navigator.deviceMemory ? "≥ " + navigator.deviceMemory + " GB" : "?"} · CPU: ${navigator.hardwareConcurrency || "?"} ${vi ? "luồng" : "threads"}</p>
      <div class="row"><button class="btn" id="ai_to">🔌 ${t("testConn")}</button><span id="ai_tor" class="small"></span></div></div>` : ""}
  </div><p class="small muted mt">🔒 ${t("keyHint")}</p><div class="row mt"><button class="btn primary" id="ai_save">💾 ${t("save")}</button></div>`;

  const collect = async () => {
    if (admin) {
      c.mode = $("input[name=aimode]:checked").value; c.tokenLimit = +$("#ai_lim").value || 0;
      c.cloud = $("#ai_cloud").value; c.fallback = $("#ai_fb").checked;
      c.ollamaUrl = $("#ai_ourl").value.trim(); c.ollamaModel = $("#ai_omodel").value.trim();
    }
    for (const p of CLOUD_IDS) {
      if ($("#m_" + p)) c.models[p] = $("#m_" + p).value.trim();
      const k = $("#k_" + p) ? $("#k_" + p).value.trim() : "";
      if (k) { await AI.setKey(p, k); $("#k_" + p).value = ""; toast(CLOUD[p].short + ": " + t("keySaved"), "ok"); await audit("ai_key_set", p + (AI.user ? " (" + AI.user + ")" : "")); }
    }
    await AI.save(); await audit("ai_config", c.mode + " / " + c.cloud + " / " + c.ollamaModel);
    updateStatus();
  };
  $("#ai_save").onclick = async () => { await collect(); toast(t("saved"), "ok"); setAI(b); };
  const res = (p, ok, txt) => $("#r_" + p).innerHTML = `<span style="color:var(--${ok ? "green" : "red"})">${ok ? "✔" : "✖"} ${esc(txt)}</span>`;
  $$("[data-test]", b).forEach(x => x.onclick = async () => {
    const p = x.dataset.test; await collect();
    if (!AI.keys[p]) return res(p, false, vi ? "Chưa có khóa." : "No key.");
    $("#r_" + p).textContent = "…";
    try { res(p, true, (await AI.testCloud(p)).slice(0, 90)); } catch (e) { res(p, false, e.message); }
  });
  $$("[data-list]", b).forEach(x => x.onclick = async () => {
    const p = x.dataset.list;
    const k = $("#k_" + p) ? $("#k_" + p).value.trim() : ""; if (k) await collect();
    if (!AI.keys[p] && p !== "openrouter" && p !== "puter") return res(p, false, vi ? "Nhập khóa trước." : "Enter a key first.");
    $("#r_" + p).textContent = "…";
    try {
      const ms = await AI.listModels(p);
      $("#dl_" + p).innerHTML = ms.map(m => `<option value="${esc(m)}">`).join("");
      if (!$("#m_" + p).value && ms[0]) $("#m_" + p).value = ms[0];
      res(p, true, `${ms.length} model${p === "openrouter" ? (vi ? " miễn phí" : " free") : ""} — ${vi ? "bấm vào ô Mô hình để chọn" : "click the Model box to choose"}`);
    } catch (e) { res(p, false, e.message); }
  });
  $$("[data-del]", b).forEach(x => x.onclick = async () => {
    const p = x.dataset.del;
    if (!(await confirmDlg((vi ? "Xóa khóa " : "Remove key ") + CLOUD[p].short + "?"))) return;
    await AI.setKey(p, ""); await audit("ai_key_del", p); updateStatus(); setAI(b);
  });
  $$("[data-first]", b).forEach(x => x.onclick = async () => { c.cloud = x.dataset.first; await AI.save(); await audit("ai_first", c.cloud); updateStatus(); setAI(b); });
  $$("[data-web]", b).forEach(x => x.onclick = async () => {
    const on = x.dataset.web === "on";
    await AI.setKey("web", on ? "on" : "");
    if (on) c.cloud = "web"; else if (c.cloud === "web") c.cloud = "puter";
    await AI.save(); await audit("ai_web", on ? "on" : "off"); updateStatus(); setAI(b);
    if (on) toast(vi ? "Đã bật. Khi chạy nhiệm vụ, ứng dụng sẽ hiện câu lệnh để bạn dán vào ChatGPT / Claude / Gemini." : "On.", "ok", 7000);
  });
  $$("[data-puter]", b).forEach(x => x.onclick = async () => {
    const p = "puter";
    if (x.dataset.puter === "out") { await AI.logoutPuter(); updateStatus(); return setAI(b); }
    $("#r_" + p).textContent = vi ? "Đang mở cửa sổ đăng nhập…" : "Opening sign-in…";
    try {
      const u = await AI.loginPuter();
      if (c.cloud === "web" || !AI.keys[c.cloud]) c.cloud = p;
      await AI.save(); await audit("ai_login", "puter " + ((u && u.username) || ""));
      toast(vi ? "Đã đăng nhập tài khoản AI." : "Signed in.", "ok"); updateStatus(); setAI(b);
    } catch (e) { res(p, false, (e && e.message) || (vi ? "Chưa đăng nhập (cửa sổ bị đóng hoặc bị chặn — hãy cho phép cửa sổ bật lên)." : "Sign-in cancelled or popup blocked.")); }
  });
  $$("[data-oauth]", b).forEach(x => x.onclick = async () => {
    const p = x.dataset.oauth; $("#r_" + p).textContent = vi ? "Đang chờ đăng nhập trong cửa sổ mới…" : "Waiting for sign-in…";
    try { await AI.loginOpenRouter(); await audit("ai_oauth", p); toast(vi ? "Đã đăng nhập OpenRouter." : "Signed in to OpenRouter.", "ok"); updateStatus(); setAI(b); }
    catch (e) { res(p, false, e.message); }
  });
  if (admin) $("#ai_to").onclick = async () => {
    await collect(); $("#ai_tor").textContent = "…";
    const r = await AI.checkOllama();
    if (!r.ok) { $("#ai_tor").innerHTML = `<span style="color:var(--red)">✖ ${t("connFail")} — ${vi ? "Hãy chạy Ollama. Nếu dùng bản web, đặt biến môi trường OLLAMA_ORIGINS=" + location.origin + " rồi khởi động lại Ollama (xem Hướng dẫn mục 4)." : "Start Ollama; for the web version set OLLAMA_ORIGINS=" + location.origin + " and restart Ollama."}</span>`; return; }
    try { const x = await AI.ollama("Trả lời ngắn.", "Chào bạn, trả lời: OK", 20); $("#ai_tor").innerHTML = `<span style="color:var(--green)">✔ ${esc(x.text.slice(0, 40))}</span>`; } catch (e) { $("#ai_tor").innerHTML = `<span style="color:var(--red)">✖ ${esc(e.message)}</span>`; }
    updateStatus();
  };
}
function setStaff(b) {
  const edit = can("admin");
  b.innerHTML = `${edit ? `<div class="row"><button class="btn primary" id="stAdd">＋ ${t("addDept")}</button><button class="btn" id="stReset">↺ ${LANG === "vi" ? "Khôi phục mặc định" : "Reset defaults"}</button></div>` : `<p class="muted">${t("viewOnly")}</p>`}
    <div class="grid mt" style="grid-template-columns:repeat(auto-fill,minmax(420px,1fr))">${APP.agents.map((a, i) => `<div class="card" data-i="${i}">
      <div class="agent-card"><canvas width="140" height="130" data-por="${a.id}" style="width:70px;height:65px"></canvas><div class="grow">
      <label class="f">${t("agentName")}</label><input class="inp" data-f="name" value="${esc(a.name)}" ${edit ? "" : "disabled"}>
      <label class="f">😄 ${LANG === "vi" ? "Biệt danh (hiện trên văn phòng, hội thoại)" : "Nickname"}</label><input class="inp" data-f="nick" value="${esc(a.nick || "")}" ${edit ? "" : "disabled"}>
      <div class="row"><div class="grow"><label class="f">${LANG === "vi" ? "Tên ngắn" : "Short"}</label><input class="inp" data-f="short" value="${esc(a.short)}" ${edit ? "" : "disabled"}></div><div class="grow"><label class="f">${t("agentTitle")}</label><input class="inp" data-f="title" value="${esc(a.title)}" ${edit ? "" : "disabled"}></div></div></div></div>
      <label class="f">${t("dept")}</label><input class="inp" data-f="dept" value="${esc(a.dept)}" ${edit ? "" : "disabled"}>
      <label class="f">${t("agentJobs")}</label><input class="inp" data-f="jobs" value="${esc(a.jobs)}" ${edit ? "" : "disabled"}>
      <label class="f">${t("agentPrompt")}</label><textarea class="inp" data-f="prompt" ${edit ? "" : "disabled"}>${esc(a.prompt)}</textarea>
      <label class="f">🧠 ${LANG === "vi" ? "Skill luôn dùng (giữ Ctrl để chọn nhiều)" : "Always-on skills"}</label><select class="inp" data-f="skills" multiple size="4" ${edit ? "" : "disabled"}>${Skills.list.map(s => `<option value="${esc(s.id)}" ${(a.skills || []).includes(s.id) ? "selected" : ""}>${esc(s.name)}${s.tool ? " (cần công cụ)" : ""}</option>`).join("")}</select>
      <div class="row"><div class="grow"><label class="f">${t("agentModel")}</label><select class="inp" data-f="model" ${edit ? "" : "disabled"}>${[["auto", t("auto")], ...CLOUD_IDS.map(p => [p, CLOUD[p].icon + " " + CLOUD[p].short]), ["local", t("offline") + " (Ollama)"]].map(([v, l]) => `<option value="${v}" ${a.model === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      ${!a.builtin ? `<div class="grow"><label class="f">${LANG === "vi" ? "Khu vực văn phòng" : "Office zone"}</label><select class="inp" data-f="zone" ${edit ? "" : "disabled"}>${Office.zones.map(z => `<option value="${z.id}" ${a.zone === z.id ? "selected" : ""}>${esc(LANG === "vi" ? z.vi : z.en)}</option>`).join("")}</select></div>` : ""}
      <label class="row" style="margin-top:28px"><input type="checkbox" data-f="enabled" ${a.enabled ? "checked" : ""} ${edit && !["director", "qa"].includes(a.id) ? "" : "disabled"}> ${t("enabled")}</label>
      ${edit && !a.builtin ? `<button class="btn sm danger" data-del="${i}" style="margin-top:28px">🗑</button>` : ""}</div></div>`).join("")}</div>
    ${edit ? `<div class="row mt"><button class="btn primary" id="stSave">💾 ${t("save")}</button></div>` : ""}`;
  $$("[data-por]", b).forEach(c => Office.portrait(c, c.dataset.por));
  if (!edit) return;
  const collect = () => $$("[data-i]", b).forEach(card => { const a = APP.agents[+card.dataset.i]; $$("[data-f]", card).forEach(f => a[f.dataset.f] = f.type === "checkbox" ? f.checked : f.multiple ? [...f.selectedOptions].map(o => o.value) : f.value); });
  $("#stSave").onclick = async () => { collect(); await DB.kset("agents", APP.agents); syncAgentsToOffice(); await audit("agents_edit", ""); toast(t("saved"), "ok"); };
  $("#stAdd").onclick = () => { collect(); const id = "dept" + Date.now().toString(36); APP.agents.push({ id, short: "Phòng mới", name: "New Agent", title: "Chuyên viên", dept: "Phòng mới", jobs: "", prompt: "", model: "auto", zone: "analyst", enabled: true, builtin: false }); setStaff(b); };
  $("#stReset").onclick = async () => { if (!(await confirmDlg(t("confirmDel")))) return; APP.agents = DEFAULT_AGENTS.map(a => ({ ...a })); await DB.kset("agents", APP.agents); syncAgentsToOffice(); setStaff(b); };
  $$("[data-del]", b).forEach(x => x.onclick = () => { collect(); APP.agents.splice(+x.dataset.del, 1); setStaff(b); });
}
// Hiện thông tin đăng nhập + Mã tài khoản để Quản trị gửi cho người dùng
async function showAccountCode(user, tempPw, days) {
  const vi = LANG === "vi";
  if (!License.ownerKey) {
    modal(`<h3>✔ ${esc(user.username)}</h3>${tempPw ? `<p>${t("tempPw")}:</p><div class="code-box">${esc(tempPw)}</div>` : ""}
      <div class="msg info">${vi ? "Tài khoản này chỉ dùng được trên trình duyệt hiện tại. Muốn người dùng đăng nhập trên máy của họ, hãy nạp <b>tệp khóa ký</b> (màn hình kích hoạt → “Tôi là chủ sở hữu”) rồi bấm <b>🔑 Mã TK</b> ở danh sách người dùng." : "This account only works in this browser. Load the signing key to create a portable account code."}</div>
      <div class="actions"><button class="btn primary" data-close>OK</button></div>`);
    return;
  }
  const { key, p } = await License.issueAccount({ username: user.username, name: user.displayName, unit: user.unit, role: user.role, pw: user.pw, mustChange: user.mustChange, days });
  user.licenseKeyId = p.k; await DB.put("users", user);
  await audit("account_code_issue", `${p.k} → ${user.username}${days ? " " + days + " ngày" : " không thời hạn"}`);
  const site = location.origin + location.pathname.replace(/index\.html$/, "");
  const msg = vi
    ? `Chào ${user.displayName},\nTài khoản TRUNG TÂM ĐIỀU HÀNH CÔNG VIỆC THÔNG MINH của bạn:\n- Địa chỉ: ${site}\n- Tên đăng nhập: ${user.username}\n${tempPw ? "- Mật khẩu tạm: " + tempPw + " (đổi ở lần đăng nhập đầu)\n" : "- Mật khẩu: mật khẩu hiện tại của bạn\n"}- Hạn dùng: ${days ? "đến " + new Date(p.exp).toLocaleDateString("vi-VN") : "không thời hạn"}\nCách vào: mở địa chỉ trên, dán Mã tài khoản dưới đây vào ô "Bước 2", bấm Kích hoạt, rồi đăng nhập.\nMã tài khoản:\n${key}`
    : `Account for ${user.displayName}: ${site}\nUsername: ${user.username}\n${tempPw ? "Temp password: " + tempPw + "\n" : ""}Paste this account code in Step 2, click Activate, then sign in:\n${key}`;
  const m = modal(`<h3>✔ ${vi ? "Đã tạo tài khoản" : "Account created"}: ${esc(user.username)}</h3>
    <p class="small muted">${vi ? "Gửi toàn bộ nội dung dưới đây cho người dùng (Zalo / Email). Mã tài khoản dùng được trên <b>máy bất kỳ</b>, không cần xin mã yêu cầu." : "Send everything below to the user. The code works on any device."}</p>
    <textarea class="inp" id="acMsg" rows="11" readonly style="font-family:Consolas,monospace;font-size:.82em">${esc(msg)}</textarea>
    <div class="actions"><button class="btn gold" id="acCopy">📋 ${vi ? "Sao chép tất cả" : "Copy all"}</button><button class="btn primary" data-close>OK</button></div>`, { wide: true });
  $("#acCopy", m.el).onclick = () => navigator.clipboard.writeText(msg).then(() => toast(vi ? "Đã sao chép." : "Copied.", "ok")).catch(() => $("#acMsg", m.el).select());
}
const DAY_OPTS = () => [[0, LANG === "vi" ? "Không thời hạn" : "No expiry"], [30, LANG === "vi" ? "1 tháng" : "1 month"], [90, LANG === "vi" ? "3 tháng" : "3 months"], [180, LANG === "vi" ? "6 tháng" : "6 months"], [365, LANG === "vi" ? "1 năm" : "1 year"]];
async function setUsers(b) {
  const vi = LANG === "vi";
  const us = (await DB.all("users")).sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || a.createdAt - b.createdAt);
  b.innerHTML = `<div class="row"><button class="btn primary" id="uAdd">＋ ${t("addUser")}</button>
    <span class="small muted">${License.ownerKey ? (vi ? "✅ Đã nạp khóa ký: tài khoản tạo ra kèm <b>Mã tài khoản</b> dùng được trên máy bất kỳ." : "Signing key loaded: accounts come with a portable code.") : (vi ? "⚠ Chưa nạp khóa ký: tài khoản chỉ dùng được trên trình duyệt này." : "No signing key: accounts work only in this browser.")}</span></div>
    <div class="card mt"><table class="tbl"><tr><th>${t("username")}</th><th>${t("displayName")}</th><th>${t("role")}</th><th>${t("status")}</th><th></th></tr>
    ${us.map(u => `<tr><td><b>${esc(u.username)}</b><div class="small muted">${esc(u.unit || "")}${u.licenseKeyId ? " · 🔑 " + esc(u.licenseKeyId) : ""}</div></td><td>${esc(u.displayName)}</td>
      <td><select class="inp" data-role="${esc(u.id)}" ${u.id === APP.user.username || u.id === OWNER_USER ? "disabled" : ""}>${(u.id === OWNER_USER ? ["admin"] : ["approver", "user", "viewer"]).map(r => `<option value="${r}" ${u.role === r ? "selected" : ""}>${t("r_" + r)}</option>`).join("")}</select></td>
      <td>${u.status === "pending" ? `<span class="badge b-wait">${t("s_pending")}</span>` : u.status === "disabled" ? `<span class="badge b-err">${t("s_disabled")}</span>` : `<span class="badge b-ok">${t("s_active")}</span>`}${u.lockUntil > Date.now() ? ' <span class="badge b-err">🔒</span>' : ""}</td>
      <td class="row">${u.id === APP.user.username || u.id === OWNER_USER ? "" : `${u.status === "pending" ? `<button class="btn sm gold" data-ap="${esc(u.id)}">${t("approveUser")}</button>` : ""}
        ${License.ownerKey ? `<button class="btn sm" data-code="${esc(u.id)}" title="${vi ? "Tạo Mã tài khoản để đăng nhập trên máy khác" : "Account code"}">🔑 ${vi ? "Mã TK" : "Code"}</button>` : ""}
        <button class="btn sm" data-lk="${esc(u.id)}">${u.status === "disabled" ? t("unlock") : t("lock")}</button><button class="btn sm" data-rp="${esc(u.id)}">${t("resetUserPw")}</button><button class="btn sm danger" data-dl="${esc(u.id)}">🗑</button>`}</td></tr>`).join("")}</table></div>`;
  const upd = async (id, fn, act) => { const u = await DB.get("users", id); fn(u); await DB.put("users", u); await audit(act, id); setUsers(b); };
  $$("[data-role]", b).forEach(s => s.onchange = () => upd(s.dataset.role, u => u.role = safeRole(s.value, u.username), "user_role:" + s.value));
  $$("[data-ap]", b).forEach(x => x.onclick = () => upd(x.dataset.ap, u => u.status = "active", "user_approve"));
  $$("[data-lk]", b).forEach(x => x.onclick = () => upd(x.dataset.lk, u => { u.status = u.status === "disabled" ? "active" : "disabled"; u.lockUntil = 0; u.failCount = 0; }, "user_lock_toggle"));
  $$("[data-dl]", b).forEach(x => x.onclick = async () => { if (await confirmDlg(t("confirmDel"))) { await DB.del("users", x.dataset.dl); await audit("user_delete", x.dataset.dl); setUsers(b); } });
  $$("[data-rp]", b).forEach(x => x.onclick = () => tempPwDialog(x.dataset.rp, () => setUsers(b)));
  $$("[data-code]", b).forEach(x => x.onclick = () => {
    const m = modal(`<h3>🔑 ${vi ? "Mã tài khoản cho" : "Account code for"} ${esc(x.dataset.code)}</h3><p class="small muted">${vi ? "Người dùng đăng nhập bằng mật khẩu hiện tại của họ. Muốn cấp mật khẩu mới thì bấm “Đặt lại MK” trước." : "The user signs in with their current password."}</p>
      <label class="f">${vi ? "Thời hạn sử dụng" : "Validity"}</label><select class="inp" id="cd_days">${DAY_OPTS().map(([d, l]) => `<option value="${d}">${l}</option>`).join("")}</select>
      <div class="actions"><button class="btn" data-close>${t("cancel")}</button><button class="btn primary" id="cd_go">${t("create")}</button></div>`);
    $("#cd_go", m.el).onclick = async () => { const days = +$("#cd_days", m.el).value; m.close(); const u = await DB.get("users", x.dataset.code); await showAccountCode(u, u.tempPwPlain || "", days); setUsers(b); };
  });
  $("#uAdd").onclick = () => {
    const m = modal(`<h3>${t("addUser")}</h3><label class="f">${t("username")}</label><input class="inp" id="nu_u" placeholder="vd: nguyenvana"><label class="f">${t("displayName")}</label><input class="inp" id="nu_n"><label class="f">${t("unit")}</label><input class="inp" id="nu_unit" value="${esc(APP.user.unit || "")}">
      <div class="row"><div class="grow"><label class="f">${t("role")}</label><select class="inp" id="nu_r">${["user", "approver", "viewer"].map(r => `<option value="${r}">${t("r_" + r)}</option>`).join("")}</select></div>
      <div class="grow"><label class="f">${vi ? "Thời hạn sử dụng" : "Validity"}</label><select class="inp" id="nu_days">${DAY_OPTS().map(([d, l]) => `<option value="${d}">${l}</option>`).join("")}</select></div></div>
      <label class="f">${t("tempPw")}</label><input class="inp" id="nu_p" value="${genTempPw()}"><p class="small muted">${t("pwRule")} ${vi ? "Người dùng phải đổi mật khẩu ở lần đăng nhập đầu." : ""}</p><div id="nu_m"></div>
      <div class="actions"><button class="btn" data-close>${t("cancel")}</button><button class="btn primary" id="nu_go">${t("create")}</button></div>`);
    $("#nu_go", m.el).onclick = async () => {
      const u = $("#nu_u", m.el).value.trim().toLowerCase(), p = $("#nu_p", m.el).value;
      const err = s => $("#nu_m", m.el).innerHTML = `<div class="msg err">${esc(s)}</div>`;
      if (!/^[a-z0-9._-]{3,40}$/.test(u)) return err(t("username") + " (a-z, 0-9, . _ -)");
      if (u === OWNER_USER || await DB.get("users", u)) return err(t("userExists"));
      if (!Sec.strong(p)) return err(t("pwWeak"));
      const user = { id: u, username: u, displayName: $("#nu_n", m.el).value.trim() || u, unit: $("#nu_unit", m.el).value.trim(), role: safeRole($("#nu_r", m.el).value, u), status: "active", pw: await Sec.hash(p), mustChange: true, failCount: 0, lockUntil: 0, createdAt: Date.now(), createdBy: APP.user.username };
      await DB.put("users", user);
      await audit("user_create", u); m.close(); setUsers(b);
      await showAccountCode(user, p, +$("#nu_days", m.el).value);
      setUsers(b);
    };
  };
}
function genTempPw() { const a = "ABCDEFGHJKMNPQRSTUVWXYZ", b = "abcdefghjkmnpqrstuvwxyz", d = "23456789", s = "!@#$%&*"; const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n; let p = a[r(a.length)] + b[r(b.length)] + b[r(b.length)] + d[r(d.length)] + s[r(s.length)]; for (let i = 0; i < 5; i++) { const all = a + b + d; p += all[r(all.length)]; } return p; }
function tempPwDialog(id, done) {
  const p = genTempPw();
  const m = modal(`<h3>${t("resetUserPw")}: ${esc(id)}</h3><label class="f">${t("tempPw")}</label><input class="inp" id="tp" value="${p}"><div class="actions"><button class="btn" data-close>${t("cancel")}</button><button class="btn primary" id="tpGo">OK</button></div>`);
  $("#tpGo", m.el).onclick = async () => { const v = $("#tp", m.el).value; if (!Sec.strong(v)) return toast(t("pwWeak"), "err"); const u = await DB.get("users", id); u.pw = await Sec.hash(v); u.mustChange = true; u.lockUntil = 0; u.failCount = 0; await DB.put("users", u); await audit("user_reset_pw", id); m.close(); toast(t("saved"), "ok"); done && done(); };
}
function setUI(b) {
  const u = APP.ui;
  b.innerHTML = `<div class="card" style="max-width:640px">
    <label class="f">${t("theme")}</label><div class="row"><button class="btn ${u.theme === "dark" ? "primary" : ""}" data-th="dark">🌙 ${t("dark")}</button><button class="btn ${u.theme === "light" ? "primary" : ""}" data-th="light">☀️ ${t("light")}</button></div>
    <label class="f">${t("fontSize")}: <b id="ui_fsv">${u.fontSize}px</b></label><input type="range" min="13" max="20" value="${u.fontSize}" id="ui_fs" style="width:100%">
    <label class="row mt"><input type="checkbox" id="ui_eco" ${u.eco ? "checked" : ""}> ${t("ecoMode")}</label>
    <label class="row mt"><input type="checkbox" id="ui_snd" ${u.sound ? "checked" : ""}> ${t("sound")}</label>
    <label class="row mt"><input type="checkbox" id="ui_intro" ${u.introEvery ? "checked" : ""}> ${t("introEvery")}</label>
    <label class="row mt"><input type="checkbox" id="ui_req" ${u.requireLogin ? "checked" : ""}> 🔐 ${LANG === "vi" ? "Bắt buộc đăng nhập tài khoản để sử dụng (dùng tài khoản + Key do Quản trị cấp). Tắt = ai cũng dùng được ngay, chỉ Quản trị đăng nhập để đổi cài đặt." : "Require user sign-in (accounts + keys). Off = anyone can use the app; only the admin signs in for settings."}</label>
    <label class="f">${t("idleMin")}</label><input class="inp" type="number" min="5" max="480" id="ui_idle" value="${u.idleMin}" style="max-width:140px">
    <label class="f">Ngôn ngữ / Language</label>${langSwitch().replace(/lang-sw/, "lang-sw auth-lang-inline")}
    <div class="row mt"><button class="btn" onclick="sessionStorage.removeItem('introSeen');showIntro()">▶ Video intro</button></div></div>`;
  const save = () => { DB.kset("ui", APP.ui); applyUi(); };
  $$("[data-th]", b).forEach(x => x.onclick = () => { u.theme = x.dataset.th; save(); setUI(b); });
  $("#ui_fs", b).oninput = e => { u.fontSize = +e.target.value; $("#ui_fsv", b).textContent = u.fontSize + "px"; save(); };
  $("#ui_eco", b).onchange = e => { u.eco = e.target.checked; Office.setEco(u.eco); save(); };
  $("#ui_snd", b).onchange = e => { u.sound = e.target.checked; Office.setSound(u.sound); save(); };
  $("#ui_intro", b).onchange = e => { u.introEvery = e.target.checked; save(); };
  $("#ui_req", b).onchange = async e => { u.requireLogin = e.target.checked; save(); await audit("require_login", String(u.requireLogin)); toast(LANG === "vi" ? (u.requireLogin ? "Đã bật bắt buộc đăng nhập." : "Đã tắt: người dùng dùng ngay không cần đăng nhập.") : "Saved.", "ok"); };
  $("#ui_idle", b).onchange = e => { u.idleMin = Math.max(5, +e.target.value || 30); save(); };
  $$(".lang-sw button", b).forEach(x => x.style.color = "var(--text)");
}
function setAccount(b) {
  const u = APP.user;
  const li = License.info;
  const licHtml = li && li.ok ? (li.owner ? `<div class="msg ok">👑 ${LANG === "vi" ? "Chủ sở hữu (đã nạp khóa ký)" : "Owner"}</div>` : `<div class="msg info">🔑 Key <code>${esc(li.p.k)}</code> · ${esc(li.p.n)}<br>${LANG === "vi" ? "Hạn dùng đến" : "Valid until"} <b>${new Date(li.p.exp).toLocaleDateString(LANG === "vi" ? "vi-VN" : "en-GB")}</b> (${License.daysLeft()} ${LANG === "vi" ? "ngày" : "days"})</div>`) : "";
  b.innerHTML = `<div class="card" style="max-width:520px">${licHtml}<h3>👤 ${esc(u.displayName)}</h3><p class="small muted">${esc(u.username)} · ${t("r_" + u.role)} · ${esc(u.unit || "")}</p>
    <label class="f">${t("displayName")}</label><input class="inp" id="ac_n" value="${esc(u.displayName)}">
    <label class="f">${t("unit")}</label><input class="inp" id="ac_u" value="${esc(u.unit || "")}">
    <button class="btn mt" id="ac_save">💾 ${t("save")}</button>
    <h3 class="mt">🔑 ${t("changePw")}</h3>
    <label class="f">${t("oldPw")}</label>${pwField("ac_old")}<label class="f">${t("newPw")}</label>${pwField("ac_new")}<label class="f">${t("confirmPw")}</label>${pwField("ac_new2")}
    <p class="small muted">${t("pwRule")}</p><button class="btn primary" id="ac_pw">${t("changePw")}</button><div id="ac_m"></div>
    ${u.role === "admin" ? `<h3 class="mt">🧯 ${t("recoveryCode")}</h3><button class="btn" id="ac_rc">${LANG === "vi" ? "Tạo mã khôi phục mới" : "New recovery code"}</button>` : ""}</div>`;
  $("#ac_save").onclick = async () => { const x = await DB.get("users", u.username); x.displayName = $("#ac_n").value.trim() || x.displayName; x.unit = $("#ac_u").value.trim(); await DB.put("users", x); APP.user = x; toast(t("saved"), "ok"); renderShell(); };
  $("#ac_pw").onclick = async () => {
    const msg = (s, k = "err") => $("#ac_m").innerHTML = `<div class="msg ${k}">${esc(s)}</div>`;
    const x = await DB.get("users", u.username);
    if (!(await Sec.verify($("#ac_old").value, x.pw))) return msg(t("wrongPw"));
    if (!Sec.strong($("#ac_new").value)) return msg(t("pwWeak"));
    if ($("#ac_new").value !== $("#ac_new2").value) return msg(t("pwMismatch"));
    x.pw = await Sec.hash($("#ac_new").value); await DB.put("users", x); APP.user = x; await audit("change_pw", "");
    msg(t("pwChanged"), "ok"); $$("#ac_old,#ac_new,#ac_new2").forEach(i => i.value = "");
  };
  const rc = $("#ac_rc"); if (rc) rc.onclick = async () => { const c = Sec.recoveryCode(); await DB.kset("recovery", { user: u.username, ...(await Sec.hash(c.replace(/-/g, ""))) }); await audit("recovery_new", ""); modal(`<h3>${t("recoveryTitle")}</h3><p>${t("recoveryDesc")}</p><div class="code-box">${c}</div><div class="actions"><button class="btn primary" data-close>${t("savedIt")}</button></div>`); };
}
async function setLog(b) {
  const logs = (await DB.all("audit")).sort((a, b) => b.ts - a.ts).slice(0, 500);
  b.innerHTML = `<div class="card"><div class="row"><span class="muted small">${logs.length}</span><span class="grow"></span><button class="btn sm" id="lgExp">⬇ CSV</button></div><table class="tbl">${`<tr><th>${t("time")}</th><th>${t("username")}</th><th>Action</th><th>Detail</th></tr>`}${logs.map(l => `<tr><td class="small">${fmtTime(l.ts)}</td><td>${esc(l.user)}</td><td><code>${esc(l.action)}</code></td><td class="small">${esc(l.detail)}</td></tr>`).join("")}</table></div>`;
  $("#lgExp").onclick = () => { downloadBlob(new Blob(["\ufeffTime,User,Action,Detail\n" + logs.map(l => [new Date(l.ts).toISOString(), l.user, l.action, l.detail].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\n")], { type: "text/csv" }), "nhat-ky.csv"); audit("export_log", ""); };
}
async function snapshot() {
  const data = {};
  for (const s of ["users", "projects", "docs", "tasks", "audit"]) data[s] = await DB.all(s);
  data.kv = { agents: await DB.kget("agents"), aiCfg: await DB.kget("aiCfg"), ui: await DB.kget("ui"), recovery: await DB.kget("recovery"), usage: await DB.kget("usage") };
  return { format: "ttdh-backup", version: 1, ts: Date.now(), data };
}
async function autoBackup() {
  const today = new Date().toISOString().slice(0, 10);
  if (await DB.get("backups", today)) return;
  const snap = await snapshot();
  await DB.put("backups", { id: today, ts: Date.now(), blob: await gzipJson(snap) });
  const all = (await DB.all("backups")).sort((a, b) => b.ts - a.ts);
  for (const x of all.slice(7)) await DB.del("backups", x.id);
}
async function restoreSnap(snap) {
  if (snap.format !== "ttdh-backup") throw new Error("format");
  for (const s of ["users", "projects", "docs", "tasks", "audit"]) { await DB.clear(s); for (const o of snap.data[s] || []) await DB.put(s, o); }
  for (const [k, v] of Object.entries(snap.data.kv || {})) if (v !== undefined && v !== null) await DB.kset(k, v);
  await enforceRoles();
  await audit("restore", new Date(snap.ts).toISOString());
  toast(t("restored"), "ok"); setTimeout(() => location.reload(), 1500);
}
async function setBackup(b) {
  const list = (await DB.all("backups")).sort((a, b) => b.ts - a.ts);
  b.innerHTML = `<div class="card" style="max-width:760px"><div class="row"><button class="btn primary" id="bkNow">💾 ${t("backupNow")} + ${t("downloadBackup")}</button><label class="btn">📥 ${t("restoreFile")}<input type="file" hidden id="bkFile" accept=".ttdh-backup,.gz"></label></div>
    <h3 class="mt">${t("backupList")}</h3><table class="tbl">${list.map(x => `<tr><td>📦 ${x.id}</td><td class="small muted">${fmtTime(x.ts)} · ${(x.blob.size / 1024).toFixed(0)} KB</td><td class="row"><button class="btn sm" data-bd="${x.id}">⬇</button><button class="btn sm gold" data-br="${x.id}">${t("restore")}</button></td></tr>`).join("") || `<tr><td class="muted">—</td></tr>`}</table>
    <p class="small muted">${LANG === "vi" ? "Khóa API Claude không nằm trong bản sao lưu (chỉ giải mã được trên máy này). Sau khi khôi phục sang máy khác, hãy nhập lại khóa." : "The Claude key is not included in backups."}</p></div>`;
  $("#bkNow").onclick = async () => { const s = await snapshot(); const blob = await gzipJson(s); await DB.put("backups", { id: new Date().toISOString().slice(0, 10), ts: Date.now(), blob }); downloadBlob(blob, "sao-luu-" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".ttdh-backup"); await audit("backup", ""); setBackup(b); };
  $$("[data-bd]", b).forEach(x => x.onclick = async () => { const r = await DB.get("backups", x.dataset.bd); downloadBlob(r.blob, "sao-luu-" + r.id + ".ttdh-backup"); });
  $$("[data-br]", b).forEach(x => x.onclick = async () => { if (!(await confirmDlg(t("confirmDel")))) return; const r = await DB.get("backups", x.dataset.br); await restoreSnap(await gunzipJson(r.blob)); });
  $("#bkFile").onchange = async e => { const f = e.target.files[0]; if (!f || !(await confirmDlg(t("confirmDel")))) return; try { await restoreSnap(await gunzipJson(f)); } catch (er) { toast(t("readFail") + ": " + er.message, "err"); } };
}
function setAbout(b) {
  b.innerHTML = `<div class="card center" style="max-width:720px;margin:auto"><img src="assets/logo-512.png" style="width:220px" alt="logo"><h2 style="color:var(--gold)">${t("appName")}</h2><p><b>${t("author")}</b></p>
    <p class="muted">AI Agent Office · ${LANG === "vi" ? "Phiên bản di động – không cần cài đặt" : "Portable edition – no installation"} · v1.0</p>
    <div class="msg info" style="text-align:left">⚕ ${t("disclaimer")}<br>📜 ${LANG === "vi" ? "Ứng dụng là công cụ hỗ trợ, không thay thế trách nhiệm ký ban hành của người có thẩm quyền. Hình ảnh nhân vật, nội thất và âm thanh trong ứng dụng được vẽ/tạo bằng mã nguồn, không dùng tài nguyên có bản quyền của bên thứ ba." : "A support tool; it does not replace the responsibility of authorized signatories. All characters, furniture and sounds are drawn/generated in code."}</div>
    <div class="row mt" style="justify-content:center"><button class="btn gold" onclick="sessionStorage.removeItem('introSeen');showIntro()">▶ Video intro</button></div></div>`;
}

if ("Notification" in window && Notification.permission === "default") setTimeout(() => Notification.requestPermission().catch(() => { }), 8000);
boot().catch(e => { console.error(e); document.body.innerHTML = `<div style="padding:30px;color:#fff">Lỗi khởi động: ${esc(e.message)}</div>`; });
