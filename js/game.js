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
  var FLOW_SEC = 0.7; // 一個電池接一個燈泡時，小圓點前進一格要幾秒；電流越大，秒數越短（跑越快）
  var FLOW_CONTRAST = 1.5; // 快慢的對比：1＝和電流成正比；數字越大，快慢差別越明顯（1.5 時，電流 2 倍約快 2.7 倍）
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
    ["s-title", "s-intro", "s-map", "s-play", "s-record", "s-finish"].forEach(function (s) { $(s).hidden = s !== id; });
    window.scrollTo(0, 0);
    closeSay(); closeBrief();
    $("tour").hidden = true; window.onresize = window.onscroll = null;
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(SVG, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function rich(s) { return esc(s).replace(/\*([^*]+)\*/g, '<b class="key">$1</b>'); } // *關鍵詞* 變成藍色粗體
  function starsHtml(n) {
    var h = '<div class="stars">';
    for (var i = 1; i <= 3; i++) h += '<img src="' + ASSETS[i <= n ? "star_on" : "star_off"] + '" alt="">';
    return h + "</div>";
  }
  // 語音讀不出「－」，所以朗讀時把符號換成「正極、負極」（畫面上的文字不變）
  function toSpeech(text) {
    return text.replace(/正極（＋）/g, "正極").replace(/負極（－）/g, "負極").replace(/＋/g, "正極").replace(/－/g, "負極");
  }
  function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(toSpeech(text));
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
      save.current = String(v); stu(); store(); closeModal();
      if (!stu().intro && !Object.keys(stu().levels).length) showIntro(0); else showMap(); // 第一次遊玩：先聽老師傅說明
    }
    $("m-go").onclick = go; $("m-cancel").onclick = closeModal;
    inp.onkeydown = function (e) { if (e.key === "Enter") go(); };
    setTimeout(function () { inp.focus(); inp.select(); }, 50);
  }

  /* ---------------- 前導說明與操作教學 ---------------- */
  function showIntro(p) {
    var last = p === INTRO.length - 1;
    $("intro-text").textContent = INTRO[p];
    $("intro-btns").innerHTML = last
      ? '<button class="btn primary" id="i-yes">需要，請教我</button><button class="btn" id="i-no">不需要，直接開始</button>'
      : (p ? '<button class="btn" id="i-prev">上一頁</button>' : "") + '<button class="btn primary" id="i-next">下一頁</button>';
    if (last) {
      $("i-yes").onclick = function () { stopSpeak(); stu().intro = true; store(); startTutorial(); };
      $("i-no").onclick = function () { stopSpeak(); stu().intro = true; stu().tut = "不需要"; store(); startLevel(0); };
    } else {
      $("i-next").onclick = function () { stopSpeak(); showIntro(p + 1); };
      if (p) $("i-prev").onclick = function () { stopSpeak(); showIntro(p - 1); };
    }
    show("s-intro");
  }
  function stopSpeak() { if (window.speechSynthesis) window.speechSynthesis.cancel(); }

  function startTutorial() {
    if (stu().tut !== "做完") { stu().tut = "未完成"; store(); }
    openBoard(TUTORIAL, -1);
    cur.tut = 0; cur.tutNote = null;
    panelFeedback("info", "");
    tutShow();
    render();
    showTour(0);
  }
  // 畫面介紹：遮住其他地方，只照亮委託區、說明區，老師傅在旁邊說明
  function showTour(p) {
    var t = TOUR[p], last = p === TOUR.length - 1, lv = LEVELS[0];
    stopSpeak();
    if (p === 0) { // 先放上第 1 關的委託當例子，介紹完再換回教學內容
      $("client-img").src = ASSETS[lv.client]; $("client-name").textContent = lv.clientName;
      $("story").innerHTML = rich(lv.story); $("btn-speak").textContent = "聽委託";
      $("goals-title").textContent = "過關條件";
      $("goals").innerHTML = lv.goals.map(function (g) { return "<li><i></i><span>" + esc(g) + "</span></li>"; }).join("");
      panelFeedback("info", "用電線把零件接起來，再按「通電！」試試看。");
    }
    $("tour-name").innerHTML = rich("老師傅說：這裡是*" + t.name + "*");
    $("tour-text").innerHTML = rich(t.text);
    $("tour-prev").hidden = p === 0;
    $("tour-next").textContent = last ? "知道了，開始練習" : "下一個";
    $("tour-speak").onclick = function () { speak($("tour-text").textContent); };
    $("tour-prev").onclick = function () { showTour(p - 1); };
    $("tour-next").onclick = function () { if (last) endTour(); else showTour(p + 1); };
    $("tour").hidden = false;
    $(t.area[0]).scrollIntoView({ block: "nearest" });
    placeTour(t);
    window.onresize = window.onscroll = function () { placeTour(t); };
  }
  function placeTour(t) { // 亮框對準區域；說明放在右邊，右邊放不下（直式平板）就放下面
    var x1 = 1e9, y1 = 1e9, x2 = 0, y2 = 0, W = window.innerWidth, H = window.innerHeight, box = $("tour-box");
    t.area.forEach(function (id) { var r = $(id).getBoundingClientRect(); x1 = Math.min(x1, r.left); y1 = Math.min(y1, r.top); x2 = Math.max(x2, r.right); y2 = Math.max(y2, r.bottom); });
    x1 -= 8; y1 -= 8; x2 += 8; y2 += 8;
    var hole = $("tour-hole").style;
    hole.left = x1 + "px"; hole.top = y1 + "px"; hole.width = x2 - x1 + "px"; hole.height = y2 - y1 + "px";
    var side = W - x2 >= 400;
    box.style.width = Math.min(520, side ? W - x2 - 50 : W - 32) + "px";
    var w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = (side ? x2 + 26 : Math.max(16, (W - w) / 2)) + "px";
    box.style.top = Math.max(12, Math.min(H - h - 12, side ? (y1 + y2 - h) / 2 : y2 + 24)) + "px";
  }
  function endTour() {
    $("tour").hidden = true; window.onresize = window.onscroll = null; stopSpeak();
    panelFeedback("info", "");
    $("s-play").classList.add("tut-go"); // 練習時，老師傅改到工作檯上說明，左邊只留學習清單
    tutShow();
    window.onresize = placeTalk;
  }
  function tutNow() { return cur && cur.tut != null ? TUTORIAL.steps[cur.tut] : null; }
  // 教學中，目前這一步是否允許做某個動作（不在教學中：一律允許）
  function tutAllow(on) { var st = tutNow(); return !st || st.on === on; }
  function tutShow() {
    var st = tutNow(), note = cur.tutNote;
    $("talk-note").className = note ? note.kind : ""; $("talk-note").innerHTML = note ? (note.kind === "ok" ? "✓ " : "") + note.html : "";
    $("talk-do").textContent = st.banner; $("talk-text").textContent = st.text;
    $("talk").hidden = !$("s-play").classList.contains("tut-go");
    placeTalk();
    renderGoals(null);
    $("btn-hint").classList.toggle("glow", tutNow().on === "hint");
    $("btn-power").classList.toggle("glow", tutNow().on === "power");
  }
  // 老師傅的說明貼在工作檯上方中央，大小跟著工作檯縮放
  function placeTalk() {
    if ($("talk").hidden) return;
    var m = $("stage").getScreenCTM(), w = $("stage").parentNode.getBoundingClientRect(), t = $("talk").style;
    t.left = m.e + 110 * m.a - w.left + "px"; t.top = m.f + 20 * m.a - w.top + "px"; t.width = 780 * m.a + "px";
    t.fontSize = Math.max(13, 22 * m.a) + "px";
  }
  function tutDone(on) {
    var st = tutNow();
    if (!st || st.on !== on) return;
    if (cur.tut === TUTORIAL.steps.length - 1) { tutFinish(); return; }
    cur.tutNote = { kind: "ok", html: esc(st.done) };
    stopSpeak();
    cur.tut++;
    tutShow();
    render();
  }
  function tutFinish() {
    var fresh = !rec(LEVELS[0].id).cleared;
    stu().tut = "做完"; store(); Sound.play("success");
    modal('<h2>準備好了！</h2><img src="' + ASSETS.master + '" alt="" style="height:110px"><p class="msg">' + esc(TUTORIAL.finish) + '</p><div class="btn-row"><button class="btn" id="m-again">再練習一次</button><button class="btn primary" id="m-go">' + (fresh ? "接受第一個委託" : "回小鎮地圖") + "</button></div>");
    $("m-again").onclick = function () { closeModal(); startTutorial(); };
    $("m-go").onclick = function () { closeModal(); tutLeave(); };
  }
  function tutLeave() { seq++; if (rec(LEVELS[0].id).cleared) showMap(); else startLevel(0); }

  /* ---------------- 匯出全部同學的成績 ---------------- */
  var ERR_TAGS = ["短路", "沒有形成通路", "只亮一盞", "電池接反", "電池沒有串聯", "選了電池串聯", "只用一個電池", "選了燈泡串聯", "選了燈泡並聯"];
  // 有實際玩過（按過通電）的同學
  function playedKeys() {
    return Object.keys(save.students).filter(function (k) {
      var L = save.students[k].levels;
      return Object.keys(L).some(function (id) { return L[id].tries > 0 || L[id].cleared; });
    });
  }
  // 用白話描述學生這次的接法，方便對照預測（寫進「預測作答」工作表）
  function wiring(r) {
    var out = [], on = r.batteries.filter(function (b) { return Math.abs(b.I) / Sim.I0 > 0.08; }).length;
    if (r.batteries.length === 2) out.push(on === 2 ? (r.batParallel ? "電池並聯" : "電池串聯") : on === 1 ? "只用一個電池" : r.batOpposed ? "電池接反" : "沒有形成通路");
    if (r.bulbs.length === 2) out.push(r.topology === "series" ? "燈泡串聯" : r.topology === "parallel" ? "燈泡並聯" : r.litCount === 1 ? "只接通一盞燈" : "沒有形成通路");
    return out.filter(function (t, i) { return out.indexOf(t) === i; }).join("＋");
  }
  function addPick(R, kind, circuit, q, pick, answer, right) {
    (R.picks = R.picks || []).push({ kind: kind, tries: R.tries, circuit: circuit, q: q, pick: pick, answer: answer, right: right, at: stamp() });
  }
  function exportSheets() {
    var keys = playedKeys().sort(function (a, b) { return (parseInt(a, 10) || 999) - (parseInt(b, 10) || 999); });
    var head1 = ["座號", "過關數", "總星星數", "總通電次數", "總花費秒數", "預測答對題數", "預測總題數", "用提示次數", "操作教學"];
    LEVELS.forEach(function (lv) { head1.push("第" + num(lv) + "關星星"); });
    LEVELS.forEach(function (lv) { head1.push("第" + num(lv) + "關通電次數"); });
    var head2 = ["座號", "關卡", "關卡名稱", "是否過關", "星星", "通電次數", "花費秒數", "預測答對題數", "預測題數", "用提示次數", "過關時間"].concat(ERR_TAGS.map(function (t) { return "錯誤：" + t; }));
    var sum = [head1], detail = [head2];
    var picks = [["座號", "關卡", "關卡名稱", "題型", "第幾次通電", "學生的接法", "題目", "學生選的答案", "實際結果", "是否答對", "作答時間"]];
    keys.forEach(function (k) {
      var S = save.students[k], id = parseInt(k, 10) || k, t = [0, 0, 0, 0, 0, 0, 0], stars = [], tries = [];
      LEVELS.forEach(function (lv) {
        var r = S.levels[lv.id] || { cleared: false, stars: 0, tries: 0, timeMs: 0, errors: {}, predRight: 0, predTotal: 0, hints: 0 };
        var sec = r.cleared ? Math.round(r.timeMs / 1000) : "";
        t[0] += r.cleared ? 1 : 0; t[1] += r.stars; t[2] += r.tries; t[3] += sec || 0; t[4] += r.predRight; t[5] += r.predTotal; t[6] += r.hints;
        stars.push(r.stars); tries.push(r.tries);
        detail.push([id, num(lv), lv.title, r.cleared ? 1 : 0, r.stars, r.tries, sec, r.predRight, r.predTotal, r.hints, r.clearedAt || ""].concat(ERR_TAGS.map(function (e) { return r.errors[e] || 0; })));
      });
      LEVELS.forEach(function (lv) {
        ((S.levels[lv.id] || {}).picks || []).forEach(function (p) { picks.push([id, num(lv), lv.title, p.kind, p.tries, p.circuit, p.q, p.pick, p.answer, p.right ? 1 : 0, p.at]); });
      });
      sum.push([id].concat(t, S.tut || "—", stars, tries));
    });
    var note = [["欄位", "說明"], ["座號", "學生開始遊戲時輸入的號碼；「訪客」是沒有輸入座號時的紀錄"], ["是否過關", "1＝過關，0＝還沒過關"], ["星星", "0 到 3 顆；第 " + LEVELS.filter(function (lv) { return lv.id === 3; }).map(num)[0] + " 關要找到串聯、並聯兩種接法才有 3 顆"],
      ["通電次數", "按「通電！」的次數，只算到第一次過關為止"], ["花費秒數", "從進入關卡到第一次過關的秒數；還沒過關是空白"], ["預測", "第 " + LEVELS.filter(function (lv) { return lv.predict; }).map(num).join("、") + " 關的預測題，包括通電前的預測，以及第 " + LEVELS.filter(function (lv) { return lv.after; }).map(num).join("、") + " 關過關後的延伸預測；重玩已過關的關卡不列入"],
      ["預測作答", "每答一題一列，可以看到學生選了哪個答案。題型「通電前」是接好電路、通電之前的預測；「延伸」是第一次過關後的延伸預測。是否答對：1＝答對，0＝答錯"],
      ["操作教學", "做完＝完成老師傅的教學；未完成＝開始了但沒有做完；不需要＝選擇直接開始；—＝沒有紀錄"],
      ["錯誤：…", "各種錯誤出現的次數，只算到第一次過關為止"], ["匯出時間", stamp()]];
    return [{ name: "總表", rows: sum, widths: head1.map(function (h) { return Math.max(8, h.length * 2 + 2); }) },
            { name: "各關明細", rows: detail, widths: head2.map(function (h, i) { return i === 2 ? 30 : i === 10 ? 18 : Math.max(8, h.length * 2 + 2); }) },
            { name: "預測作答", rows: picks, widths: [8, 8, 30, 10, 12, 22, 60, 18, 18, 10, 18] },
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

  function startLevel(i) { openBoard(LEVELS[i], i); }

  /* ---------------- 自由操作專區：自己放電池和燈泡，不寫進學習紀錄 ---------------- */
  function isFree() { return !!cur && cur.lv === FREE; }
  function startFree() {
    openBoard(FREE, -1);
    freeIdle();
  }
  function freeIdle() { // 還沒通電，或剛改過電路：清掉上一次的結果
    $("kind").className = "kind"; $("kind").innerHTML = "<span>" + esc(FREE.idle) + "</span>";
    panelFeedback("info", esc(FREE.ready));
  }
  function countOf(type) { return cur.comps.filter(function (c) { return c.type === type; }).length; }
  function trayState() {
    ["battery", "bulb"].forEach(function (t) {
      var left = FREE.max - countOf(t), b = $("tray-" + t);
      b.classList.toggle("empty", left <= 0);
      b.querySelector("small").textContent = left > 0 ? "還可以放 " + left + " 個" : "都放上去了";
    });
    $("btn-empty").disabled = !cur.comps.length;
  }
  // 放一個新零件；沒有指定位置時，自動找一個空位
  function addComp(type, at) {
    if (countOf(type) >= FREE.max) return;
    var pre = type === "battery" ? "B" : "L", n = 1;
    while (comp(pre + n)) n++;
    if (!at) {
      var T = TYPES[type];
      var s = FREE.slots[type].filter(function (p) {
        return !cur.comps.some(function (c) { var C = TYPES[c.type]; return Math.abs(c.x - p[0]) < (T.w + C.w) / 2 + 30 && Math.abs(c.y - p[1]) < (T.h + C.h) / 2 + 4; });
      })[0] || FREE.slots[type][0];
      at = { x: s[0], y: s[1] };
    }
    pushUndo();
    var c = { id: pre + n, type: type, x: 500, y: 300, rot: 0 };
    cur.comps.push(c); moveComp(c, at.x, at.y);
    cur.selected = null; powerOff(); Sound.play("snap"); buildComps(); render();
  }
  function removeComp(c) {
    pushUndo();
    cur.comps = cur.comps.filter(function (o) { return o !== c; });
    cur.wires = cur.wires.filter(function (w) { return w.a.split(":")[0] !== c.id && w.b.split(":")[0] !== c.id; });
    cur.selected = null; powerOff(); Sound.play("remove"); buildComps();
  }
  function overPanel(e) { var r = $("tray").parentNode.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; }
  function overStage(e) { var r = $("stage").getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; }
  function ghost(type, e) { // type 是 null 時收起來
    var g = $("ghost"); g.hidden = !type;
    if (!type) return;
    var T = TYPES[type], k = $("stage").getScreenCTM().a;
    g.src = ASSETS[type === "battery" ? "battery" : "bulb_off"];
    g.style.width = T.w * k + "px"; g.style.height = T.h * k + "px";
    g.style.left = e.clientX - T.w * k / 2 + "px"; g.style.top = e.clientY - T.h * k / 2 + "px";
  }
  function endGhost() { ghost(null); $("tray").parentNode.classList.remove("drop"); }
  function onTrayDown(e) {
    var type = this.getAttribute("data-new");
    if (!isFree() || cur.busy || drag || e.button > 0) return;
    if (countOf(type) < FREE.max) drag = { type: "new", kind: type, start: { x: e.clientX, y: e.clientY }, moved: false };
    e.preventDefault();
  }
  // 判斷並顯示接法：電池串聯／並聯、燈泡串聯／並聯
  function freePower() {
    var bats = countOf("battery"), bulbs = countOf("bulb"), ws = allWires();
    if (!cur.comps.length) { say(rich("工作檯上還沒有零件。先從*零件放置區*拿電池和燈泡。"), [{ label: "知道了", primary: true }]); return; }
    if (!ws.length) { say("還沒有接電線喔！先點一個圓形接點，再點另一個接點，就能接上一條電線。", [{ label: "知道了", primary: true }]); return; }
    var r = Sim.analyze(cur.comps, ws), box = $("kind");
    seq++; cur.powered = true; cur.result = r; cur.loopSigs = r.loops.map(loopSig); cur.pulse = !r.short && !r.litCount;
    Sound.play(r.short ? "short" : r.litCount ? "light" : "power");
    if (r.short) {
      box.className = "kind bad"; box.innerHTML = "<b>短路！</b>";
      panelFeedback("warn", '<img class="warn-icon" src="' + ASSETS.warn_short + '" alt="">短路了！電<b class="key">沒有經過燈泡</b>，就直接流回電池，電線和電池會發燙，非常危險。真的電池千萬不可以這樣接！');
    } else if (!r.litCount) {
      box.className = "kind bad"; box.innerHTML = "<b>燈沒有亮</b>";
      var flipped = bats === 2 && cur.comps.some(function (c) { // 把其中一個電池轉向就會亮，表示是電池接反了
        if (c.type !== "battery") return false;
        var sw = function (t) { return t === c.id + ":a" ? c.id + ":b" : t === c.id + ":b" ? c.id + ":a" : t; };
        var f = Sim.run(cur.comps, ws.map(function (w) { return { a: sw(w.a), b: sw(w.b) }; }), []);
        return !f.short && f.litCount > 0;
      });
      if (flipped) cur.pulse = false;
      panelFeedback("bad", rich(!bats ? "工作檯上還沒有*電池*。" : !bulbs ? "工作檯上還沒有*燈泡*。" : flipped ? "兩個電池的*方向相反*，力量互相抵消了。點一下其中一個電池，把它調轉方向。" : "還沒有形成*通路*。電要從電池出發，經過燈泡，再回到電池，繞成*完整的一圈*。"));
    } else {
      var kb = Sim.relation(cur.comps, ws, "battery"), kl = Sim.relation(cur.comps, ws, "bulb"), list = [];
      [KINDS.battery[kb] || KINDS[kb], KINDS.bulb[kl] || KINDS[kl]].forEach(function (k) { if (list.indexOf(k) < 0) list.push(k); });
      box.className = "kind on"; box.innerHTML = list.map(function (k) { return "<b>" + esc(k.name) + "</b>"; }).join("<i>＋</i>");
      var LV = ["不亮", "比較暗", "正常亮", "非常亮"], lv = r.bulbs.map(function (b) { return LV[b.level]; });
      var light = lv.length > 1 && lv[0] === lv[1] ? "兩個都" + lv[0] : lv.length > 1 ? "一個" + lv[0] + "，一個" + lv[1] : lv[0];
      panelFeedback("ok", list.filter(function (k) { return k.text; }).map(function (k) { return "<p><b>" + esc(k.name) + "：</b>" + rich(k.text) + "</p>"; }).join("") + "<p><b>燈泡：</b>" + esc(light) + "</p>" + flowLegend(r));
    }
    render();
  }
  function openBoard(lv, i) {
    seq++;
    cur = {
      i: i, lv: lv, comps: lv.comps.map(function (c) { return { id: c.id, type: c.type, x: c.x, y: c.y, rot: 0 }; }),
      wires: [], undo: [], powered: false, result: null, broken: [], selected: null, pulse: false,
      t0: Date.now(), tries: 0, busy: false
    };
    $("lv-title").textContent = i < 0 ? lv.title : "第 " + num(lv) + " 關　" + lv.title;
    $("s-play").classList.toggle("tut", lv === TUTORIAL); $("s-play").classList.toggle("free", lv === FREE);
    $("tray").hidden = $("kind").hidden = lv !== FREE; $("btn-back").textContent = lv === FREE ? "← 首頁" : "← 地圖"; $("btn-clear").textContent = lv === FREE ? "拆掉電線" : "全部拆掉"; $("s-play").classList.remove("tut-go"); $("talk").hidden = true;
    $("btn-speak").textContent = i < 0 ? "聽老師傅說" : "聽委託";
    $("btn-hint").classList.remove("glow"); $("btn-power").classList.remove("glow"); $("btn-power").disabled = false;
    if (lv.client) $("client-img").src = ASSETS[lv.client];
    $("client-name").textContent = lv.clientName || "";
    $("story").innerHTML = rich(lv.story || "");
    hideAsk();
    renderGoals(null);
    feedback("info", "用電線把零件接起來，再按「通電！」試試看。");
    buildComps();
    render();
    show("s-play");
    if (i >= 0) showBrief(lv);
  }

  /* ---------------- 委託卡片：進入關卡時先在中央看委託，按「開始委託」後移到左邊 ---------------- */
  function showBrief(lv) {
    var b = $("brief"), card = $("brief-card");
    $("brief-img").src = ASSETS[lv.client];
    $("brief-name").textContent = lv.clientName + "的委託";
    $("brief-text").innerHTML = rich(lv.story);
    $("brief-speak").onclick = function () { speak($("brief-text").textContent); };
    $("brief-go").disabled = false;
    $("brief-go").onclick = function () { startBrief(card); };
    b.style.top = $("lv-title").parentNode.getBoundingClientRect().bottom + "px"; // 上方標題列不遮，隨時可以回地圖
    b.classList.remove("leaving"); b.hidden = false;
    $("btn-hint").disabled = true;
    $("s-play").classList.add("briefing"); // 左邊的委託先藏起來，等卡片移過去才出現
  }
  function startBrief(card) {
    var my = seq, to = null;
    stopSpeak(); $("brief-go").disabled = true;
    $("client-row").scrollIntoView({ block: "nearest" });
    function done() {
      if (my !== seq) return; // 已經離開這一關
      closeBrief();
    }
    if (!card.animate || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) { done(); return; }
    var c = card.getBoundingClientRect(), p = $("client-row").getBoundingClientRect(), q = $("story").getBoundingClientRect();
    to = { x: (p.left + p.right) / 2 - (c.left + c.right) / 2, y: (p.top + q.bottom) / 2 - (c.top + c.bottom) / 2, s: Math.min(p.width / c.width, (q.bottom - p.top) / c.height) };
    $("brief").classList.add("leaving");
    card.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + to.x + "px," + to.y + "px) scale(" + to.s + ")", opacity: 0.85 }], { duration: 700, easing: "ease-in-out", fill: "none" });
    setTimeout(done, 680);
  }
  function closeBrief() { $("brief").hidden = true; $("btn-hint").disabled = false; $("s-play").classList.remove("briefing"); }

  /* ---------------- 工作檯下方的提問列 ----------------
     預測題和「看結果」都放在這裡，不會蓋住工作檯，學生可以看著電路想。
     顯示時會暫時收起按鈕列，並鎖住工作檯（cur.busy）。 */
  function showAsk(text, options, onPick, master) { // master：由老師傅說話時的標題（例如「老師傅考考你」）
    cur.busy = true;
    $("ask").classList.toggle("by-master", !!master);
    $("ask").innerHTML = (master ? '<div class="ask-master"><img src="' + ASSETS.master + '" alt=""><b>' + esc(master) + '</b><button class="btn tiny" id="ask-speak">聽老師傅說</button></div>' : "") + '<p class="msg">' + esc(text) + '</p><div class="ask-options">' +
      options.map(function (t, k) { return '<button class="btn' + (options.length === 1 ? " primary" : "") + '" data-opt="' + k + '">' + esc(t) + "</button>"; }).join("") + "</div>";
    Array.prototype.forEach.call($("ask").querySelectorAll("[data-opt]"), function (b) {
      b.onclick = function () { hideAsk(); onPick(+b.getAttribute("data-opt")); };
    });
    if (master) $("ask-speak").onclick = function () { // 唸題目；有選項時，接著唸選項
      speak(text + (options.length > 1 ? "。" + options.map(function (t, k) { return "選項" + (k + 1) + "，" + t; }).join("。") : ""));
    };
    $("ask").hidden = false; $("toolbar").hidden = true; $("howto").hidden = true;
    $("ask").scrollIntoView({ block: "nearest" }); // 直式平板：確保提問列看得到
  }
  function hideAsk() {
    stopSpeak();
    if (cur) cur.busy = false;
    $("ask").hidden = true; $("toolbar").hidden = false; $("howto").hidden = false;
  }

  /* ---------------- 工作檯中央：老師傅說（接錯時的說明、提示） ----------------
     蓋在工作檯上，所以打開時不能動零件；旁邊仍看得到電路。
     buttons：[{ label, primary, go }]，按下後先關閉，再執行 go */
  function say(html, buttons) {
    stopSpeak();
    $("say").innerHTML = '<div class="say-box"><img src="' + ASSETS.master + '" alt="老師傅"><div class="say-talk"><div class="intro-head"><b>老師傅說</b><button class="btn tiny" id="say-speak">聽老師傅說</button></div>' +
      '<div id="say-text">' + html + '</div><div class="btn-row">' + buttons.map(function (b, k) { return '<button class="btn' + (b.primary ? " primary" : "") + '" data-say="' + k + '">' + esc(b.label) + "</button>"; }).join("") + "</div></div></div>";
    $("say-speak").onclick = function () { // 只唸說明，不唸預測結果和小圓點的註解
      var t = $("say-text").cloneNode(true);
      Array.prototype.forEach.call(t.querySelectorAll(".pred, .legend, .not-done"), function (e) { e.remove(); });
      speak(t.textContent);
    };
    Array.prototype.forEach.call($("say").querySelectorAll("[data-say]"), function (e) {
      e.onclick = function () { closeSay(); var go = buttons[+e.getAttribute("data-say")].go; if (go) go(); };
    });
    $("say").hidden = false;
    $("say").firstChild.scrollIntoView({ block: "nearest" });
  }
  function closeSay() { if ($("say").hidden) return; $("say").hidden = true; stopSpeak(); }
  // 接錯時：先讓學生看一下電路的結果，再由老師傅說明
  function explainWrong(my, kind, html) {
    html = '<div class="not-done">✗ 委託還沒完成</div>' + html;
    cur.busy = true; $("btn-power").disabled = true;
    setTimeout(function () {
      if (my !== seq) return;
      cur.busy = false; $("btn-power").disabled = false;
      say(html, [
        { label: "看看電路再改", go: function () { // 說明留在左邊，可以對照著改；預測結果和小圓點的註解剛剛看過了，不重複
          feedback(kind, html);
          Array.prototype.forEach.call($("feedback").querySelectorAll(".pred, .legend"), function (e) { e.remove(); });
        } },
        { label: "拆掉重試", primary: true, go: retryBoard }
      ]);
    }, 1200);
  }
  function retryBoard() { // 拆掉電線，零件也放回一開始的位置（相接的電池才會分開）
    pushUndo(); cur.wires = []; cur.selected = null;
    cur.comps.forEach(function (c, i) { var o = cur.lv.comps[i]; c.x = o.x; c.y = o.y; c.rot = 0; });
    powerOff(); Sound.play("remove");
    feedback("info", "電線都拆掉了，重新接接看，再按「通電！」。");
    render();
  }

  function renderGoals(flags) {
    if (isFree()) return; // 自由操作沒有過關條件
    var tut = tutNow(); // 教學中：清單顯示已經學會的操作
    $("goals-title").textContent = cur.lv === TUTORIAL ? "學習操作" : "過關條件";
    $("goals").innerHTML = (cur.lv.goals || TUTORIAL.steps.map(function (s) { return s.goal; })).map(function (g, k) {
      var c = tut ? (k < cur.tut ? "yes" : "") : flags ? (flags[k] ? "yes" : "no") : "";
      return '<li class="' + c + '"><i></i><span>' + esc(g) + "</span></li>";
    }).join("");
  }
  // 教學練習中的訊息顯示在老師傅的說明裡，其他時候顯示在左邊
  function feedback(kind, html) { if (tutNow()) { cur.tutNote = { kind: kind, html: html }; tutShow(); } else panelFeedback(kind, html); }
  function panelFeedback(kind, html) { var f = $("feedback"); f.className = "feedback " + kind; f.innerHTML = html; }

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
  // 旁邊有沒有另一個電池靠得很近（電池下方的字會疊到）
  function sideBySide(c) {
    return cur.comps.some(function (o) { return o !== c && o.type === "battery" && Math.abs(o.x - c.x) < 240 && Math.abs(o.y - c.y) < 60; });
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
  // 直線會穿過零件或別的接點時（例如左右並排的電池「＋接＋」），電線改成繞開的弧線，才看得出接在哪裡。
  // 回傳弧線的控制點；不需要繞開時回傳 null
  function bend(a, b) {
    if (tutNow()) return null; // 操作教學維持直線，不會碰到上方的說明
    if (a > b) { var swap = a; a = b; b = swap; } // 固定從同一頭算起，電線和小圓點（電流方向可能相反）才會走同一條路線
    var p = termPos(a), q = termPos(b), dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1, boxes = [], text = [], dots = [], best = null;
    cur.comps.forEach(function (c) { // 零件圖案實際的範圍（燈泡分成燈座和玻璃兩塊）
      if (c.type === "battery") boxes.push([c.x - 88, c.y - 32, c.x + 88, c.y + 32]);
      else boxes.push([c.x - 52, c.y + 42, c.x + 52, c.y + 78], [c.x - 40, c.y - 86, c.x + 40, c.y + 42]);
      if (c.type === "battery" && cur.lv.batteryLoad) text.push([c.x - 90, c.y + 46, c.x + 90, c.y + 84]); // 電池下方的出力文字
    });
    allTerms().forEach(function (t) { var o = termPos(t); if (Math.hypot(o.x - p.x, o.y - p.y) > 1 && Math.hypot(o.x - q.x, o.y - q.y) > 1) dots.push(o); });
    // 沿著電線看 50 個點，碰到零件或別的接點就加分；pad 是要多留的空隙
    function cost(cx, cy, pad) {
      var sum = 0;
      for (var i = 1; i < 50; i++) {
        var t = i / 50, u = 1 - t, x = u * u * p.x + 2 * u * t * cx + t * t * q.x, y = u * u * p.y + 2 * u * t * cy + t * t * q.y;
        var hit = function (k, m) { return x > k[0] - m && x < k[2] + m && y > k[1] - m && y < k[3] + m; };
        boxes.forEach(function (k) { if (hit(k, pad)) sum += 1.5; });
        dots.forEach(function (d) { if (Math.hypot(d.x - x, d.y - y) < 24 + pad) sum += 1.5; });
        if (pad && (x < 30 || x > 970 || y < 30 || y > 570)) sum += 2;
        if (pad) text.forEach(function (k) { if (hit(k, 0)) sum += 0.15; });
      }
      return sum;
    }
    var mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    if (!cost(mx, my, 0)) return null; // 沒有真的碰到，就維持直線
    [0, 90, -90, 140, -140, 200, -200, 270, -270, 350, -350].forEach(function (o) {
      var cx = mx - dy / len * o, cy = my + dx / len * o, c = cost(cx, cy, 4) + Math.abs(o) / 60; // 能避開就好，盡量不要太彎
      if (!best || c < best.cost) best = { x: cx, y: cy, o: o, cost: c };
    });
    return best.o ? best : null;
  }
  // 電線上某一點的位置和方向（t 從 0 到 1）
  function wireAt(a, b, t) {
    var p = termPos(a), q = termPos(b), c = bend(a, b), u = 1 - t;
    if (!c) return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, dx: q.x - p.x, dy: q.y - p.y };
    return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y, dx: u * (c.x - p.x) + t * (q.x - c.x), dy: u * (c.y - p.y) + t * (q.y - c.y) };
  }
  // 電線的形狀：一般是直線；接在同一個零件兩端的電線畫成繞到下方的弧線，才不會被零件擋住
  function linkPath(a, b, off) {
    var p = termPos(a), q = termPos(b), dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
    var ox = -dy / len * off, oy = dx / len * off;
    var d = "M" + (p.x + ox).toFixed(1) + " " + (p.y + oy).toFixed(1);
    if (a.split(":")[0] === b.split(":")[0]) d += "Q" + ((p.x + q.x) / 2).toFixed(1) + " " + (Math.max(p.y, q.y) + 150 + Math.abs(off)).toFixed(1) + " ";
    else {
      var c = bend(a, b);
      d += c ? "Q" + (c.x + ox).toFixed(1) + " " + (c.y + oy).toFixed(1) + " " : "L";
    }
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

  /* ---------------- 通路標籤：在電路旁標出「通路1、通路2」 ---------------- */
  function loopSig(loop) { // 用「經過哪些零件」來辨認是哪一條通路
    var ids = {};
    loop.forEach(function (s) { if (s.kind === "comp") ids[s.ref] = true; });
    return Object.keys(ids).sort().join(",");
  }
  // 每條通路的編號（從 0 開始）。燈壞掉或電線鬆脫後，留下來的通路維持原本的編號和顏色
  function loopNos(r) {
    var sigs = cur.loopSigs || [], taken = {};
    var nos = r.loops.map(function (loop) {
      var sg = loopSig(loop);
      for (var i = 0; i < sigs.length; i++) if (sigs[i] === sg && !taken[i]) { taken[i] = true; return i; }
      return -1;
    });
    return nos.map(function (no) {
      if (no >= 0) return no;
      for (no = 0; taken[no]; no++) {}
      taken[no] = true; return no;
    });
  }
  // 「鬆脫了」要寫在哪裡：優先寫在電線垂下的那一頭旁邊；會蓋到零件、接點或「出力」文字時，換別的位置
  function looseSpot(mx, ey) {
    var HW = 42, HH = 17, boxes = [], best = null;
    cur.comps.forEach(function (c) {
      if (c.type === "battery") {
        boxes.push([c.x - 100, c.y - 46, c.x + 100, c.y + 46]);
        if (cur.lv.batteryLoad) { var ly = Math.min(590, c.y + TYPES.battery.h / 2 + 34); boxes.push([c.x - 56, ly - 26, c.x + 56, ly + 8]); }
      } else boxes.push([c.x - 80, c.y - 100, c.x + 80, c.y + 80]);
    });
    allTerms().forEach(function (t) { var p = termPos(t); boxes.push([p.x - 22, p.y - 22, p.x + 22, p.y + 22]); });
    cur.wires.forEach(function (w) { for (var i = 1; i < 20; i++) { var o = wireAt(w.a, w.b, i / 20); boxes.push([o.x - 9, o.y - 9, o.x + 9, o.y + 9]); } }); // 也不要壓到電線
    [-1, 1].forEach(function (side) {
      [[46, 0], [46, -34], [46, 34], [80, 0], [0, -40], [0, 40], [80, -60], [80, 60], [120, 0]].forEach(function (d, i) {
        var x = mx + side * (34 + d[0] + 8), y = ey + d[1], c = i * 4 + (side > 0 ? 2 : 0);
        if (x - HW < 24 || x + HW > 976 || y - HH < 24 || y + HH > 576) c += 2000;
        boxes.forEach(function (b) {
          var w = Math.min(x + HW, b[2]) - Math.max(x - HW, b[0]), h = Math.min(y + HH, b[3]) - Math.max(y - HH, b[1]);
          if (w > 0 && h > 0) c += 100 + w * h / 10;
        });
        if (!best || c < best.c) best = { x: x, y: y, side: side, c: c };
      });
    });
    return best;
  }
  // 幫每條通路找一個不會蓋住零件、接點、電線和文字的位置，再用短線指向自己的小圓點
  function drawLoopLabels(r, nos, layer) {
    var HW = 58, HH = 20, n = r.loops.length, boxes = [], segs = [];
    cur.comps.forEach(function (c) {
      if (c.type === "battery") boxes.push([c.x - 100, c.y - 46, c.x + 100, c.y + (cur.lv.batteryLoad ? (sideBySide(c) ? 118 : 92) : 46)]);
      else boxes.push([c.x - 80, c.y - 100, c.x + 80, c.y + 90]);
    });
    allTerms().forEach(function (t) { var p = termPos(t); boxes.push([p.x - 24, p.y - 24, p.x + 24, p.y + 24]); });
    Array.prototype.forEach.call(document.querySelectorAll("#g-wires .loose-label"), function (e) { var b = e.getBBox(); boxes.push([b.x, b.y, b.x + b.width, b.y + b.height]); });
    cur.wires.forEach(function (w) { // 弧線切成幾小段來看
      var k = bend(w.a, w.b) ? 6 : 1;
      for (var i = 0; i < k; i++) segs.push([wireAt(w.a, w.b, i / k), wireAt(w.a, w.b, (i + 1) / k), 40 / k]);
    });
    function pairs(loop) { return loop.map(function (s) { return [s.from, s.to].sort().join("|"); }); }
    var keys = r.loops.map(pairs);
    function cost(x, y, ax, ay) {
      var c = 0, t, i;
      if (x - HW < 24 || x + HW > 976 || y - HH < 24 || y + HH > 576) c += 2000;
      boxes.forEach(function (b) {
        var w = Math.min(x + HW, b[2]) - Math.max(x - HW, b[0]), h = Math.min(y + HH, b[3]) - Math.max(y - HH, b[1]);
        if (w > 0 && h > 0) c += 150 + w * h / 20;
        for (t = 0.1; t < 1; t += 0.1) { // 短線也不要穿過零件
          var u = ax + (x - ax) * t, v = ay + (y - ay) * t;
          if (u > b[0] && u < b[2] && v > b[1] && v < b[3]) { c += 60; break; }
        }
      });
      segs.forEach(function (s) {
        for (i = 0; i <= s[2]; i++) {
          var u = s[0].x + (s[1].x - s[0].x) * i / s[2], v = s[0].y + (s[1].y - s[0].y) * i / s[2];
          if (Math.abs(u - x) < HW + 10 && Math.abs(v - y) < HH + 10) c += 12;
        }
      });
      return c;
    }
    r.loops.forEach(function (loop, k) {
      var lane = (k - (n - 1) / 2) * 13, best = null;
      loop.forEach(function (s, si) {
        if (s.kind !== "wire" || s.from.split(":")[0] === s.to.split(":")[0]) return;
        var p = termPos(s.from), q = termPos(s.to), dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
        if (L < 50) return;
        var shared = keys.some(function (o, j) { return j !== k && o.indexOf(keys[k][si]) >= 0; });
        [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8].forEach(function (t) {
          var at = wireAt(s.from, s.to, t), al = Math.hypot(at.dx, at.dy) || 1, nx = -at.dy / al, ny = at.dx / al;
          var ax = at.x + nx * lane, ay = at.y + ny * lane;
          [1, -1].forEach(function (side) {
            [26, 45, 70, 100, 140].forEach(function (gap) {
              var o = (Math.abs(nx) * HW + Math.abs(ny) * HH + gap) * side, x = ax + nx * o, y = ay + ny * o;
              var c = cost(x, y, ax, ay) + gap * 0.4 + Math.abs(t - 0.5) * 20 + (shared ? 30 : 0) + (shared && side * lane < 0 ? 15 : 0);
              if (!best || c < best.c) best = { x: x, y: y, ax: ax, ay: ay, c: c };
            });
          });
        });
      });
      if (!best) return;
      boxes.push([best.x - HW - 6, best.y - HH - 6, best.x + HW + 6, best.y + HH + 6]);
      var color = FLOW_COLORS[nos[k] % FLOW_COLORS.length], g = el("g", { "class": "loop-label" }, layer);
      el("line", { "class": "loop-line-out", x1: best.x, y1: best.y, x2: best.ax, y2: best.ay }, g);
      el("line", { "class": "loop-line", x1: best.x, y1: best.y, x2: best.ax, y2: best.ay, stroke: color }, g);
      el("circle", { "class": "loop-dot", cx: best.ax, cy: best.ay, r: 8, fill: color }, g);
      el("rect", { "class": "loop-pill", x: best.x - HW, y: best.y - HH, width: HW * 2, height: HH * 2, rx: HH, fill: color }, g);
      el("text", { "class": "loop-text", x: best.x, y: best.y + 1 }, g).textContent = "通路" + (nos[k] + 1);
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
    // 鬆脫的電線：從還接著的一端畫到一半，垂下來
    (cur.loose || []).forEach(function (w) {
      var off = r && r.batteries.filter(function (b) { return b.I / Sim.I0 < 0.08; })[0];
      var free = off && w.a.split(":")[0] === off.id ? w.a : w.b, fix = free === w.a ? w.b : w.a;
      var p = termPos(fix), q = termPos(free), ey = p.y + (q.y - p.y) * 0.5 + 8, mx = p.x + (q.x - p.x) * 0.5;
      var at = looseSpot(mx, ey), ex = mx + at.side * 34;
      var d = "M" + p.x + " " + p.y + "Q" + p.x + " " + ey + " " + ex + " " + ey;
      el("path", { "class": "wire-out", d: d }, gw); el("path", { "class": "wire-in", d: d }, gw);
      el("text", { "class": "loose-label", x: at.x, y: at.y + 8 }, gw).textContent = "鬆脫了";
    });
    var tut = tutNow();
    if (tut && tut.on === "move") el("rect", { "class": "tut-target", x: TUTORIAL.target.x - 108, y: TUTORIAL.target.y - 56, width: 216, height: 112, rx: 16 }, gw);
    if (tut && tut.on === "remove") cur.wires.forEach(function (w) { el("path", { "class": "tut-wire", d: linkPath(w.a, w.b, 0) }, gw); });
    // 電流（每一條通路一種顏色）
    var gf = $("g-flow"); gf.innerHTML = "";
    if (r && !r.short) {
      var n = r.loops.length, nos = loopNos(r);
      r.loops.forEach(function (loop, k) {
        var off = (k - (n - 1) / 2) * 13, d = "";
        loop.forEach(function (s) {
          if (s.kind === "wire") d += linkPath(s.from, s.to, off);
          else { var p = termPos(s.from), q = termPos(s.to); d += "M" + p.x + " " + p.y + "L" + q.x + " " + q.y; }
        });
        var speed = "animation-duration:" + (FLOW_SEC / Math.max(0.15, Math.pow(r.loopI[k], FLOW_CONTRAST))).toFixed(3) + "s";
        el("path", { "class": "flow-bg", d: d, style: speed }, gf);
        el("path", { "class": "flow", d: d, style: speed, stroke: FLOW_COLORS[nos[k] % FLOW_COLORS.length] }, gf);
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
      var cls = "term" + (joined[t] ? " joined" : "") + (cur.selected === t ? " selected" : "") + (drag && drag.near === t ? " near" : "") + ((cur.pulse && !used[t]) || (tut && tut.on === "wire") ? " pulse" : "");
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
        var t = x < 0.08 ? ["沒有出力", "none"] : x < 0.4 ? ["很輕鬆（出的力很少）", "easy"] : x > 2.6 ? ["非常耗力（用得非常快）", "hard"] : x < 0.75 ? [isFree() && !r.batParallel ? "輕鬆（電流比較小）" : "輕鬆（出一半的力）", "easy"] : x < 1.5 ? ["正常出力", "normal"] : ["很耗力（用得很快）", "hard"];
        var y = c.y + TYPES.battery.h / 2 + 34, cut = t[0].indexOf("（"), cls = "bat-load " + t[1];
        if (cut > 0 && sideBySide(c)) { // 兩個電池左右靠在一起：分成兩行，字才不會疊在一起
          y = Math.min(564, y);
          el("text", { "class": cls, x: c.x, y: y }, gt).textContent = t[0].slice(0, cut);
          el("text", { "class": cls, x: c.x, y: y + 27 }, gt).textContent = t[0].slice(cut);
        } else el("text", { "class": cls, x: c.x, y: Math.min(590, y) }, gt).textContent = t[0];
      });
    }
    if (r && !r.short) drawLoopLabels(r, nos, gt);
    if (tut) {
      if (tut.on === "move" || tut.on === "flip") { var tb = comp("B1"); el("rect", { "class": "tut-ring", x: tb.x - 104, y: tb.y - 52, width: 208, height: 104, rx: 16 }, gt); }
    }
    // 用電量
    var ratio = r && !r.short ? r.totalRatio : r && r.short ? 8 : 0;
    $("meter-fill").style.width = Math.min(100, Math.sqrt(ratio / 8) * 100) + "%"; // 用開根號，讓小的用電量也看得出差別
    $("btn-undo").disabled = cur.undo.length === 0;
    $("btn-clear").disabled = cur.wires.length === 0;
    if (tut) $("btn-power").disabled = tut.on !== "power" || cur.busy;
    if (isFree()) trayState();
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
    if (isFree()) freeIdle();
  }
  // 自由操作還會增減零件，所以「復原」要連零件一起記
  function snapshot() { return isFree() ? { wires: cur.wires, comps: cur.comps.map(function (c) { return { id: c.id, type: c.type, x: c.x, y: c.y, rot: c.rot }; }) } : cur.wires; }
  function undoLast() {
    var u = JSON.parse(cur.undo.pop());
    if (isFree()) {
      u.comps.forEach(function (c) { var now = comp(c.id); if (now) { c.x = now.x; c.y = now.y; } }); // 還在檯上的零件留在現在的位置
      cur.comps = u.comps; u = u.wires; buildComps();
    }
    cur.wires = u; cur.selected = null; powerOff(); render();
  }
  function pushUndo() { cur.undo.push(JSON.stringify(snapshot())); if (cur.undo.length > 40) cur.undo.shift(); }
  function addWire(a, b) {
    if (a === b) return;
    var dup = cur.wires.some(function (w) { return (w.a === a && w.b === b) || (w.a === b && w.b === a); });
    if (dup) return;
    if (tutNow() && a.split(":")[0] === b.split(":")[0]) { feedback("info", "這條電線的兩端在同一個零件上。請從電池的接點，接到燈泡座的接點。"); return; }
    pushUndo(); cur.wires.push({ a: a, b: b }); powerOff(); Sound.play("connect");
    tutDone("wire");
  }
  function removeWire(i) { pushUndo(); cur.wires.splice(i, 1); powerOff(); Sound.play("remove"); }

  function onDown(e) {
    if (!cur || cur.busy) return;
    var t = e.target, p = svgPoint(e);
    if (!(t.getAttribute("data-term") ? tutAllow("wire") : t.hasAttribute("data-wire") ? tutAllow("remove") : t.getAttribute("data-comp") ? tutAllow("move") || tutAllow("flip") : true)) { e.preventDefault(); return; }
    if (t.getAttribute("data-term")) {
      var id = t.getAttribute("data-term");
      if (cur.selected && cur.selected !== id) { addWire(cur.selected, id); cur.selected = null; render(); return; }
      cur.selected = id; Sound.play("tap");
      drag = { type: "wire", from: id, start: p, moved: false, near: null };
      drag.line = el("line", { "class": "rubber", x1: termPos(id).x, y1: termPos(id).y, x2: p.x, y2: p.y }, $("g-top"));
      render();
    } else if (t.hasAttribute("data-wire")) {
      cur.selected = null; removeWire(+t.getAttribute("data-wire")); tutDone("remove"); render();
    } else if (t.getAttribute("data-comp")) {
      var c = comp(t.getAttribute("data-comp"));
      cur.selected = null;
      drag = { type: "comp", c: c, ox: c.x, oy: c.y, dx: c.x - p.x, dy: c.y - p.y, start: p, moved: false, sig: jointSig() };
      render();
    } else { cur.selected = null; render(); }
    e.preventDefault();
  }
  // 移動零件：不超出工作檯；電池靠近另一個電池的頭或尾，就吸過去直接相接
  function moveComp(c, x, y) {
    c.x = Math.max(125, Math.min(875, x));
    c.y = Math.max(tutNow() ? 290 : 105, Math.min(500, y));
    if (c.type !== "battery") return;
    cur.comps.forEach(function (o) {
      if (o === c || o.type !== "battery" || Math.abs(c.y - o.y) > 42) return;
      [-1, 1].forEach(function (side) {
        var tx = o.x + side * BAT_W;
        if (Math.abs(c.x - tx) < 42 && tx >= 125 && tx <= 875) { c.x = tx; c.y = o.y; }
      });
    });
  }
  function onMove(e) {
    if (!drag) return;
    if (drag.type === "new") { // 從零件放置區拖出來
      if (Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > 10) drag.moved = true;
      if (drag.moved) ghost(drag.kind, e);
      e.preventDefault(); return;
    }
    var p = svgPoint(e);
    if (drag.type === "wire") {
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 14) drag.moved = true;
      drag.line.setAttribute("x2", p.x); drag.line.setAttribute("y2", p.y);
      var n = drag.moved ? nearestTerm(p, drag.from, 48) : null;
      if (n !== drag.near) { drag.near = n; render(); }
    } else {
      if (!tutAllow("move")) return; // 教學的轉向步驟：只能點，不能拖
      if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 10) return; // 還沒真的拖動（可能只是點一下）
      drag.moved = true;
      var c = drag.c;
      moveComp(c, p.x + drag.dx, p.y + drag.dy);
      if (isFree()) { // 拖回左邊的放置區：準備收起來
        var back = overPanel(e);
        ghost(back ? c.type : null, e); $("tray").parentNode.classList.toggle("drop", back);
        c.el.style.opacity = back ? 0.25 : "";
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
    if (isFree()) endGhost();
    if (d.type === "new") {
      if (!isFree()) return;
      if (!d.moved) addComp(d.kind);
      else if (overStage(e)) addComp(d.kind, svgPoint(e));
      return;
    }
    if (d.type === "comp" && isFree() && d.moved && overPanel(e)) {
      d.c.x = d.ox; d.c.y = d.oy; removeComp(d.c); render(); return;
    }
    if (d.type === "wire") {
      d.line.remove();
      var p = svgPoint(e), n = d.moved ? nearestTerm(p, d.from, 48) : null;
      if (n) { addWire(d.from, n); cur.selected = null; }
      else if (d.moved) cur.selected = null; // 拖到空白處：取消
      // 沒有拖動：保持選取，等玩家點第二個接點
    } else if (d.moved && tutNow()) { // 教學的移動步驟：電池放進虛線框就完成
      var T = TUTORIAL.target;
      if (d.c.type === "battery" && Math.hypot(d.c.x - T.x, d.c.y - T.y) < 70) { d.c.x = T.x; d.c.y = T.y; Sound.play("snap"); tutDone("move"); }
      else feedback("info", d.c.type === "battery" ? "再靠近一點，把電池放進虛線框裡。" : "燈泡也移動了！接下來，把電池拖到虛線框裡。");
    } else if (!d.moved && d.c.type === "battery" && tutAllow("flip")) {
      if (isFree()) pushUndo(); // 自由操作：轉向也可以復原
      d.c.rot = d.c.rot ? 0 : 180; // 點一下電池：調轉方向
      // 電線留在原來的位置（像電池盒一樣），所以接在這個電池上的電線要換到另一極
      var A = d.c.id + ":a", B = d.c.id + ":b";
      var swap = function (t) { return t === A ? B : t === B ? A : t; };
      var swapAll = function (ws) { ws.forEach(function (w) { w.a = swap(w.a); w.b = swap(w.b); }); return ws; };
      swapAll(cur.wires);
      if (!isFree()) cur.undo = cur.undo.map(function (u) { return JSON.stringify(swapAll(JSON.parse(u))); });
      powerOff(); Sound.play("flip"); tutDone("flip");
    }
    render();
  }

  /* ---------------- 通電與判定 ---------------- */
  function logError(tag) {
    var r = rec(cur.lv.id);
    if (!r.cleared && tag) { r.errors[tag] = (r.errors[tag] || 0) + 1; store(); }
  }
  function onPower() {
    if (!cur || cur.busy || !tutAllow("power")) return;
    cur.selected = null;
    if (isFree()) { freePower(); return; }
    if (tutNow()) { // 教學：只示範按「通電」，燈不會亮，看得到回饋的位置
      var my = ++seq;
      cur.busy = true; cur.powered = true; cur.result = Sim.analyze(cur.comps, allWires());
      Sound.play("power"); render();
      setTimeout(function () { if (my === seq) { cur.busy = false; tutDone("power"); } }, 900);
      return;
    }
    if (!cur.wires.length && !joints().length) { say("還沒有接電線喔！先點一個圓形接點，再點另一個接點，就能接上一條電線。", [{ label: "知道了", primary: true }]); return; }
    var r = Sim.analyze(cur.comps, allWires());
    var pd = cur.lv.predict;
    if (pd && pd.when(r)) {
      render();
      showAsk(pd.q, pd.options.map(function (o) { return o.label; }), function (k) { energize(r, pd.options[k]); });
    } else energize(r, null);
  }

  // 預測結果只用文字和顏色表示，不用勾和叉（勾、叉留給「委託有沒有完成」，避免學生誤會）
  function predLine(label, ok, pass) {
    var lv = cur.lv, g = "你猜「" + label + "」，", t, c;
    if (pass) { c = ok ? "right" : "almost"; t = ok ? g + "猜對了！" : "電路接對了！只是" + g + "和結果不一樣，想一想為什麼。"; }
    else if (ok) { c = ""; t = g + "和結果相同，想得很準！可是" + lv.clientName + "要的是「*" + lv.need + "*」，要換個接法。"; }
    else { c = "wrong"; t = g + "和結果不一樣，想一想為什麼。"; }
    return '<span class="pred ' + c + '">' + rich(t) + "</span>";
  }
  // 小圓點的說明；有兩條通路經過同一個燈泡時（電池並聯），提醒要合起來看
  function flowLegend(r) {
    if (!r.loops.length) return "";
    var merge = r.bulbs.some(function (b) {
      return r.loops.filter(function (lp) { return lp.some(function (s) { return s.kind === "comp" && s.ref === b.id; }); }).length > 1;
    });
    return '<span class="legend">移動的小圓點是電流，跑得越快，電流越大。' + (merge ? "兩條通路在燈泡會合，要合起來看。" : "") + "</span>";
  }

  function energize(r, guess) {
    var my = ++seq, lv = cur.lv, R = rec(lv.id);
    cur.tries++;
    if (!R.cleared) { R.tries++; store(); }
    cur.powered = true; cur.result = r; cur.broken = []; cur.pulse = false;
    cur.loopSigs = r.loops.map(loopSig);
    render();
    Sound.play(r.short ? "short" : r.litCount ? "light" : "power");
    if (r.short) {
      logError("短路");
      var sm = lv.shortMsg && lv.shortMsg(r);
      feedback("warn", "短路了！");
      explainWrong(my, "warn", '<img class="warn-icon" src="' + ASSETS.warn_short + '" alt="">' + (sm ? rich(sm) : "短路了！電<b class='key'>沒有經過燈泡</b>，就從電池的一端直接流回另一端，電線和電池會發燙，非常危險。真的電池千萬不可以這樣接！請拆掉那條電線。"));
      return;
    }
    var predHtml = function () { return ""; };
    if (guess) {
      var right = !!guess.test(r);
      if (!R.cleared) {
        R.predTotal++; if (right) R.predRight++;
        addPick(R, "通電前", wiring(r), lv.predict.q, guess.label, (lv.predict.options.filter(function (o) { return o.test(r); })[0] || {}).label || "", right);
        store();
      }
      predHtml = function (pass) { return predLine(guess.label, right, pass); };
    }
    function judge() {
      if (my !== seq) return;
      cur.busy = false; $("btn-power").disabled = false;
      var v = lv.check(r);
      renderGoals(v.goals);
      var legend = flowLegend(cur.result);
      if (v.pass) {
        feedback("ok", rich(v.msg) + predHtml(true) + legend);
        Sound.play("success");
        var won = award(v); // 一接對就先記錄過關，中途離開也不會遺失
        var toResult = function () { restoreBoard(); success(v, won); };
        if (lv.after) showAsk(lv.after.intro, [lv.after.btn], function () { playAfter(lv.after, won.first, toResult); }, "老師傅考考你");
        else showAsk("看看移動的小圓點，電流是怎麼走的？看清楚了，再按「看結果」。", ["看結果"], toResult);
      } else {
        logError(v.tag); Sound.play("fail");
        cur.pulse = v.tag === "沒有形成通路" || v.tag === "只亮一盞";
        feedback("bad", "還沒有完成委託，再試試看！");
        render();
        explainWrong(my, "bad", rich(v.msg) + predHtml(false) + legend);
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

  /* ---------------- 過關後的延伸演出（先預測，再看結果） ---------------- */
  // 找出「拿掉哪一條電線，會讓其中一個電池沒有出力、燈泡仍然亮著」；接了多餘的電線時，可能要拿掉兩條
  function looseWires() {
    function ok(drop) {
      var left = cur.wires.filter(function (_, i) { return drop.indexOf(i) < 0; });
      var r = Sim.run(cur.comps, left.concat(allWires().slice(cur.wires.length)), []);
      return !r.short && r.litCount === 1 && r.batteries.filter(function (b) { return b.I / Sim.I0 > 0.08; }).length === 1;
    }
    var n = cur.wires.length, i, j;
    for (i = 0; i < n; i++) if (ok([i])) return [i];
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) if (ok([i, j])) return [i, j];
    return null;
  }
  function restoreBoard() {
    var k = cur.keep;
    if (!k) return;
    cur.keep = null; cur.loose = []; cur.broken = []; cur.wires = k.wires;
    cur.comps.forEach(function (c, i) { c.x = k.pos[i].x; c.y = k.pos[i].y; c.rot = k.pos[i].rot; });
    cur.result = Sim.analyze(cur.comps, allWires()); cur.loopSigs = cur.result.loops.map(loopSig);
    render();
  }
  function playAfter(af, first, done) {
    var drop = af.type === "loosenBattery" ? looseWires() : null;
    if (af.type === "loosenBattery" && !drop) { done(); return; }
    cur.keep = { wires: cur.wires, pos: cur.comps.map(function (c) { return { x: c.x, y: c.y, rot: c.rot }; }) };
    if (af.type === "seriesDemo") { // 換成燈泡串聯，零件回到一開始的位置
      cur.comps.forEach(function (c, i) { var o = cur.lv.comps[i]; c.x = o.x; c.y = o.y; c.rot = 0; });
      cur.wires = [{ a: "B1:a", b: "L1:a" }, { a: "L1:b", b: "L2:a" }, { a: "L2:b", b: "B1:b" }];
      cur.broken = []; cur.result = Sim.run(cur.comps, allWires(), []); cur.loopSigs = cur.result.loops.map(loopSig);
      render();
      feedback("info", "現在換成「燈泡串聯」：兩盞燈一個接一個，都在同一條通路上。");
    }
    showAsk(af.q, af.options.map(function (o) { return o.label; }), function (k) {
      var my = ++seq, pick = af.options[k], R = rec(cur.lv.id);
      if (first) {
        R.predTotal++; if (pick.ok) R.predRight++;
        addPick(R, "延伸", af.type === "seriesDemo" ? "燈泡串聯（演示）" : "電池並聯（一條電線鬆脫）", af.q, pick.label, af.options.filter(function (o) { return o.ok; })[0].label, !!pick.ok);
        store();
      }
      cur.busy = true; $("btn-power").disabled = true;
      feedback("info", "注意看……");
      setTimeout(function () {
        if (my !== seq) return;
        if (drop) {
          cur.loose = drop.map(function (i) { return cur.wires[i]; });
          cur.wires = cur.wires.filter(function (_, i) { return drop.indexOf(i) < 0; });
          Sound.play("remove");
        } else { cur.broken = ["L2"]; Sound.play("crack"); }
        cur.result = Sim.run(cur.comps, allWires(), cur.broken);
        render();
        setTimeout(function () {
          if (my !== seq) return;
          $("btn-power").disabled = false;
          feedback("ok", esc(af.msg) + '<span class="pred ' + (pick.ok ? "right" : "almost") + '">你猜「' + esc(pick.label) + "」，" + (pick.ok ? "猜對了！" : "和結果不一樣，聽聽老師傅怎麼說。") + "</span>");
          var page = function (p) { // 老師傅說明為什麼，一段一頁
            var last = p === af.explain.length - 1;
            showAsk(af.explain[p], [last ? "我懂了，看結果" : "繼續聽"], last ? done : function () { page(p + 1); }, "老師傅說明");
            if (!p) $("ask").querySelector(".msg").insertAdjacentHTML("afterbegin", '<span class="' + (pick.ok ? "right" : "almost") + '">' + (pick.ok ? "答對了！" : "沒猜中沒關係，看懂了就學會了。") + "</span>");
          };
          page(0);
        }, 1200);
      }, 900);
    }, "老師傅考考你");
  }

  // 記錄過關與星星
  function award(v) {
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
    return { stars: stars, other: other, first: first };
  }

  function success(v, won) {
    var lv = cur.lv, other = won.other;
    var h = "<h2>過關！</h2>" + starsHtml(won.stars) + (lv.compareBat ? "" : '<p class="msg">' + rich(v.msg) + "</p>"); // 有電池對照圖的關卡不重複說明文字
    if (lv.compare) {
      var im = function (k) { return '<img src="' + ASSETS[k] + '" alt="">'; };
      h += '<div class="compare"><div><b>燈泡串聯</b>' + im("bulb_dim") + im("bulb_dim") + "<br>1 條通路<br>比較暗・比較省電</div><div><b>燈泡並聯</b>" + im("bulb_on") + im("bulb_on") + "<br>2 條通路<br>比較亮・比較耗電</div></div>";
    }
    if (lv.compareBat) {
      var bi = function (k) { return '<img src="' + ASSETS[k] + '" alt="">'; };
      h += '<div class="compare"><div><b>電池串聯</b>' + bi("bulb_bright") + "<br>＋接－<br>燈比較亮・電池用得快</div><div><b>電池並聯</b>" + bi("bulb_on") + "<br>＋接＋、－接－<br>亮度差不多・電池用得久</div></div>";
    }
    h += '<div class="learn master-say"><img src="' + ASSETS.master + '" alt="老師傅"><div><b>老師傅說：</b>' + esc(lv.master) + '<p><b>學到了：</b>' + rich(lv.learn) + "</p></div></div>";
    if (other) h += '<p class="note">還有另一種接法也能讓兩盞燈都亮喔！兩種都找到，就能拿到 3 顆星。</p>';
    h += '<div class="btn-row">';
    if (other) h += '<button class="btn primary" id="m-other">試試另一種接法</button>';
    h += '<button class="btn" id="m-stay">留在這一關</button>';
    var all = LEVELS.every(function (l) { return rec(l.id).cleared; }), last = cur.i === LEVELS.length - 1;
    var finish = all && (last || won.first); // 全部關卡都過了，才由老師傅頒發獎牌
    h += '<button class="btn' + (other ? "" : " primary") + '" id="m-next">' + (finish ? "去見老師傅" : last ? "回小鎮地圖" : "下一關") + "</button></div>";
    modal(h);
    $("m-stay").onclick = closeModal;
    $("m-next").onclick = function () { closeModal(); if (finish) showFinish(0); else if (last) showMap(); else startLevel(cur.i + 1); };
    if (other) $("m-other").onclick = function () {
      closeModal(); pushUndo(); cur.wires = []; powerOff(); cur.tries = 0;
      feedback("info", "還有沒有別的接法，也能讓兩盞燈都亮？這次試試「燈泡" + other + "」。"); render();
    };
  }

  /* ---------------- 全部過關：老師傅頒發獎牌 ---------------- */
  function showFinish(p) { // 0 老師傅說話、1 領到獎牌、2 你學到了
    stopSpeak();
    ["fin-before", "fin-after", "fin-learn"].forEach(function (id, i) { $(id).hidden = i !== p; });
    $("fin-before-text").textContent = FINALE.before;
    $("fin-after-text").textContent = FINALE.after;
    $("fin-name").textContent = who();
    show("s-finish");
    if (p === 1) Sound.play("success");
  }

  /* ---------------- 按鈕 ---------------- */
  function init() {
    Array.prototype.forEach.call(document.querySelectorAll("img[data-asset]"), function (im) { im.src = ASSETS[im.getAttribute("data-asset")]; });
    Array.prototype.forEach.call(document.querySelectorAll(".screen.town"), function (s) { s.style.backgroundImage = 'url("' + ASSETS.bg_town + '")'; });
    $("board-bg").setAttribute("href", ASSETS.bg_board);
    Object.keys(ASSETS).forEach(function (k) { var i = new Image(); i.src = ASSETS[k]; }); // 先把圖片讀進來，切換時才不會閃

    $("btn-start").onclick = askNumber;
    $("btn-free").onclick = startFree;
    ["battery", "bulb"].forEach(function (t) {
      var b = $("tray-" + t);
      b.addEventListener("pointerdown", onTrayDown);
      b.addEventListener("click", function (e) { if (e.detail === 0 && isFree()) addComp(t); }); // 用鍵盤按的時候
    });
    $("btn-empty").onclick = function () { if (!cur.comps.length) return; pushUndo(); cur.comps = []; cur.wires = []; cur.selected = null; powerOff(); Sound.play("remove"); buildComps(); render(); };
    $("btn-export").onclick = exportExcel;
    $("btn-record").onclick = function () { showRecord("s-title"); };
    $("btn-map-home").onclick = function () { show("s-title"); };
    $("btn-map-record").onclick = function () { showRecord("s-map"); };
    $("btn-rec-back").onclick = function () { if (recordFrom === "s-map") showMap(); else show(recordFrom); };
    $("btn-medal").onclick = function () { showFinish(1); };
    $("btn-fin-learn").onclick = function () { showFinish(2); };
    $("btn-fin-speak1").onclick = function () { speak(FINALE.before); };
    $("btn-fin-speak2").onclick = function () { speak(FINALE.after); };
    $("btn-fin-map").onclick = showMap;
    $("btn-fin-record").onclick = function () { showRecord("s-finish"); };
    $("btn-back").onclick = function () { seq++; if (isFree()) show("s-title"); else showMap(); };
    $("btn-speak").onclick = function () { speak($("story").textContent); };
    $("btn-intro-speak").onclick = function () { speak($("intro-text").textContent); };
    $("talk-speak").onclick = function () { speak($("talk-do").textContent + "。" + $("talk-text").textContent); };
    $("btn-tutorial").onclick = startTutorial;
    $("btn-skip").onclick = tutLeave;
    $("btn-power").onclick = onPower;
    $("btn-undo").onclick = function () { if (cur.busy || !cur.undo.length) return; undoLast(); };
    $("btn-clear").onclick = function () { if (cur.busy || !cur.wires.length) return; pushUndo(); cur.wires = []; cur.selected = null; powerOff(); render(); };
    $("btn-hint").onclick = function () {
      if (tutNow()) {
        var last = tutNow().on === "hint";
        say(esc(last ? TUTORIAL.hint : tutNow().banner + "。" + tutNow().text), [{ label: "知道了", primary: true, go: function () { if (last) tutDone("hint"); } }]);
        return;
      }
      var R = rec(cur.lv.id); if (!R.cleared) { R.hints++; store(); }
      say(rich(cur.lv.hint), [{ label: "知道了", primary: true }]);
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
    window.addEventListener("pointercancel", function () { if (drag && drag.line) drag.line.remove(); if (drag && drag.c && drag.c.el) drag.c.el.style.opacity = ""; drag = null; endGhost(); if (cur) render(); });
    stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  }
  init();

  // 給測試用（在瀏覽器主控台可以查看）
  window.__game = { exportSheets: exportSheets, askNumber: askNumber, get cur() { return cur; }, get save() { return save; }, showMap: showMap, showFinish: showFinish, render: render, startLevel: startLevel, addWire: function (a, b) { addWire(a, b); render(); }, power: onPower };
})();
