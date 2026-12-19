// Puzzel voor Oma — the puzzle itself: jigsaw pieces, tray, drag and snap,
// zoom. The screens around it (choosing a picture etc.) live in app.js.
//
// The screen is split into a "view" on the board (which can be zoomed and
// moved) and a tray of fixed size. Every piece is one canvas, drawn once at a
// good resolution and shown at the right size with a CSS scale: one size in
// the tray, board size on the board and while dragging.
window.Puzzle = (function () {
  'use strict';

  var CONFIG = {
    // A piece snaps when dropped within this fraction of a piece size from its spot.
    snapTolerance: 0.4,
    margin: 16, // space around everything, in CSS pixels
    gap: 16, // space between the board view and the tray
    tab: 0.25, // how far a tab sticks out, relative to the piece's shorter side
    // Tray thickness: a share of the screen, within limits (CSS pixels).
    traySide: { share: 0.24, min: 180, max: 300 }, // landscape: width
    trayBelow: { share: 0.2, min: 170, max: 270 }, // portrait: height
    twoLanesFrom: 25, // from this many pieces the tray holds two lanes
    // Zoom stops when a piece is this share of the view's shorter side.
    maxPieceShare: 1 / 3,
    maxZoom: 4,
    zoomStep: 1.5,
    // At most this many canvas pixels for all pieces together (iPad memory).
    pixelBudget: 40e6,
    dragStart: 10, // pixels of movement before a drag starts in the tray
    holdToDrag: 300, // ms: holding a tray piece still this long lets it move any way
    // Tap to place: a tap counts as "on the right spot" when it lands inside
    // the piece's own cell, widened by this share of a piece on every side.
    tapTolerance: 0.15,
    hintTime: 4500, // ms the hint glows
  };

  var T = window.TEXT;
  var play = document.getElementById('play');
  var viewEl = document.getElementById('view');
  var layerEl = document.getElementById('layer');
  var boardEl = document.getElementById('board');
  var trayEl = document.getElementById('tray');
  var trayContent = document.getElementById('tray-content');
  var loadingEl = document.getElementById('loading');
  var barEl = document.getElementById('puzzle-bar');

  var img = null;
  var cols = 0;
  var rows = 0;
  var ratio = 1; // piece height / width
  var pieces = [];
  var trayOrder = []; // pieces in the tray, in display order
  var hEdges = []; // hEdges[r][c]: edge above row r; +1 = tab points down
  var vEdges = []; // vEdges[r][c]: edge left of column c; +1 = tab points right
  var L = null; // layout: sizes and positions, recomputed on resize
  var zoom = 1;
  var panX = 0; // where the board's top-left corner is, inside the view
  var panY = 0;
  var drawn = { size: 0, res: 0, pad: 0 }; // size the canvases are drawn at
  var topZ = 10;
  var active = false;
  var onDone = null;
  var onZoom = null;
  var onChange = null;
  var hitCtx = document.createElement('canvas').getContext('2d');

  // ---------- Grid ----------

  // Pick columns x rows so pieces are as square as possible and the total is
  // close to the requested count.
  function bestGrid(count, aspect) {
    var best = null;
    for (var c = 1; c <= count; c++) {
      for (var r = 1; r <= count; r++) {
        var total = c * r;
        if (total < count * 0.8 || total > count * 1.25) continue;
        var pieceAspect = aspect * r / c; // width / height of one piece
        var score = Math.abs(Math.log(pieceAspect)) + Math.abs(total - count) / count;
        if (!best || score < best.score) best = { cols: c, rows: r, score: score };
      }
    }
    return best;
  }

  // Decide for every inner edge whether its tab points one way or the other.
  function makeEdges() {
    var rnd = function () { return Math.random() < 0.5 ? -1 : 1; };
    hEdges = [];
    vEdges = [];
    for (var r = 0; r < rows; r++) {
      hEdges.push([]);
      vEdges.push([]);
      for (var c = 0; c < cols; c++) {
        hEdges[r].push(r === 0 ? 0 : rnd());
        vEdges[r].push(c === 0 ? 0 : rnd());
      }
    }
  }

  // Outward tab direction (+1 out, -1 in, 0 straight) for each side of a piece.
  function pieceSides(p) {
    var r = p.row, c = p.col;
    return {
      top: r === 0 ? 0 : -hEdges[r][c],
      right: c === cols - 1 ? 0 : vEdges[r][c + 1],
      bottom: r === rows - 1 ? 0 : hEdges[r + 1][c],
      left: c === 0 ? 0 : -vEdges[r][c],
    };
  }

  // ---------- Jigsaw shape ----------

  // One classic tab, as cubic curves. t runs along the edge (0..1), n is how
  // far it sticks out (in units of the tab size). Symmetric, so the
  // neighbouring piece can trace it backwards.
  var TAB = [
    [0.25, 0, 0.42, 0.02, 0.40, 0.10],
    [0.36, 0.40, 0.30, 1.00, 0.50, 1.00],
    [0.70, 1.00, 0.64, 0.40, 0.60, 0.10],
    [0.58, 0.02, 0.75, 0, 1, 0],
  ];

  // Path of one piece of size w x h, with the cell's top-left corner at (ox, oy).
  function piecePath(p, w, h, ox, oy) {
    var path = new Path2D();
    var tab = CONFIG.tab * Math.min(w, h);
    var s = pieceSides(p);
    var corners = [[0, 0], [w, 0], [w, h], [0, h]];
    var signs = [s.top, s.right, s.bottom, s.left];
    path.moveTo(ox, oy);
    for (var i = 0; i < 4; i++) {
      var a = corners[i];
      var b = corners[(i + 1) % 4];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      var dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
      var nx = dy, ny = -dx; // outward normal for a clockwise path
      var sign = signs[i];
      if (!sign) {
        path.lineTo(ox + b[0], oy + b[1]);
        continue;
      }
      var pt = function (t, n) {
        return [
          ox + a[0] + dx * t * len + nx * n * tab * sign,
          oy + a[1] + dy * t * len + ny * n * tab * sign,
        ];
      };
      TAB.forEach(function (seg) {
        var c1 = pt(seg[0], seg[1]), c2 = pt(seg[2], seg[3]), e = pt(seg[4], seg[5]);
        path.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
      });
    }
    path.closePath();
    return path;
  }

  // Room around a piece of width w for its tabs (and a little extra).
  function padFor(w) {
    return Math.ceil(CONFIG.tab * Math.min(w, w * ratio)) + 2;
  }

  // ---------- Layout ----------

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

  function computeLayout() {
    var rect = play.getBoundingClientRect();
    var style = getComputedStyle(play);
    var padL = parseFloat(style.paddingLeft) || 0;
    var padR = parseFloat(style.paddingRight) || 0;
    var padT = Math.max(parseFloat(style.paddingTop) || 0, barEl.getBoundingClientRect().bottom);
    var padB = parseFloat(style.paddingBottom) || 0;
    var m = CONFIG.margin, g = CONFIG.gap;
    var X0 = padL + m, Y0 = padT;
    var W = rect.width - padL - padR - 2 * m;
    var H = rect.height - padT - padB - m;
    var side = W > H;
    var lanes = pieces.length >= CONFIG.twoLanesFrom ? 2 : 1;
    var tabF = CONFIG.tab * Math.min(1, ratio); // tab size relative to width
    var out = { side: side, lanes: lanes };

    if (side) {
      var t = CONFIG.traySide;
      var trayW = Math.round(clamp(W * t.share, t.min, t.max));
      out.tray = { x: X0 + W - trayW, y: Y0, w: trayW, h: H };
      out.view = { x: X0, y: Y0, w: W - trayW - g, h: H };
      out.cellW = trayW / lanes;
      out.trayPiece = Math.floor(out.cellW / (1 + 2 * tabF + 0.15));
      out.cellH = Math.round(out.trayPiece * (ratio + 2 * tabF + 0.15));
    } else {
      var b = CONFIG.trayBelow;
      var trayH = Math.round(clamp(H * b.share, b.min, b.max));
      out.tray = { x: X0, y: Y0 + H - trayH, w: W, h: trayH };
      out.view = { x: X0, y: Y0, w: W, h: H - trayH - g };
      out.cellH = trayH / lanes;
      out.trayPiece = Math.floor(out.cellH / (ratio + 2 * tabF + 0.15));
      out.cellW = Math.round(out.trayPiece * (1 + 2 * tabF + 0.15));
    }

    // Piece width at zoom 1: the whole board fits in the view.
    var v = out.view;
    out.baseW = Math.max(10, Math.min((v.w - 2 * m) / cols, (v.h - 2 * m) / (rows * ratio)));
    var biggest = Math.min(v.w, v.h) * CONFIG.maxPieceShare;
    out.maxZoom = clamp(biggest / Math.max(out.baseW, out.baseW * ratio), 1, CONFIG.maxZoom);
    return out;
  }

  // Current piece size on the board.
  function pw() { return L.baseW * zoom; }
  function ph() { return L.baseW * zoom * ratio; }

  function applyLayout() {
    // Remember which board point is in the middle of the view, to keep it there.
    var focus = L ? boardPointAt(L.view.w / 2, L.view.h / 2) : null;
    L = computeLayout();
    zoom = clamp(zoom, 1, L.maxZoom);
    setBox(viewEl, L.view.x, L.view.y, L.view.w, L.view.h);
    setBox(trayEl, L.tray.x, L.tray.y, L.tray.w, L.tray.h);
    trayEl.classList.toggle('vertical', L.side);
    trayEl.classList.toggle('horizontal', !L.side);
    if (focus) {
      panX = L.view.w / 2 - focus.x * pw();
      panY = L.view.h / 2 - focus.y * ph();
    }
    clampPan();
    redrawAll();
    layoutTray(false);
    notifyZoom();
  }

  function setBox(el, x, y, w, h) {
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.width = w + 'px';
    el.style.height = h + 'px';
  }

  // Board position (in pieces) under a point in the view.
  function boardPointAt(vx, vy) {
    return { x: (vx - panX) / pw(), y: (vy - panY) / ph() };
  }

  // Keep the board in sight: centred when it fits, otherwise filling the
  // view, with its edges no more than a small margin from the view's edges.
  function clampPan() {
    var bw = cols * pw(), bh = rows * ph();
    var v = L.view, m = CONFIG.margin * 2;
    if (bw <= v.w - 2 * m) panX = (v.w - bw) / 2;
    else panX = clamp(panX, v.w - bw - m, m);
    if (bh <= v.h - 2 * m) panY = (v.h - bh) / 2;
    else panY = clamp(panY, v.h - bh - m, m);
  }

  // Place the board and every piece on it after a zoom or pan.
  function updateBoard() {
    layerEl.style.transform = 'translate3d(' + panX + 'px,' + panY + 'px,0)';
    boardEl.style.width = cols * pw() + 'px';
    boardEl.style.height = rows * ph() + 'px';
    pieces.forEach(function (p) {
      if (p.where === 'board') placeOnBoard(p);
    });
    placeHintSpot();
  }

  // ---------- Pieces ----------

  function createPieces() {
    pieces.forEach(function (p) { p.el.remove(); });
    pieces = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var canvas = document.createElement('canvas');
        canvas.className = 'piece';
        var p = { col: c, row: r, el: canvas, placed: false, where: 'tray', bx: 0, by: 0, scale: 1 };
        canvas._piece = p;
        pieces.push(p);
      }
    }
  }

  // Draw all pieces at a size that looks sharp both on the board and in the
  // tray, within the memory budget.
  function redrawAll() {
    var size = Math.round(Math.max(pw(), L.trayPiece));
    var pad = padFor(size);
    var area = (size + 2 * pad) * (size * ratio + 2 * pad) * pieces.length;
    var res = Math.min(window.devicePixelRatio || 1, Math.sqrt(CONFIG.pixelBudget / area));
    if (size !== drawn.size || res !== drawn.res) {
      drawn = { size: size, res: res, pad: pad };
      pieces.forEach(drawPiece);
      layoutTray(false);
    }
    updateBoard();
  }

  function drawPiece(p) {
    var w = drawn.size, h = w * ratio, pad = drawn.pad, res = drawn.res;
    var cw = w + 2 * pad, ch = h + 2 * pad;
    var canvas = p.el;
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvas.width = Math.round(cw * res);
    canvas.height = Math.round(ch * res);

    var path = piecePath(p, w, h, pad, pad);
    p.hitPath = path; // in CSS pixels of the unscaled canvas

    var ctx = canvas.getContext('2d');
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.save();
    ctx.clip(path);

    // Source area in the image: the cell plus room for the tabs, kept within
    // the image (Safari draws nothing for out-of-range areas).
    var sx = img.naturalWidth / cols / w; // image px per drawn px
    var sy = img.naturalHeight / rows / h;
    var x0 = p.col * w - pad, y0 = p.row * h - pad;
    var x1 = x0 + cw, y1 = y0 + ch;
    var cx0 = Math.max(0, x0), cy0 = Math.max(0, y0);
    var cx1 = Math.min(cols * w, x1), cy1 = Math.min(rows * h, y1);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      cx0 * sx, cy0 * sy, (cx1 - cx0) * sx, (cy1 - cy0) * sy,
      cx0 - x0, cy0 - y0, cx1 - cx0, cy1 - cy0
    );
    var lw = Math.max(1, w / 60);
    if (!p.placed) {
      // A faint light edge on top and dark edge below give a little depth.
      ctx.lineWidth = 2 * lw;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.translate(lw, lw);
      ctx.stroke(path);
      ctx.translate(-2 * lw, -2 * lw);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.stroke(path);
    }
    ctx.restore();
    ctx.lineWidth = p.placed ? lw * 0.5 : lw;
    ctx.strokeStyle = p.placed ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.55)';
    ctx.stroke(path);
  }

  // Show a piece with its cell's top-left corner at (x, y) in its parent's
  // coordinates, with the cell 'width' pixels wide.
  function show(p, x, y, width) {
    var s = width / drawn.size;
    p.scale = s;
    p.el.style.transform = 'translate3d(' + (x - drawn.pad * s) + 'px,' +
      (y - drawn.pad * s) + 'px,0) scale(' + s + ')';
  }

  function placeOnBoard(p) {
    var bx = p.placed ? p.col : p.bx;
    var by = p.placed ? p.row : p.by;
    show(p, bx * pw(), by * ph(), pw());
  }

  // ---------- Tray ----------

  function trayCell(index) {
    var lane = index % L.lanes;
    var step = Math.floor(index / L.lanes);
    var col = L.side ? lane : step;
    var row = L.side ? step : lane;
    return {
      x: col * L.cellW + (L.cellW - L.trayPiece) / 2,
      y: row * L.cellH + (L.cellH - L.trayPiece * ratio) / 2,
    };
  }

  // Index in the tray closest to a point given in tray-content coordinates.
  function trayIndexAt(x, y) {
    var col = Math.max(0, Math.floor(x / L.cellW));
    var row = Math.max(0, Math.floor(y / L.cellH));
    var lane = L.side ? Math.min(col, L.lanes - 1) : Math.min(row, L.lanes - 1);
    var step = L.side ? row : col;
    return Math.min(step * L.lanes + lane, trayOrder.length);
  }

  function layoutTray(animate) {
    if (!L || !drawn.size) return;
    var steps = Math.ceil(trayOrder.length / L.lanes);
    if (L.side) {
      trayContent.style.width = L.tray.w + 'px';
      trayContent.style.height = Math.max(L.tray.h, steps * L.cellH) + 'px';
    } else {
      trayContent.style.width = Math.max(L.tray.w, steps * L.cellW) + 'px';
      trayContent.style.height = L.tray.h + 'px';
    }
    trayOrder.forEach(function (p, i) {
      var pos = trayCell(i);
      p.el.classList.toggle('snapping', !!animate);
      show(p, pos.x, pos.y, L.trayPiece);
    });
    if (animate) {
      setTimeout(function () {
        trayOrder.forEach(function (p) { p.el.classList.remove('snapping'); });
      }, 200);
    }
  }

  function putInTray(p, index) {
    p.where = 'tray';
    p.el.style.zIndex = '';
    trayContent.appendChild(p.el);
    trayOrder.splice(index, 0, p);
  }

  function shuffle() {
    var order = pieces.slice();
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = order[i]; order[i] = order[j]; order[j] = t;
    }
    trayOrder = [];
    order.forEach(function (p) {
      p.placed = false;
      p.el.classList.remove('fit', 'snapping', 'dragging', 'hint', 'selected', 'moving');
      putInTray(p, trayOrder.length);
    });
    topZ = 10;
    trayEl.scrollTop = 0;
    trayEl.scrollLeft = 0;
  }

  // ---------- Finding the piece under a finger ----------

  // Pieces have transparent corners, so check the actual jigsaw shape.
  function pieceAt(clientX, clientY) {
    var els = document.elementsFromPoint(clientX, clientY);
    for (var i = 0; i < els.length; i++) {
      var p = els[i]._piece;
      if (!p) continue;
      var r = els[i].getBoundingClientRect();
      var s = r.width / (drawn.size + 2 * drawn.pad);
      if (hitCtx.isPointInPath(p.hitPath, (clientX - r.left) / s, (clientY - r.top) / s)) {
        return p;
      }
    }
    return null;
  }

  function inside(r, x, y) {
    return x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
  }

  // Ignore touches while a dialog or the photo is open over the puzzle.
  function dialogOpen() {
    return !!document.querySelector('.overlay:not([hidden])');
  }

  // ---------- Touch and mouse ----------

  var pending = null; // finger down on a tray piece, not yet dragging
  var tap = null; // finger down on empty board or tray space; may become a tap
  var drag = null; // a piece following the finger
  var viewPointers = {}; // fingers on empty board space, for moving and pinching
  var gesture = null;

  document.addEventListener('pointerdown', function (e) {
    if (!active || !L || dialogOpen()) return;
    unlockAudio();
    if (drag || pending) return; // one piece at a time
    var p = pieceAt(e.clientX, e.clientY);

    if (p && !p.placed && p.where === 'tray' && e.pointerType !== 'mouse') {
      // In the tray, a swipe along the tray scrolls it. Moving the piece
      // towards the board, or holding it still for a moment, picks it up.
      pending = {
        piece: p, id: e.pointerId,
        startX: e.clientX, startY: e.clientY,
        lastX: e.clientX, lastY: e.clientY,
        timer: setTimeout(function () {
          if (pending) {
            startDrag(pending.piece, pending.id, pending.lastX, pending.lastY,
              pending.startX, pending.startY);
          }
        }, CONFIG.holdToDrag),
      };
      return;
    }
    if (p && !p.placed && !gesture) {
      e.preventDefault();
      startDrag(p, e.pointerId, e.clientX, e.clientY);
      return;
    }
    // Empty board space (or a piece that is already in place): move or pinch.
    // A short tap there moves the selected piece to that spot.
    if (inside(L.view, e.clientX, e.clientY)) {
      e.preventDefault();
      tap = Object.keys(viewPointers).length ? null
        : { id: e.pointerId, x: e.clientX, y: e.clientY, onBoard: true };
      viewPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      startGesture();
      return;
    }
    // Empty space in the tray: a tap there puts the selected piece back.
    if (inside(L.tray, e.clientX, e.clientY)) {
      tap = { id: e.pointerId, x: e.clientX, y: e.clientY, onBoard: false };
    }
  }, { passive: false });

  window.addEventListener('pointermove', function (e) {
    if (tap && e.pointerId === tap.id &&
        Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > CONFIG.dragStart) {
      tap = null; // moving or scrolling, not tapping
    }
    if (pending && e.pointerId === pending.id) {
      pending.lastX = e.clientX;
      pending.lastY = e.clientY;
      var dx = e.clientX - pending.startX;
      var dy = e.clientY - pending.startY;
      var across = L.side ? Math.abs(dx) : Math.abs(dy);
      var along = L.side ? Math.abs(dy) : Math.abs(dx);
      if (across > CONFIG.dragStart && across > along) {
        startDrag(pending.piece, pending.id, e.clientX, e.clientY, pending.startX, pending.startY);
      } else if (along > CONFIG.dragStart) {
        cancelPending(); // the tray is scrolling
      }
      return;
    }
    if (drag && e.pointerId === drag.id) {
      e.preventDefault();
      moveDrag(e.clientX, e.clientY);
      return;
    }
    if (viewPointers[e.pointerId]) {
      e.preventDefault();
      viewPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      moveGesture();
    }
  }, { passive: false });

  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);

  function onPointerEnd(e) {
    var tapped = e.type === 'pointerup';
    if (pending && e.pointerId === pending.id) {
      var p = pending.piece;
      cancelPending();
      if (tapped) tapPiece(p); // a short tap on a tray piece
      return;
    }
    if (drag && e.pointerId === drag.id) {
      endDrag();
      return;
    }
    var t = tap && e.pointerId === tap.id ? tap : null;
    if (t) tap = null;
    if (viewPointers[e.pointerId]) {
      delete viewPointers[e.pointerId];
      startGesture(); // continue with the fingers that are left, if any
    }
    if (t && tapped && active) {
      if (t.onBoard) tapBoard(t.x, t.y);
      else tapTray(t.x, t.y);
    }
  }

  function cancelPending() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending = null;
  }

  // ---------- Moving and pinching the board ----------

  function startGesture() {
    var ids = Object.keys(viewPointers);
    if (!ids.length) {
      var wasPinch = gesture && gesture.pinched;
      gesture = null;
      if (wasPinch) redrawAll(); // sharpen the pieces at their new size
      return;
    }
    var a = viewPointers[ids[0]], b = viewPointers[ids[1]] || a;
    gesture = {
      pinched: gesture ? gesture.pinched : false,
      midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2,
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      zoom: zoom, panX: panX, panY: panY,
      two: ids.length > 1,
    };
  }

  function moveGesture() {
    var ids = Object.keys(viewPointers);
    var a = viewPointers[ids[0]], b = viewPointers[ids[1]] || a;
    var midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    var g = gesture;
    if (g.two && ids.length > 1 && g.dist > 0) {
      // Pinch: zoom around the point between the fingers.
      var fx = g.midX - L.view.x, fy = g.midY - L.view.y;
      var bx = (fx - g.panX) / (L.baseW * g.zoom);
      var by = (fy - g.panY) / (L.baseW * g.zoom * ratio);
      zoom = clamp(g.zoom * Math.hypot(a.x - b.x, a.y - b.y) / g.dist, 1, L.maxZoom);
      panX = midX - L.view.x - bx * pw();
      panY = midY - L.view.y - by * ph();
      g.pinched = true;
      notifyZoom();
    } else {
      panX = g.panX + midX - g.midX;
      panY = g.panY + midY - g.midY;
    }
    clampPan();
    updateBoard();
  }

  // Zoom by a factor, around the middle of the view (for the buttons).
  function zoomBy(factor) {
    if (!L) return;
    var c = boardPointAt(L.view.w / 2, L.view.h / 2);
    zoom = clamp(zoom * factor, 1, L.maxZoom);
    if (zoom < 1.01) zoom = 1;
    panX = L.view.w / 2 - c.x * pw();
    panY = L.view.h / 2 - c.y * ph();
    clampPan();
    redrawAll();
    notifyZoom();
  }

  function notifyZoom() {
    if (onZoom && L) onZoom({ canZoomIn: zoom < L.maxZoom - 0.01, canZoomOut: zoom > 1.01 });
  }

  // ---------- Dragging a piece ----------

  // startX/startY: where the finger first touched (if earlier than now).
  function startDrag(p, pointerId, clientX, clientY, startX, startY) {
    cancelPending();
    tap = null;
    // Remember where the piece was, in case this turns out to be a tap.
    var from = p.where === 'tray' ? { tray: trayOrder.indexOf(p) } : { board: true };
    // Where the piece's cell is on screen now, and where the finger is on it.
    var r = p.el.getBoundingClientRect();
    var cellX = r.left + drawn.pad * p.scale;
    var cellY = r.top + drawn.pad * p.scale;
    var width = drawn.size * p.scale;
    // Measured from where the finger first touched, so the piece stays under
    // the same spot of the finger even if the drag started a little later.
    var grabX = startX === undefined ? clientX : startX;
    var grabY = startY === undefined ? clientY : startY;
    var relX = clamp((grabX - cellX) / width, 0, 1);
    var relY = clamp((grabY - cellY) / (width * ratio), 0, 1);

    if (p.where === 'tray') {
      trayOrder.splice(trayOrder.indexOf(p), 1);
      layoutTray(true);
    }
    p.where = 'drag';
    p.el.classList.remove('hint'); // the spot on the board keeps pulsing
    play.appendChild(p.el);
    p.el.classList.remove('snapping');
    p.el.classList.add('dragging');
    p.el.style.zIndex = 1000;
    // The piece takes on its board size, under the same spot of the finger.
    drag = {
      piece: p, id: pointerId, relX: relX, relY: relY,
      startX: startX === undefined ? clientX : startX,
      startY: startY === undefined ? clientY : startY,
      moved: false, from: from,
    };
    moveDrag(clientX, clientY);
  }

  function moveDrag(clientX, clientY) {
    var p = drag.piece;
    if (Math.hypot(clientX - drag.startX, clientY - drag.startY) > CONFIG.dragStart) {
      drag.moved = true;
    }
    var w = pw(), h = ph();
    p.dragX = clamp(clientX - drag.relX * w, -w / 2, window.innerWidth - w / 2);
    p.dragY = clamp(clientY - drag.relY * h, -h / 2, window.innerHeight - h / 2);
    show(p, p.dragX, p.dragY, w);
  }

  function endDrag() {
    if (!drag.moved) {
      // The finger didn't really move: that's a tap, not a drag.
      var p = drag.piece, from = drag.from;
      drag = null;
      p.el.classList.remove('dragging');
      if (from.board) {
        p.where = 'board';
        layerEl.appendChild(p.el);
        placeOnBoard(p);
      } else {
        putInTray(p, from.tray);
        layoutTray(false);
      }
      tapPiece(p);
      return;
    }
    select(null);
    dropPiece();
    notifyChange();
  }

  function dropPiece() {
    var p = drag.piece;
    drag = null;
    p.el.classList.remove('dragging');
    var w = pw(), h = ph();
    var cx = p.dragX + w / 2, cy = p.dragY + h / 2;
    // Position on the board, in pieces.
    var bx = (p.dragX - L.view.x - panX) / w;
    var by = (p.dragY - L.view.y - panY) / h;
    var dist = Math.hypot((bx - p.col) * w, (by - p.row) * h);

    if (inside(L.tray, cx, cy)) {
      // Back into the tray, where it was dropped.
      var tr = trayEl.getBoundingClientRect();
      putInTray(p, trayIndexAt(cx - tr.left + trayEl.scrollLeft, cy - tr.top + trayEl.scrollTop));
      layoutTray(true);
    } else if (dist <= CONFIG.snapTolerance * Math.min(w, h)) {
      placePiece(p, bx, by);
    } else if (inside(L.view, cx, cy)) {
      // Stays where it was dropped.
      p.where = 'board';
      p.bx = bx;
      p.by = by;
      layerEl.appendChild(p.el);
      p.el.style.zIndex = ++topZ;
      placeOnBoard(p);
    } else {
      // Dropped somewhere else (for example on the buttons): back to the tray.
      putInTray(p, trayOrder.length);
      layoutTray(true);
    }
  }

  function placePiece(p, bx, by) {
    p.placed = true;
    p.where = 'board';
    layerEl.appendChild(p.el);
    p.el.style.zIndex = 1; // flat on the board, under loose pieces
    drawPiece(p);
    // Slide from where it was dropped into its spot.
    p.bx = bx;
    p.by = by;
    show(p, bx * pw(), by * ph(), pw());
    void p.el.offsetWidth;
    p.el.classList.add('snapping');
    placeOnBoard(p);
    fitFeedback(p);
  }

  // The click, the glow, and the finished check, once a piece is in place.
  function fitFeedback(p) {
    if (selected === p) select(null);
    playClick();
    p.el.classList.remove('fit');
    void p.el.offsetWidth; // restart the glow animation
    p.el.classList.add('fit');
    setTimeout(function () { p.el.classList.remove('snapping'); }, 200);
    if (hintState && hintState.piece === p) clearHint();

    if (pieces.every(function (q) { return q.placed; })) {
      setTimeout(function () { if (active && onDone) onDone(); }, 700);
    }
  }

  // ---------- Tap to place ----------
  //
  // Tap a loose piece to select it (it lights up), then tap where it should
  // go: a spot on the board, or the tray to put a board piece back. Tapping
  // the selected piece again lets go of it; tapping another loose piece
  // selects that one instead.

  var selected = null;

  function select(p) {
    if (selected) selected.el.classList.remove('selected');
    selected = p || null;
    if (selected) selected.el.classList.add('selected');
  }

  function tapPiece(p) {
    if (p.placed) return;
    if (selected === p) { select(null); return; }
    if (selected && selected.where === 'board' && p.where === 'tray') {
      sendToTray(selected, trayOrder.indexOf(p));
      return;
    }
    select(p);
  }

  function tapBoard(clientX, clientY) {
    if (selected) moveTo(selected, clientX, clientY);
  }

  function tapTray(clientX, clientY) {
    if (!selected) return;
    if (selected.where === 'tray') { select(null); return; }
    var tr = trayEl.getBoundingClientRect();
    sendToTray(selected, trayIndexAt(clientX - tr.left + trayEl.scrollLeft,
      clientY - tr.top + trayEl.scrollTop));
  }

  // Glide a piece to a tapped spot on the board. If the tap is on its own
  // spot (generously), it goes into place.
  function moveTo(p, clientX, clientY) {
    select(null);
    var w = pw(), h = ph();
    // Where the piece is on screen now, in board-layer coordinates.
    var r = p.el.getBoundingClientRect();
    var fromX = r.left + drawn.pad * p.scale - L.view.x - panX;
    var fromY = r.top + drawn.pad * p.scale - L.view.y - panY;
    var fromW = drawn.size * p.scale;
    if (p.where === 'tray') {
      trayOrder.splice(trayOrder.indexOf(p), 1);
      layoutTray(true);
    }
    p.where = 'board';
    layerEl.appendChild(p.el);
    p.el.style.zIndex = ++topZ;
    p.el.classList.remove('snapping');
    show(p, fromX, fromY, fromW);
    void p.el.offsetWidth;
    p.el.classList.add('moving');

    // The tap, in pieces from the board's top-left corner.
    var tx = (clientX - L.view.x - panX) / w;
    var ty = (clientY - L.view.y - panY) / h;
    var m = CONFIG.tapTolerance;
    if (tx > p.col - m && tx < p.col + 1 + m && ty > p.row - m && ty < p.row + 1 + m) {
      p.placed = true;
      p.el.style.zIndex = 1;
      drawPiece(p);
      placeOnBoard(p);
      fitFeedback(p);
    } else {
      // Centred on the tap.
      p.bx = tx - 0.5;
      p.by = ty - 0.5;
      placeOnBoard(p);
    }
    setTimeout(function () { p.el.classList.remove('moving'); }, 400);
    notifyChange();
  }

  function sendToTray(p, index) {
    select(null);
    putInTray(p, Math.min(index, trayOrder.length));
    layoutTray(true);
    notifyChange();
  }

  // ---------- Saving and restoring ----------

  // Everything needed to put the puzzle back exactly as it is: the grid, the
  // shapes, and where each piece is. Pieces are listed row by row.
  function getState() {
    if (!pieces.length) return null;
    return {
      cols: cols,
      rows: rows,
      hEdges: hEdges,
      vEdges: vEdges,
      pieces: pieces.map(function (p) {
        if (p.placed) return ['placed'];
        if (p.where === 'board') return ['board', round3(p.bx), round3(p.by)];
        return ['tray'];
      }),
      tray: trayOrder.map(function (p) { return pieces.indexOf(p); }),
      complete: pieces.every(function (p) { return p.placed; }),
    };
  }

  function round3(v) { return Math.round(v * 1000) / 1000; }

  // Put the pieces back as saved. Returns false if the save doesn't fit this
  // picture (then the puzzle starts fresh).
  function restoreState(st) {
    if (!st || st.cols !== cols || st.rows !== rows || !st.pieces ||
        st.pieces.length !== pieces.length) return false;
    hEdges = st.hEdges;
    vEdges = st.vEdges;
    trayOrder = [];
    topZ = 10;
    var inTray = {};
    pieces.forEach(function (p, i) {
      var s = st.pieces[i];
      p.placed = s[0] === 'placed';
      if (s[0] === 'tray') { inTray[i] = true; return; }
      p.where = 'board';
      p.bx = s[1] || 0;
      p.by = s[2] || 0;
      layerEl.appendChild(p.el);
      p.el.style.zIndex = p.placed ? 1 : ++topZ;
    });
    // Tray pieces in their saved order, then any the save missed.
    (st.tray || []).forEach(function (i) {
      if (inTray[i]) { putInTray(pieces[i], trayOrder.length); delete inTray[i]; }
    });
    Object.keys(inTray).forEach(function (i) { putInTray(pieces[i], trayOrder.length); });
    return true;
  }

  function notifyChange() {
    if (active && onChange) onChange(getState());
  }

  // ---------- Hint ----------

  var hintState = null; // { piece, spot, timer }

  // Show one loose piece and its spot on the board. Asked again while that
  // piece is still loose, it shows the same piece.
  function hint() {
    if (!active || !L || drag) return;
    var p = hintState && !hintState.piece.placed && hintState.piece.where !== 'drag'
      ? hintState.piece : pickHint();
    clearHint();
    if (!p) return;
    var spot = document.createElement('div');
    spot.className = 'hint-spot';
    layerEl.appendChild(spot);
    hintState = { piece: p, spot: spot, timer: setTimeout(clearHint, CONFIG.hintTime) };
    placeHintSpot();
    bringIntoView(p.col, p.row);
    if (p.where === 'tray') scrollTrayTo(p);
    else p.el.style.zIndex = ++topZ;
    void p.el.offsetWidth; // restart the glow
    p.el.classList.add('hint');
  }

  // A helpful piece: one that fits next to a placed piece, otherwise an edge
  // piece (that's how most people start), otherwise any loose piece.
  function pickHint() {
    var free = pieces.filter(function (p) { return !p.placed && p.where !== 'drag'; });
    if (!free.length) return null;
    var placed = {};
    pieces.forEach(function (q) { if (q.placed) placed[q.col + ',' + q.row] = true; });
    var next = free.filter(function (p) {
      return placed[(p.col - 1) + ',' + p.row] || placed[(p.col + 1) + ',' + p.row] ||
        placed[p.col + ',' + (p.row - 1)] || placed[p.col + ',' + (p.row + 1)];
    });
    var edge = free.filter(function (p) {
      return p.col === 0 || p.row === 0 || p.col === cols - 1 || p.row === rows - 1;
    });
    var pool = next.length ? next : edge.length ? edge : free;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function placeHintSpot() {
    if (!hintState || !L) return;
    var st = hintState.spot.style, p = hintState.piece;
    st.left = p.col * pw() + 'px';
    st.top = p.row * ph() + 'px';
    st.width = pw() + 'px';
    st.height = ph() + 'px';
  }

  function clearHint() {
    if (!hintState) return;
    clearTimeout(hintState.timer);
    hintState.spot.remove();
    hintState.piece.el.classList.remove('hint');
    hintState = null;
  }

  // When zoomed in, glide the board so a cell is in sight.
  function bringIntoView(col, row) {
    var x = panX + col * pw(), y = panY + row * ph();
    if (x >= 0 && y >= 0 && x + pw() <= L.view.w && y + ph() <= L.view.h) return;
    panX = L.view.w / 2 - (col + 0.5) * pw();
    panY = L.view.h / 2 - (row + 0.5) * ph();
    clampPan();
    layerEl.classList.add('gliding');
    updateBoard();
    setTimeout(function () { layerEl.classList.remove('gliding'); }, 450);
  }

  // Scroll the tray so a piece is in the middle of it.
  function scrollTrayTo(p) {
    var pos = trayCell(trayOrder.indexOf(p));
    if (L.side) {
      trayEl.scrollTo({ top: pos.y - (L.tray.h - L.cellH) / 2, behavior: 'smooth' });
    } else {
      trayEl.scrollTo({ left: pos.x - (L.tray.w - L.cellW) / 2, behavior: 'smooth' });
    }
  }

  // ---------- Sound: a soft, short click ----------

  var audio = null;

  function unlockAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state === 'suspended') audio.resume();
  }

  function playClick() {
    if (!audio) return;
    var now = audio.currentTime;
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain).connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // ---------- Start and stop ----------

  var resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!active || !pieces.length || !L) return;
      if (drag || gesture) { onResize(); return; } // try again afterwards
      applyLayout();
    }, 100);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  // Start a puzzle: opts.image (address of the picture), opts.pieces (about
  // how many pieces), opts.onDone (called when the last piece is placed),
  // opts.onZoom (called with { canZoomIn, canZoomOut } when that may change),
  // opts.saved (a getState() result to continue from), opts.onChange (called
  // with getState() whenever a piece is put down, to save it).
  function start(opts) {
    stop();
    active = true;
    onChange = opts.onChange;
    onDone = opts.onDone;
    onZoom = opts.onZoom;
    loadingEl.textContent = T.loading;
    loadingEl.hidden = false;
    var picture = new Image();
    picture.onload = function () {
      if (!active) return;
      img = picture;
      var grid = bestGrid(opts.pieces, img.naturalWidth / img.naturalHeight);
      cols = grid.cols;
      rows = grid.rows;
      ratio = (img.naturalHeight / rows) / (img.naturalWidth / cols);
      loadingEl.hidden = true;
      createPieces();
      if (!restoreState(opts.saved)) {
        makeEdges();
        shuffle();
      }
      trayEl.scrollTop = 0;
      trayEl.scrollLeft = 0;
      zoom = 1;
      L = null;
      drawn = { size: 0, res: 0, pad: 0 };
      applyLayout();
      notifyChange();
    };
    picture.onerror = function () {
      loadingEl.textContent = T.loadError;
    };
    picture.src = opts.image;
  }

  // Remove the puzzle from the screen.
  function stop() {
    active = false;
    select(null);
    tap = null;
    clearHint();
    cancelPending();
    drag = null;
    gesture = null;
    viewPointers = {};
    pieces.forEach(function (p) { p.el.remove(); });
    pieces = [];
    trayOrder = [];
    L = null;
  }

  // "Opnieuw beginnen": all pieces back into the tray, shuffled.
  function restart() {
    if (!pieces.length || !L || drag) return;
    select(null);
    clearHint();
    makeEdges();
    shuffle();
    drawn = { size: 0, res: 0, pad: 0 };
    redrawAll();
    notifyChange();
  }

  return {
    start: start,
    stop: stop,
    restart: restart,
    hint: hint,
    getState: getState,
    zoomIn: function () { zoomBy(CONFIG.zoomStep); },
    zoomOut: function () { zoomBy(1 / CONFIG.zoomStep); },
    bestGrid: bestGrid,
    isDragging: function () { return !!drag || !!gesture; },
  };
})();
