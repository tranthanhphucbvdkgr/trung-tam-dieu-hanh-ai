/* VĂN PHÒNG ISOMETRIC — vẽ bằng Canvas 2D, không cần thư viện ngoài.
   Phong cách: mặt bằng mở rộng rãi, sàn bê tông sáng, phòng kính khung đen, bàn gỗ chân đen, cây xanh, cửa sổ lớn.
   Văn phòng chỉ "nghe" sự kiện từ bộ điều phối và diễn hoạt ảnh tương ứng. */
const Office = (() => {
  const W = 40, H = 30, TW = 64, TH = 32, ZU = 30;
  let canvas = null, ctx = null, dpr = 1, rot = 0, zoom = 1, panX = 0, panY = 0, eco = false;
  let running = false, lastT = 0, time = 0, frames = 0, fpsT = 0, fps = 0, busy = false, hoverChar = null;
  let agentsInfo = {}; // dept -> {name, title}
  let onPick = null, soundOn = false, audioCtx = null;

  // ---------------- KHU VỰC ----------------
  const Z = (id, vi, en, x, y, w, d, type, rug, extra = {}) => ({ id, vi, en, x, y, w, d, type, rug, light: 0, target: 0, glow: "#ffd76a", ...extra });
  const zones = [
    Z("meeting", "Phòng họp", "Meeting room", 0, 0, 9, 8, "glass", "#d9dde3", { door: ["s", 4, 6] }),
    Z("director", "Phòng Giám đốc", "Director's office", 10, 0, 11, 8, "glass", "#e6dccb", { door: ["s", 15, 17] }),
    Z("supervisor", "Ban điều hành", "Executive board", 22, 0, 7, 8, "glass", "#dfe3d8", { door: ["s", 25, 27] }),
    Z("qa", "Phòng Kiểm soát", "Quality control", 30, 0, 10, 8, "glass", "#e2dcef", { door: ["s", 34, 36], glow: "#b59bff" }),
    Z("archive", "Kho dữ liệu", "Archive", 0, 10, 8, 8, "glass", "#e3ddd2", { door: ["e", 13, 15] }),
    Z("pantry", "Pantry – Nước uống", "Pantry", 0, 20, 8, 10, "open", "#e9e4da"),
    Z("admin", "Phòng Hành chính", "Administration", 10, 10, 8, 7, "open", "#dfe7f1"),
    Z("medical", "Phòng Chuyên môn Y tế", "Medical affairs", 20, 10, 8, 7, "open", "#dcefe9"),
    Z("analyst", "Phòng Phân tích", "Analytics", 30, 10, 9, 7, "open", "#e5e1f3"),
    Z("training", "Phòng Đào tạo", "Training", 10, 19, 8, 7, "open", "#f1e6dc"),
    Z("media", "Phòng Truyền thông", "Communications", 20, 19, 8, 7, "open", "#f3dfe6"),
    Z("lounge", "Góc Karaoke – Giải trí", "Karaoke lounge", 30, 19, 10, 11, "open", "#e9e1f0"),
    Z("entrance", "Lối vào – Bảo vệ", "Entrance – Security", 10, 27, 12, 3, "open", "#e1e1e1"),
    Z("wc", "Nhà vệ sinh", "Restroom", 23, 27, 7, 3, "glass", "#dcecf3", { door: ["n", 26, 28], glow: "#9fe3ff" }),
  ];
  const zoneById = Object.fromEntries(zones.map(z => [z.id, z]));
  const ZICON = { wc: "🚽", meeting: "🤝", director: "👑", supervisor: "📋", qa: "🔍", archive: "🗄️", pantry: "☕", admin: "📝", medical: "🩺", analyst: "📊", training: "🎓", media: "📣", lounge: "🎤", entrance: "🛡️" };
  // tông pastel tươi vui cho sàn từng phòng
  Object.assign(zoneById.admin, { rug: "#d3e5fb" }); Object.assign(zoneById.medical, { rug: "#c9eee0" }); Object.assign(zoneById.analyst, { rug: "#dfd8f8" });
  Object.assign(zoneById.training, { rug: "#fde0c8" }); Object.assign(zoneById.media, { rug: "#fdd5e4" }); Object.assign(zoneById.lounge, { rug: "#e8d8fa" }); Object.assign(zoneById.pantry, { rug: "#f6e6cc" });
  const zoneCenter = z => [z.x + z.w / 2, z.y + z.d / 2];

  // ---------------- NỘI THẤT ----------------
  const furn = [];
  const F = (kind, x, y, w, d, o = {}) => { const f = { kind, x, y, w, d, ...o }; furn.push(f); return f; };
  const desks = {}; // seatKey -> desk
  function deskSet(x, y, faceN = true, key) { // bàn 2x1, ghế phía nam
    const dk = F("desk", x, y, 2, 1, { screen: 0 });
    F("chair", x + 0.5, y + 1.15, 0.7, 0.7);
    if (key) desks[key] = dk;
    return dk;
  }
  // Phòng họp
  F("table", 2, 3, 5, 2);
  for (let i = 0; i < 4; i++) { F("chair", 2.3 + i * 1.2, 2.1, 0.6, 0.6); F("chair", 2.3 + i * 1.2, 5.3, 0.6, 0.6); }
  F("tv", 3, 0.08, 3, 0.15, { z: 1.1, h: 1.3 });
  F("plant", 7.6, 0.5, 0.8, 0.8); F("board", 0.08, 2, 0.12, 3, { z: 0.9, h: 1.2 });
  // Phòng Giám đốc
  F("bigdesk", 14, 3, 3, 1, { screen: 0 }); desks.director = furn[furn.length - 1];
  F("chair", 15.15, 4.2, 0.8, 0.8);
  F("shelf", 10.3, 0.15, 3, 0.6); F("shelf", 17.5, 0.15, 3, 0.6);
  F("sofa", 11, 5.6, 2.4, 1); F("ctable", 11.3, 4.4, 1.6, 0.8);
  F("plant", 20.1, 7.1, 0.8, 0.8); F("plant", 13.6, 0.4, 0.7, 0.7);
  F("rug", 13, 2.2, 5, 3.5);
  // Ban điều hành
  F("desk", 24, 3, 2, 1, { screen: 0 }); desks.supervisor = furn[furn.length - 1]; F("chair", 24.5, 4.15, 0.7, 0.7);
  F("shelf", 26.6, 0.15, 2.2, 0.6); F("plant", 22.4, 0.4, 0.7, 0.7); F("cabinet", 22.3, 5.5, 0.8, 1.6);
  // Phòng Kiểm soát
  F("desk", 32, 3, 2, 1, { screen: 0 }); desks.qa = furn[furn.length - 1]; F("chair", 32.5, 4.15, 0.7, 0.7);
  F("desk", 36, 3, 2, 1, { screen: 0 }); F("chair", 36.5, 4.15, 0.7, 0.7);
  F("cabinet", 38.8, 5, 0.9, 2.2); F("shelf", 30.3, 0.15, 2.5, 0.6); F("plant", 39, 0.4, 0.8, 0.8);
  // Kho dữ liệu
  F("shelf", 0.15, 10.5, 0.6, 3); F("shelf", 0.15, 14, 0.6, 3);
  F("shelf", 2, 11, 3.5, 0.6); F("shelf", 2, 12.8, 3.5, 0.6);
  F("desk", 4, 15, 2, 1, { screen: 0 }); desks.archive = furn[furn.length - 1]; F("chair", 4.5, 16.15, 0.7, 0.7);
  F("plant", 7, 16.9, 0.7, 0.7);
  // Pantry
  F("counter", 0.15, 21, 1, 5); F("fridge", 0.15, 26.4, 1, 1.2); F("water", 3, 20.4, 0.7, 0.7);
  F("rtable", 3.5, 24, 1.4, 1.4); F("chair", 3.6, 23.1, 0.6, 0.6); F("chair", 3.6, 25.5, 0.6, 0.6);
  F("rtable", 5.5, 27, 1.4, 1.4); F("chair", 5.6, 26.1, 0.6, 0.6);
  F("plant", 7.2, 20.3, 0.7, 0.7); F("plant", 0.3, 28.7, 0.8, 0.8);
  // Các phòng làm việc mở (2 hàng bàn)
  const pods = { admin: [10, 10], medical: [20, 10], analyst: [30, 10], training: [10, 19], media: [20, 19] };
  for (const [id, [px, py]] of Object.entries(pods)) {
    deskSet(px + 1, py + 1, true, id + "0");
    deskSet(px + 4, py + 1, true, id + "1");
    deskSet(px + 1, py + 4, true, id + "2");
    deskSet(px + 4, py + 4, true, id + "3");
    F("plant", px + 6.9, py + 0.3, 0.7, 0.7);
    F("bin", px + 3.2, py + 2.3, 0.35, 0.35);
  }
  F("shelf", 37.9, 10.4, 0.7, 3); F("printer", 37.6, 14.6, 1, 0.8);
  F("board", 17.3, 20, 0.15, 2.2, { z: 0.3, h: 1.4 });
  F("printer", 16.6, 11.3, 0.9, 0.8); F("cabinet", 27.2, 11, 0.7, 1.6); F("shelf", 27.3, 20.5, 0.6, 2.5);
  F("plant", 18.6, 17.6, 0.8, 0.8); F("plant", 28.6, 17.6, 0.8, 0.8); F("plant", 8.7, 18.6, 0.8, 0.8);
  // Góc karaoke
  F("stage", 35.5, 20.5, 4, 3.5); F("tv", 39.75, 21, 0.15, 2.5, { z: 1.0, h: 1.4 });
  F("speaker", 35.6, 20.4, 0.5, 0.5); F("speaker", 39.2, 24.4, 0.5, 0.5);
  F("sofa", 31, 26.5, 3.2, 1); F("sofa", 30.3, 21.5, 1, 3); F("ctable", 32, 23, 1.8, 1.2);
  F("plant", 30.3, 28.6, 0.9, 0.9); F("plant", 39, 28.8, 0.9, 0.9); F("plant", 34.6, 26.6, 0.7, 0.7);
  // Lối vào
  F("desk", 12, 28, 2, 1, { screen: 0 }); desks.security = furn[furn.length - 1]; F("chair", 12.5, 27.2, 0.7, 0.7);
  F("plant", 10.3, 28.8, 0.8, 0.8); F("plant", 21, 28.8, 0.8, 0.8);
  F("plant", 9.1, 8.6, 0.7, 0.7); F("plant", 29.1, 8.6, 0.7, 0.7);
  // Nhà vệ sinh: 2 buồng, bồn rửa tay
  F("toilet", 23.45, 28.9, 0.7, 0.9); F("stall", 24.55, 27.7, 0.08, 2.25); F("toilet", 24.95, 28.9, 0.7, 0.9); F("stall", 26.05, 27.7, 0.08, 2.25);
  F("sink", 28.4, 28.9, 1.4, 0.75); F("plant", 29.2, 27.2, 0.6, 0.6);
  const WC_SEATS = [[23.8, 29.0], [25.3, 29.0]], WC_WAIT = [27.2, 28.2];

  // ---------------- LƯỚI ĐI LẠI (A*) ----------------
  const blocked = new Uint8Array(W * H);
  const edges = new Set();
  const ek = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  const idx = (x, y) => y * W + x;
  for (const f of furn) {
    if (["chair", "rug", "board", "tv", "speaker", "toilet", "stall"].includes(f.kind)) continue;
    for (let x = Math.floor(f.x); x < Math.ceil(f.x + f.w); x++) for (let y = Math.floor(f.y); y < Math.ceil(f.y + f.d); y++) if (x >= 0 && y >= 0 && x < W && y < H) blocked[idx(x, y)] = 1;
  }
  const glassPanels = [];
  for (const z of zones.filter(z => z.type === "glass")) {
    const sides = [["n", z.x, z.y, z.x + z.w, z.y], ["s", z.x, z.y + z.d, z.x + z.w, z.y + z.d], ["w", z.x, z.y, z.x, z.y + z.d], ["e", z.x + z.w, z.y, z.x + z.w, z.y + z.d]];
    for (const [side, x1, y1, x2, y2] of sides) {
      const outer = (side === "n" && y1 === 0) || (side === "w" && x1 === 0) || (side === "e" && x1 === W) || (side === "s" && y1 === H);
      const horiz = y1 === y2;
      const len = horiz ? x2 - x1 : y2 - y1;
      for (let i = 0; i < len; i++) {
        const p = (horiz ? x1 : y1) + i;
        const isDoor = z.door && z.door[0] === side && p >= z.door[1] && p < z.door[2];
        if (!outer) {
          if (horiz) { if (y1 > 0 && y1 < H && !isDoor) edges.add(ek(idx(p, y1 - 1), idx(p, y1))); }
          else if (x1 > 0 && x1 < W && !isDoor) edges.add(ek(idx(x1 - 1, p), idx(x1, p)));
          glassPanels.push({ horiz, x: horiz ? p : x1, y: horiz ? y1 : p, door: isDoor, zone: z.id });
        }
      }
    }
  }
  function astar(sx, sy, tx, ty) {
    sx = Math.max(0, Math.min(W - 1, sx | 0)); sy = Math.max(0, Math.min(H - 1, sy | 0));
    tx = Math.max(0, Math.min(W - 1, tx | 0)); ty = Math.max(0, Math.min(H - 1, ty | 0));
    const start = idx(sx, sy), goal = idx(tx, ty);
    const g = new Float32Array(W * H).fill(Infinity), came = new Int32Array(W * H).fill(-1), closed = new Uint8Array(W * H);
    const open = [start]; g[start] = 0;
    const h = i => Math.abs((i % W) - tx) + Math.abs(((i / W) | 0) - ty);
    let it = 0;
    while (open.length && it++ < 5000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (g[open[i]] + h(open[i]) < g[open[bi]] + h(open[bi])) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === goal) break;
      closed[cur] = 1;
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = idx(nx, ny);
        if (closed[n] || (blocked[n] && n !== goal) || edges.has(ek(cur, n))) continue;
        const ng = g[cur] + 1;
        if (ng < g[n]) { g[n] = ng; came[n] = cur; if (!open.includes(n)) open.push(n); }
      }
    }
    if (came[goal] === -1 && goal !== start) return [[tx + 0.5, ty + 0.5]];
    const path = []; let c = goal;
    while (c !== -1 && c !== start) { path.unshift([(c % W) + 0.5, ((c / W) | 0) + 0.5]); c = came[c]; }
    // rút gọn các điểm thẳng hàng
    const out = [];
    for (let i = 0; i < path.length; i++) {
      const a = out[out.length - 1], b = path[i], c2 = path[i + 1];
      if (a && c2 && ((a[0] === b[0] && b[0] === c2[0]) || (a[1] === b[1] && b[1] === c2[1]))) continue;
      out.push(b);
    }
    return out;
  }

  // ---------------- NHÂN VẬT ----------------
  const L = (o) => Object.assign({ skin: "#f6d3b3", hair: "short", hairC: "#2a2320", top: "shirt", topC: "#3b6fd1", pants: "#2a3350", male: true, glasses: false, old: false }, o);
  const chars = [];
  const C = (id, dept, vi, en, look, seatKey, seat, face, extra = {}) => {
    const c = { id, dept, vi, en, look: L(look), seatKey, seat, face, x: seat[0], y: seat[1], path: [], plan: [], anim: "sit", animT: 0, bubble: null, activity: "", history: [], dir: 1, back: false, idleNext: 2 + Math.random() * 8, ...extra };
    chars.push(c); return c;
  };
  C("dir", "director", "Mr. Tèo – Giám đốc", "Mr. Teo – Director", { hair: "short", hairC: "#22201e", top: "suit", topC: "#1d2c57", tie: "#c62f2f", pants: "#1b2238", glasses: true, crown: true }, "director", [15.5, 4.6], [0, -1], { boss: true });
  C("sup", "supervisor", "Mrs. Bống – Phó Giám đốc", "Mrs. Bong – Deputy", { male: false, hair: "long", hairC: "#3a2418", top: "blazer", topC: "#8e2c48", pants: "#2c2230" }, "supervisor", [24.9, 4.6], [0, -1]);
  C("adm1", "admin", "Mrs. Thủm – Trưởng phòng HC", "Mrs. Thum – Admin head", { male: false, hair: "bun", hairC: "#2b1d16", top: "blazer", topC: "#2f6d8f", pants: "#263044" }, "admin0", [11.9, 12.5], [0, -1], { head: true });
  C("adm2", "admin", "Ms. Mít – Nhân viên HC", "Ms. Mit – Admin staff", { male: false, hair: "long", hairC: "#5a3a24", top: "shirt", topC: "#f2a65a", pants: "#3b4a6b" }, "admin1", [14.9, 12.5], [0, -1]);
  C("med1", "medical", "Dr. Tũn – Bác sĩ", "Dr. Tun – Doctor", { hair: "old", hairC: "#cfcfcf", top: "blouse", topC: "#ffffff", pants: "#4a5a7a", old: true, glasses: true, steth: true, mirror: true }, "medical0", [21.9, 12.5], [0, -1], { head: true });
  C("med2", "medical", "Ms. Cốm – Điều dưỡng", "Ms. Com – Nurse", { male: false, hair: "nurse", hairC: "#2a1c14", top: "scrubs", topC: "#9fd4f5", pants: "#9fd4f5" }, "medical1", [24.9, 12.5], [0, -1]);
  C("ana", "analyst", "Mr. Sún – Phân tích", "Mr. Sun – Analyst", { hair: "short", hairC: "#1f1a17", top: "shirt", topC: "#4a8f5c", pants: "#2e3445", glasses: true }, "analyst0", [31.9, 12.5], [0, -1], { head: true, young: true });
  C("tra", "training", "Cô Nhím – Giảng viên", "Ms. Nhim – Trainer", { male: false, hair: "bun", hairC: "#40291c", top: "aodai", topC: "#7b4bc4", pants: "#efe7ff" }, "training0", [11.9, 21.5], [0, -1], { head: true });
  C("me1", "media", "Mr. Lầy – Truyền thông", "Mr. Lay – Media", { hair: "spiky", hairC: "#2b2b2b", top: "hoodie", topC: "#ff7a45", pants: "#2d3a55" }, "media0", [21.9, 21.5], [0, -1], { head: true, young: true });
  C("me2", "media", "Ms. Sóc – Truyền thông", "Ms. Soc – Media", { male: false, hair: "pony", hairC: "#3b2414", top: "shirt", topC: "#e94f86", pants: "#33425f", bow: "#ff6fa8" }, "media1", [24.9, 21.5], [0, -1], { young: true });
  C("qa", "qa", "Mr. Soi – Kiểm soát", "Mr. Soi – QA", { hair: "short", hairC: "#1a1a1a", top: "suit", topC: "#3c4048", tie: "#24324f", pants: "#262a31", stern: true }, "qa", [32.9, 4.6], [0, -1], { head: true });
  C("arc", "archive", "Cụ Ốc – Lưu trữ", "Grandpa Oc – Archivist", { hair: "old", hairC: "#bdbdbd", top: "vest", topC: "#7a5a3c", pants: "#3e3a35", old: true, glasses: true }, "archive", [4.9, 16.6], [0, -1], { head: true });
  C("sec", "security", "Chú Tư Gác – Bảo vệ", "Uncle Tu – Security", { hair: "cap", hairC: "#1b2b52", top: "uniform", topC: "#3e5a8a", pants: "#24304a" }, "security", [12.9, 27.4], [0, 1], { extra: true });
  C("cln", "cleaner", "Dì Ba Lau – Hộ lý", "Auntie Ba – Orderly", { male: false, hair: "nurse", hairC: "#2a1d15", top: "scrubs", topC: "#8fd3a8", pants: "#8fd3a8", old: true, bandana: "#57b37a" }, null, [8.5, 19.5], [0, 1], { extra: true });
  C("cat", "pet", "Mướp Ú – mèo linh vật", "Chubby Muop – office cat", { kind: "cat" }, null, [32.6, 26.2], [0, 1], { extra: true, pet: true });
  C("bot", "pet", "Robot Lau-Lau", "Robot Lau-Lau", { kind: "robot" }, null, [19.5, 18.2], [0, 1], { extra: true, pet: true });
  const charById = Object.fromEntries(chars.map(c => [c.id, c]));
  const deptChars = d => chars.filter(c => c.dept === d);
  const deptHead = d => deptChars(d).find(c => c.head) || deptChars(d)[0];

  // ---------------- PHÉP CHIẾU & XOAY ----------------
  const VW = () => (rot % 2 ? H : W), VH = () => (rot % 2 ? W : H);
  function rv(x, y) { switch (rot) { case 1: return [H - y, x]; case 2: return [W - x, H - y]; case 3: return [y, W - x]; default: return [x, y]; } }
  function unrv(x, y) { switch (rot) { case 1: return [y, H - x]; case 2: return [W - x, H - y]; case 3: return [W - y, x]; default: return [x, y]; } }
  function rRect(x, y, w, d) { const a = rv(x, y), b = rv(x + w, y + d); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]; }
  const rVec = (dx, dy) => { const a = rv(0, 0), b = rv(dx, dy); return [b[0] - a[0], b[1] - a[1]]; };
  const P = (x, y, z = 0) => [(x - y) * TW / 2, (x + y) * TH / 2 - z * ZU];

  // ---------------- MÀU ----------------
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  function poly(pts, fill, stroke, lw = 1) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  // hộp isometric trong tọa độ hiển thị
  function box(x, y, w, d, z, h, color, opt) {
    opt = opt || {};
    const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const lf = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const rf = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
    const st = opt.stroke === undefined ? "rgba(0,0,0,.18)" : opt.stroke;
    poly(lf, opt.left || shade(color, -0.18), st, 0.6);
    poly(rf, opt.right || shade(color, -0.32), st, 0.6);
    poly(top, opt.top || color, st, 0.6);
  }
  function wbox(f, z, h, color, opt, dx = 0, dy = 0, dw = null, dd = null) { // hộp theo tọa độ thế giới
    const [x, y, w, d] = rRect(f.x + dx, f.y + dy, dw ?? f.w, dd ?? f.d);
    box(x, y, w, d, z, h, color, opt);
  }

  // ---------------- VẼ NỘI THẤT ----------------
  function drawFurn(f) {
    const k = f.kind;
    if (k === "desk" || k === "bigdesk") {
      const legs = [[0.05, 0.05], [f.w - 0.13, 0.05], [0.05, f.d - 0.13], [f.w - 0.13, f.d - 0.13]];
      for (const [lx, ly] of legs) wbox(f, 0, 0.72, "#1e1f24", null, lx, ly, 0.08, 0.08);
      if (k === "bigdesk") wbox(f, 0, 0.7, "#5a3b22", null, 0.2, 0.15, f.w - 0.4, 0.3);
      wbox(f, 0.72, 0.07, "#c8894f", { top: "#d39a5f" });
      // màn hình
      const on = f.screen > 0;
      const flick = on ? 0.55 + 0.45 * Math.abs(Math.sin(time * 9 + f.x)) : 0;
      wbox(f, 0.79, 0.05, "#2a2c33", null, f.w / 2 - 0.12, 0.25, 0.24, 0.18);
      wbox(f, 0.84, 0.5, "#24262c", null, f.w / 2 - 0.45, 0.22, 0.9, 0.06);
      const [sx, sy, sw, sd] = rRect(f.x + f.w / 2 - 0.42, f.y + 0.28, 0.84, 0.01);
      const scr = [P(sx, sy + sd, 0.88), P(sx + sw, sy + sd, 0.88), P(sx + sw, sy + sd, 1.3), P(sx, sy + sd, 1.3)];
      poly(scr, on ? `rgba(80,200,255,${0.6 + flick * 0.4})` : "#3a4a60");
      if (on && !eco) { ctx.save(); ctx.globalAlpha = 0.25 * flick; const c = P(sx + sw / 2, sy + 0.4, 1.1); ctx.fillStyle = "#6fe0ff"; ctx.beginPath(); ctx.ellipse(c[0], c[1], 26, 14, 0, 0, 7); ctx.fill(); ctx.restore(); }
      wbox(f, 0.79, 0.02, "#e8e8ea", null, f.w / 2 - 0.3, 0.62, 0.6, 0.18); // bàn phím
      if (f.papers) { wbox(f, 0.79, 0.04, "#ffffff", null, 0.2, 0.4, 0.4, 0.3); wbox(f, 0.83, 0.03, "#f3f0d8", null, 0.25, 0.45, 0.4, 0.3); }
      wbox(f, 0.79, 0.12, "#f2f2f2", null, f.w - 0.35, 0.2, 0.15, 0.15); // cốc
    } else if (k === "chair") {
      wbox(f, 0, 0.42, "#2b2d33", null, 0.25, 0.25, 0.2, 0.2);
      wbox(f, 0.42, 0.1, "#30333a");
    } else if (k === "table") {
      wbox(f, 0, 0.7, "#2a2a2e", null, 0.2, 0.2, f.w - 0.4, f.d - 0.4);
      wbox(f, 0.7, 0.08, "#5a3b28", { top: "#6b472f" });
    } else if (k === "ctable" || k === "rtable") {
      wbox(f, 0, k === "rtable" ? 0.7 : 0.4, "#2a2a2e", null, f.w / 2 - 0.08, f.d / 2 - 0.08, 0.16, 0.16);
      wbox(f, k === "rtable" ? 0.7 : 0.4, 0.06, k === "rtable" ? "#d9a46c" : "#c8894f");
    } else if (k === "shelf") {
      wbox(f, 0, 1.9, "#26272c");
      const cols = ["#c0392b", "#2e86de", "#f1c40f", "#27ae60", "#8e44ad", "#e67e22", "#ecf0f1"];
      const horiz = f.w > f.d;
      for (let lvl = 0; lvl < 4; lvl++) {
        const n = Math.max(2, Math.floor((horiz ? f.w : f.d) / 0.32));
        for (let i = 0; i < n; i++) {
          if ((i * 7 + lvl * 3) % 5 === 0) continue;
          const len = (horiz ? f.w : f.d) / n;
          const c = cols[(i * 3 + lvl * 2) % cols.length];
          if (horiz) wbox(f, 0.08 + lvl * 0.46, 0.34, c, { stroke: null }, i * len + 0.03, f.d - 0.06, len - 0.06, 0.05);
          else wbox(f, 0.08 + lvl * 0.46, 0.34, c, { stroke: null }, f.w - 0.06, i * len + 0.03, 0.05, len - 0.06);
        }
      }
    } else if (k === "plant") {
      wbox(f, 0, 0.42, "#f0ece6", null, f.w * 0.2, f.d * 0.2, f.w * 0.6, f.d * 0.6);
      const [x, y, w, d] = rRect(f.x, f.y, f.w, f.d);
      const c = P(x + w / 2, y + d / 2, 0.9);
      const sway = Math.sin(time * 1.3 + f.x) * 1.2;
      const leaves = [[0, -16, 11], [-9, -6, 9], [9, -7, 9], [-4, 2, 8], [5, -22, 8], [-7, -20, 7], [8, 3, 7]];
      leaves.forEach(([lx, ly, r], i) => { ctx.fillStyle = ["#2f8f46", "#3aa457", "#277a3c", "#48b866"][i % 4]; ctx.beginPath(); ctx.ellipse(c[0] + lx + sway, c[1] + ly + 6, r, r * 0.8, i, 0, 7); ctx.fill(); });
    } else if (k === "sofa") {
      wbox(f, 0, 0.35, "#6d7480");
      const horiz = f.w > f.d;
      if (horiz) wbox(f, 0.35, 0.4, "#5f6672", null, 0, 0, f.w, 0.3); else wbox(f, 0.35, 0.4, "#5f6672", null, 0, 0, 0.3, f.d);
    } else if (k === "cabinet") { wbox(f, 0, 1.2, "#9aa1ab"); }
    else if (k === "printer") { wbox(f, 0, 0.6, "#3a3d44"); wbox(f, 0.6, 0.35, "#e9eaec"); }
    else if (k === "fridge") { wbox(f, 0, 2, "#eef0f2"); }
    else if (k === "counter") { wbox(f, 0, 0.9, "#7a5235", { top: "#e8e4dc" }); }
    else if (k === "water") { wbox(f, 0, 1.0, "#e8eaee"); const [x, y, w, d] = rRect(f.x, f.y, f.w, f.d); const c = P(x + w / 2, y + d / 2, 1.3); ctx.fillStyle = "rgba(90,170,255,.75)"; ctx.beginPath(); ctx.ellipse(c[0], c[1], 9, 13, 0, 0, 7); ctx.fill(); }
    else if (k === "bin") { wbox(f, 0, 0.35, "#3b3e45"); }
    else if (k === "toilet") { // bồn cầu trắng + két nước
      wbox(f, 0, 0.42, "#f7f9fb", null, 0.12, 0.05, f.w - 0.24, f.d - 0.15);
      wbox(f, 0.42, 0.05, "#e3e8ee", null, 0.1, 0.05, f.w - 0.2, f.d - 0.15);
      wbox(f, 0, 0.95, "#eef2f6", null, 0.08, f.d - 0.22, f.w - 0.16, 0.2);
    }
    else if (k === "stall") { wbox(f, 0, 1.6, "#7fb7cf"); }
    else if (k === "sink") { wbox(f, 0, 0.85, "#8a6a4c", { top: "#f2f4f6" }); wbox(f, 0.85, 0.12, "#ffffff", null, 0.35, 0.15, 0.7, 0.45); wbox(f, 1.0, 0.9, "#cfe9f5", null, 0.2, f.d - 0.08, f.w - 0.4, 0.05); }
    else if (k === "stage") { wbox(f, 0, 0.18, "#3b2f57", { top: "#4b3b70" }); }
    else if (k === "speaker") { wbox(f, 0, 1.1, "#1c1c22"); }
    else if (k === "tv" || k === "board") {
      const tv = k === "tv";
      wbox(f, f.z, f.h, tv ? "#15161b" : "#f7f7f7");
      if (tv) { // màn hình tivi phát sáng nhẹ
        const [x, y, w, d] = rRect(f.x, f.y, f.w, f.d);
        const pts = w > d ? [P(x + 0.1, y + d + 0.01, f.z + 0.1), P(x + w - 0.1, y + d + 0.01, f.z + 0.1), P(x + w - 0.1, y + d + 0.01, f.z + f.h - 0.1), P(x + 0.1, y + d + 0.01, f.z + f.h - 0.1)]
          : [P(x + w + 0.01, y + 0.1, f.z + 0.1), P(x + w + 0.01, y + d - 0.1, f.z + 0.1), P(x + w + 0.01, y + d - 0.1, f.z + f.h - 0.1), P(x + w + 0.01, y + 0.1, f.z + f.h - 0.1)];
        const hue = (time * 30) % 360;
        poly(pts, f.zone === "lounge" || f.x > 35 ? `hsl(${hue},70%,55%)` : "#2b5a9e");
      }
    }
  }

  function drawPanel(p) { // tấm kính khung đen
    const z0 = 0, hgt = 2.5;
    let a, b;
    if (p.horiz) { a = rv(p.x, p.y); b = rv(p.x + 1, p.y); } else { a = rv(p.x, p.y); b = rv(p.x, p.y + 1); }
    const pts = [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], hgt), P(a[0], a[1], hgt)];
    if (p.door) { // khung cửa
      poly([P(a[0], a[1], hgt - 0.15), P(b[0], b[1], hgt - 0.15), P(b[0], b[1], hgt), P(a[0], a[1], hgt)], "#1d1f24");
      return;
    }
    const z = zoneById[p.zone];
    poly(pts, z && z.light > 0.05 ? `rgba(255,236,170,${0.16 + z.light * 0.18})` : "rgba(205,230,245,.24)", null);
    ctx.strokeStyle = "#1d1f24"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[3][0], pts[3][1]); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(pts[3][0], pts[3][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1;
    const m1 = [(pts[0][0] * 0.7 + pts[1][0] * 0.3), (pts[0][1] * 0.7 + pts[1][1] * 0.3) - 18];
    ctx.beginPath(); ctx.moveTo(m1[0], m1[1]); ctx.lineTo(m1[0] + 8, m1[1] - 26); ctx.stroke();
  }

  // ---------------- VẼ NHÂN VẬT CHIBI ----------------
  function rrect(x, y, w, h, r, fill) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); }
  function drawChibi(g, sx, sy, look, st) {
    // Chibi dễ thương: đầu to, thân nhỏ, mắt long lanh, biểu cảm theo tâm trạng (st.mood)
    const c2 = ctx; ctx = g;
    const a = st.anim, t = st.t, mood = st.mood || "normal";
    if (look.kind === "cat" || look.kind === "robot") { drawPet(g, sx, sy, look, st); ctx = c2; return; }
    let bob = 0, lean = 0, squash = 0;
    const walking = a === "walk" || a === "walkfast" || a === "carry";
    const spd = a === "walkfast" ? 16 : 11;
    if (walking) { const s = Math.sin(t * spd); bob = Math.abs(s) * 3.5; squash = (Math.abs(s) - 0.5) * 0.08; }
    if (a === "dance") { bob = Math.abs(Math.sin(t * 8)) * 9; lean = Math.sin(t * 4) * 0.25; squash = Math.cos(t * 16) * 0.07; }
    if (a === "sing") { bob = Math.abs(Math.sin(t * 3)) * 3; lean = Math.sin(t * 1.5) * 0.12; }
    if (a === "think") lean = Math.sin(t * 2) * 0.08;
    if (a === "stand" || a === "sit") lean = Math.sin(t * 1.3) * 0.04;
    if (mood === "star") bob += Math.abs(Math.sin(t * 9)) * 5;
    if (mood === "panic") { lean += Math.sin(t * 26) * 0.12; bob += Math.abs(Math.sin(t * 20)) * 2; }
    if (mood === "strain") squash = Math.sin(t * 12) * 0.05;
    const sit = st.sit;
    g.save();
    g.translate(sx, sy);
    g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(0, 0, 13 - bob * 0.4, 5, 0, 0, 7); g.fill();
    g.translate(0, -bob);
    g.rotate(lean);
    g.scale(st.dir * (1 + squash), 1 - squash);
    const top = look.topC, skin = look.skin;
    const legSw = walking ? Math.sin(t * spd) * 4 : (a === "dance" ? Math.sin(t * 8) * 5 : 0);
    // chân ngắn mũm mĩm
    if (sit) {
      rrect(-7, -8, 6, 6, 3, look.pants); rrect(1, -8, 6, 6, 3, look.pants);
      rrect(-8, -4, 7, 4, 2, "#2a2a33"); rrect(1, -4, 7, 4, 2, "#2a2a33");
    } else {
      rrect(-6.5 + legSw * 0.35, -10, 6, 9, 3, look.pants); rrect(0.5 - legSw * 0.35, -10, 6, 9, 3, look.pants);
      rrect(-7.5 + legSw * 0.35, -3.5, 7.5, 4, 2, "#2a2a33"); rrect(0 - legSw * 0.35, -3.5, 7.5, 4, 2, "#2a2a33");
    }
    const by = sit ? -20 : -22;
    const long = look.top === "blouse" || look.top === "aodai";
    rrect(-10, by, 20, long ? 17 : 14, 7, top);
    g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.ellipse(-4, by + 4, 3, 4, 0.4, 0, 7); g.fill();
    if (look.top === "suit" || look.top === "blazer" || look.top === "blouse") {
      g.fillStyle = look.top === "blouse" ? "#dfe7f0" : "#f4f4f4";
      g.beginPath(); g.moveTo(-3.5, by); g.lineTo(3.5, by); g.lineTo(0, by + 6); g.closePath(); g.fill();
      if (look.tie) { g.fillStyle = look.tie; g.beginPath(); g.moveTo(-1.6, by + 1); g.lineTo(1.6, by + 1); g.lineTo(2.2, by + 8); g.lineTo(0, by + 10); g.lineTo(-2.2, by + 8); g.closePath(); g.fill(); }
    }
    if (look.top === "uniform") { g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(5, by + 5, 2, 0, 7); g.fill(); }
    if (look.top === "vest") { g.fillStyle = "#f1ece2"; g.fillRect(-3, by, 6, 10); }
    if (look.top === "hoodie") { g.fillStyle = shade(top, -0.2); rrect(-5, by + 7, 10, 5, 2, shade(top, -0.2)); }
    if (look.top === "aodai") { g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-2, by + 2); g.lineTo(3, by + 6); g.stroke(); }
    if (look.steth) { g.strokeStyle = "#20335a"; g.lineWidth = 1.6; g.beginPath(); g.arc(0, by + 3, 5.5, 0.2, Math.PI - 0.2); g.stroke(); g.fillStyle = "#9aa6b8"; g.beginPath(); g.arc(4, by + 8, 2, 0, 7); g.fill(); }
    // tay ngắn
    const armY = by + 3;
    const arm = (x, y, ang, len = 9) => { g.save(); g.translate(x, y); g.rotate(ang); rrect(-2.6, 0, 5.2, len, 2.6, top); g.fillStyle = skin; g.beginPath(); g.arc(0, len, 3, 0, 7); g.fill(); g.restore(); };
    if (a === "type") { const k = Math.sin(t * 24) * 0.3; arm(-9, armY, -1.0 + k); arm(9, armY, 1.0 - k); }
    else if (a === "point") { arm(-9, armY, 0.3); arm(9, armY, -1.6 + Math.sin(t * 10) * 0.15, 11); }
    else if (a === "sing") { arm(-9, armY, -2.4 + Math.sin(t * 3) * 0.3); arm(8, armY, 2.6 + Math.sin(t * 3) * 0.1, 9); g.fillStyle = "#222"; g.beginPath(); g.arc(-1, armY - 8, 3.2, 0, 7); g.fill(); g.fillStyle = "#888"; g.fillRect(-2, armY - 6, 2, 5); }
    else if (a === "dance") { arm(-9, armY, -2.4 + Math.sin(t * 8) * 0.9); arm(9, armY, 2.4 + Math.cos(t * 8) * 0.9); }
    else if (a === "drink") { arm(-9, armY, 0.2); arm(8, armY, 2.4, 8); g.fillStyle = "#fff"; rrect(-3, armY - 10, 6, 7, 1.5, "#ffffff"); g.fillStyle = "#c58b5a"; g.fillRect(-2, armY - 9, 4, 2); }
    else if (a === "read") { arm(-9, armY, -1.0); arm(9, armY, 1.0); g.fillStyle = "#f3efe0"; g.fillRect(-12, by + 1, 24, 13); g.fillStyle = "#9a9a9a"; for (let i = 0; i < 4; i++) g.fillRect(-10, by + 3 + i * 2.8, 20, 1); g.fillStyle = "#c0392b"; g.fillRect(-10, by + 2, 8, 2); }
    else if (a === "sweep" || a === "water") { arm(-9, armY, -0.5); arm(9, armY, -0.6); g.strokeStyle = a === "sweep" ? "#8a6a3a" : "#3a9fd8"; g.lineWidth = a === "sweep" ? 2 : 4; g.beginPath(); g.moveTo(12, armY + 7); g.lineTo(19 + Math.sin(t * 6) * 3, 14); g.stroke(); if (a === "water") { g.fillStyle = "#6cc7ff"; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(20 + i * 2, 16 + ((t * 30 + i * 5) % 10), 1.2, 0, 7); g.fill(); } } }
    else if (a === "scratch") { arm(-9, armY, 0.2); arm(8, armY, 2.9 + Math.sin(t * 14) * 0.3, 12); }
    else if (a === "carry") { arm(-9, armY, -0.8); arm(9, armY, 0.8); rrect(-7, by + 4, 14, 10, 1.5, "#f6f1df"); g.fillStyle = "#e0b040"; g.fillRect(-7, by + 4, 14, 2.5); }
    else if (a === "clutch" || mood === "panic") { const sh = Math.sin(t * 30) * 0.12; arm(-9, armY, -1.25 + sh, 8); arm(9, armY, 1.25 - sh, 8); g.fillStyle = "rgba(255,120,120,.35)"; g.beginPath(); g.ellipse(0, by + 10, 6, 3, 0, 0, 7); g.fill(); }
    else if (a === "talk") { arm(-9, armY, 0.3 + Math.sin(t * 5) * 0.4); arm(9, armY, -0.3); }
    else { const s = walking ? Math.sin(t * spd) * 0.6 : 0; arm(-9, armY, 0.2 + s); arm(9, armY, -0.2 - s); }

    // ĐẦU TO (vẽ theo hệ tọa độ đầu, phóng 1.25 lần)
    const hy = by - 13;
    g.save(); g.translate(0, hy); g.scale(1.25, 1.25);
    const tilt = (a === "stand" || a === "sit" || a === "think") ? Math.sin(t * 1.7) * 0.08 : 0;
    g.rotate(tilt);
    if (look.hair === "long" || look.hair === "pony") rrect(-13, -4, 26, 18, 8, look.hairC);
    g.fillStyle = skin; g.beginPath(); g.arc(0, 0, 12.5, 0, 7); g.fill();
    g.fillStyle = look.hairC;
    const H2 = look.hair;
    if (st.back) { g.beginPath(); g.arc(0, 0, 12.8, 0, 7); g.fill(); }
    else if (H2 === "short" || H2 === "spiky") {
      g.beginPath(); g.arc(0, -2, 13, Math.PI * 1.02, Math.PI * 1.98); g.lineTo(13, 1); g.quadraticCurveTo(4, -6, -2, -3); g.quadraticCurveTo(-6, -7, -13, 1); g.closePath(); g.fill();
      if (H2 === "spiky") for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 5 - 3, -11); g.lineTo(i * 5, -19); g.lineTo(i * 5 + 3, -11); g.fill(); }
    } else if (H2 === "long" || H2 === "pony" || H2 === "bun" || H2 === "nurse") {
      g.beginPath(); g.arc(0, -1, 13.2, Math.PI, Math.PI * 2); g.quadraticCurveTo(3, -7, 0, -4); g.quadraticCurveTo(-5, -7, -13, 2); g.closePath(); g.fill();
      if (H2 === "bun") { g.beginPath(); g.arc(-2, -14, 5.5, 0, 7); g.fill(); }
      if (H2 === "pony") { g.beginPath(); g.ellipse(-14, 3 + Math.sin(t * 6) * 1.5, 4, 9, 0.3 + Math.sin(t * 6) * 0.15, 0, 7); g.fill(); }
      if (H2 === "nurse") { rrect(-8, -16, 16, 6, 2, "#ffffff"); g.fillStyle = "#e23b3b"; g.fillRect(-1.2, -15, 2.4, 4); g.fillRect(-2, -14, 4, 2); }
    } else if (H2 === "old") {
      g.beginPath(); g.ellipse(-11.5, -1, 4, 6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(11.5, -1, 4, 6, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(0, -3, 12, Math.PI * 1.15, Math.PI * 1.85); g.lineWidth = 3; g.strokeStyle = look.hairC; g.stroke();
      g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(3, -9, 3, 1.6, -0.3, 0, 7); g.fill(); // đầu bóng lấp lánh
    } else if (H2 === "cap") {
      g.fillStyle = "#1b2b52"; g.beginPath(); g.arc(0, -3, 13, Math.PI, 0); g.fill(); rrect(-2, -5, 17, 4, 2, "#14213f"); g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(0, -9, 2.4, 0, 7); g.fill();
    }
    // sợi tóc dựng ngộ nghĩnh
    if (!st.back && ["short", "spiky", "long", "pony"].includes(H2)) { g.strokeStyle = look.hairC; g.lineWidth = 2; g.beginPath(); g.moveTo(1, -12); g.quadraticCurveTo(5 + Math.sin(t * 4) * 1.5, -21, 0, -20); g.stroke(); }
    if (look.crown) { g.fillStyle = "#ffd23f"; g.strokeStyle = "#c99700"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-6, -12); g.lineTo(-6, -18); g.lineTo(-3, -15); g.lineTo(0, -20); g.lineTo(3, -15); g.lineTo(6, -18); g.lineTo(6, -12); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#e23b3b"; g.beginPath(); g.arc(0, -14, 1.3, 0, 7); g.fill(); }
    if (look.bow) { g.fillStyle = look.bow; g.beginPath(); g.moveTo(6, -11); g.lineTo(12, -15); g.lineTo(12, -7); g.closePath(); g.fill(); g.beginPath(); g.moveTo(6, -11); g.lineTo(0, -15); g.lineTo(0, -7); g.closePath(); g.fill(); g.beginPath(); g.arc(6, -11, 2, 0, 7); g.fill(); }
    if (look.mirror && !st.back) { g.fillStyle = "#dfe6ee"; g.strokeStyle = "#8896a8"; g.lineWidth = 1; g.beginPath(); g.arc(-3, -10, 3.5, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(-4, -11, 1, 0, 7); g.fill(); }
    if (look.bandana) { g.fillStyle = look.bandana; g.beginPath(); g.arc(0, -2, 13.3, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill(); }
    if (!st.back) {
      // MẮT
      const ex = 4.6, ey = 2;
      const blink = (Math.floor(t * 10) % 41) === 0;
      g.fillStyle = "#1c1c22"; g.strokeStyle = "#1c1c22"; g.lineWidth = 1.6; g.lineCap = "round";
      const eyes = m => {
        for (const s of [-1, 1]) {
          const x = s * ex - 0.5;
          if (m === "happy") { g.beginPath(); g.arc(x, ey + 1.5, 2.6, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
          else if (m === "panic") { g.beginPath(); g.moveTo(x - 2.4 * s, ey - 2.2); g.lineTo(x + 2.2 * s, ey); g.lineTo(x - 2.4 * s, ey + 2.2); g.stroke(); } // mắt >_<
          else if (m === "sleep") { g.beginPath(); g.arc(x, ey - 0.5, 2.4, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
          else if (m === "dizzy") { g.beginPath(); for (let k = 0; k < 14; k++) { const an = k * 0.9 + t * 8 * s, r = k * 0.22; g.lineTo(x + Math.cos(an) * r, ey + Math.sin(an) * r); } g.stroke(); }
          else if (m === "star") { g.fillStyle = "#ffcf1f"; g.strokeStyle = "#c99700"; g.lineWidth = 0.6; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.6 : 3.8, an = -Math.PI / 2 + k * Math.PI / 5; g.lineTo(x + Math.cos(an) * r, ey + Math.sin(an) * r); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#1c1c22"; g.strokeStyle = "#1c1c22"; g.lineWidth = 1.6; }
          else if (blink) { g.beginPath(); g.moveTo(x - 2.4, ey); g.lineTo(x + 2.4, ey); g.stroke(); }
          else {
            g.fillStyle = "#1c1c22"; g.beginPath(); g.ellipse(x, ey, 2.7, 3.5, 0, 0, 7); g.fill();
            g.fillStyle = "#4a6fd1"; g.beginPath(); g.ellipse(x, ey + 1.4, 1.9, 1.5, 0, 0, Math.PI); g.fill();
            g.fillStyle = "#fff"; g.beginPath(); g.arc(x - 0.9, ey - 1.3, 1.15, 0, 7); g.fill(); g.beginPath(); g.arc(x + 1, ey + 1.1, 0.55, 0, 7); g.fill();
          }
        }
      };
      const em = (mood === "angry" || mood === "sweat" || mood === "sweat-lite") ? "normal" : mood === "strain" ? "sleep" : mood === "relief" ? "happy" : mood;
      eyes(em === "normal" && (a === "dance" || a === "sing") ? "happy" : em);
      if (look.glasses) { g.strokeStyle = "#1c1c22"; g.lineWidth = 1.1; g.beginPath(); g.arc(-ex - 0.5, ey, 4, 0, 7); g.stroke(); g.beginPath(); g.arc(ex - 0.5, ey, 4, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-1.5, ey); g.lineTo(0.5, ey); g.stroke(); }
      if (look.stern || mood === "angry") { g.strokeStyle = "#1c1c22"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(1.5, -3.5); g.lineTo(7, -2); g.moveTo(-2.5, -3.5); g.lineTo(-8, -2); g.stroke(); }
      // má hồng
      g.fillStyle = "rgba(255,110,130,.45)"; g.beginPath(); g.ellipse(8.4, 6, 2.8, 1.7, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-9.2, 6, 2.8, 1.7, 0, 0, 7); g.fill();
      // MIỆNG
      g.strokeStyle = "#7a2e22"; g.lineWidth = 1.2;
      if (a === "sing" || a === "talk") { g.fillStyle = "#8a2f2b"; g.beginPath(); g.ellipse(0, 7.5, 2.4, 1.6 + Math.abs(Math.sin(t * 9)) * 1.8, 0, 0, 7); g.fill(); g.fillStyle = "#ff8a8a"; g.beginPath(); g.ellipse(0, 8.6, 1.4, 0.8, 0, 0, 7); g.fill(); }
      else if (mood === "happy" || mood === "star" || a === "dance") { g.beginPath(); g.arc(-1.4, 6.5, 1.4, 0.1, Math.PI - 0.1); g.arc(1.4, 6.5, 1.4, 0.1, Math.PI - 0.1); g.stroke(); }
      else if (mood === "dizzy" || mood === "panic" || mood === "strain") { g.beginPath(); for (let k = -3; k <= 3; k++) g.lineTo(k, 7.5 + (k % 2 ? 1 : -0.5)); g.stroke(); }
      else if (mood === "sleep") { g.beginPath(); g.ellipse(0, 7.5, 1.1, 1.4, 0, 0, 7); g.stroke(); }
      else if (mood === "angry" || look.stern) { g.beginPath(); g.arc(0, 9.5, 2.6, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
      else { g.beginPath(); g.arc(0, 5.6, 2.4, 0.35, Math.PI - 0.35); g.stroke(); }
      // giọt mồ hôi khi bận / bị nhắc
      if (mood === "panic" || mood === "strain") { // mặt tái xanh vì đau bụng
        g.fillStyle = "rgba(90,170,120,.28)"; g.beginPath(); g.arc(0, -3, 11, Math.PI * 1.05, Math.PI * 1.95); g.fill();
        g.strokeStyle = "rgba(60,120,90,.7)"; g.lineWidth = 0.9; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-5 + k * 4, -8); g.lineTo(-5 + k * 4, -4); g.stroke(); }
      }
      if (mood === "sweat" || mood === "panic" || mood === "strain" || (mood === "sweat-lite" && Math.sin(t * 0.9) > 0.55)) {
        const dy = (t * 6) % 6;
        g.fillStyle = "#7fd3ff"; g.beginPath(); g.moveTo(12, -6 + dy); g.quadraticCurveTo(15, -1 + dy, 12, 0 + dy); g.quadraticCurveTo(9, -1 + dy, 12, -6 + dy); g.fill();
      }
      if (mood === "angry") { g.fillStyle = "#e23b3b"; g.font = "bold 9px sans-serif"; g.fillText("💢", 7, -10); }
    }
    g.restore();
    g.restore();
    ctx = c2;
  }
  // Thú cưng và robot cho vui
  function drawPet(g, sx, sy, look, st) {
    const t = st.t, walking = st.anim === "walk" || st.anim === "walkfast";
    g.save(); g.translate(sx, sy);
    g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(0, 0, 11, 4, 0, 0, 7); g.fill();
    g.scale(st.dir, 1);
    if (look.kind === "robot") {
      const wob = Math.sin(t * 20) * 0.5;
      g.fillStyle = "#e9edf2"; g.beginPath(); g.ellipse(0, -4 + wob, 11, 6, 0, 0, 7); g.fill();
      g.fillStyle = "#cfd6df"; g.fillRect(-11, -4 + wob, 22, 3);
      g.fillStyle = "#2b2f36"; g.beginPath(); g.ellipse(0, -6 + wob, 5, 2.6, 0, 0, 7); g.fill();
      g.fillStyle = Math.sin(t * 6) > 0 ? "#3ddc97" : "#1f8a5c"; g.beginPath(); g.arc(4, -7 + wob, 1.2, 0, 7); g.fill();
      g.fillStyle = "#1c1c22"; g.beginPath(); g.arc(-2, -6.5 + wob, 0.9, 0, 7); g.arc(1, -6.5 + wob, 0.9, 0, 7); g.fill();
    } else { // mèo mướp
      const sleep = st.anim === "sleep" || st.sit;
      const leg = walking ? Math.sin(t * 14) * 2.5 : 0;
      g.fillStyle = "#f0a24a";
      if (!sleep) { for (const [x, d] of [[-6, 1], [-2, -1], [3, 1], [7, -1]]) g.fillRect(x + leg * d * 0.4, -5, 2.4, 5); }
      g.beginPath(); g.ellipse(0, sleep ? -4 : -8, 9, sleep ? 5 : 5.5, 0, 0, 7); g.fill();
      g.strokeStyle = "#f0a24a"; g.lineWidth = 3; g.lineCap = "round"; g.beginPath(); g.moveTo(-8, sleep ? -4 : -9); g.quadraticCurveTo(-15, -14 + Math.sin(t * 3) * 3, -12, -19 + Math.sin(t * 3) * 2); g.stroke();
      g.strokeStyle = "#d9822b"; g.lineWidth = 1.4; for (const x of [-3, 0, 3]) { g.beginPath(); g.moveTo(x, sleep ? -8 : -13); g.lineTo(x + 1, sleep ? -5 : -10); g.stroke(); }
      const hx = 8, hy = sleep ? -7 : -14;
      g.fillStyle = "#f0a24a"; g.beginPath(); g.arc(hx, hy, 6, 0, 7); g.fill();
      g.beginPath(); g.moveTo(hx - 5, hy - 3); g.lineTo(hx - 4, hy - 9); g.lineTo(hx - 1, hy - 5); g.fill();
      g.beginPath(); g.moveTo(hx + 5, hy - 3); g.lineTo(hx + 4, hy - 9); g.lineTo(hx + 1, hy - 5); g.fill();
      g.strokeStyle = "#1c1c22"; g.lineWidth = 1;
      if (sleep) { g.beginPath(); g.arc(hx - 2.2, hy, 1.4, 0.2, Math.PI - 0.2); g.stroke(); g.beginPath(); g.arc(hx + 2.2, hy, 1.4, 0.2, Math.PI - 0.2); g.stroke(); }
      else { g.fillStyle = "#1c1c22"; g.beginPath(); g.arc(hx - 2.2, hy, 1.3, 0, 7); g.arc(hx + 2.2, hy, 1.3, 0, 7); g.fill(); }
      g.fillStyle = "#ff8fa3"; g.beginPath(); g.arc(hx, hy + 2, 0.9, 0, 7); g.fill();
    }
    g.restore();
  }

  // ---------------- HÀNH VI ----------------
  function walkTo(c, tx, ty, fast) { c.path = astar(c.x, c.y, tx, ty); c.path.push([tx, ty]); c.fast = !!fast; }
  function setPlan(c, steps) { c.plan = steps.slice(); c.path = []; c.stepT = 0; nextStep(c); }
  function pushPlan(c, steps) { const wasIdle = !c.plan.length && !c.path.length; c.plan.push(...steps); if (wasIdle) nextStep(c); }
  function nextStep(c) {
    const s = c.plan.shift();
    if (!s) { c.cur = null; return; }
    c.cur = s; c.stepT = 0;
    if (s.walk) { walkTo(c, s.walk[0], s.walk[1], s.fast); c.anim = s.carry ? "carry" : (s.fast ? "walkfast" : "walk"); }
    else { c.anim = s.anim || "stand"; }
    if (s.say) say(c, s.say, s.sayDur || 2.5);
    if (s.act) note(c, s.act);
    if (s.fn) s.fn(c);
  }
  function say(c, icon, dur = 3) { c.bubble = { icon, until: time + dur }; }
  function note(c, text) {
    c.activity = text;
    c.history.unshift(fmtClock() + " · " + text);
    c.history = c.history.slice(0, 6);
  }
  const fmtClock = () => new Date().toLocaleTimeString(LANG === "vi" ? "vi-VN" : "en-GB", { hour12: false, hour: "2-digit", minute: "2-digit" });
  const seatOf = c => c.seat;
  const goSeat = (c, anim = "type", extra = {}) => [{ walk: c.seat, ...extra }, { anim, sit: true, dur: Infinity, face: c.face }];
  const nearSeat = (c, k = 1) => { const f = c.face || [0, -1]; return [c.seat[0] - f[1] * 0.9 * k + 0.0, c.seat[1] + 0.0 - f[0] * 0.9 * k]; };
  const deskOf = c => desks[c.seatKey];

  const IDLE = {
    sing: c => [{ walk: [37.5, 22.3] }, { anim: "sing", dur: 30 + Math.random() * 20, act: LANG === "vi" ? "Hát karaoke" : "Singing karaoke", face: [-1, 1] }],
    drink: c => [{ walk: [3.5 + Math.random(), 21.6] }, { anim: "drink", dur: 6 + Math.random() * 6, act: LANG === "vi" ? "Lấy nước ở pantry" : "Getting water" }],
    chat: c => { const spots = [[33, 25.4], [34, 25.4], [33.5, 24.6], [2.5, 23.5], [5, 25]]; const s = spots[(Math.random() * spots.length) | 0]; return [{ walk: s }, { anim: "talk", dur: 10 + Math.random() * 15, act: LANG === "vi" ? "Trò chuyện" : "Chatting" }]; },
    dance: c => [{ walk: [33 + Math.random() * 2, 21 + Math.random() * 1.5] }, { anim: "dance", dur: 12 + Math.random() * 10, act: LANG === "vi" ? "Nhảy hip-hop" : "Dancing" }],
    read: c => [{ walk: [31.5 + Math.random() * 2, 25.7] }, { anim: "read", sit: true, dur: 20 + Math.random() * 20, act: LANG === "vi" ? "Đọc báo" : "Reading the paper" }],
    water: c => { const p = furn.filter(f => f.kind === "plant"); const f = p[(Math.random() * p.length) | 0]; return [{ walk: [Math.min(W - 0.5, f.x + f.w + 0.5), Math.min(H - 0.5, f.y + f.d / 2)] }, { anim: "water", dur: 6, act: LANG === "vi" ? "Tưới cây" : "Watering plants" }]; },
    rest: c => [{ walk: c.seat }, { anim: "sit", sit: true, dur: 15 + Math.random() * 20, act: LANG === "vi" ? "Nghỉ tại chỗ" : "Resting", face: c.face }],
    patrol: c => { const pts = [[9.5, 9.5], [29.5, 9.5], [29.5, 18.5], [19.5, 18.5], [19.5, 26.5], [9.5, 26.5], [12.9, 27.4]]; return [...pts.map(p => ({ walk: p })), { anim: "stand", dur: 8, act: LANG === "vi" ? "Đi tuần" : "Patrolling" }]; },
    sweep: c => { const pts = [[9.5, 18.5], [19.5, 17.5], [28.5, 18.5], [29.5, 9.5], [19, 9.2], [9.5, 9.5], [8.5, 19.5]]; return pts.flatMap(p => [{ walk: p }, { anim: "sweep", dur: 3, act: LANG === "vi" ? "Lau dọn" : "Cleaning" }]); },
  };
  // ĐAU BỤNG: ôm bụng, chạy hoảng loạn vào nhà vệ sinh, xong thì nhẹ nhõm quay về
  let wcUse = [null, null], stomachLast = -999;
  function stomach(c, back) {
    const T = (vi, en) => (LANG === "vi" ? vi : en);
    stomachLast = time;
    let i = wcUse.findIndex(x => !x || x === c.id || !(charById[x] && charById[x].cur && charById[x].cur.wc !== undefined));
    const wait = i < 0; if (wait) i = (Math.random() * 2) | 0;
    const lines = T("Đau bụng quá!|Ối giời ơi bụng ơi!|Cho qua! Cho qua!|Khẩn cấp! Khẩn cấp!", "My tummy!|Emergency!|Let me through!").split("|");
    return [
      { anim: "clutch", dur: 1.4, mood: "panic", say: "😖", sayDur: 2, act: lines[(Math.random() * lines.length) | 0] },
      { walk: wait ? WC_WAIT : WC_SEATS[i], fast: true, mood: "panic", say: "💨", sayDur: 9, panic: true },
      ...(wait ? [{ anim: "clutch", dur: 3 + Math.random() * 3, mood: "panic", say: "😣", sayDur: 6, act: T("Xếp hàng chờ… nín!", "Waiting… hold it!") }, { walk: WC_SEATS[i], fast: true, mood: "panic" }] : []),
      { anim: "sit", sit: true, wc: i, dur: 6 + Math.random() * 6, mood: "strain", say: "💩", sayDur: 12, face: [0, -1], fn: () => { wcUse[i] = c.id; lightZone("wc", true); } },
      { walk: [28.9, 28.2], fn: () => { wcUse[i] = null; if (!wcUse.some(Boolean)) lightZone("wc", false); } },
      { anim: "stand", dur: 1.2, mood: "relief", say: "😌", sayDur: 2.5, act: T("Rửa tay… nhẹ cả người!", "Washing hands… relief!") },
      ...back,
    ];
  }
  function idleChoice(c) {
    if (!c.extra && !c.pet && Math.random() < 0.12 && time - stomachLast > 25) return stomach(c, [{ walk: c.seat }, { anim: "sit", sit: true, dur: 8, face: c.face }]);
    if (c.id === "cat") { const s = [[32.6, 26.2], [31.2, 23], [4.2, 22.2], [16, 6], [12.2, 6.2], [36, 25]][(Math.random() * 6) | 0]; return [{ walk: s }, { anim: "sleep", sit: true, dur: 15 + Math.random() * 30, act: LANG === "vi" ? "Ngủ trưa" : "Napping" }]; }
    if (c.id === "bot") { const pts = []; for (let i = 0; i < 4; i++) pts.push({ walk: [9 + Math.random() * 30, 9 + Math.random() * 18 | 0] }); return [...pts, { anim: "stand", dur: 3, act: LANG === "vi" ? "Hút bụi" : "Vacuuming" }]; }
    if (c.id === "dir") return Math.random() < 0.75 ? IDLE.sing(c) : IDLE.drink(c);
    if (c.id === "sec") return Math.random() < 0.6 ? IDLE.patrol(c) : IDLE.rest(c);
    if (c.id === "cln") return IDLE.sweep(c);
    const opts = [IDLE.drink, IDLE.rest, IDLE.rest];
    if (!c.look.male) opts.push(IDLE.chat, IDLE.chat);
    if (c.young) opts.push(IDLE.dance, IDLE.dance);
    if (c.look.old) opts.push(IDLE.read, IDLE.read, IDLE.water);
    else opts.push(IDLE.water);
    return opts[(Math.random() * opts.length) | 0](c);
  }

  // ---------------- HIỆU ỨNG ----------------
  const flows = []; // đường nối luồng công việc
  const parts = []; // hạt (nốt nhạc, phiếu việc)
  function flow(fromZ, toZ, dur = 6, color = "#38cfff") {
    const a = zoneById[fromZ], b = zoneById[toZ];
    if (!a || !b) return;
    flows.push({ a: zoneCenter(a), b: zoneCenter(b), until: time + dur, color, born: time });
  }
  function lightZone(id, on, glow) { const z = zoneById[id]; if (z) { z.target = on ? 1 : 0; if (glow) z.glow = glow; } }

  // ---------------- SỰ KIỆN TỪ BỘ ĐIỀU PHỐI ----------------
  const deptZone = d => (zoneById[d] ? d : (agentsInfo[d] && agentsInfo[d].zone) || "analyst");
  function emit(type, data = {}) {
    const dir = charById.dir, qa = charById.qa;
    const T = (vi, en) => (LANG === "vi" ? vi : en);
    switch (type) {
      case "task_new": {
        busy = true; beep(880, 0.12); setTimeout(() => beep(1175, 0.15), 140);
        for (const c of chars) if (!c.extra) setPlan(c, goSeat(c, "sit"));
        setPlan(dir, [{ walk: dir.seat, fast: true, say: "🔔", act: T("Nhận nhiệm vụ mới ", "New task ") + (data.id || "") }, { anim: "type", sit: true, dur: 2, face: dir.face }]);
        const s = rv(15, 29), e = rv(15.5, 3.5);
        parts.push({ kind: "ticket", from: s, to: e, t0: time, dur: 1.6 });
        lightZone("director", true);
        break;
      }
      case "analyzing":
        setPlan(dir, [{ walk: [13.5, 5.5], act: T("Phân tích yêu cầu", "Analyzing request") }, { anim: "think", dur: 1.2, say: "…", sayDur: 99 }, { walk: [18.5, 5.5] }, { anim: "think", dur: 1.2 }, { walk: [13.5, 6.5] }, { anim: "think", dur: 1.2 }, { walk: [18.5, 6.5] }, { anim: "think", dur: Infinity }]);
        say(dir, "…", 99);
        break;
      case "assign": {
        dir.bubble = null;
        const steps = [];
        for (const d of data.depts || []) {
          const z = zoneById[deptZone(d)], h = deptHead(d);
          const tgt = h ? [h.seat[0], Math.min(H - 0.5, h.seat[1] + 1)] : [z.x + z.w / 2, z.y + z.d - 0.5];
          steps.push({ walk: tgt, fast: true, act: T("Giao việc cho ", "Assigning to ") + (agentsInfo[d]?.name || d), fn: () => { flow("director", deptZone(d), 8, "#ffd23f"); lightZone(deptZone(d), true); } });
          steps.push({ anim: "point", dur: 1.4, say: "👉" });
        }
        steps.push(...goSeat(dir, "type"));
        setPlan(dir, steps);
        break;
      }
      case "dept_start": {
        const z = deptZone(data.dept); lightZone(z, true);
        for (const c of deptChars(data.dept)) { setPlan(c, goSeat(c, "type", { act: T("Bắt đầu xử lý", "Starting work") })); const dk = deskOf(c); if (dk) dk.screen = 1; }
        break;
      }
      case "working":
        for (const c of deptChars(data.dept)) { c.anim = "type"; const dk = deskOf(c); if (dk) { dk.screen = 1; dk.papers = true; } note(c, data.text || T("Đang soạn thảo", "Drafting")); }
        break;
      case "dept_done":
        for (const c of deptChars(data.dept)) { const dk = deskOf(c); if (dk) dk.screen = 0; say(c, "📄", 2); }
        break;
      case "handoff": {
        const from = deptChars(data.from).find(c => !c.head) || deptHead(data.from);
        const toZ = zoneById[deptZone(data.to)];
        if (!from || !toZ) break;
        flow(deptZone(data.from), deptZone(data.to), 7);
        const th = deptHead(data.to);
        const tgt = th ? [th.seat[0] + 1, Math.min(H - 0.5, th.seat[1] + 1)] : [toZ.x + toZ.w / 2, toZ.y + toZ.d - 0.5];
        setPlan(from, [{ walk: tgt, carry: true, act: T("Chuyển hồ sơ sang ", "Handing over to ") + (agentsInfo[data.to]?.name || data.to) }, { anim: "talk", dur: 1.5, say: "📁" }, ...goSeat(from, "sit")]);
        break;
      }
      case "meeting_all": { // TẤT CẢ nhân viên AI vào phòng họp trước khi bắt đầu làm việc
        busy = true; lightZone("meeting", true); dir.bubble = null;
        const seats = [[2.6, 2.4], [3.8, 2.4], [5, 2.4], [6.2, 2.4], [2.6, 5.6], [3.8, 5.6], [5, 5.6], [6.2, 5.6], [1.2, 3.4], [1.2, 4.6], [7.8, 3.4], [7.8, 4.6], [3.2, 6.6], [5.8, 6.6]];
        const staff = chars.filter(c => !c.extra && c !== dir);
        staff.forEach((c, i) => { const s = seats[i % seats.length]; setPlan(c, [{ walk: s, fast: true, act: T("Họp giao ban trước khi làm việc", "Kick-off meeting") }, { anim: i % 3 ? "sit" : "talk", sit: i < 8, dur: Infinity, face: [0, s[1] < 4 ? 1 : -1] }]); });
        setPlan(dir, [{ walk: [4.5, 1.3], fast: true, act: T("Chủ trì họp giao ban", "Leading the kick-off meeting") }, { anim: "point", dur: 3, say: "📢", sayDur: 3, face: [0, 1] }, { anim: "talk", dur: Infinity, say: "💬", sayDur: 99, face: [0, 1] }]);
        break;
      }
      case "meeting_end": {
        for (const c of chars.filter(c => !c.extra && c !== dir)) setPlan(c, [{ anim: "stand", dur: 0.3 + Math.random() * 0.8, say: "👍", sayDur: 1.5 }, ...goSeat(c, "sit")]);
        dir.bubble = null; setTimeout(() => lightZone("meeting", false), 3000);
        break;
      }
      case "meeting": {
        lightZone("meeting", true);
        const seats = [[2.6, 2.4], [3.8, 2.4], [5, 2.4], [6.2, 2.4], [2.6, 5.6], [3.8, 5.6], [5, 5.6], [6.2, 5.6]];
        (data.depts || []).map(deptHead).filter(Boolean).forEach((c, i) => setPlan(c, [{ walk: seats[i % 8], act: T("Họp phối hợp", "Coordination meeting") }, { anim: "talk", sit: true, dur: 6, face: [0, i < 4 ? 1 : -1] }, ...goSeat(c, "type")]));
        break;
      }
      case "qa":
        lightZone("qa", true, "#b59bff");
        setPlan(qa, [...goSeat(qa, "type", { act: T("Kiểm soát chất lượng", "Quality check"), say: "🔍", sayDur: 99 })]);
        say(qa, "🔍", 99); { const dk = deskOf(qa); if (dk) { dk.screen = 1; dk.papers = true; } }
        if (data.from) flow(deptZone(data.from), "qa", 6, "#b59bff");
        break;
      case "qa_pass": say(qa, "✅", 3); break;
      case "qa_reject": {
        say(qa, "❌", 4); beep(220, 0.25);
        flow("qa", deptZone(data.dept), 7, "#ff7070");
        const q2 = chars.find(c => c.id === "qa");
        setPlan(q2, [{ walk: [32.5, 6.5], carry: true }, { anim: "talk", dur: 1, act: T("Trả lại hồ sơ: ", "Returned: ") + (data.reason || "") }, ...goSeat(q2, "type")]);
        for (const c of deptChars(data.dept)) say(c, "❗", 3);
        break;
      }
      case "awaiting":
        qa.bubble = null; setPlan(dir, [...goSeat(dir, "sit")]); say(dir, "⏳", 9999);
        note(dir, T("Chờ người dùng phê duyệt", "Awaiting human approval"));
        beep(660, 0.12); setTimeout(() => beep(990, 0.18), 160);
        break;
      case "done":
        busy = false;
        for (const c of chars) { if (!c.extra) say(c, "✅", 4); }
        for (const f of furn) if (f.screen !== undefined) { f.screen = 0; f.papers = false; }
        setTimeout(() => { for (const z of zones) z.target = 0; for (const c of chars) { c.idleNext = time + 1 + Math.random() * 6; } }, 2500);
        dir.bubble = null; note(dir, T("Hoàn thành nhiệm vụ", "Task completed"));
        break;
      case "error": {
        const cs = data.dept ? deptChars(data.dept) : [dir];
        for (const c of cs) { say(c, "⚠️", 8); c.anim = "scratch"; c.plan = [{ anim: "scratch", dur: 5 }, ...goSeat(c, "sit")]; nextStep(c); note(c, T("Gặp lỗi: ", "Error: ") + (data.msg || "")); }
        beep(180, 0.3);
        break;
      }
      case "paused": for (const c of chars) if (!c.extra) say(c, "⏸", 9999); break;
      case "resumed": for (const c of chars) if (c.bubble && c.bubble.icon === "⏸") c.bubble = null; break;
      case "idle":
        busy = false; dir.bubble = null; qa.bubble = null;
        for (const z of zones) z.target = 0;
        for (const f of furn) if (f.screen !== undefined) { f.screen = 0; f.papers = false; }
        for (const c of chars) { c.idleNext = time + Math.random() * 4; }
        break;
    }
  }

  // ---------------- ÂM THANH (tự tạo bằng WebAudio, không dùng nhạc có bản quyền) ----------------
  function beep(freq, dur) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new AudioContext();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = freq; g.gain.value = 0.06;
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
    } catch { }
  }
  const melody = [523, 587, 659, 784, 659, 587, 523, 440, 523, 659, 784, 880, 784, 659, 587, 523];
  let melIdx = 0, melNext = 0;

  // ---------------- CẬP NHẬT ----------------
  function update(dt) {
    time += dt;
    for (const z of zones) z.light += (z.target - z.light) * Math.min(1, dt * 3);
    for (const c of chars) {
      c.animT = (c.animT || 0) + dt;
      if (c.path.length) {
        const [tx, ty] = c.path[0];
        const dx = tx - c.x, dy = ty - c.y, dist = Math.hypot(dx, dy);
        const sp = (c.fast ? 4.2 : 2.2) * dt;
        if (dist <= sp) { c.x = tx; c.y = ty; c.path.shift(); }
        else { c.x += dx / dist * sp; c.y += dy / dist * sp; }
        const v = rVec(dx, dy); const sdx = v[0] - v[1], sdy = v[0] + v[1];
        if (Math.abs(sdx) > 0.01) c.dir = sdx > 0 ? 1 : -1;
        c.back = sdy < -0.01;
        if (!c.path.length && c.cur && c.cur.walk) nextStep(c);
        continue;
      }
      if (c.cur && !c.cur.walk) {
        c.stepT += dt;
        if (c.cur.face) { const v = rVec(c.cur.face[0], c.cur.face[1]); const sdx = v[0] - v[1], sdy = v[0] + v[1]; if (Math.abs(sdx) > 0.01) c.dir = sdx > 0 ? 1 : -1; c.back = sdy < -0.01; }
        if (c.stepT >= (c.cur.dur ?? 1)) nextStep(c);
      } else if (c.cur && c.cur.walk && !c.path.length) nextStep(c);
      if (c.bubble && c.bubble.until < time) c.bubble = null;
      // hành vi rảnh
      if ((!busy || c.pet) && time > c.idleNext && !c.plan.length && !c.path.length) {
        c.idleNext = time + 20 + Math.random() * 40;
        setPlan(c, idleChoice(c));
      }
      // đang làm việc cũng có thể bất chợt đau bụng (hiếm, mỗi lần một người)
      if (busy && !c.extra && !c.pet && !c.boss && c.anim === "type" && !c.plan.length && !c.path.length && time - stomachLast > 70 && Math.random() < dt / 150) setPlan(c, stomach(c, goSeat(c, "type")));
      if (c.cur && c.cur.panic && c.path.length && !eco && Math.random() < dt * 5) { const p = rv(c.x, c.y); parts.push({ kind: "note", p, t0: time, dur: 1.1, ch: "💨", dx: -c.dir * 16 }); }
      if (c.anim === "sing" && !eco && Math.random() < dt * 1.6) { const p = rv(c.x, c.y); parts.push({ kind: "note", p, t0: time, dur: 2.2, ch: Math.random() < 0.5 ? "♪" : "♫", dx: (Math.random() - 0.5) * 20 }); }
      if (c.anim === "sing" && soundOn && time > melNext) { beep(melody[melIdx++ % melody.length], 0.28); melNext = time + 0.34; }
    }
    for (let i = flows.length - 1; i >= 0; i--) if (flows[i].until < time) flows.splice(i, 1);
    for (let i = parts.length - 1; i >= 0; i--) if (time - parts[i].t0 > parts[i].dur) parts.splice(i, 1);
  }

  // ---------------- VẼ CẢNH ----------------
  function render() {
    if (!ctx) return;
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const vw = VW(), vh = VH();
    const center = P(vw / 2, vh / 2, 0);
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (cw / 2 + panX) - center[0] * dpr * zoom, dpr * (ch / 2 + panY) - center[1] * dpr * zoom + 40 * dpr * zoom);
    // sàn
    poly([P(0, 0), P(vw, 0), P(vw, vh), P(0, vh)], "#cfd2d6");
    poly([P(vw, 0), P(vw, vh), P(vw, vh, -0.35), P(vw, 0, -0.35)], "#8e939b");
    poly([P(0, vh), P(vw, vh), P(vw, vh, -0.35), P(0, vh, -0.35)], "#a5aab2");
    if (!eco) {
      ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 0.6; ctx.beginPath();
      for (let i = 0; i <= vw; i += 2) { const a = P(i, 0), b = P(i, vh); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      for (let j = 0; j <= vh; j += 2) { const a = P(0, j), b = P(vw, j); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
    }
    // nền khu vực + ánh đèn
    for (const z of zones) {
      const [x, y, w, d] = rRect(z.x, z.y, z.w, z.d);
      const ins = 0.15;
      poly([P(x + ins, y + ins), P(x + w - ins, y + ins), P(x + w - ins, y + d - ins), P(x + ins, y + d - ins)], z.rug);
      if (z.light > 0.02) {
        ctx.save(); ctx.globalAlpha = z.light * 0.55;
        poly([P(x + ins, y + ins), P(x + w - ins, y + ins), P(x + w - ins, y + d - ins), P(x + ins, y + d - ins)], z.glow);
        ctx.restore();
      }
    }
    for (const f of furn.filter(f => f.kind === "rug")) { const [x, y, w, d] = rRect(f.x, f.y, f.w, f.d); poly([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)], "#b9a27f", "#a08960", 1); }
    // tường sau + cửa sổ lớn
    const WH = 3.4;
    poly([P(0, 0), P(vw, 0), P(vw, 0, WH), P(0, 0, WH)], "#f2f2f0");
    poly([P(0, 0), P(0, vh), P(0, vh, WH), P(0, 0, WH)], "#e3e3e0");
    poly([P(0, 0, WH), P(vw, 0, WH), P(vw, -0.3, WH), P(0, -0.3, WH)], "#ffffff");
    poly([P(0, 0, WH), P(0, vh, WH), P(-0.3, vh, WH), P(-0.3, 0, WH)], "#ffffff");
    const win = (ax, ay, bx, by) => {
      const g1 = P(ax, ay, 0.5), g2 = P(bx, by, 0.5), g3 = P(bx, by, 3.0), g4 = P(ax, ay, 3.0);
      const grd = ctx.createLinearGradient(0, g4[1], 0, g1[1]);
      grd.addColorStop(0, "#9fd2f2"); grd.addColorStop(0.7, "#d6eefc"); grd.addColorStop(1, "#bfe3c8");
      poly([g1, g2, g3, g4], grd, "#1d1f24", 2);
      // bóng nhà cao tầng phía xa
      ctx.save(); ctx.globalAlpha = 0.35;
      for (let i = 0; i < 4; i++) { const f0 = (i + 0.2) / 4, f1 = (i + 0.7) / 4, hh = 1.3 + ((i * 37 + ax * 7) % 10) / 10; const q1 = P(ax + (bx - ax) * f0, ay + (by - ay) * f0, 0.6), q2 = P(ax + (bx - ax) * f1, ay + (by - ay) * f1, 0.6); poly([q1, q2, [q2[0], q2[1] - hh * ZU], [q1[0], q1[1] - hh * ZU]], "#7fa6c4"); }
      ctx.restore();
      const m1 = P((ax + bx) / 2, (ay + by) / 2, 0.5), m2 = P((ax + bx) / 2, (ay + by) / 2, 3.0);
      ctx.strokeStyle = "#1d1f24"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(m1[0], m1[1]); ctx.lineTo(m2[0], m2[1]); ctx.stroke();
    };
    for (let i = 1; i + 3 <= vw; i += 4.5) win(i, 0.01, i + 3.4, 0.01);
    for (let j = 1; j + 3 <= vh; j += 4.5) win(0.01, j, 0.01, j + 3.4);
    // đường nối luồng công việc
    for (const fl of flows) {
      const a = rv(fl.a[0], fl.a[1]), b = rv(fl.b[0], fl.b[1]);
      const pa = P(a[0], a[1], 0.05), pb = P(b[0], b[1], 0.05);
      const alpha = Math.min(1, (fl.until - time) / 1.5) * Math.min(1, (time - fl.born) * 3);
      ctx.save(); ctx.globalAlpha = alpha;
      if (!eco) { ctx.shadowColor = fl.color; ctx.shadowBlur = 14; }
      ctx.strokeStyle = fl.color; ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -time * 40;
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = fl.color; ctx.beginPath(); ctx.arc(pb[0], pb[1], 6, 0, 7); ctx.fill();
      ctx.restore();
    }
    // vật thể theo chiều sâu
    const items = [];
    for (const f of furn) {
      if (f.kind === "rug") continue;
      const [x, y, w, d] = rRect(f.x, f.y, f.w, f.d);
      items.push({ k: x + w / 2 + y + d / 2 + (f.kind === "chair" ? -0.05 : 0), f });
    }
    for (const p of glassPanels) {
      const a = rv(p.x, p.y), b = p.horiz ? rv(p.x + 1, p.y) : rv(p.x, p.y + 1);
      items.push({ k: (a[0] + b[0]) / 2 + (a[1] + b[1]) / 2 + 0.02, p });
    }
    for (const c of chars) { const v = rv(c.x, c.y); items.push({ k: v[0] + v[1] + 0.1, c, v }); }
    items.sort((a, b) => a.k - b.k);
    for (const it of items) {
      if (it.f) drawFurn(it.f);
      else if (it.p) drawPanel(it.p);
      else {
        const c = it.c, s = P(it.v[0], it.v[1]);
        const sit = c.cur && c.cur.sit && !c.path.length;
        const an = c.path.length ? (c.cur && c.cur.carry ? "carry" : c.fast ? "walkfast" : "walk") : c.anim;
        const ic = c.bubble && c.bubble.icon;
        c.mood = c.cur && c.cur.mood ? c.cur.mood : ic === "✅" ? "star" : ic === "⚠️" ? "dizzy" : (ic === "❌" && c.id === "qa") ? "angry" : ic === "❗" ? "sweat"
          : ["dance", "sing", "talk", "drink", "water"].includes(an) ? "happy" : (sit && (an === "sit" || an === "sleep") && !busy) ? "sleep" : an === "type" ? "sweat-lite" : "normal";
        drawChibi(ctx, s[0], s[1], c.look, { anim: an, t: time + c.x, dir: c.dir, back: c.back && !sit, sit, mood: c.mood });
        c.sx = s[0]; c.sy = s[1];
      }
    }
    // biển tên phòng
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const z of zones) {
      const [x, y, w, d] = rRect(z.x, z.y, z.w, z.d);
      const p = P(x + w / 2, y + d / 2, z.type === "glass" ? 3.1 : 2.2);
      const name = (ZICON[z.id] ? ZICON[z.id] + " " : "") + (LANG === "vi" ? z.vi : z.en);
      ctx.font = "700 13px 'Be Vietnam Pro','Segoe UI','Segoe UI Emoji',sans-serif";
      const tw = ctx.measureText(name).width + 22;
      const lit = z.light > 0.3;
      ctx.fillStyle = lit ? "rgba(255,210,63,.96)" : "rgba(255,255,255,.93)";
      ctx.strokeStyle = lit ? "#b88900" : "rgba(30,40,60,.35)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(p[0] - tw / 2, p[1] - 12, tw, 24, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lit ? "#1d1500" : "#1b2a4a"; ctx.fillText(name, p[0], p[1] + 0.5);
      if (lit && !eco) { ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 4); ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(p[0] - tw / 2 + 10, p[1], 3.5, 0, 7); ctx.fill(); ctx.restore(); }
    }
    // thẻ tên + bong bóng
    for (const c of chars) {
      if (c.sx === undefined) continue;
      const showTag = !c.pet || c === hoverChar;
      const sit = c.cur && c.cur.sit;
      const topY = c.sy - (sit ? 58 : 62);
      if (showTag) {
        const own = (LANG === "vi" ? c.vi : c.en).split(" – ")[0];
        const nm = ((c.head || c.boss || c.id === "sup") && agentsInfo[c.dept] && agentsInfo[c.dept].nick) || own;
        const stt = c.activity && busy ? (c.anim === "type" ? (LANG === "vi" ? "ĐANG LÀM" : "WORKING") : "") : (LANG === "vi" ? "" : "");
        ctx.font = "700 10.5px 'Be Vietnam Pro','Segoe UI',sans-serif";
        const tw = Math.max(ctx.measureText(nm).width, stt ? ctx.measureText(stt).width : 0) + 14;
        const hh = stt ? 28 : 17;
        ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.strokeStyle = "rgba(20,30,50,.3)";
        ctx.beginPath(); ctx.roundRect(c.sx - tw / 2, c.sy + 6, tw, hh, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#13213f"; ctx.fillText(nm, c.sx, c.sy + 14.5);
        if (stt) { ctx.font = "600 9px 'Segoe UI',sans-serif"; ctx.fillStyle = "#0a7a4a"; ctx.fillText(stt, c.sx, c.sy + 26); }
      }
      if (c.mood === "sleep" || (c.pet && c.anim === "sleep")) {
        ctx.font = "bold 11px 'Segoe UI',sans-serif"; ctx.fillStyle = "#5b6fd6";
        for (let i = 0; i < 3; i++) { const k = ((time * 0.6 + i / 3) % 1); ctx.globalAlpha = 1 - k; ctx.fillText(i % 2 ? "Z" : "z", c.sx + 10 + k * 10, topY + (c.pet ? 40 : 10) - k * 18); }
        ctx.globalAlpha = 1;
      }
      if (c.bubble) {
        const bx = c.sx + 14, by = topY - 4;
        ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(20,30,50,.35)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(bx - 15, by - 15, 30, 26, 9); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx - 9, by + 10); ctx.lineTo(bx - 14, by + 17); ctx.lineTo(bx - 2, by + 10); ctx.fill();
        ctx.font = "15px 'Segoe UI Emoji','Segoe UI',sans-serif"; ctx.fillStyle = "#13213f";
        const ic = c.bubble.icon === "…" ? ".".repeat(1 + (Math.floor(time * 3) % 3)) : c.bubble.icon;
        ctx.fillText(ic, bx, by - 1);
      }
    }
    // hạt
    for (const p of parts) {
      const k = (time - p.t0) / p.dur;
      if (p.kind === "note") { const s = P(p.p[0], p.p[1], 2 + k * 2); ctx.globalAlpha = 1 - k; ctx.fillStyle = "#b14be0"; ctx.font = "bold 18px serif"; ctx.fillText(p.ch, s[0] + p.dx * k + 10, s[1] - 10); ctx.globalAlpha = 1; }
      else if (p.kind === "ticket") {
        const e = k < 1 ? 1 - Math.pow(1 - k, 3) : 1;
        const x = p.from[0] + (p.to[0] - p.from[0]) * e, y = p.from[1] + (p.to[1] - p.from[1]) * e;
        const s = P(x, y, 1.2 + Math.sin(k * Math.PI) * 3);
        ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(Math.sin(time * 8) * 0.3);
        ctx.fillStyle = "#fffbe8"; ctx.strokeStyle = "#e0a800"; ctx.lineWidth = 2; ctx.fillRect(-10, -13, 20, 26); ctx.strokeRect(-10, -13, 20, 26);
        ctx.fillStyle = "#e0a800"; for (let i = 0; i < 4; i++) ctx.fillRect(-6, -8 + i * 5, 12, 1.6);
        ctx.restore();
      }
    }
  }

  function loop(ts) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (document.hidden) { lastT = ts; return; }
    const minDt = eco ? 1000 / 12 : 0;
    if (ts - lastT < minDt) return;
    const dt = Math.min(0.1, (ts - lastT) / 1000 || 0.016);
    lastT = ts;
    update(dt); render();
    frames++; fpsT += dt;
    if (fpsT > 1) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; const el = document.getElementById("fpsTag"); if (el) el.textContent = fps + " FPS"; }
  }

  // ---------------- TƯƠNG TÁC ----------------
  function fit() {
    if (!canvas) return;
    const cw = canvas.clientWidth || 800, ch = canvas.clientHeight || 600;
    const vw = VW(), vh = VH();
    const wpx = (vw + vh) * TW / 2, hpx = (vw + vh) * TH / 2 + 3.4 * ZU + 40;
    zoom = Math.min(cw / wpx, ch / hpx) * 0.98; panX = 0; panY = 0;
  }
  function screenToWorld(mx, my) {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, vw = VW(), vh = VH();
    const center = P(vw / 2, vh / 2, 0);
    const px = (mx - cw / 2 - panX) / zoom + center[0], py = (my - ch / 2 - panY) / zoom + center[1] - 40;
    const vx = (py / (TH / 2) + px / (TW / 2)) / 2, vy = (py / (TH / 2) - px / (TW / 2)) / 2;
    return unrv(vx, vy);
  }
  function charAt(mx, my) {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, vw = VW(), vh = VH();
    const center = P(vw / 2, vh / 2, 0);
    const px = (mx - cw / 2 - panX) / zoom + center[0], py = (my - ch / 2 - panY) / zoom + center[1] - 40;
    let best = null, bd = 1e9;
    for (const c of chars) { if (c.sx === undefined) continue; const dx = px - c.sx, dy = py - (c.sy - 28); const d = dx * dx / 196 + dy * dy / 900; if (d < 1 && d < bd) { bd = d; best = c; } }
    return best;
  }
  function attach(cv, interactive = true) {
    canvas = cv; ctx = cv.getContext("2d"); dpr = Math.min(2, window.devicePixelRatio || 1);
    fit();
    if (!interactive || cv._bound) return;
    cv._bound = true;
    let drag = null, moved = false;
    cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, px: panX, py: panY }; moved = false; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", e => {
      const r = cv.getBoundingClientRect();
      if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; panX = drag.px + dx; panY = drag.py + dy; }
      else { hoverChar = charAt(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = hoverChar ? "pointer" : "grab"; }
    });
    cv.addEventListener("pointerup", e => {
      const r = cv.getBoundingClientRect();
      if (drag && !moved && onPick) {
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        const c = charAt(mx, my);
        if (c) onPick({ type: "char", c, x: mx, y: my });
        else { const [wx, wy] = screenToWorld(mx, my); const z = zones.find(z => wx >= z.x && wx < z.x + z.w && wy >= z.y && wy < z.y + z.d); if (z) onPick({ type: "zone", z, x: mx, y: my }); }
      }
      drag = null;
    });
    cv.addEventListener("wheel", e => {
      e.preventDefault();
      const r = cv.getBoundingClientRect(), mx = e.clientX - r.left - cv.clientWidth / 2, my = e.clientY - r.top - cv.clientHeight / 2;
      const nz = Math.max(0.25, Math.min(3, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      panX = mx - (mx - panX) * nz / zoom; panY = my - (my - panY) * nz / zoom; zoom = nz;
    }, { passive: false });
  }
  function start() { if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(loop); } }

  // chân dung cho sơ đồ tổ chức
  function portrait(cv, dept, mood = "happy", charId) {
    const c = (charId && charById[charId]) || deptHead(dept) || chars.find(x => x.dept === dept);
    const g = cv.getContext("2d");
    const s = cv.width / 80;
    g.clearRect(0, 0, cv.width, cv.height);
    g.save(); g.scale(s * 1.1, s * 1.1);
    if (c) drawChibi(g, 36, 67, c.look, { anim: "stand", t: 0.55, dir: 1, back: false, sit: false, mood });
    else { g.font = "30px 'Segoe UI Emoji'"; g.fillText("🤖", 14, 45); }
    g.restore();
  }

  return {
    attach, start, emit, fit, portrait,
    rotate(d) { rot = (rot + d + 4) % 4; fit(); },
    zoomBy(f) { zoom = Math.max(0.25, Math.min(3, zoom * f)); },
    reset() { rot = 0; fit(); },
    setEco(v) { eco = !!v; },
    setSound(v) { soundOn = !!v; },
    setAgents(map) { agentsInfo = map; },
    onPick(fn) { onPick = fn; },
    zones, chars, deptChars, zoneById,
    isBusy: () => busy,
    tummy(id) { const c = charById[id]; if (c && !c.pet) setPlan(c, stomach(c, goSeat(c, busy ? "type" : "sit"))); }, // bấm vào nhân vật cũng có thể gọi
  };
})();
