/* ============================================================
   電路計算（不需要修改）
   把電池、燈泡、電線當成一個電路來算，得到每個燈泡的亮度、
   有沒有短路，以及電流走了哪幾條通路。
   ============================================================ */
var Sim = (function () {
  var E = 1.5;        // 一個電池的電壓
  var R_BAT = 0.2;    // 電池內部的電阻
  var R_BULB = 10;    // 一個燈泡的電阻
  var R_WIRE = 0.001; // 電線的電阻（非常小）
  var I0 = E / (R_BULB + R_BAT + 2 * R_WIRE); // 一個電池接一個燈泡時的電流（當作「正常亮」）
  var SHORT_I = 2.0;  // 電池電流超過這個值就算短路

  function solve(A, b) {
    var n = b.length, i, j, k;
    for (i = 0; i < n; i++) {
      var p = i;
      for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      var t = A[i]; A[i] = A[p]; A[p] = t;
      var tb = b[i]; b[i] = b[p]; b[p] = tb;
      var d = A[i][i];
      if (Math.abs(d) < 1e-15) continue;
      for (j = i + 1; j < n; j++) {
        var f = A[j][i] / d;
        if (f === 0) continue;
        for (k = i; k < n; k++) A[j][k] -= f * A[i][k];
        b[j] -= f * b[i];
      }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) {
      var s = b[i];
      for (k = i + 1; k < n; k++) s -= A[i][k] * x[k];
      x[i] = Math.abs(A[i][i]) < 1e-15 ? 0 : s / A[i][i];
    }
    return x;
  }

  // comps: [{id, type:'battery'|'bulb'}]；端點名稱為 "id:a"、"id:b"
  // 電池的 a 是負極、b 是正極
  // wires: [{a:'B1:b', b:'L1:a'}]；broken: 壞掉的燈泡 id 陣列
  function run(comps, wires, broken) {
    broken = broken || [];
    var idx = {}, n = 0;
    comps.forEach(function (c) { idx[c.id + ":a"] = n++; idx[c.id + ":b"] = n++; });
    var A = [], b = [], i;
    for (i = 0; i < n; i++) { A.push(new Array(n).fill(0)); b.push(0); A[i][i] = 1e-6; }
    function stamp(p, q, g) { A[p][p] += g; A[q][q] += g; A[p][q] -= g; A[q][p] -= g; }
    wires.forEach(function (w) { stamp(idx[w.a], idx[w.b], 1 / R_WIRE); });
    comps.forEach(function (c) {
      var a = idx[c.id + ":a"], p = idx[c.id + ":b"];
      if (c.type === "battery") { stamp(a, p, 1 / R_BAT); b[p] += E / R_BAT; b[a] -= E / R_BAT; }
      else if (broken.indexOf(c.id) < 0) stamp(a, p, 1 / R_BULB);
    });
    var V = solve(A, b);
    var res = { V: {}, bulbs: [], batteries: [], wireI: [], short: false, totalRatio: 0 };
    Object.keys(idx).forEach(function (t) { res.V[t] = V[idx[t]]; });
    comps.forEach(function (c) {
      var va = V[idx[c.id + ":a"]], vb = V[idx[c.id + ":b"]];
      if (c.type === "battery") {
        var ib = (E - (vb - va)) / R_BAT; // 從正極流出的電流
        res.batteries.push({ id: c.id, I: ib });
        if (Math.abs(ib) > SHORT_I) res.short = true;
        if (ib > 0) res.totalRatio += ib / I0;
      } else {
        var isBroken = broken.indexOf(c.id) >= 0;
        var il = isBroken ? 0 : (va - vb) / R_BULB;
        var ratio = Math.abs(il) / I0;
        // 亮度：0 不亮、1 比較暗、2 正常亮、3 非常亮
        var level = ratio < 0.08 ? 0 : ratio < 0.75 ? 1 : ratio < 1.5 ? 2 : 3;
        res.bulbs.push({ id: c.id, I: il, ratio: ratio, level: level, broken: isBroken });
      }
    });
    wires.forEach(function (w) { res.wireI.push((V[idx[w.a]] - V[idx[w.b]]) / R_WIRE); });
    res.litCount = res.bulbs.filter(function (x) { return x.level > 0; }).length;
    res.loops = res.short ? [] : findLoops(comps, wires, res);
    res.loopI = loopCurrents(res);
    return res;
  }

  // 找出電流走的每一條通路：每個有出力的電池 × 每個亮著的燈泡，各找一條
  // 「從電池出發、經過這個燈泡、回到電池」的路。
  // 這樣電池並聯時，兩個電池的通路都會畫出來，不會讓人以為另一個電池沒有作用。
  function findLoops(comps, wires, res) {
    var EPS = 0.004, out = {}; // out[端點] = [{to, kind, ref}]
    function add(from, to, kind, ref) { (out[from] = out[from] || []).push({ to: to, kind: kind, ref: ref }); }
    wires.forEach(function (w, i) {
      var I = res.wireI[i];
      if (I > EPS) add(w.a, w.b, "wire", i); else if (I < -EPS) add(w.b, w.a, "wire", i);
    });
    res.batteries.forEach(function (bt) {
      if (bt.I > EPS) add(bt.id + ":a", bt.id + ":b", "comp", bt.id);
      else if (bt.I < -EPS) add(bt.id + ":b", bt.id + ":a", "comp", bt.id);
    });
    res.bulbs.forEach(function (bl) {
      if (bl.I > EPS) add(bl.id + ":a", bl.id + ":b", "comp", bl.id);
      else if (bl.I < -EPS) add(bl.id + ":b", bl.id + ":a", "comp", bl.id);
    });
    var loops = [], seen = {};
    function key(path) { return path.map(function (s) { return s.kind + s.ref; }).sort().join("|"); }
    function hasComp(path, id) { return path.some(function (s) { return s.kind === "comp" && s.ref === id; }); }
    // 從零件 c 出發，順著電流繞回 c；must 不是 null 時，這條路一定要經過零件 must
    function trace(c, must) {
      var start = c.I > 0 ? c.id + ":b" : c.id + ":a"; // 電流離開這個零件的端點
      var goal = c.I > 0 ? c.id + ":a" : c.id + ":b";  // 電流進入這個零件的端點
      var onPath = {}, path = [], best = null;
      // 找出所有走得通的路，選最直接（經過最少電線和零件）的一條：接了多餘的電線時，電流大部分走最短的路
      function dfs(t, passed) {
        if (best && path.length >= best.length) return;
        if (t === goal) { if (passed) best = path.slice(); return; }
        onPath[t] = true;
        (out[t] || []).forEach(function (e) {
          if (onPath[e.to]) return;
          path.push({ from: t, to: e.to, kind: e.kind, ref: e.ref });
          dfs(e.to, passed || (e.kind === "comp" && e.ref === must));
          path.pop();
        });
        onPath[t] = false;
      }
      dfs(start, must === null);
      if (!best) return;
      path = best;
      path.push({ from: goal, to: start, kind: "comp", ref: c.id });
      var k = key(path);
      if (seen[k]) return;
      seen[k] = true;
      loops.push(path);
    }
    var lit = res.bulbs.filter(function (bl) { return bl.level > 0; });
    var working = res.batteries.filter(function (bt) { return Math.abs(bt.I) / I0 >= 0.08; });
    working.forEach(function (bt) { lit.forEach(function (bl) { trace(bt, bl.id); }); });
    // 保險：還沒畫到的亮燈泡，從燈泡自己出發找一條
    lit.forEach(function (bl) { if (!loops.some(function (lp) { return hasComp(lp, bl.id); })) trace(bl, null); });
    return loops;
  }

  // 每條通路的電流是「正常」的幾倍（1＝一個電池接一個燈泡），用來決定小圓點跑多快。
  // 好幾條通路經過同一個燈泡時（例如電池並聯），由這些通路平分那個燈泡的電流
  function loopCurrents(res) {
    function bulbsOn(loop) {
      return res.bulbs.filter(function (b) { return loop.some(function (s) { return s.kind === "comp" && s.ref === b.id; }); });
    }
    var count = {};
    res.loops.forEach(function (lp) { bulbsOn(lp).forEach(function (b) { count[b.id] = (count[b.id] || 0) + 1; }); });
    return res.loops.map(function (lp) {
      return Math.min.apply(null, bulbsOn(lp).map(function (b) { return b.ratio / count[b.id]; }));
    });
  }

  // 兩個端點是否被電線直接連在一起（中間不經過零件）
  function connected(wires, t1, t2) {
    var parent = {};
    function find(x) { if (parent[x] === undefined) parent[x] = x; return parent[x] === x ? x : (parent[x] = find(parent[x])); }
    wires.forEach(function (w) { parent[find(w.a)] = find(w.b); });
    return find(t1) === find(t2);
  }

  // 完整分析：通電結果＋「如果某個燈泡壞了」的結果
  function analyze(comps, wires) {
    var r = run(comps, wires, []);
    var bulbs = comps.filter(function (c) { return c.type === "bulb"; });
    r.allLit = bulbs.length > 0 && r.litCount === bulbs.length;
    r.minLevel = r.bulbs.reduce(function (m, x) { return Math.min(m, x.level); }, 9);
    // 每個燈泡輪流壞掉，其他燈泡是否還亮
    r.survive = r.allLit && bulbs.length > 1 && bulbs.every(function (bk) {
      var r2 = run(comps, wires, [bk.id]);
      return !r2.short && r2.bulbs.every(function (x) { return x.id === bk.id || x.level > 0; });
    });
    // 兩個燈泡時的接法：串聯或並聯
    r.topology = null;
    if (bulbs.length === 2 && r.allLit && !r.short) r.topology = r.survive ? "parallel" : "series";
    // 兩個電池時：是否頂在一起（＋接＋ 或 －接－）
    var bats = comps.filter(function (c) { return c.type === "battery"; });
    r.batOpposed = false; r.batParallel = false; r.batCross = false;
    if (bats.length === 2) {
      var pp = connected(wires, bats[0].id + ":b", bats[1].id + ":b");
      var mm = connected(wires, bats[0].id + ":a", bats[1].id + ":a");
      r.batOpposed = (pp || mm) && !(pp && mm);
      // ＋接＋而且－接－：電池並聯；一個的＋接另一個的－，而且另一端也這樣接：兩個電池互相短路
      r.batParallel = pp && mm;
      r.batCross = connected(wires, bats[0].id + ":b", bats[1].id + ":a") && connected(wires, bats[0].id + ":a", bats[1].id + ":b");
    }
    return r;
  }

  // 兩個同類零件（電池或燈泡）的關係，給自由操作專區用：
  // one 工作檯上只有一個、unused 只有一個有作用、series 串聯、parallel 並聯、split 兩個分開的電路、mixed 其他接法
  function relation(comps, wires, type) {
    var r = run(comps, wires, []), list = comps.filter(function (c) { return c.type === type; }).map(function (c) { return c.id; });
    function working(res, id) {
      return (type === "battery" ? res.batteries : res.bulbs).some(function (x) { return x.id === id && Math.abs(x.I) / I0 >= 0.08; });
    }
    if (list.length < 2) return "one";
    if (!working(r, list[0]) || !working(r, list[1])) return "unused";
    // 拿掉其中一個，另一個還有沒有作用
    function alone(gone, stay) {
      return working(run(comps.filter(function (c) { return c.id !== gone; }), wires.filter(function (w) { return w.a.split(":")[0] !== gone && w.b.split(":")[0] !== gone; }), []), stay);
    }
    var A = list[0], B = list[1];
    function same(x, y) { return connected(wires, x, y); }
    if ((same(A + ":a", B + ":a") && same(A + ":b", B + ":b")) || (type === "bulb" && same(A + ":a", B + ":b") && same(A + ":b", B + ":a"))) return "parallel";
    // 串聯：兩個都不能少，而且流過的電流一樣大
    var I = (type === "battery" ? r.batteries : r.bulbs).map(function (x) { return Math.abs(x.I); });
    if (!alone(A, B) && !alone(B, A) && Math.abs(I[0] - I[1]) < 0.02 * I0) return "series";
    // 分開：兩個電池、兩個燈泡各成一個電路，中間沒有共用的零件
    function partners(id) {
      var s = {};
      r.loops.forEach(function (lp) {
        var ids = lp.filter(function (x) { return x.kind === "comp"; }).map(function (x) { return x.ref; });
        if (ids.indexOf(id) >= 0) ids.forEach(function (k) { s[k] = true; });
      });
      return s;
    }
    var pa = partners(A), pb = partners(B);
    return Object.keys(pa).some(function (k) { return pb[k]; }) ? "mixed" : "split";
  }

  return { run: run, analyze: analyze, relation: relation, connected: connected, I0: I0 };
})();
