/* ============================================================================
 * water-sort-solver.js — SHARED SOLVER CORE v2.2.0 (MinSpa · Ai 5/6/7/8+)
 * ----------------------------------------------------------------------------
 * Nguồn sự thật duy nhất cho toàn bộ logic giải Water Sort trong repo minspa.
 * Tương thích 100% ngược với water-sort-ios.html, water-sort-ultimate.html và
 * water-sort.html.
 *
 * Các nâng cấp cốt lõi ở v2.2.0 (từ phân tích Ải 8 — 14 ống / 12 màu / 48 ô):
 *  1. findAllExposedUnknowns(s): bắt đồng thời TẤT CẢ các ống đang lộ ? ở đỉnh
 *     (hỗ trợ Multi-Expose Reveal như Ống 3 & Ống 7 sau bước 36 của Ải 8).
 *  2. Nâng trần tìm kiếm cho bàn 14–16 ống:
 *     - Beam Search maxDepth=55 (Safe Prefix maxDepth=38), budgetMs=5500.
 *     - A* maxStates=320000, budgetMs=6000, Worker timeout=30000ms.
 *  3. Heuristic Lock-First & Missing-Pool Staging:
 *     - Thưởng lớn khóa trọn bộ 4/4 màu đã lộ đủ (+280/bộ).
 *     - Thưởng dựng bệ chờ 3/4 khớp đúng danh sách missingPool (+75/bệ) và
 *       tính điểm ống trống 3 chỗ ([?] hoặc ống 1 ô: +45) khi hết ống rỗng 100%.
 *  4. buildContingencyRules(s, paletteIds): tự động nhận diện cục diện
 *     "Thắng chắc 100% mọi hoán vị" và xuất Bảng Luật Chốt Hạ cho từng màu ?
 *     (bệ 3/4 hoặc cặp bệ 2+1 như Ngũ giác ở Ải 8).
 *
 * Dùng được ở cả 3 nơi:
 *  • Trình duyệt: <script src="water-sort-solver.js"></script> → window.WaterSortSolver
 *  • Web Worker:  importScripts('water-sort-solver.js') hoặc WaterSortSolver.workerSource()
 *  • Node (test): require('./water-sort-solver.js')
 * ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WaterSortSolver = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '2.2.0';
  var FLAT_EMPTY = 255;

  function makeEngine(cfg) {
    cfg = cfg || {};
    var CAP = cfg.CAP || 4;
    var UNK = (cfg.UNK === undefined) ? 'unknown' : cfg.UNK;
    var maxMemo = cfg.maxMemo || 250000;

    var clone = function (x) { return JSON.parse(JSON.stringify(x)); };

    /* ---------- quy tắc cơ bản ---------- */
    function topValue(t) { return t.length ? t[t.length - 1] : null; }
    function topRun(t) {
      if (!t.length) return 0;
      var c = t[t.length - 1], n = 0;
      for (var i = t.length - 1; i >= 0 && t[i] === c; i--) n++;
      return n;
    }
    function isComplete(t) {
      if (t.length !== CAP || t[0] === UNK) return false;
      for (var i = 1; i < CAP; i++) if (t[i] !== t[0]) return false;
      return true;
    }
    function isSolved(s) {
      return s.every(function (t) { return t.length === 0 || isComplete(t); });
    }
    function validMove(s, from, to) {
      if (from === to || from < 0 || to < 0 || from >= s.length || to >= s.length) return false;
      var a = s[from], b = s[to];
      if (!a.length || isComplete(a) || isComplete(b) || b.length >= CAP) return false;
      var c = topValue(a);
      if (c === UNK) return false;
      if (b.length && topValue(b) !== c) return false;
      return true;
    }
    function legalMoves(s) {
      var out = [];
      for (var i = 0; i < s.length; i++) {
        if (!s[i].length || isComplete(s[i])) continue;
        for (var j = 0; j < s.length; j++) if (validMove(s, i, j)) out.push({ from: i, to: j });
      }
      return out;
    }
    function applyMove(s, from, to) {
      var a = s[from], b = s[to];
      var n = Math.min(topRun(a), CAP - b.length);
      for (var i = 0; i < n; i++) b.push(a.pop());
      return s;
    }
    function applyMoveClone(s, from, to) {
      var ns = s.map(function (col) { return col.slice(); });
      return applyMove(ns, from, to);
    }
    function findAllUnknowns(s) {
      var out = [];
      for (var ti = 0; ti < s.length; ti++)
        for (var li = 0; li < s[ti].length; li++)
          if (s[ti][li] === UNK) out.push({ ti: ti, li: li });
      return out;
    }
    function findAllExposedUnknowns(s) {
      var out = [];
      for (var ti = 0; ti < s.length; ti++) {
        if (s[ti].length > 0 && s[ti][s[ti].length - 1] === UNK) {
          out.push({ ti: ti, li: s[ti].length - 1, freeSlots: CAP - s[ti].length });
        }
      }
      return out;
    }
    function findExposedUnknown(s) {
      var all = findAllExposedUnknowns(s);
      return all.length ? all[0] : null;
    }

    /* ---------- Canonical state key (cắt nhánh đối xứng) ---------- */
    function stateKeyCanon(s) {
      return s.map(function (t) { return t.join(','); }).sort().join('|');
    }

    /* ---------- Kiểm định bàn chặt trước khi chạy solver ---------- */
    function validateBoard(s, paletteIds) {
      var counts = {}, total = 0, unkList = [], overTubes = [];
      for (var ti = 0; ti < s.length; ti++) {
        if (s[ti].length > CAP) overTubes.push({ tube: ti + 1, len: s[ti].length });
        for (var li = 0; li < s[ti].length; li++) {
          total++;
          var v = s[ti][li];
          if (v === UNK) unkList.push({ ti: ti, li: li });
          else counts[v] = (counts[v] || 0) + 1;
        }
      }
      var overColors = [];
      var missing = [];
      var keys = Object.keys(counts);
      for (var i = 0; i < keys.length; i++) {
        var id = keys[i];
        if (counts[id] > CAP) overColors.push({ id: id, count: counts[id] });
        else if (counts[id] < CAP) missing.push({ id: id, need: CAP - counts[id] });
      }
      var needSum = missing.reduce(function (a, m) { return a + m.need; }, 0);
      var spare = unkList.length - needSum;
      var errors = [];
      if (overTubes.length) {
        errors.push('Ống vượt quá CAP=' + CAP + ': ' + overTubes.map(function (o) { return 'Ống ' + o.tube + ' (' + o.len + '/' + CAP + ')'; }).join(', '));
      }
      if (total === 0) errors.push('Bàn đang trống.');
      else if (total % CAP !== 0) errors.push('Tổng số ô (' + total + ') không chia hết cho ' + CAP + ' (lệch ' + (total % CAP) + ' ô).');
      if (overColors.length) {
        errors.push('Màu vượt quá ' + CAP + ' ô: ' + overColors.map(function (o) { return o.id + ' (' + o.count + '/' + CAP + ')'; }).join(', '));
      }
      if (spare < 0) {
        errors.push('Thiếu ' + (-spare) + ' ô (cần ' + needSum + ' ô để đủ các màu nhưng chỉ có ' + unkList.length + ' ô ?).');
      } else if (spare % CAP !== 0) {
        errors.push('Số ô ? dư (' + spare + ') không chia hết cho ' + CAP + '.');
      }
      var valid = errors.length === 0;
      if (valid && spare > 0) {
        var needNew = spare / CAP;
        var unused = (paletteIds || []).filter(function (id) { return id !== UNK && !counts[id]; });
        for (var u = 0; u < needNew; u++) {
          missing.push({ id: unused[u] || ('HIDDEN_' + (u + 1)), need: CAP });
        }
      }
      return {
        valid: valid,
        reason: errors.join(' | '),
        errors: errors,
        total: total,
        counts: counts,
        overColors: overColors,
        overTubes: overTubes,
        missing: missing,
        unkList: unkList,
        spare: spare
      };
    }

    /* ---------- Tự động xuất Bảng Luật Chốt Hạ (Auto-Contingency Rules) ---------- */
    function buildContingencyRules(s, paletteIds) {
      var val = validateBoard(s, paletteIds);
      if (!val.valid || !val.missing.length) return null;
      var exposed = findAllExposedUnknowns(s);
      var emptyTubes = [];
      for (var e = 0; e < s.length; e++) if (s[e].length === 0) emptyTubes.push(e);
      var threeFree = exposed.filter(function (u) { return u.freeSlots === CAP - 1; });
      if (!threeFree.length && !emptyTubes.length) return null;

      var rules = [];
      var allReady = true;
      for (var m = 0; m < val.missing.length; m++) {
        var col = val.missing[m].id;
        var need = val.missing[m].need;
        var stage3 = null, top2 = null, bottom1 = null, anyStage = null;
        for (var ti = 0; ti < s.length; ti++) {
          var t = s[ti];
          if (!t.length || isComplete(t)) continue;
          var tv = topValue(t), tr = topRun(t);
          if (tv === col) {
            if (tr === CAP - 1) stage3 = { ti: ti, run: tr, under: t.length > tr ? t[t.length - tr - 1] : null };
            else if (tr === CAP - 2 && !top2) top2 = { ti: ti, run: tr, under: t.length > tr ? t[t.length - tr - 1] : null };
            else if (!anyStage) anyStage = { ti: ti, run: tr, under: t.length > tr ? t[t.length - tr - 1] : null };
          } else if (t[0] === col && t.length === CAP && topRun(t) === CAP - 1) {
            bottom1 = { ti: ti, blocker: tv };
          }
        }
        if (stage3) {
          var afterTxt = stage3.under === UNK
            ? ('khóa bộ 4/4 và mở tiếp ? ở Ống ' + (stage3.ti + 1))
            : (stage3.under === null ? ('khóa bộ 4/4 và giải phóng Ống ' + (stage3.ti + 1) + ' rỗng 100%')
              : ('khóa bộ 4/4 và lộ ' + stage3.under + ' ở đáy Ống ' + (stage3.ti + 1)));
          rules.push({
            color: col, need: need, ready: true, type: 'direct3',
            sourceTube: stage3.ti, count: stage3.run,
            action: 'Đổ ' + stage3.run + ' ô từ Ống ' + (stage3.ti + 1) + ' vào ô vừa lộ → ' + afterTxt + '.'
          });
        } else if (top2 && bottom1) {
          rules.push({
            color: col, need: need, ready: true, type: 'split2_1',
            sourceTube: top2.ti, secondaryTube: bottom1.ti, count: top2.run,
            action: 'Đổ ' + top2.run + ' ô từ Ống ' + (top2.ti + 1) + ' vào ô vừa lộ' +
              (top2.under === UNK ? ' (mở tiếp ? ở Ống ' + (top2.ti + 1) + ')' : '') +
              '; khi rút lớp ' + bottom1.blocker + ' khỏi Ống ' + (bottom1.ti + 1) + ' thì đổ nốt 1 ô cuối vào khóa 4/4.'
          });
        } else if (anyStage) {
          allReady = false;
          rules.push({
            color: col, need: need, ready: false, type: 'partial',
            sourceTube: anyStage.ti, count: anyStage.run,
            action: 'Gom từ Ống ' + (anyStage.ti + 1) + ' (' + anyStage.run + ' ô) vào ô vừa lộ.'
          });
        } else {
          allReady = false;
        }
      }
      if (!rules.length) return null;
      return {
        allReady: allReady && rules.length === val.missing.length,
        exposedTubes: exposed.map(function (u) { return u.ti; }),
        threeFreeTubes: threeFree.map(function (u) { return u.ti; }),
        emptyTubes: emptyTubes,
        rules: rules
      };
    }

    /* ---------- heuristic (ADMISSIBLE) ---------- */
    function heuristic(s) {
      var seg = new Map();
      for (var ti = 0; ti < s.length; ti++) {
        var t = s[ti];
        for (var i = 0; i < t.length; i++) {
          if (i > 0 && t[i] === t[i - 1]) continue;
          seg.set(t[i], (seg.get(t[i]) || 0) + 1);
        }
      }
      var h = 0;
      seg.forEach(function (n) { if (n > 1) h += n - 1; });
      return h;
    }

    function rankScore(s) {
      var h = heuristic(s);
      var empties = s.filter(function (t) { return t.length === 0; }).length;
      h -= empties * 1.5;
      var buried = 0;
      for (var ti = 0; ti < s.length; ti++) {
        var t = s[ti];
        for (var i = 1; i < t.length; i++) if (t[i] !== t[i - 1]) buried++;
      }
      return h + buried * 0.25;
    }

    /* ---------- bảng mã màu ỔN ĐỊNH ---------- */
    var _flatIds = new Map();
    function flatCodeOf(id) {
      var c = _flatIds.get(id);
      if (c === undefined) { c = _flatIds.size; _flatIds.set(id, c); }
      return c;
    }
    function flatIdOf(code) {
      var it = _flatIds.entries(), e;
      while (!(e = it.next()).done) if (e.value[1] === code) return e.value[0];
      return '?';
    }

    /* ---------- flat encoding ---------- */
    var _charCache = [];
    function _flatChar(i) { return _charCache[i] || (_charCache[i] = String.fromCharCode(i)); }
    function flatEncode(tubes) {
      var buf = new Uint8Array(tubes.length * CAP);
      buf.fill(FLAT_EMPTY);
      for (var t = 0; t < tubes.length; t++)
        for (var k = 0; k < tubes[t].length; k++)
          buf[t * CAP + k] = flatCodeOf(tubes[t][k]);
      return buf;
    }
    function flatFromIds(buf) {
      var out = [];
      for (var t = 0; t < buf.length / CAP; t++) {
        var col = [];
        for (var k = 0; k < CAP; k++) {
          var v = buf[t * CAP + k];
          if (v === FLAT_EMPTY) break;
          col.push(flatIdOf(v));
        }
        out.push(col);
      }
      return out;
    }
    function flatLen(b, t) {
      var n = CAP;
      while (n > 0 && b[t * CAP + n - 1] === FLAT_EMPTY) n--;
      return n;
    }
    function flatFull(b, t, unkCode) {
      var o = t * CAP, c = b[o];
      if (c === FLAT_EMPTY || (unkCode !== undefined && c === unkCode)) return false;
      for (var k = 1; k < CAP; k++) if (b[o + k] !== c) return false;
      return true;
    }
    function flatTopRun(b, t) {
      var L = flatLen(b, t);
      if (!L) return 0;
      var c = b[t * CAP + L - 1], n = 0;
      for (var k = L - 1; k >= 0 && b[t * CAP + k] === c; k--) n++;
      return n;
    }
    function flatSolved(b, unkCode) {
      for (var t = 0; t < b.length / CAP; t++) {
        var o = t * CAP, c = b[o];
        if (c === FLAT_EMPTY) {
          for (var k0 = 1; k0 < CAP; k0++) if (b[o + k0] !== FLAT_EMPTY) return false;
          continue;
        }
        if (unkCode !== undefined && c === unkCode) return false;
        for (var k = 1; k < CAP; k++) if (b[o + k] !== c) return false;
      }
      return true;
    }
    function flatKey(b) {
      var s = '';
      for (var i = 0; i < b.length; i++) s += _flatChar(b[i]);
      return s;
    }
    function flatCanonKey(b) {
      var nt = b.length / CAP;
      var rows = new Array(nt);
      for (var t = 0; t < nt; t++) {
        var o = t * CAP, rs = '';
        for (var k = 0; k < CAP; k++) rs += _flatChar(b[o + k]);
        rows[t] = rs;
      }
      rows.sort();
      return rows.join('');
    }
    function flatH(b) {
      var seg = new Map();
      for (var i = 0; i < b.length; i++) {
        var v = b[i];
        if (v === FLAT_EMPTY) continue;
        if (i % CAP !== 0 && b[i - 1] === v) continue;
        seg.set(v, (seg.get(v) || 0) + 1);
      }
      var h = 0;
      seg.forEach(function (n) { if (n > 1) h += n - 1; });
      return h;
    }
    function flatEmptyCount(b) {
      var nt = b.length / CAP, e = 0;
      for (var ti = 0; ti < nt; ti++) if (b[ti * CAP] === FLAT_EMPTY) e++;
      return e;
    }
    function flatMoves(b, unkCode) {
      var nt = b.length / CAP, out = [];
      var firstEmpty = -1;
      for (var t0 = 0; t0 < nt; t0++) {
        if (b[t0 * CAP] === FLAT_EMPTY) { firstEmpty = t0; break; }
      }
      for (var i = 0; i < nt; i++) {
        var L = flatLen(b, i);
        if (!L || flatFull(b, i, unkCode)) continue;
        var c = b[i * CAP + L - 1];
        if (unkCode !== undefined && c === unkCode) continue;
        var mono = true;
        for (var m = 0; m < L - 1; m++) if (b[i * CAP + m] !== c) { mono = false; break; }
        for (var j = 0; j < nt; j++) {
          if (j === i) continue;
          var L2 = flatLen(b, j);
          if (L2 >= CAP || flatFull(b, j, unkCode)) continue;
          if (L2 === 0) {
            if (mono || j !== firstEmpty) continue;
          } else {
            if (b[j * CAP + L2 - 1] !== c) continue;
          }
          out.push(i, j);
        }
      }
      return out;
    }
    function flatApply(b, i, j) {
      var n = Math.min(flatTopRun(b, i), CAP - flatLen(b, j));
      if (n <= 0) return null;
      var nb = b.slice();
      var Li = flatLen(b, i), Lj = flatLen(b, j);
      for (var x = 0; x < n; x++) nb[j * CAP + Lj + x] = b[i * CAP + Li - 1 - x];
      for (x = 0; x < n; x++) nb[i * CAP + Li - 1 - x] = FLAT_EMPTY;
      return nb;
    }

    function FlatHeap() { this.f = []; this.b = []; this.g = []; this.id = []; this.ck = []; }
    FlatHeap.prototype.size = function () { return this.f.length; };
    FlatHeap.prototype.push = function (f, buf, g, nid, ck) {
      var i = this.f.length, p;
      this.f.push(f); this.b.push(buf); this.g.push(g); this.id.push(nid); this.ck.push(ck);
      while (i > 0) {
        p = (i - 1) >> 1;
        if (this.f[p] <= f) break;
        this.f[i] = this.f[p]; this.b[i] = this.b[p]; this.g[i] = this.g[p]; this.id[i] = this.id[p]; this.ck[i] = this.ck[p];
        i = p;
      }
      this.f[i] = f; this.b[i] = buf; this.g[i] = g; this.id[i] = nid; this.ck[i] = ck;
    };
    FlatHeap.prototype.pop = function () {
      var rf = this.f[0], rb = this.b[0], rg = this.g[0], rid = this.id[0], rck = this.ck[0];
      var lf = this.f.pop(), lb = this.b.pop(), lg = this.g.pop(), lid = this.id.pop(), lck = this.ck.pop();
      if (this.f.length) {
        var i = 0, l, r, c;
        for (;;) {
          l = i * 2 + 1;
          if (l >= this.f.length) break;
          r = l + 1;
          c = (r < this.f.length && this.f[r] < this.f[l]) ? r : l;
          if (this.f[c] >= lf) break;
          this.f[i] = this.f[c]; this.b[i] = this.b[c]; this.g[i] = this.g[c];
          this.id[i] = this.id[c]; this.ck[i] = this.ck[c];
          i = c;
        }
        this.f[i] = lf; this.b[i] = lb; this.g[i] = lg; this.id[i] = lid; this.ck[i] = lck;
      }
      return { f: rf, b: rb, g: rg, id: rid, ck: rck };
    };

    /* ---------- verdict memo ---------- */
    var _winMemo = new Map();
    function memoSet(k, v) {
      if (_winMemo.size >= maxMemo) {
        var drop = Math.floor(maxMemo * 0.25), it = _winMemo.keys(), n;
        for (var i = 0; i < drop; i++) { n = it.next(); if (n.done) break; _winMemo.delete(n.value); }
      }
      _winMemo.set(k, v);
    }
    function clearWinMemo() { _winMemo.clear(); }
    function resetAll() { _winMemo.clear(); _flatIds.clear(); }

    function isStuckFull(s) {
      for (var i = 0; i < s.length; i++) if (s[i].length < CAP) return false;
      return true;
    }

    /* ---------- EXACT SOLVER: Canonical A* (tối ưu cho bàn tới 16 ống) ---------- */
    function exactSolve(tubes, opt) {
      opt = opt || {};
      var maxStates = Math.max(2000, opt.maxStates || 320000);
      var dl = opt.deadline || (Date.now() + 6000);
      var weight = opt.weight || 1.0;
      var buf = flatEncode(tubes);
      var unkCode = _flatIds.has(UNK) ? _flatIds.get(UNK) : undefined;
      var startExactKey = flatKey(buf);
      if (weight === 1.0) {
        var memo = _winMemo.get(startExactKey);
        if (memo) return memo;
      }
      if (flatSolved(buf, unkCode)) {
        var solvedVerdict = { verdict: 'win', path: [], states: 1, bestLocked: tubes.filter(isComplete).length, needsReveal: false };
        memoSet(startExactKey, solvedVerdict);
        return solvedVerdict;
      }
      if (isStuckFull(tubes)) {
        var stuckVerdict = { verdict: 'dead', path: [], states: 0, bestLocked: tubes.filter(isComplete).length, needsReveal: false, bestState: null };
        memoSet(startExactKey, stuckVerdict);
        return stuckVerdict;
      }

      var open = new FlatHeap();
      var startCanon = flatCanonKey(buf);
      var gCanon = new Map([[startCanon, 0]]);
      var nodes = [{ pid: -1, m: null, ek: startExactKey }];
      open.push(weight * flatH(buf), buf, 0, 0, startCanon);

      var states = 1, bestLocked = 0, bestBuf = null, needsReveal = false, cur, ms, i, j, nb, nck, ng, old, q, cid;

      function track(b) {
        var locked = 0;
        for (var t = 0; t < b.length / CAP; t++) if (flatFull(b, t, unkCode)) locked++;
        if (locked > bestLocked) { bestLocked = locked; bestBuf = b.slice(); }
      }

      while (open.size()) {
        if (states >= maxStates)
          return { verdict: 'unknown', path: [], states: states, bestLocked: bestLocked,
            bestState: bestBuf ? flatFromIds(bestBuf) : null, needsReveal: needsReveal, why: 'cap' };
        if ((states & 511) === 0 && Date.now() > dl)
          return { verdict: 'unknown', path: [], states: states, bestLocked: bestLocked,
            bestState: bestBuf ? flatFromIds(bestBuf) : null, needsReveal: needsReveal, why: 'time' };

        cur = open.pop();
        if (cur.g > (gCanon.get(cur.ck) === undefined ? Infinity : gCanon.get(cur.ck))) continue;
        states++;

        if (flatSolved(cur.b, unkCode)) {
          var path = [], exactKeys = [], nid = cur.id;
          while (nid >= 0) {
            var nd = nodes[nid];
            exactKeys.push(nd.ek);
            if (nd.m) path.push(nd.m);
            nid = nd.pid;
          }
          path.reverse();
          exactKeys.reverse();
          var r = { verdict: 'win', path: path, states: states, bestLocked: bestLocked, bestState: null, needsReveal: false };
          if (weight === 1.0) {
            for (i = 0; i <= path.length && i < exactKeys.length; i++) {
              memoSet(exactKeys[i], { verdict: 'win', path: path.slice(i), states: states,
                bestLocked: bestLocked, bestState: null, needsReveal: false });
            }
          }
          return r;
        }
        track(cur.b);
        ms = flatMoves(cur.b, unkCode);
        if (!ms.length) {
          for (i = 0; i < cur.b.length / CAP; i++) {
            var L = flatLen(cur.b, i);
            if (L && unkCode !== undefined && cur.b[i * CAP + L - 1] === unkCode) { needsReveal = true; break; }
          }
          continue;
        }
        for (q = 0; q < ms.length; q += 2) {
          i = ms[q]; j = ms[q + 1];
          nb = flatApply(cur.b, i, j);
          if (!nb) continue;
          nck = flatCanonKey(nb);
          ng = cur.g + 1;
          old = gCanon.get(nck);
          if (old !== undefined && old <= ng) continue;
          gCanon.set(nck, ng);
          cid = nodes.length;
          nodes.push({ pid: cur.id, m: { from: i, to: j }, ek: flatKey(nb) });
          open.push(ng + weight * flatH(nb) - flatEmptyCount(nb) * 0.08, nb, ng, cid, nck);
        }
      }
      memoSet(startExactKey, { verdict: 'dead', path: [], states: states, bestLocked: bestLocked, needsReveal: needsReveal });
      return { verdict: 'dead', path: [], states: states, bestLocked: bestLocked,
        bestState: bestBuf ? flatFromIds(bestBuf) : null, needsReveal: needsReveal };
    }

    /* ---------- SUY LUẬN Ô ? ---------- */
    var DEDUCT_MAX = 512;
    function deductUnknowns(st, opt, paletteIds) {
      opt = opt || {};
      var val = validateBoard(st, paletteIds);
      if (!val.unkList.length) return { verdict: 'no-unknown', unk: 0, candidates: [], feasible: 0, tested: 0, totalAssign: 0 };
      if (!val.valid) {
        return { verdict: 'count-infeasible', unk: val.unkList.length, candidates: [], feasible: 0, tested: 0,
          totalAssign: 0, needTotal: val.missing.reduce(function (a, m) { return a + m.need; }, 0),
          over: val.overColors.map(function (o) { return o.id; }), reason: val.reason };
      }
      var unk = val.unkList, nUnk = unk.length;
      var short = val.missing.slice().sort(function (a, b) { return b.need - a.need; });
      var needTotal = short.reduce(function (a, s) { return a + s.need; }, 0);

      var maxAssign = opt.maxAssign || DEDUCT_MAX;
      var order = unk.map(function (_v, idx) { return idx; }).sort(function (a, b) {
        return unk[b].li - unk[a].li || unk[a].ti - unk[b].ti;
      });
      var chosen = new Array(nUnk);
      var assigns = [];
      (function rec(k) {
        if (assigns.length >= maxAssign) return;
        if (k === order.length) { assigns.push(chosen.slice()); return; }
        var ui = order[k], u = unk[ui];
        var above = (u.li + 1 < st[u.ti].length) ? st[u.ti][u.li + 1] : null;
        if (above === UNK) {
          for (var t2 = 0; t2 < nUnk; t2++) {
            if (unk[t2].ti === u.ti && unk[t2].li === u.li + 1) { above = chosen[t2]; break; }
          }
        }
        for (var q = 0; q < short.length; q++) {
          var color = short[q].id;
          if (above !== null && color === above) continue;
          var used = 0;
          for (var z = 0; z < nUnk; z++) if (chosen[z] === color) used++;
          if (used >= short[q].need) continue;
          chosen[ui] = color;
          rec(k + 1);
          chosen[ui] = undefined;
          if (assigns.length >= maxAssign) return;
        }
      })(0);

      var budget = opt.budget || 10000;
      var t0 = Date.now();
      var results = [], screened = 0, feasible = [], sc, i2;

      function tryAssign(acc, maxStates, ms) {
        var cand = st.map(function (t) { return t.slice(); });
        for (var a = 0; a < unk.length; a++) cand[unk[a].ti][unk[a].li] = acc[a];
        var r = exactSolve(cand, { maxStates: maxStates, deadline: Date.now() + ms, weight: 1.25 });
        return { acc: acc.slice(), verdict: r.verdict, len: r.path ? r.path.length : null,
          states: r.states, bestLocked: r.bestLocked || 0, path: r.path || [] };
      }

      var tryCount = Math.min(assigns.length, opt.tryCount || 24);
      var screenMs = Math.max(800, Math.floor(budget * 0.85 / Math.max(1, tryCount)));
      for (i2 = 0; i2 < tryCount; i2++) {
        var left = budget - (Date.now() - t0);
        if (left <= 0) { results.push({ acc: assigns[i2].slice(), verdict: 'unknown', len: null, states: 0, bestLocked: 0 }); continue; }
        sc = tryAssign(assigns[i2], opt.screenStates || 80000, Math.min(screenMs, left));
        screened++;
        results.push(sc);
        if (sc.verdict === 'win') { feasible.push(sc); if (!opt.verifyAll) break; }
      }
      if (!feasible.length) {
        var pool = results.filter(function (r) { return r.verdict !== 'win'; })
          .sort(function (a, b) { return b.bestLocked - a.bestLocked; })
          .slice(0, opt.topK || 8);
        for (i2 = 0; i2 < pool.length; i2++) {
          var rest = budget - (Date.now() - t0);
          if (rest <= 200) break;
          var deep = tryAssign(pool[i2].acc, opt.maxStates || 320000, rest);
          results[results.indexOf(pool[i2])] = deep;
          if (deep.verdict === 'win') { feasible.push(deep); break; }
        }
      }
      feasible.sort(function (a, b) { return a.len - b.len; });
      var allDead = screened > 0 && results.every(function (r) { return r.verdict === 'dead'; });
      return {
        verdict: feasible.length ? 'solvable' : (allDead ? 'all-dead' : 'undetermined'),
        unk: nUnk, candidates: results, feasible: feasible.length, tested: screened,
        totalAssign: assigns.length, truncated: assigns.length >= maxAssign, needTotal: needTotal
      };
    }

    /* ---------- Beam Search v2.2.0: Lock-First + Missing-Pool Staging + 3-Free-Slot Buffer ---------- */
    function beamSearchReveal(start, opt) {
      opt = opt || {};
      var val = validateBoard(start, opt.paletteIds || []);
      var missingSet = new Set(val.missing.map(function (m) { return m.id; }));
      var total = val.total;
      var unkCnt = val.unkList.length;
      var ratio = total ? unkCnt / total : 0;
      var mode = opt.mode || (ratio > 0.6 ? 'priority' : (ratio >= 0.2 ? 'balanced' : 'predict'));
      var safePrefix = !!opt.safePrefix;
      var lockAndStage = (opt.lockAndStage !== undefined) ? opt.lockAndStage : (!safePrefix && mode === 'predict');
      var minEmptyKeep = (opt.minEmptyKeep !== undefined) ? opt.minEmptyKeep : (safePrefix ? 1 : 0);
      var maxDepth = opt.maxDepth || (safePrefix ? 38 : 55);
      var beamWidth = safePrefix ? 140 : (mode === 'priority' ? 50 : (mode === 'balanced' ? 110 : 180));
      var deadline = Date.now() + (opt.budgetMs || 5500);

      function evalState(s, exposedList, depth) {
        var score = 0, empties = 0, locked = 0, stagedMiss3 = 0, stagingOther3 = 0, threeFree = 0, segPenalty = 0;
        for (var i = 0; i < s.length; i++) {
          var t = s[i];
          if (t.length === 0) { empties++; continue; }
          if (isComplete(t)) { locked++; continue; }
          if (t.length === 1) threeFree++;
          var tv = topValue(t), tr = topRun(t);
          if (tr === CAP - 1) {
            if (missingSet.has(tv)) stagedMiss3++;
            else stagingOther3++;
          }
          for (var k = 1; k < t.length; k++) if (t[k] !== t[k - 1]) segPenalty++;
        }
        score += locked * (lockAndStage ? 280 : 190);
        score += empties * (safePrefix ? 95 : 65);
        score += threeFree * 45;
        score += stagedMiss3 * 75 + stagingOther3 * 22;
        score -= segPenalty * 16;
        if (exposedList.length > 0) score += (safePrefix ? 210 : (mode === 'priority' ? 160 : 70)) * exposedList.length;
        score -= depth * (safePrefix ? 4.5 : 1.5);
        return score;
      }

      var seen = new Set([stateKeyCanon(start)]);
      var frontier = [{ s: clone(start), path: [], score: evalState(start, [], 0) }];
      var reveals = [];

      for (var d = 0; d < maxDepth; d++) {
        if (Date.now() > deadline) break;
        var next = [];
        for (var idx = 0; idx < frontier.length; idx++) {
          var node = frontier[idx], s = node.s;
          var emptyBefore = s.filter(function (t) { return t.length === 0; }).length;
          var firstEmpty = -1;
          for (var e = 0; e < s.length; e++) if (s[e].length === 0) { firstEmpty = e; break; }
          for (var i = 0; i < s.length; i++) {
            if (!s[i].length || isComplete(s[i])) continue;
            var col = topValue(s[i]);
            if (col === UNK) continue;
            var mono = s[i].every(function (x) { return x === col; });
            for (var j = 0; j < s.length; j++) {
              if (!validMove(s, i, j)) continue;
              if (s[j].length === 0 && (mono || j !== firstEmpty)) continue;
              var pLen = node.path.length;
              if (pLen >= 1 && node.path[pLen - 1].from === j && node.path[pLen - 1].to === i) continue;
              if (pLen >= 3 && node.path[pLen - 2].from === i && node.path[pLen - 2].to === j && node.path[pLen - 1].from === j && node.path[pLen - 1].to === i) continue;

              var ns = applyMoveClone(s, i, j);
              var exposedList = findAllExposedUnknowns(ns);
              var emptyAfter = ns.filter(function (t) { return t.length === 0; }).length;

              if (minEmptyKeep > 0 && emptyBefore <= minEmptyKeep && emptyAfter < minEmptyKeep && !isComplete(ns[j])) {
                continue;
              }

              var cKey = stateKeyCanon(ns);
              if (seen.has(cKey)) continue;
              seen.add(cKey);

              var pen = (emptyBefore === 1 && s[j].length === 0 && emptyAfter === 0 && !isComplete(ns[j]) && !exposedList.length) ? -250 : 0;
              var sc = evalState(ns, exposedList, d + 1) + pen;
              var child = {
                s: ns,
                path: node.path.concat({ from: i, to: j }),
                score: sc,
                exposedList: exposedList,
                exposedTube: exposedList.length ? exposedList[0].ti : -1,
                emptiesLeft: emptyAfter
              };
              if (exposedList.length > 0) {
                reveals.push(child);
                // Ở chế độ lockAndStage (như Ải 8), tiếp tục mở rộng để khóa trọn bộ 4/4 & dựng bệ chờ!
                if (lockAndStage) next.push(child);
              } else {
                next.push(child);
              }
            }
          }
        }
        next.sort(function (a, b) { return b.score - a.score; });
        frontier = next.slice(0, beamWidth);
        if (!frontier.length) break;
        if (safePrefix && reveals.length >= 8) break;
      }
      reveals.sort(function (a, b) { return b.score - a.score; });
      return reveals.slice(0, 12);
    }

    function safePrefixReveal(start, opt) {
      opt = opt || {};
      var strict = beamSearchReveal(start, {
        safePrefix: true, minEmptyKeep: 1,
        maxDepth: opt.maxDepth || 38, budgetMs: opt.budgetMs || 4000,
        paletteIds: opt.paletteIds || []
      });
      if (strict.length) return { strict: true, candidates: strict };
      var relaxed = beamSearchReveal(start, {
        safePrefix: true, minEmptyKeep: 0,
        maxDepth: opt.maxDepth || 42, budgetMs: opt.budgetMs || 4000,
        paletteIds: opt.paletteIds || []
      });
      return { strict: false, candidates: relaxed };
    }

    /* ---------- chẩn đoán bàn chết ---------- */
    function countColorInState(st, id) {
      var n = 0;
      for (var i = 0; i < st.length; i++) for (var j = 0; j < st[i].length; j++) if (st[i][j] === id) n++;
      return n;
    }
    function diagnoseDeadBoard(clean, res, paletteIds) {
      var nonEmpty = clean.filter(function (t) { return t.length; }).length;
      var fullTubes = clean.filter(function (t) { return t.length === CAP; }).length;
      var empties = clean.filter(function (t) { return t.length === 0; }).length;
      var never = [];
      if (res.bestState) {
        var done = new Set();
        res.bestState.forEach(function (t) { if (isComplete(t)) done.add(t[0]); });
        (paletteIds || []).forEach(function (id) {
          if (countColorInState(res.bestState, id) > 0 && !done.has(id)) never.push(id);
        });
      }
      var txt = '❌ Bàn này KHÔNG THỂ THẮNG (không phải do hết thời gian).\n';
      txt += 'Đã duyệt ' + res.states.toLocaleString() +
        ' trạng thái — đó là toàn bộ không gian đi được, không còn trạng thái nào ngoài đó.\n';
      txt += 'Số ống tối đa có thể xếp đúng: ' + (res.bestLocked || 0) + '/' + nonEmpty + '.\n';
      if (never.length) txt += 'Màu không bao giờ gom đủ được: ' + never.join(', ') + '.\n';
      if (res.needsReveal)
        txt += 'Có ô ? ở đỉnh đang chặn, nhưng kể cả mở đúng màu thì bàn vẫn không thắng được.\n';
      txt += 'Chẩn đoán: ' + fullTubes + '/' + clean.length + ' ống đầy, chỉ có ' + empties +
        ' ống rỗng. Khi mọi ống đều đầy thì không ống nào gộp màu được, nên không thể tạo thêm không gian.\n';
      txt += 'Cách khắc phục: thêm ống rỗng (mỗi ống thêm là thêm ' + CAP +
        ' ô không gian tạm), sửa vài ô trên bàn rồi chạy lại, hoặc tải mẫu khác.';
      return txt;
    }

    function knownVerdict(tubes) {
      var buf = flatEncode(tubes);
      return _winMemo.get(flatKey(buf)) || null;
    }
    function isKnownDead(tubes) {
      var m = knownVerdict(tubes);
      return !!(m && m.verdict === 'dead');
    }

    function spawnWorker(msg, opt) {
      opt = opt || {};
      return new Promise(function (resolve) {
        var url = null, w = null, settled = false, timer = null;
        function done(res) {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          try { if (w) w.terminate(); } catch (e) {}
          try { if (url) URL.revokeObjectURL(url); } catch (e) {}
          resolve(res);
        }
        try {
          var blob = new Blob([workerSource()], { type: 'text/javascript' });
          url = URL.createObjectURL(blob);
          w = new Worker(url);
        } catch (e) { return done(null); }
        timer = setTimeout(function () { done(null); }, opt.workerTimeoutMs || 30000);
        w.onmessage = function (e) { done(e.data && e.data.result ? e.data.result : null); };
        w.onerror = function () { done(null); };
        try { w.postMessage(msg); } catch (e) { done(null); }
      });
    }
    function solveInWorker(tubes, opt) {
      opt = opt || {};
      return spawnWorker({
        cmd: 'solve', id: 1, tubes: tubes, cap: CAP, unk: UNK,
        maxStates: opt.maxStates || 320000,
        budgetMs: opt.budgetMs || 8000,
        weight: opt.weight || 1.0
      }, opt);
    }
    function deductInWorker(tubes, opt, paletteIds) {
      opt = opt || {};
      return spawnWorker({
        cmd: 'deduct', id: 2, tubes: tubes, cap: CAP, unk: UNK,
        paletteIds: paletteIds || [],
        budget: opt.budget || 10000, maxStates: opt.maxStates || 320000,
        tryCount: opt.tryCount || 24, topK: opt.topK || 8,
        screenStates: opt.screenStates || 80000
      }, { workerTimeoutMs: opt.workerTimeoutMs || Math.max(30000, (opt.budget || 10000) + 10000) });
    }

    return {
      CAP: CAP, UNK: UNK, VERSION: VERSION,
      clone: clone, topValue: topValue, topRun: topRun,
      isComplete: isComplete, isSolved: isSolved, validMove: validMove,
      legalMoves: legalMoves, applyMove: applyMove, applyMoveClone: applyMoveClone,
      findAllUnknowns: findAllUnknowns, findAllExposedUnknowns: findAllExposedUnknowns,
      findExposedUnknown: findExposedUnknown,
      stateKeyCanon: stateKeyCanon, validateBoard: validateBoard,
      buildContingencyRules: buildContingencyRules,
      heuristic: heuristic, rankScore: rankScore, isStuckFull: isStuckFull,
      exactSolve: exactSolve, solveInWorker: solveInWorker,
      deductUnknowns: deductUnknowns, deductInWorker: deductInWorker,
      beamSearchReveal: beamSearchReveal, safePrefixReveal: safePrefixReveal,
      diagnoseDeadBoard: diagnoseDeadBoard,
      countColorInState: countColorInState,
      knownVerdict: knownVerdict, isKnownDead: isKnownDead,
      clearWinMemo: clearWinMemo, resetAll: resetAll,
      _flat: {
        flatEncode: flatEncode, flatFromIds: flatFromIds, flatKey: flatKey,
        flatCanonKey: flatCanonKey, flatH: flatH,
        flatSolved: flatSolved, flatMoves: flatMoves, flatApply: flatApply, flatLen: flatLen,
        flatFull: flatFull, flatCodeOf: flatCodeOf
      }
    };
  }

  function workerSource() {
    var parts = [];
    parts.push('var FLAT_EMPTY = ' + FLAT_EMPTY + ';');
    parts.push('var VERSION = "' + VERSION + '";');
    parts.push(makeEngine.toString());
    return [
      "'use strict';",
      parts.join('\n'),
      'self.onmessage=function(e){',
      '  var d=e.data||{};',
      '  if(d.cmd==="solve"){',
      '    var eng=makeEngine({CAP:(d.cap||4),UNK:(d.unk===undefined?"unknown":d.unk)});',
      '    var r=eng.exactSolve(d.tubes,{maxStates:d.maxStates,deadline:Date.now()+(d.budgetMs||6000),weight:d.weight||1.0});',
      '    self.postMessage({id:d.id,result:r});',
      '  }',
      '  if(d.cmd==="deduct"){',
      '    var eng2=makeEngine({CAP:(d.cap||4),UNK:(d.unk===undefined?"unknown":d.unk)});',
      '    var r2=eng2.deductUnknowns(d.tubes,{budget:d.budget,maxStates:d.maxStates,tryCount:d.tryCount,topK:d.topK,screenStates:d.screenStates},d.paletteIds||[]);',
      '    self.postMessage({id:d.id,result:r2});',
      '  }',
      '};'
    ].join('\n');
  }

  return { makeEngine: makeEngine, workerSource: workerSource, VERSION: VERSION };
});
