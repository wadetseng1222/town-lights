/* ============================================================
   遊戲主程式：畫面切換、接電線的操作、通電判定、學習紀錄
   ============================================================ */
(function () {
  "use strict";
  var SVG = "http://www.w3.org/2000/svg";
  var SAVE_KEY = "townlights_save_v2";
  var $ = function (id) { return document.getElementById(id); };

  // 零件在工作檯上的大小，以及兩個接點相對於中心的位置（a、b）
  var TYPES = {
    battery: { w: 190, h: 85.5, a: [-112, 0], b: [112, 0], la: "－", lb: "＋" },
    bulb:    { w: 150, h: 178,  a: [-68, 60], b: [68, 60],  la: "",   lb: "" }
  };
  var BULB_IMG = ["bulb_off", "bulb_dim", "bulb_on", "bulb_bright"];
  var FLOW_COLORS = ["#ffee58", "#4dd0e1", "#f48fb1", "#aed581"];

  /* ---------------- 存檔 ---------------- */
  var save = loadSave();
  function loadSave() {
    try { var s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.students) return s; } catch (e) {}
    return { students: {}, current: null, unlockAll: false };
  }
  function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function rec(id) {
    var L = stu().levels;
    if (!L[id]) L[id] = { cleared: false, stars: 0, tries: 0, timeMs: 0, errors: {}, predRight: 0, predTotal: 0, hints: 0, clearedAt: "" };
    return L[id];
  }
  // 目前登入的學生（用座號區分）；還沒登入時記在「訪客」
  function stu() {
    var k = save.current || "訪客";
    if (!save.students[k]) save.students[k] = { levels: {}, found3: {}, firstAt: stamp() };
    return save.students[k];
  }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()); }
  function who() { return save.current ? save.current + " 號" : "訪客"; }
  function unlocked(i) { return i === 0 || save.unlockAll || rec(LEVELS[i - 1].id).cleared || rec(LEVELS[i].id).cleared; }
  function num(lv) { return LEVELS.indexOf(lv) + 1; } // 第幾關（依 LEVELS 的順序）

  /* ---------------- 共用 ---------------- */
  function show(id) {
    ["s-title", "s-map", "s-play", "s-record", "s-finish"].forEach(function (s) { $(s).hidden = s !== id; });
    window.scrollTo(0, 0);
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(SVG, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function starsHtml(n) {
    var h = '<div class="stars">';
    for (var i = 1; i <= 3; i++) h += '<img src="' + ASSETS[i <= n ? "star_on" : "star_off"] + '" alt="">';
    return h + "</div>";
  }
  function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "zh-TW"; u.rate = 0.9;
    window.speechSynthesis.speak(u);
  }
  function modal(html) { $("modal-box").innerHTML = html; $("modal").hidden = false; }
  function closeModal() { $("modal").hidden = true; }

  /* ---------------- 地圖 ---------------- */
  function showMap() {
    var g = $("map-grid"); g.innerHTML = "";
    LEVELS.forEach(function (lv, i) {
      var r = rec(lv.id), open = unlocked(i);
      var b = document.createElement("button");
      b.className = "lv-card" + (r.cleared ? " cleared" : "") + (open ? "" : " locked");
      b.innerHTML = '<img class="house" src="' + ASSETS[r.cleared ? "house_lit" : "house_dark"] + '" alt="">' +
        (open ? "" : '<img class="lock" src="' + ASSETS.lock + '" alt="上鎖">') +
        '<span class="lv-tag">第 ' + num(lv) + " 關・" + lv.tag + '</span><div class="lv-name">' + esc(lv.title) + "</div>" + starsHtml(r.stars);
      b.onclick = function () {
        if (open) startLevel(i);
        else modal('<p class="msg">先完成前一關，這間房子的委託才會出現喔！</p><div class="btn-row"><button class="btn primary" id="m-ok">好</button></div>'), $("m-ok").onclick = closeModal;
      };
      g.appendChild(b);
    });
    $("map-title").textContent = "小鎮地圖（" + who() + "）";
    show("s-map");
  }

  /* ---------------- 輸入座號 ---------------- */
  function askNumber() {
    modal('<h2>你是幾號？</h2><p class="msg">請輸入你的座號，再按「出發」。</p>' +
      '<input id="m-num" class="num-input" type="number" inputmode="numeric" pattern="[0-9]*" min="1" max="99" value="' + (save.current || "") + '">' +
      '<p id="m-err" class="note"></p><div class="btn-row"><button class="btn" id="m-cancel">取消</button><button class="btn primary" id="m-go">出發</button></div>');
    var inp = $("m-num");
    function go() {
      var v = parseInt(inp.value, 10);
      if (!(v >= 1 && v <= 99)) { $("m-err").textContent = "請輸入 1 到 99 的數字。"; return; }
      save.current = String(v); stu(); store(); closeModal(); showMap();
    }
    $("m-go").onclick = go; $("m-cancel").onclick = closeModal;
    inp.onkeydown = function (e) { if (e.key === "Enter") go(); };
    setTimeout(function () { inp.focus(); inp.select(); }, 50);
  }

  /* ---------------- 匯出全部同學的成績 ---------------- */
  var ERR_TAGS = ["短路", "沒有形成通路", "只亮一盞", "電池接反", "電池沒有串聯", "選了電池串聯", "只用一個電池", "選了燈泡串聯", "選了燈泡並聯"];
  // 有實際玩過（按過通電）的同學
  function playedKeys() {
    return Object.keys(save.students).filter(function (k) {
      var L = save.students[k].levels;
      return Object.keys(L).some(function (id) { return L[id].tries > 0 || L[id].cleared; });
    });
  }
  function exportSheets() {
    var keys = playedKeys().sort(function (a, b) { return (parseInt(a, 10) || 999) - (parseInt(b, 10) || 999); });
    var head1 = ["座號", "過關數", "總星星數", "總通電次數", "總花費秒數", "預測答對題數", "預測總題數", "用提示次數"];
    LEVELS.forEach(function (lv) { head1.push("第" + num(lv) + "關星星"); });
    LEVELS.forEach(function (lv) { head1.push("第" + num(lv) + "關通電次數"); });
    var head2 = ["座號", "關卡", "關卡名稱", "是否過關", "星星", "通電次數", "花費秒數", "預測答對題數", "預測題數", "用提示次數", "過關時間"].concat(ERR_TAGS.map(function (t) { return "錯誤：" + t; }));
    var sum = [head1], detail = [head2];
    keys.forEach(function (k) {
      var S = save.students[k], id = parseInt(k, 10) || k, t = [0, 0, 0, 0, 0, 0, 0], stars = [], tries = [];
      LEVELS.forEach(function (lv) {
        var r = S.levels[lv.id] || { cleared: false, stars: 0, tries: 0, timeMs: 0, errors: {}, predRight: 0, predTotal: 0, hints: 0 };
        var sec = r.cleared ? Math.round(r.timeMs / 1000) : "";
        t[0] += r.cleared ? 1 : 0; t[1] += r.stars; t[2] += r.tries; t[3] += sec || 0; t[4] += r.predRight; t[5] += r.predTotal; t[6] += r.hints;
        stars.push(r.stars); tries.push(r.tries);
        detail.push([id, num(lv), lv.title, r.cleared ? 1 : 0, r.stars, r.tries, sec, r.predRight, r.predTotal, r.hints, r.clearedAt || ""].concat(ERR_TAGS.map(function (e) { return r.errors[e] || 0; })));
      });
      sum.push([id].concat(t, stars, tries));
    });
    var note = [["欄位", "說明"], ["座號", "學生開始遊戲時輸入的號碼；「訪客」是沒有輸入座號時的紀錄"], ["是否過關", "1＝過關，0＝還沒過關"], ["星星", "0 到 3 顆；第 " + LEVELS.filter(function (lv) { return lv.id === 3; }).map(num)[0] + " 關要找到串聯、並聯兩種接法才有 3 顆"],
      ["通電次數", "按「通電！」的次數，只算到第一次過關為止"], ["花費秒數", "從進入關卡到第一次過關的秒數；還沒過關是空白"], ["預測", "第 " + LEVELS.filter(function (lv) { return lv.predict; }).map(num).join("、") + " 關通電前的預測題，只算到第一次過關為止"],
      ["錯誤：…", "各種錯誤出現的次數，只算到第一次過關為止"], ["匯出時間", stamp()]];
    return [{ name: "總表", rows: sum, widths: head1.map(function (h) { return Math.max(8, h.length * 2 + 2); }) },
            { name: "各關明細", rows: detail, widths: head2.map(function (h, i) { return i === 2 ? 30 : i === 10 ? 18 : Math.max(8, h.length * 2 + 2); }) },
            { name: "欄位說明", rows: note, widths: [14, 70] }];
  }
  function exportExcel() {
    var d = stamp().replace(/[-: ]/g, "").slice(0, 12);
    Xlsx.download(exportSheets(), "幫小鎮點亮燈_成績_" + d + ".xlsx");
  }

  /* ---------------- 學習紀錄 ---------------- */
  var recordFrom = "s-title";
  function showRecord(from) {
    recordFrom = from;
    var h = "<tr><th>關卡</th><th>過關</th><th>星星</th><th>通電次數</th><th>花費時間</th><th>預測答對</th><th>用過提示</th><th>出現過的錯誤</th></tr>";
    LEVELS.forEach(function (lv) {
      var r = rec(lv.id);
      var errs = Object.keys(r.errors).map(function (k) { return esc(k) + " ×" + r.errors[k]; }).join("、") || "—";
      var t = r.cleared ? Math.floor(r.timeMs / 60000) + " 分 " + Math.round(r.timeMs % 60000 / 1000) + " 秒" : "—";
      h += '<tr><td class="left">' + num(lv) + "　" + esc(lv.title) + "</td><td>" + (r.cleared ? "✓" : "—") + "</td><td>" + (r.stars || "—") + "</td><td>" + (r.tries || "—") +
        "</td><td>" + t + "</td><td>" + (r.predTotal ? r.predRight + " / " + r.predTotal : "—") + "</td><td>" + (r.hints || "—") + '</td><td class="left">' + errs + "</td></tr>";
    });
    $("rec-table").innerHTML = h;
    $("rec-title").textContent = who() + "的學習紀錄";
    var n = playedKeys().length;
    $("rec-count").textContent = "這台裝置目前有 " + n + " 位同學的紀錄。";
    $("btn-export").disabled = n === 0;
    $("chk-unlock").checked = !!save.unlockAll;
    show("s-record");
  }

  /* ---------------- 關卡狀態 ---------------- */
  var cur = null;     // 目前關卡的狀態
  var drag = null;    // 正在拖曳的東西
  var seq = 0;        // 用來取消過時的延遲動作

  function startLevel(i) {
    var lv = LEVELS[i];
    seq++;
    cur = {
      i: i, lv: lv, comps: lv.comps.map(function (c) { return { id: c.id, type: c.type, x: c.x, y: c.y, rot: 0 }; }),
      wires: [], undo: [], powered: false, result: null, broken: [], selected: null, pulse: false,
      t0: Date.now(), tries: 0, busy: false
    };
    $("lv-title").textContent = "第 " + num(lv) + " 關　" + lv.title;
    $("client-img").src = ASSETS[lv.client];
    $("client-name").textContent = lv.clientName;
    $("story").textContent = lv.story;
    renderGoals(null);
    feedback("info", "用電線把零件接起來，再按「通電！」試試看。");
    buildComps();
    render();
    show("s-play");
  }

  function renderGoals(flags) {
    $("goals").innerHTML = cur.lv.goals.map(function (g, k) {
      var c = flags ? (flags[k] ? "yes" : "no") : "";
      return '<li class="' + c + '"><i></i><span>' + esc(g) + "</span></li>";
    }).join("");
  }
  function feedback(kind, html) { var f = $("feedback"); f.className = "feedback " + kind; f.innerHTML = html; }

  /* ---------------- 畫工作檯 ---------------- */
  function comp(id) { for (var k = 0; k < cur.comps.length; k++) if (cur.comps[k].id === id) return cur.comps[k]; }
  var BAT_W = TYPES.battery.w; // 兩個電池頭尾相接時，中心相距一個電池的寬度
  // 電池在左邊、右邊的接點名稱（調轉方向後會互換）
  function sideTerm(c, right) { return c.id + ":" + ((right ? 1 : -1) * (c.rot ? -1 : 1) > 0 ? "b" : "a"); }
  // 找出頭尾相接的電池：回傳 [{a:左邊電池的右接點, b:右邊電池的左接點, x, y}]
  function joints() {
    var out = [], bats = cur.comps.filter(function (c) { return c.type === "battery"; });
    bats.forEach(function (L) {
      bats.forEach(function (R) {
        if (L !== R && Math.abs(R.y - L.y) < 1 && Math.abs(R.x - L.x - BAT_W) < 1)
          out.push({ a: sideTerm(L, true), b: sideTerm(R, false), x: (L.x + R.x) / 2, y: L.y });
      });
    });
    return out;
  }
  function jointSig() { return joints().map(function (j) { return j.a + "=" + j.b; }).join(","); }
  // 通電計算用的全部連接：玩家接的電線＋電池直接相接的地方
  function allWires() { return cur.wires.concat(joints().map(function (j) { return { a: j.a, b: j.b }; })); }
  function termPos(t) {
    var js = joints();
    for (var k = 0; k < js.length; k++) if (js[k].a === t || js[k].b === t) return { x: js[k].x, y: js[k].y };
    var p = t.split(":"), c = comp(p[0]), o = TYPES[c.type][p[1]], s = c.rot ? -1 : 1;
    return { x: c.x + o[0] * s, y: c.y + o[1] * s };
  }
  // 電線的形狀：一般是直線；接在同一個零件兩端的電線畫成繞到下方的弧線，才不會被零件擋住
  function linkPath(a, b, off) {
    var p = termPos(a), q = termPos(b), dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
    var ox = -dy / len * off, oy = dx / len * off;
    var d = "M" + (p.x + ox).toFixed(1) + " " + (p.y + oy).toFixed(1);
    if (a.split(":")[0] === b.split(":")[0]) d += "Q" + ((p.x + q.x) / 2).toFixed(1) + " " + (Math.max(p.y, q.y) + 150 + Math.abs(off)).toFixed(1) + " ";
    else d += "L";
    return d + (q.x + ox).toFixed(1) + " " + (q.y + oy).toFixed(1);
  }
  function allTerms() {
    var a = [];
    cur.comps.forEach(function (c) { a.push(c.id + ":a", c.id + ":b"); });
    return a;
  }

  function buildComps() {
    var g = $("g-comps"); g.innerHTML = "";
    cur.comps.forEach(function (c) {
      var T = TYPES[c.type];
      var im = el("image", { "class": "comp", "data-comp": c.id, width: T.w, height: T.h }, g);
      im.setAttribute("href", ASSETS[c.type === "battery" ? "battery" : "bulb_off"]);
      c.el = im; c.img = "";
    });
  }

  function render() {
    var r = cur.powered ? cur.result : null;
    // 零件
    cur.comps.forEach(function (c) {
      var T = TYPES[c.type];
      c.el.setAttribute("x", c.x - T.w / 2); c.el.setAttribute("y", c.y - T.h / 2);
      if (c.rot) c.el.setAttribute("transform", "rotate(180 " + c.x + " " + c.y + ")"); else c.el.removeAttribute("transform");
      if (c.type === "bulb") {
        var key = "bulb_off";
        if (cur.broken.indexOf(c.id) >= 0) key = "bulb_broken";
        else if (r && !r.short) r.bulbs.forEach(function (b) { if (b.id === c.id) key = BULB_IMG[b.level]; });
        if (c.img !== key) { c.el.setAttribute("href", ASSETS[key]); c.img = key; }
      }
    });
    // 電線
    var gw = $("g-wires"); gw.innerHTML = "";
    cur.wires.forEach(function (w, i) {
      var d = linkPath(w.a, w.b, 0);
      var hot = r && r.short && Math.abs(r.wireI[i]) > 2; // 短路時，電流很大的電線會發燙
      el("path", { "class": "wire-out", d: d }, gw);
      el("path", { "class": "wire-in" + (hot ? " hot" : ""), d: d }, gw);
      el("path", { "class": "wire-hit", "data-wire": i, d: d }, gw);
    });
    // 電流（每一條通路一種顏色）
    var gf = $("g-flow"); gf.innerHTML = "";
    if (r && !r.short) {
      var n = r.loops.length;
      r.loops.forEach(function (loop, k) {
        var off = (k - (n - 1) / 2) * 13, d = "";
        loop.forEach(function (s) {
          if (s.kind === "wire") d += linkPath(s.from, s.to, off);
          else { var p = termPos(s.from), q = termPos(s.to); d += "M" + p.x + " " + p.y + "L" + q.x + " " + q.y; }
        });
        el("path", { "class": "flow-bg", d: d }, gf);
        el("path", { "class": "flow", d: d, stroke: FLOW_COLORS[k % FLOW_COLORS.length] }, gf);
      });
    }
    // 接點
    var gt = $("g-terms"); gt.innerHTML = "";
    var used = {};
    var joined = {};
    allWires().forEach(function (w) { used[w.a] = used[w.b] = true; });
    joints().forEach(function (j) { joined[j.a] = joined[j.b] = true; });
    allTerms().forEach(function (t) {
      var p = termPos(t), parts = t.split(":"), T = TYPES[comp(parts[0]).type];
      var cls = "term" + (joined[t] ? " joined" : "") + (cur.selected === t ? " selected" : "") + (drag && drag.near === t ? " near" : "") + (cur.pulse && !used[t] ? " pulse" : "");
      var g = el("g", { "class": cls }, gt);
      el("circle", { "class": "term-dot", cx: p.x, cy: p.y, r: joined[t] ? 13 : 19 }, g);
      var lab = joined[t] ? "" : T["l" + parts[1]];
      if (lab) el("text", { "class": "term-label", x: p.x, y: p.y + 1 }, g).textContent = lab;
      el("circle", { "class": "term-hit", "data-term": t, cx: p.x, cy: p.y, r: 36 }, g);
    });
    // 電池出力（電池並聯關）：通電後在每個電池下方標出它出了多少力
    if (r && !r.short && cur.lv.batteryLoad) {
      r.batteries.forEach(function (bt) {
        var c = comp(bt.id), x = bt.I / Sim.I0;
        var t = x < 0.08 ? ["沒有出力", "none"] : x < 0.75 ? ["輕鬆（出一半的力）", "easy"] : x < 1.5 ? ["正常出力", "normal"] : ["很吃力（用得很快）", "hard"];
        el("text", { "class": "bat-load " + t[1], x: c.x, y: Math.min(590, c.y + TYPES.battery.h / 2 + 34) }, gt).textContent = t[0];
      });
    }
    // 用電量
    var ratio = r && !r.short ? r.totalRatio : r && r.short ? 8 : 0;
    $("meter-fill").style.width = Math.min(100, Math.sqrt(ratio / 8) * 100) + "%"; // 用開根號，讓小的用電量也看得出差別
    $("btn-undo").disabled = cur.undo.length === 0;
    $("btn-clear").disabled = cur.wires.length === 0;
  }

  /* ---------------- 接線操作 ---------------- */
  function svgPoint(e) {
    var s = $("stage"), pt = s.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    var p = pt.matrixTransform(s.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  }
  function nearestTerm(p, except, maxD) {
    var best = null, bd = maxD;
    allTerms().forEach(function (t) {
      if (t === except) return;
      var q = termPos(t), d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bd) { bd = d; best = t; }
    });
    return best;
  }
  function powerOff() {
    seq++;
    cur.powered = false; cur.result = null; cur.broken = []; cur.pulse = false; cur.busy = false;
    $("btn-power").disabled = false;
    renderGoals(null);
  }
  function pushUndo() { cur.undo.push(JSON.stringify(cur.wires)); if (cur.undo.length > 40) cur.undo.shift(); }
  function addWire(a, b) {
    if (a === b) return;
    var dup = cur.wires.some(function (w) { return (w.a === a && w.b === b) || (w.a === b && w.b === a); });
    if (dup) return;
    pushUndo(); cur.wires.push({ a: a, b: b }); powerOff(); Sound.play("connect");
  }
  function removeWire(i) { pushUndo(); cur.wires.splice(i, 1); powerOff(); Sound.play("remove"); }

  function onDown(e) {
    if (!cur || cur.busy) return;
    var t = e.target, p = svgPoint(e);
    if (t.getAttribute("data-term")) {
      var id = t.getAttribute("data-term");
      if (cur.selected && cur.selected !== id) { addWire(cur.selected, id); cur.selected = null; render(); return; }
      cur.selected = id; Sound.play("tap");
      drag = { type: "wire", from: id, start: p, moved: false, near: null };
      drag.line = el("line", { "class": "rubber", x1: termPos(id).x, y1: termPos(id).y, x2: p.x, y2: p.y }, $("g-top"));
      render();
    } else if (t.hasAttribute("data-wire")) {
      cur.selected = null; removeWire(+t.getAttribute("data-wire")); render();
    } else if (t.getAttribute("data-comp")) {
      var c = comp(t.getAttribute("data-comp"));
      cur.selected = null;
      drag = { type: "comp", c: c, dx: c.x - p.x, dy: c.y - p.y, start: p, moved: false, sig: jointSig() };
      render();
    } else { cur.selected = null; render(); }
    e.preventDefault();
  }
  function onMove(e) {
    if (!drag) return;
    var p = svgPoint(e);
    if (drag.type === "wire") {
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 14) drag.moved = true;
      drag.line.setAttribute("x2", p.x); drag.line.setAttribute("y2", p.y);
      var n = drag.moved ? nearestTerm(p, drag.from, 48) : null;
      if (n !== drag.near) { drag.near = n; render(); }
    } else {
      if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 10) return; // 還沒真的拖動（可能只是點一下）
      drag.moved = true;
      var c = drag.c;
      c.x = Math.max(125, Math.min(875, p.x + drag.dx));
      c.y = Math.max(105, Math.min(500, p.y + drag.dy));
      if (c.type === "battery") { // 靠近另一個電池的頭或尾，就吸過去直接相接
        cur.comps.forEach(function (o) {
          if (o === c || o.type !== "battery" || Math.abs(c.y - o.y) > 42) return;
          [-1, 1].forEach(function (side) {
            var tx = o.x + side * BAT_W;
            if (Math.abs(c.x - tx) < 42 && tx >= 125 && tx <= 875) { c.x = tx; c.y = o.y; }
          });
        });
      }
      var sig = jointSig();
      if (sig !== drag.sig) { if (sig.length > drag.sig.length) Sound.play("snap"); drag.sig = sig; powerOff(); }
      render();
    }
    e.preventDefault();
  }
  function onUp(e) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.type === "wire") {
      d.line.remove();
      var p = svgPoint(e), n = d.moved ? nearestTerm(p, d.from, 48) : null;
      if (n) { addWire(d.from, n); cur.selected = null; }
      else if (d.moved) cur.selected = null; // 拖到空白處：取消
      // 沒有拖動：保持選取，等玩家點第二個接點
    } else if (!d.moved && d.c.type === "battery") {
      d.c.rot = d.c.rot ? 0 : 180; // 點一下電池：調轉方向
      // 電線留在原來的位置（像電池盒一樣），所以接在這個電池上的電線要換到另一極
      var A = d.c.id + ":a", B = d.c.id + ":b";
      var swap = function (t) { return t === A ? B : t === B ? A : t; };
      var swapAll = function (ws) { ws.forEach(function (w) { w.a = swap(w.a); w.b = swap(w.b); }); return ws; };
      swapAll(cur.wires);
      cur.undo = cur.undo.map(function (u) { return JSON.stringify(swapAll(JSON.parse(u))); });
      powerOff(); Sound.play("flip");
    }
    render();
  }

  /* ---------------- 通電與判定 ---------------- */
  function logError(tag) {
    var r = rec(cur.lv.id);
    if (!r.cleared && tag) { r.errors[tag] = (r.errors[tag] || 0) + 1; store(); }
  }
  function onPower() {
    if (!cur || cur.busy) return;
    cur.selected = null;
    if (!cur.wires.length && !joints().length) { feedback("info", "還沒有接電線喔！先點一個圓形接點，再點另一個接點，就能接上一條電線。"); return; }
    var r = Sim.analyze(cur.comps, allWires());
    var pd = cur.lv.predict;
    if (pd && pd.when(r)) {
      var h = '<p class="msg">' + esc(pd.q) + '</p><div class="options">';
      pd.options.forEach(function (o, k) { h += '<button class="btn" data-opt="' + k + '">' + esc(o.label) + "</button>"; });
      modal(h + "</div>");
      Array.prototype.forEach.call($("modal-box").querySelectorAll("[data-opt]"), function (b) {
        b.onclick = function () { closeModal(); energize(r, pd.options[+b.getAttribute("data-opt")]); };
      });
    } else energize(r, null);
  }

  function energize(r, guess) {
    var my = ++seq, lv = cur.lv, R = rec(lv.id);
    cur.tries++;
    if (!R.cleared) { R.tries++; store(); }
    cur.powered = true; cur.result = r; cur.broken = []; cur.pulse = false;
    render();
    Sound.play(r.short ? "short" : r.litCount ? "light" : "power");
    if (r.short) {
      logError("短路");
      var sm = lv.shortMsg && lv.shortMsg(r);
      feedback("warn", '<img class="warn-icon" src="' + ASSETS.warn_short + '" alt="">' + (sm ? esc(sm) : "短路了！電沒有經過燈泡，就從電池的一端直接流回另一端，電線和電池會發燙，非常危險。真的電池千萬不可以這樣接！請拆掉那條電線。"));
      return;
    }
    var predHtml = "";
    if (guess) {
      var right = !!guess.test(r);
      if (!R.cleared) { R.predTotal++; if (right) R.predRight++; store(); }
      predHtml = '<span class="pred">你的預測「' + esc(guess.label) + "」：" + (right ? "猜對了！" : "和結果不一樣，想一想為什麼。") + "</span>";
    }
    function judge() {
      if (my !== seq) return;
      cur.busy = false; $("btn-power").disabled = false;
      var v = lv.check(r);
      renderGoals(v.goals);
      var legend = "";
      if (cur.result.loops.length) {
        legend = '<span class="legend">移動的小圓點是電流：';
        cur.result.loops.forEach(function (_, k) { legend += '<b style="background:' + FLOW_COLORS[k % FLOW_COLORS.length] + '"></b>第 ' + (k + 1) + " 條通路"; });
        legend += "</span>";
      }
      if (v.pass) {
        feedback("ok", esc(v.msg) + predHtml + legend);
        setTimeout(function () { if (my === seq) { Sound.play("success"); success(v); } }, 1500);
      } else {
        logError(v.tag); Sound.play("fail");
        cur.pulse = v.tag === "沒有形成通路" || v.tag === "只亮一盞";
        feedback("bad", esc(v.msg) + predHtml + legend);
        render();
      }
    }
    if (lv.breakTest && r.allLit) {
      // 推論關、挑戰關：先亮起來，再讓其中一盞燈壞掉
      cur.busy = true; $("btn-power").disabled = true;
      feedback("info", "兩盞燈都亮了。注意看……");
      setTimeout(function () {
        if (my !== seq) return;
        var bulbs = cur.comps.filter(function (c) { return c.type === "bulb"; });
        var bk = bulbs[Math.floor(Math.random() * bulbs.length)].id;
        cur.broken = [bk];
        cur.result = Sim.run(cur.comps, allWires(), [bk]); Sound.play("crack");
        render();
        feedback("warn", "啪！一盞燈壞掉了！");
        setTimeout(judge, 1500);
      }, 1700);
    } else setTimeout(judge, 500);
  }

  function success(v) {
    var lv = cur.lv, R = rec(lv.id), first = !R.cleared;
    var stars = cur.tries <= 2 ? 3 : cur.tries <= 4 ? 2 : 1;
    var other = null;
    if (v.found) { // 第 3 關：兩種接法都找到才有 3 顆星
      stu().found3[v.found] = true;
      var both = stu().found3.series && stu().found3.parallel;
      stars = both ? 3 : 2;
      if (!both) other = v.found === "series" ? "並聯" : "串聯";
    }
    if (first) { R.cleared = true; R.timeMs = Date.now() - cur.t0; R.clearedAt = stamp(); }
    R.stars = Math.max(R.stars, stars);
    store();
    var h = "<h2>過關！</h2>" + starsHtml(stars) + '<p class="msg">' + esc(v.msg) + "</p>";
    if (lv.compare) {
      var im = function (k) { return '<img src="' + ASSETS[k] + '" alt="">'; };
      h += '<div class="compare"><div><b>燈泡串聯</b>' + im("bulb_dim") + im("bulb_dim") + "<br>1 條通路<br>比較暗・比較省電</div><div><b>燈泡並聯</b>" + im("bulb_on") + im("bulb_on") + "<br>2 條通路<br>比較亮・比較耗電</div></div>";
    }
    if (lv.compareBat) {
      var bi = function (k) { return '<img src="' + ASSETS[k] + '" alt="">'; };
      h += '<div class="compare"><div><b>電池串聯</b>' + bi("bulb_bright") + "<br>＋接－<br>燈比較亮・電池用得快</div><div><b>電池並聯</b>" + bi("bulb_on") + "<br>＋接＋、－接－<br>亮度差不多・電池用得久</div></div>";
    }
    h += '<div class="learn"><b>學到了：</b>' + esc(lv.learn) + "</div>";
    if (other) h += '<p class="note">還有另一種接法也能讓兩盞燈都亮喔！兩種都找到，就能拿到 3 顆星。</p>';
    h += '<div class="btn-row">';
    if (other) h += '<button class="btn primary" id="m-other">試試另一種接法</button>';
    h += '<button class="btn" id="m-stay">留在這一關</button>';
    h += '<button class="btn' + (other ? "" : " primary") + '" id="m-next">' + (cur.i < LEVELS.length - 1 ? "下一關" : "完成！") + "</button></div>";
    modal(h);
    $("m-stay").onclick = closeModal;
    $("m-next").onclick = function () { closeModal(); if (cur.i < LEVELS.length - 1) startLevel(cur.i + 1); else show("s-finish"); };
    if (other) $("m-other").onclick = function () {
      closeModal(); pushUndo(); cur.wires = []; powerOff(); cur.tries = 0;
      feedback("info", "還有沒有別的接法，也能讓兩盞燈都亮？這次試試「燈泡" + other + "」。"); render();
    };
  }

  /* ---------------- 按鈕 ---------------- */
  function init() {
    Array.prototype.forEach.call(document.querySelectorAll("img[data-asset]"), function (im) { im.src = ASSETS[im.getAttribute("data-asset")]; });
    Array.prototype.forEach.call(document.querySelectorAll(".screen.town"), function (s) { s.style.backgroundImage = 'url("' + ASSETS.bg_town + '")'; });
    $("board-bg").setAttribute("href", ASSETS.bg_board);
    Object.keys(ASSETS).forEach(function (k) { var i = new Image(); i.src = ASSETS[k]; }); // 先把圖片讀進來，切換時才不會閃

    $("btn-start").onclick = askNumber;
    $("btn-export").onclick = exportExcel;
    $("btn-record").onclick = function () { showRecord("s-title"); };
    $("btn-map-home").onclick = function () { show("s-title"); };
    $("btn-map-record").onclick = function () { showRecord("s-map"); };
    $("btn-rec-back").onclick = function () { if (recordFrom === "s-map") showMap(); else show(recordFrom); };
    $("btn-fin-map").onclick = showMap;
    $("btn-fin-record").onclick = function () { showRecord("s-finish"); };
    $("btn-back").onclick = function () { seq++; showMap(); };
    $("btn-speak").onclick = function () { speak(cur.lv.story); };
    $("btn-power").onclick = onPower;
    $("btn-undo").onclick = function () { if (cur.busy || !cur.undo.length) return; cur.wires = JSON.parse(cur.undo.pop()); cur.selected = null; powerOff(); render(); };
    $("btn-clear").onclick = function () { if (cur.busy || !cur.wires.length) return; pushUndo(); cur.wires = []; cur.selected = null; powerOff(); render(); };
    $("btn-hint").onclick = function () {
      var R = rec(cur.lv.id); if (!R.cleared) { R.hints++; store(); }
      modal('<img src="' + ASSETS.electrician + '" alt="" style="height:110px"><p class="msg">' + esc(cur.lv.hint) + '</p><div class="btn-row"><button class="btn primary" id="m-ok">知道了</button></div>');
      $("m-ok").onclick = closeModal;
    };
    $("chk-unlock").onchange = function () { save.unlockAll = this.checked; store(); };
    $("btn-reset").onclick = function () {
      modal('<p class="msg">要清除這台裝置上「所有同學」的紀錄嗎？清除後無法復原，請先確認已經匯出成績。</p><div class="btn-row"><button class="btn danger" id="m-yes">清除</button><button class="btn primary" id="m-no">取消</button></div>');
      $("m-no").onclick = closeModal;
      $("m-yes").onclick = function () { closeModal(); save = { students: {}, current: null, unlockAll: false, mute: save.mute }; store(); showRecord(recordFrom); };
    };

    Sound.setMuted(!!save.mute);
    function muteLabel() { $("btn-mute").textContent = "音效：" + (Sound.isMuted() ? "關" : "開"); }
    muteLabel();
    $("btn-mute").onclick = function () { save.mute = !Sound.isMuted(); Sound.setMuted(save.mute); store(); muteLabel(); };
    document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("button"); if (b && b.id !== "btn-power") Sound.play("click"); });

    var stage = $("stage");
    stage.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", function () { if (drag && drag.line) drag.line.remove(); drag = null; if (cur) render(); });
    stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  }
  init();

  // 給測試用（在瀏覽器主控台可以查看）
  window.__game = { exportSheets: exportSheets, askNumber: askNumber, get cur() { return cur; }, get save() { return save; }, startLevel: startLevel, addWire: function (a, b) { addWire(a, b); render(); }, power: onPower };
})();
