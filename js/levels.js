/* ============================================================
   關卡內容（文字都可以直接修改）
   ------------------------------------------------------------
   story   委託人說的話        goals   過關條件（顯示在左邊）
   need    委託人要的是什麼（預測猜對、但接法不合需求時，用來提醒學生）
   hint    按「提示」時顯示     learn   過關後的「學到了」    master  過關後老師傅說的話
   comps   這一關的零件與一開始的位置（工作檯大小是 1000×600）
   關鍵詞  在委託（story）、回饋（msg）、提示（hint）和學到了（learn）裡，用兩個 * 包起來的字會變成藍色粗體，例如 才能*一起出力*？
   順序    陣列的順序就是關卡順序（第幾關）；id 只是存檔用的代號，不要改
   predict 通電前的預測題（顯示在工作檯下方，學生看得到自己接的電路）
   after   過關後的延伸演出：先預測，再看結果。type 是 "loosenBattery"（一個電池的電線鬆脫）或 "seriesDemo"（換成燈泡串聯，再弄壞一盞燈）；ok 標示正確答案；explain 是看完結果後老師傅的說明（一段一頁）
   check   判斷有沒有過關：r 是通電後的結果
           回傳 { pass:是否過關, goals:[每個條件是否達成], msg:說明文字, tag:錯誤類型（寫進學習紀錄） }
   ============================================================ */
var NOT_CLOSED = "燈沒有亮。電要從電池的一端出發，經過燈泡，再回到電池的另一端，繞成*完整的一圈*才會亮。看看閃爍的接點，是不是還沒接上電線？";

var LEVELS = [
  {
    id: 1, tag: "暖身", title: "讓一盞燈亮起來",
    client: "client_1", clientName: "麵包店阿姨",
    story: "天黑了，麵包店門口的燈卻不亮。小電工，請用電池、燈泡和電線，幫我*把燈點亮*！",
    goals: ["燈泡亮起來"],
    comps: [{ id: "B1", type: "battery", x: 330, y: 430 }, { id: "L1", type: "bulb", x: 640, y: 220 }],
    hint: "電池有兩端，燈泡座也有兩個接點。用兩條電線，讓電*從電池出發，經過燈泡，再回到電池*。",
    master: "第一盞燈亮了，做得好！我當年也是從這一圈開始學的。",
    learn: "電從電池出發，經過燈泡，再回到電池，繞成*完整的一圈*，叫做「*通路*」。通路才能讓燈泡發亮。",
    check: function (r) {
      var ok = r.allLit;
      return { pass: ok, goals: [ok], msg: ok ? "燈亮了！你接出了一條通路。" : NOT_CLOSED, tag: "沒有形成通路" };
    }
  },
  {
    id: 2, tag: "對照", title: "用兩個電池讓燈更亮",
    client: "client_2", clientName: "書店老闆",
    story: "書店的燈太暗，客人看不清楚書上的字。我多準備了一個電池，請用*兩個電池*讓燈泡*變得更亮*！",
    need: "變得更亮",
    goals: ["燈泡要「非常亮」（比只用一個電池還亮）"],
    comps: [{ id: "B1", type: "battery", x: 260, y: 440 }, { id: "B2", type: "battery", x: 560, y: 440 }, { id: "L1", type: "bulb", x: 410, y: 190 }],
    hint: "把兩個電池「*一個接一個*」排成一排：前一個電池的＋，接到下一個電池的－。可以用電線接，也可以把兩個電池的頭尾直接靠在一起。點一下電池，可以調轉方向。",
    master: "兩個電池也難不倒你，又學會一招了！",
    learn: "兩個電池的正極（＋）接負極（－），一個接一個連起來，叫做「*電池串聯*」。電池串聯時，燈泡比只用一個電池*更亮*。",
    predict: {
      q: "通電之前先猜猜看：和只用一個電池比起來，你接的燈泡會怎樣？",
      when: function (r) { return !r.short && (r.allLit || r.batOpposed); },
      options: [
        { label: "比較亮", test: function (r) { return r.bulbs[0].level === 3; } },
        { label: "一樣亮", test: function (r) { return r.bulbs[0].level === 2; } },
        { label: "比較暗", test: function (r) { return r.bulbs[0].level === 1; } },
        { label: "不會亮", test: function (r) { return r.bulbs[0].level === 0; } }
      ]
    },
    check: function (r) {
      var lv = r.bulbs[0].level;
      if (lv === 3) return { pass: true, goals: [true], msg: "燈泡變得非常亮！你把兩個電池「串聯」起來了。" };
      if (lv === 0 && r.batOpposed) return { pass: false, goals: [false], tag: "電池接反", msg: "燈沒有亮。兩個電池*頂在一起*了（＋接＋，或－接－），電流不出來。檢查一下電池的＋、－！" };
      if (lv === 0) return { pass: false, goals: [false], tag: "沒有形成通路", msg: NOT_CLOSED };
      return { pass: false, goals: [false], tag: "電池沒有串聯", msg: "燈亮了，可是和只用一個電池一樣亮。兩個電池要怎麼接，才能*一起出力*？試試看一個電池的＋接到另一個電池的－。" };
    }
  },
  {
    id: 3, tag: "探索", title: "讓兩盞燈都亮",
    client: "client_3", clientName: "小妹妹",
    story: "我的房間有兩盞小夜燈，可是只有*一個電池*。可以讓*兩盞燈都亮起來*嗎？",
    need: "兩盞燈都亮起來",
    goals: ["兩盞燈都亮"],
    comps: [{ id: "B1", type: "battery", x: 500, y: 460 }, { id: "L1", type: "bulb", x: 320, y: 200 }, { id: "L2", type: "bulb", x: 680, y: 200 }],
    hint: "有兩種接法：① 兩個燈泡*一個接一個*，排在同一條路上。② 兩個燈泡*各自接到電池的兩端*。",
    master: "零件一樣，接法不同，結果就不同。這是小電工最重要的功夫。",
    learn: "兩個燈泡有兩種接法。一個接一個連在同一條通路上，叫做「*燈泡串聯*」（1 條通路）；每個燈泡各自接到電池兩端，叫做「*燈泡並聯*」（2 條通路）。",
    predict: {
      q: "通電之前先猜猜看：你接的電路，兩盞燈會怎樣？",
      when: function (r) { return !r.short; },
      options: [
        { label: "兩盞都亮", test: function (r) { return r.litCount === 2; } },
        { label: "只亮一盞", test: function (r) { return r.litCount === 1; } },
        { label: "都不亮", test: function (r) { return r.litCount === 0; } }
      ]
    },
    check: function (r) {
      if (r.topology === "series") return { pass: true, goals: [true], found: "series", msg: "兩盞燈都亮了！你接的是「燈泡串聯」，共 1 條通路。" };
      if (r.topology === "parallel") return { pass: true, goals: [true], found: "parallel", msg: "兩盞燈都亮了！你接的是「燈泡並聯」，共 2 條通路。" };
      if (r.litCount === 1) return { pass: false, goals: [false], tag: "只亮一盞", msg: "只有一盞燈亮。另一盞燈有接進通路裡嗎？電要能*流進燈泡，再流出來*。" };
      return { pass: false, goals: [false], tag: "沒有形成通路", msg: NOT_CLOSED };
    }
  },
  {
    id: 4, tag: "比較", title: "兩盞燈都要很亮",
    client: "client_4", clientName: "老爺爺",
    story: "我的眼睛不好，客廳的兩盞燈都要夠亮才行。每一盞都要和「只接一盞燈」的時候*一樣亮*喔！",
    need: "和只接一盞燈時一樣亮",
    goals: ["兩盞燈都亮", "兩盞燈都不能變暗"],
    comps: [{ id: "B1", type: "battery", x: 500, y: 460 }, { id: "L1", type: "bulb", x: 320, y: 200 }, { id: "L2", type: "bulb", x: 680, y: 200 }],
    hint: "回想上一關的兩種接法。哪一種接法，每個燈泡都有*自己的一條通路*？",
    master: "先聽懂居民要什麼，再動手接線，這樣才是好電工。",
    learn: "*燈泡並聯*時，每個燈泡都和只接一個燈泡時*一樣亮*；*燈泡串聯*時，每個燈泡都*變暗*，但是比較省電。注意：電池是「串聯」比較亮，燈泡卻是「並聯」比較亮，兩個不一樣喔！",
    compare: true,
    predict: {
      q: "通電之前先猜猜看：和只接一盞燈比起來，你接的每盞燈會怎樣？",
      when: function (r) { return !r.short && r.allLit; },
      options: [
        { label: "比較亮", test: function (r) { return r.minLevel === 3; } },
        { label: "一樣亮", test: function (r) { return r.minLevel === 2; } },
        { label: "比較暗", test: function (r) { return r.minLevel === 1; } }
      ]
    },
    check: function (r) {
      if (!r.allLit) return { pass: false, goals: [false, false], tag: r.litCount === 1 ? "只亮一盞" : "沒有形成通路", msg: r.litCount === 1 ? "只有一盞燈亮，老爺爺要*兩盞都亮*。" : NOT_CLOSED };
      if (r.minLevel >= 2) return { pass: true, goals: [true, true], msg: "兩盞燈都很亮！你接的是「燈泡並聯」，共 2 條通路。" };
      return { pass: false, goals: [true, false], tag: "選了燈泡串聯", msg: "燈太暗了，老爺爺看不清楚。兩盞燈串在*同一條通路*上（燈泡串聯），每盞燈都會變暗。有沒有別的接法？" };
    }
  },
  {
    id: 8, tag: "耐用", title: "讓警示燈亮得更久",
    client: "client_8", clientName: "公園的警衛伯伯",
    story: "公園路口的警示燈要整夜亮著，可是電池常常半夜就沒電了。燈*和平常一樣亮*就好，太亮反而浪費。我多帶了一個電池，請讓燈可以*亮得更久*！",
    need: "和平常一樣亮，而且亮得更久",
    goals: ["燈泡和平常一樣亮（不要太亮）", "電池要撐得比「只用一個電池」還久"],
    comps: [{ id: "B1", type: "battery", x: 380, y: 350 }, { id: "B2", type: "battery", x: 380, y: 490 }, { id: "L1", type: "bulb", x: 720, y: 220 }],
    hint: "通電後看看電池下方的字：每個電池出了多少力？兩個電池要怎麼接，才能「*一起分擔*」，而不是「一起用力推」？試試把兩個電池的＋接＋、－接－。",
    master: "燈會亮還不夠，還要想到能用多久。你想得很周到！",
    learn: "＋接＋、－接－，叫做「*電池並聯*」。每個電池各有一條通路，燈的亮度差不多，但是電池可以*用比較久*。",
    batteryLoad: true,
    compareBat: true,
    after: {
      type: "loosenBattery",
      intro: "委託完成了！看看移動的小圓點，兩個電池各有一條通路。看清楚了，我想考考你！",
      btn: "接受考驗",
      q: "巡邏時發現，有一個電池的電線鬆脫了。先猜猜看：警示燈會怎樣？",
      options: [{ label: "不會亮" }, { label: "變得非常暗" }, { label: "還會亮", ok: true }],
      msg: "燈泡還會亮！",
      explain: [
        "兩個電池各有一條通路。一條斷了，另一條還是完整的一圈，所以燈泡還會亮。你看，剩下的小圓點跑得比較快，因為現在只靠一個電池出力，就不能用那麼久了。",
        "如果當初兩個電池是＋接－，一個接一個（電池串聯），就只有一條通路。只要一個地方鬆脫，通路就斷開，燈泡就不亮了。"
      ]
    },
    predict: {
      q: "通電之前先猜猜看：和只用一個電池比起來，你接的燈泡會怎樣？",
      when: function (r) { return !r.short && r.allLit; },
      options: [
        { label: "比較亮", test: function (r) { return r.bulbs[0].level === 3; } },
        { label: "差不多亮", test: function (r) { return r.bulbs[0].level === 2; } },
        { label: "比較暗", test: function (r) { return r.bulbs[0].level === 1; } }
      ]
    },
    shortMsg: function (r) {
      if (r.batCross) return "短路了！兩個電池的＋接到了另一個電池的－，電*沒有經過燈泡*，就在兩個電池之間繞圈圈，電池和電線會發燙，非常危險。真的電池千萬不可以這樣接！要「＋接＋、－接－」才對。";
    },
    check: function (r) {
      var lv = r.bulbs[0].level;
      var load = r.batteries.map(function (b) { return b.I / Sim.I0; });
      var working = load.filter(function (x) { return x > 0.08; }).length;
      var g1 = lv === 2, g2 = r.allLit && working === 2 && Math.max.apply(null, load) < 0.75;
      if (g1 && g2) return { pass: true, goals: [true, true], msg: "燈和平常一樣亮，兩個電池一起分擔，可以撐得比較久！你接的是「電池並聯」，兩個電池各有一條通路。" };
      if (lv === 0 && r.batOpposed) return { pass: false, goals: [false, false], tag: "電池接反", msg: "燈沒有亮。兩個電池*頂在一起*了，電流不出來。檢查一下電池的＋、－！" };
      if (lv === 0) return { pass: false, goals: [false, false], tag: "沒有形成通路", msg: NOT_CLOSED };
      if (lv === 3) return { pass: false, goals: [false, false], tag: "選了電池串聯", msg: "燈太亮了！兩個電池一個接一個（電池串聯），一起用力把電推出去，燈很亮，可是每個電池都很耗力，很快就沒電了。有沒有讓兩個電池「*一起分擔*」的接法？" };
      if (working < 2) return { pass: false, goals: [true, false], tag: "只用一個電池", msg: "燈亮了，可是只有一個電池在出力（看看電池下方的字），另一個電池在休息，這樣撐的時間和只用一個電池一樣。怎麼接，才能讓兩個電池*一起分擔*？" };
      return { pass: false, goals: [g1, g2], tag: "沒有形成通路", msg: "再檢查一下：*兩個電池都要接到*燈泡的通路上，燈要和平常一樣亮。" };
    }
  },
  {
    id: 6, tag: "省電", title: "讓電池撐到天亮",
    client: "client_7", clientName: "露營的哥哥",
    story: "今晚我要在山上露營，只帶了一個電池。帳篷的*兩盞小燈都要亮*，暗一點沒關係，可是*一定要省電*，電池才能撐到天亮！",
    goals: ["兩盞燈都亮", "用電量要比「只接一盞燈」還少"],
    comps: [{ id: "B1", type: "battery", x: 500, y: 460 }, { id: "L1", type: "bulb", x: 320, y: 200 }, { id: "L2", type: "bulb", x: 680, y: 200 }],
    hint: "看看右下角的「用電量」。回想第 4 關：哪一種接法燈泡比較暗，卻*比較省電*？",
    master: "不是越亮越好，要看需要來選。你越來越有小電工的樣子了！",
    learn: "*燈泡串聯*時，兩盞燈共用 1 條通路，每盞燈比較暗，可是*用的電比較少*，電池可以用比較久。*燈泡並聯*比較亮，但是*比較耗電*。兩種接法各有用處，要看需要來選。",
    compare: true,
    check: function (r) {
      if (!r.allLit) return { pass: false, goals: [false, false], tag: r.litCount === 1 ? "只亮一盞" : "沒有形成通路", msg: r.litCount === 1 ? "只有一盞燈亮，帳篷的*兩盞燈都要亮*。" : NOT_CLOSED };
      if (r.totalRatio < 0.9) return { pass: true, goals: [true, true], msg: "兩盞燈都亮了，而且很省電！你接的是「燈泡串聯」，共 1 條通路。燈比較暗，但是電池可以用比較久。" };
      return { pass: false, goals: [true, false], tag: "選了燈泡並聯", msg: "兩盞燈都很亮，可是太耗電了（看看用電量），電池撐不到天亮。兩盞燈各走各的通路（燈泡並聯），用的電比較多。有沒有*比較省電*的接法？" };
    }
  },
  {
    id: 5, tag: "推論", title: "一盞燈壞了，另一盞還要亮",
    client: "client_5", clientName: "阿姨",
    story: "我家走廊有兩盞燈。上次一盞燈壞掉，整條走廊都黑了，好危險！請幫我接成「*一盞燈壞了，另一盞還會亮*」。",
    need: "一盞燈壞了，另一盞還會亮",
    goals: ["兩盞燈都亮", "一盞燈壞了，另一盞還會亮"],
    comps: [{ id: "B1", type: "battery", x: 500, y: 460 }, { id: "L1", type: "bulb", x: 320, y: 200 }, { id: "L2", type: "bulb", x: 680, y: 200 }],
    hint: "燈泡壞掉，就像那裡的電線斷開一樣。如果兩盞燈在*同一條通路*上，會怎樣？如果*各有各的通路*呢？",
    master: "先想到「壞了怎麼辦」，住的人才會安心。這點要記住喔！",
    learn: "燈泡串聯*只有 1 條通路*，一個燈泡壞了，通路斷開，全部都不亮。燈泡並聯*有 2 條通路*，一個燈泡壞了，另一條通路還是通的，另一個燈泡繼續亮。家裡的電燈就是並聯的。",
    breakTest: true,
    after: {
      type: "seriesDemo",
      intro: "委託完成了！燈泡並聯時，一盞壞了，另一盞還會亮。我想考考你：如果當初接成燈泡串聯呢？",
      btn: "換成串聯看看",
      q: "兩盞燈一個接一個，在同一條通路上。先猜猜看：其中一盞壞了，另一盞會怎樣？",
      options: [{ label: "繼續亮" }, { label: "變暗但還會亮" }, { label: "也會熄滅", ok: true }],
      msg: "兩盞燈都不亮了！",
      explain: ["兩盞燈在同一條通路上，一盞壞了，整條通路就斷開，另一盞也跟著熄滅。你幫阿姨接的是燈泡並聯，有兩條通路，所以一盞壞了，另一盞還會亮。"]
    },
    predict: {
      q: "等一下會有一盞燈壞掉。猜猜看：你接的電路，另一盞燈會怎樣？",
      when: function (r) { return !r.short && r.allLit; },
      options: [
        { label: "繼續亮", test: function (r) { return r.survive; } },
        { label: "也跟著熄滅", test: function (r) { return !r.survive; } }
      ]
    },
    check: function (r) {
      if (!r.allLit) return { pass: false, goals: [false, false], tag: r.litCount === 1 ? "只亮一盞" : "沒有形成通路", msg: r.litCount === 1 ? "只有一盞燈亮。先讓*兩盞燈都亮起來*吧！" : NOT_CLOSED };
      if (r.survive) return { pass: true, goals: [true, true], msg: "一盞燈壞了，另一盞還是亮著！因為燈泡並聯有 2 條通路，一條斷了，另一條還是通的。" };
      return { pass: false, goals: [true, false], tag: "選了燈泡串聯", msg: "一盞燈壞了，另一盞也熄滅了。兩盞燈在同一條通路上（燈泡串聯），一個地方斷開，整條通路就斷了。怎麼接，才能讓每盞燈都有*自己的通路*？" };
    }
  },
  {
    id: 7, tag: "挑戰", title: "廣場的大路燈",
    client: "client_6", clientName: "鎮長",
    story: "今晚廣場要辦夜市！兩盞大路燈都要「*非常亮*」，而且就算*一盞壞了，另一盞也要繼續亮*。這裡有兩個電池，靠你了，小電工！",
    need: "非常亮，而且一盞壞了，另一盞還會亮",
    goals: ["兩盞燈都亮", "兩盞燈都「非常亮」", "一盞燈壞了，另一盞還會亮"],
    comps: [{ id: "B1", type: "battery", x: 350, y: 480 }, { id: "B2", type: "battery", x: 650, y: 480 }, { id: "L1", type: "bulb", x: 320, y: 190 }, { id: "L2", type: "bulb", x: 680, y: 190 }],
    hint: "把前面學到的合起來：電池要怎麼接才*更有力*（第 2 關）？燈泡要怎麼接才*不會一起熄滅*（第 7 關）？",
    master: "最難的委託你也完成了！我會的，你都學起來了。",
    learn: "*電池串聯*讓燈更亮，*燈泡並聯*讓每盞燈各有通路。先看清楚委託的條件，再決定電池和燈泡各要怎麼接。",
    breakTest: true,
    predict: {
      q: "等一下會有一盞路燈壞掉。猜猜看：你接的電路，另一盞路燈會怎樣？",
      when: function (r) { return !r.short && r.allLit; },
      options: [
        { label: "繼續亮", test: function (r) { return r.survive; } },
        { label: "也跟著熄滅", test: function (r) { return !r.survive; } }
      ]
    },
    check: function (r) {
      var g = [r.allLit, r.allLit && r.minLevel >= 3, r.survive];
      if (g[0] && g[1] && g[2]) return { pass: true, goals: g, msg: "一盞路燈壞了，另一盞還是非常亮，廣場的夜市可以繼續！你用了「電池串聯」讓燈更亮，又用了「燈泡並聯」讓兩盞燈各有通路。" };
      var msg, tag;
      if (!g[0]) {
        if (r.litCount === 0 && r.batOpposed) { msg = "燈沒有亮。兩個電池*頂在一起*了（＋接＋，或－接－）。檢查一下電池的＋、－！"; tag = "電池接反"; }
        else if (r.litCount === 1) { msg = "只有一盞燈亮，鎮長要*兩盞都亮*。"; tag = "只亮一盞"; }
        else { msg = NOT_CLOSED; tag = "沒有形成通路"; }
      } else if (!g[2]) { msg = "一盞路燈壞了，另一盞也跟著熄滅，廣場全黑了。兩盞燈在*同一條通路*上（燈泡串聯），一個地方斷開，整條通路就斷了。"; tag = "選了燈泡串聯"; }
      else { msg = "兩盞燈各有通路了，可是還不夠亮。兩個電池要怎麼接，才能*一起出力*？"; tag = "電池沒有串聯"; }
      return { pass: false, goals: g, msg: msg, tag: tag };
    }
  }
];
