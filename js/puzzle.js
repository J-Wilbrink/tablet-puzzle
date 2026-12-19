// Puzzel voor Oma — step 2: jigsaw-shaped pieces and a scrollable tray.
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var requested = parseInt(params.get('stukjes'), 10); // for testing: ?stukjes=100

  var CONFIG = {
    image: 'images/nederland/tulpenveld-molen.jpg',
    pieceCount: requested >= 4 && requested <= 150 ? requested : 12,
    // A piece snaps when dropped within this fraction of a piece size from its spot.
    snapTolerance: 0.4,
    margin: 16, // space around everything, in CSS pixels
    gap: 20, // space between the board and the tray
    tab: 0.25, // how far a tab sticks out, relative to the piece's shorter side
    // Tray: up to this many columns (landscape) or rows (portrait), as long
    // as the pieces stay at least this big compared with a one-column tray.
    maxTrayLanes: 3,
    trayKeepSize: 0.85,
    dragStart: 10, // pixels of movement before a drag starts
    holdToDrag: 300, // ms: holding a piece still this long lets it move any way
  };

  var T = window.TEXT;
  var play = document.getElementById('play');
  var boardEl = document.getElementById('board');
  var trayEl = document.getElementById('tray');
  var trayContent = document.getElementById('tray-content');
  var loadingEl = document.getElementById('loading');
  var doneEl = document.getElementById('done');

  var img = null;
  var cols = 0;
  var rows = 0;
  var pieces = [];
  var trayOrder = []; // pieces currently in the tray, in display order
  var hEdges = []; // hEdges[r][c]: edge above row r; +1 = tab points down
  var vEdges = []; // vEdges[r][c]: edge left of column c; +1 = tab points right
  var layout = null; // pixel sizes, recomputed on every resize
  var topZ = 10;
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

  // Path of one piece, with the cell's top-left corner at (ox, oy).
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

  // ---------- Layout ----------

  // Landscape: board left, tray right. Portrait: board on top, tray below.
  function computeLayout() {
    var rect = play.getBoundingClientRect();
    var style = getComputedStyle(play);
    var padL = parseFloat(style.paddingLeft) || 0;
    var padR = parseFloat(style.paddingRight) || 0;
    var padT = parseFloat(style.paddingTop) || 0;
    var padB = parseFloat(style.paddingBottom) || 0;
    var m = CONFIG.margin;
    var g = CONFIG.gap;
    var areaX = padL + m;
    var areaY = padT + m;
    var W = rect.width - padL - padR - 2 * m;
    var H = rect.height - padT - padB - 2 * m;
    var side = W > H;

    var ratio = (img.naturalHeight / rows) / (img.naturalWidth / cols); // h / w
    var tabF = CONFIG.tab * Math.min(1, ratio); // tab size relative to w
    var cellWF = 1 + 2 * tabF + 0.1; // tray cell size relative to w
    var cellHF = ratio + 2 * tabF + 0.1;

    function widthFor(lanes) {
      if (side) return Math.min((W - g) / (cols + lanes * cellWF), H / (rows * ratio));
      return Math.min(W / cols, (H - g) / (rows * ratio + lanes * cellHF));
    }

    var lanes = 1;
    var w1 = widthFor(1);
    for (var k = 2; k <= CONFIG.maxTrayLanes; k++) {
      if (widthFor(k) >= CONFIG.trayKeepSize * w1) lanes = k;
    }

    var w = Math.floor(widthFor(lanes));
    var h = Math.floor(w * ratio);
    var tab = Math.ceil(tabF * w);
    var boardW = w * cols, boardH = h * rows;
    var cellW = Math.round(cellWF * w), cellH = Math.round(cellHF * w);
    var L = {
      w: w, h: h, tab: tab, pad: tab + 2,
      side: side, lanes: lanes, cellW: cellW, cellH: cellH,
      boardW: boardW, boardH: boardH,
      minX: padL, minY: padT,
      maxX: rect.width - padR, maxY: rect.height - padB,
    };

    if (side) {
      var trayW = lanes * cellW;
      var totalW = boardW + g + trayW;
      L.boardX = Math.round(areaX + (W - totalW) / 2);
      L.boardY = Math.round(areaY + (H - boardH) / 2);
      L.trayX = L.boardX + boardW + g;
      L.trayY = areaY;
      L.trayW = trayW;
      L.trayH = H;
    } else {
      var trayH = lanes * cellH;
      var totalH = boardH + g + trayH;
      L.boardX = Math.round(areaX + (W - boardW) / 2);
      L.boardY = Math.round(areaY + (H - totalH) / 2);
      L.trayX = areaX;
      L.trayY = L.boardY + boardH + g;
      L.trayW = W;
      L.trayH = trayH;
    }
    return L;
  }

  function applyLayout() {
    layout = computeLayout();
    var L = layout;
    setBox(boardEl, L.boardX, L.boardY, L.boardW, L.boardH);
    setBox(trayEl, L.trayX, L.trayY, L.trayW, L.trayH);
    trayEl.className = L.side ? 'vertical' : 'horizontal';
    pieces.forEach(function (p) {
      drawPiece(p);
      if (!p.inTray) positionPiece(p);
    });
    layoutTray(false);
  }

  function setBox(el, x, y, w, h) {
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.width = w + 'px';
    el.style.height = h + 'px';
  }

  // ---------- Pieces ----------

  function createPieces() {
    pieces.forEach(function (p) { p.el.remove(); });
    pieces = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var canvas = document.createElement('canvas');
        canvas.className = 'piece';
        var p = { col: c, row: r, el: canvas, placed: false, inTray: true, rel: null, x: 0, y: 0 };
        canvas._piece = p;
        pieces.push(p);
      }
    }
  }

  function drawPiece(p) {
    var L = layout;
    var dpr = window.devicePixelRatio || 1;
    var pad = L.pad;
    var cw = L.w + 2 * pad, ch = L.h + 2 * pad;
    var canvas = p.el;
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);

    var path = piecePath(p, L.w, L.h, pad, pad);
    p.hitPath = path; // in CSS pixels, relative to the canvas corner

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.clip(path);

    // Source area in the image: the cell plus room for the tabs, kept
    // within the image (Safari draws nothing for out-of-range areas).
    var sx = img.naturalWidth / cols / L.w; // image px per CSS px
    var sy = img.naturalHeight / rows / L.h;
    var x0 = p.col * L.w - pad, y0 = p.row * L.h - pad; // in board CSS px
    var x1 = x0 + cw, y1 = y0 + ch;
    var cx0 = Math.max(0, x0), cy0 = Math.max(0, y0);
    var cx1 = Math.min(L.boardW, x1), cy1 = Math.min(L.boardH, y1);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      cx0 * sx, cy0 * sy, (cx1 - cx0) * sx, (cy1 - cy0) * sy,
      cx0 - x0, cy0 - y0, cx1 - cx0, cy1 - cy0
    );
    // A faint light edge on top and dark edge below give a little depth.
    if (!p.placed) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.translate(1, 1);
      ctx.stroke(path);
      ctx.translate(-2, -2);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.stroke(path);
    }
    ctx.restore();
    ctx.lineWidth = p.placed ? 0.75 : 1.5;
    ctx.strokeStyle = p.placed ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.55)';
    ctx.stroke(path);
  }

  function targetPos(p) {
    return {
      x: layout.boardX + p.col * layout.w,
      y: layout.boardY + p.row * layout.h,
    };
  }

  // Position of a piece that is on the play area (not in the tray).
  function currentPos(p) {
    if (p.placed) return targetPos(p);
    return clampPos(
      layout.boardX + p.rel.x * layout.w,
      layout.boardY + p.rel.y * layout.h
    );
  }

  // Keep the piece on screen.
  function clampPos(x, y) {
    var L = layout;
    return {
      x: Math.min(Math.max(x, L.minX), L.maxX - L.w),
      y: Math.min(Math.max(y, L.minY), L.maxY - L.h),
    };
  }

  // x, y is the top-left corner of the piece's cell (without its tabs).
  function setTransform(p, x, y) {
    p.x = x;
    p.y = y;
    var pad = layout.pad;
    p.el.style.transform = 'translate3d(' + (x - pad) + 'px,' + (y - pad) + 'px,0)';
  }

  function positionPiece(p) {
    var pos = currentPos(p);
    setTransform(p, pos.x, pos.y);
  }

  // ---------- Tray ----------

  function trayCell(index) {
    var L = layout;
    var lane = index % L.lanes;
    var step = Math.floor(index / L.lanes);
    var col = L.side ? lane : step;
    var row = L.side ? step : lane;
    return {
      x: col * L.cellW + (L.cellW - L.w) / 2,
      y: row * L.cellH + (L.cellH - L.h) / 2,
    };
  }

  // Index in the tray closest to a point given in tray-content coordinates.
  function trayIndexAt(x, y) {
    var L = layout;
    var col = Math.max(0, Math.floor(x / L.cellW));
    var row = Math.max(0, Math.floor(y / L.cellH));
    var lane = L.side ? Math.min(col, L.lanes - 1) : Math.min(row, L.lanes - 1);
    var step = L.side ? row : col;
    return Math.min(step * L.lanes + lane, trayOrder.length);
  }

  function layoutTray(animate) {
    var L = layout;
    var steps = Math.ceil(trayOrder.length / L.lanes);
    if (L.side) {
      trayContent.style.width = L.trayW + 'px';
      trayContent.style.height = Math.max(L.trayH, steps * L.cellH) + 'px';
    } else {
      trayContent.style.width = Math.max(L.trayW, steps * L.cellW) + 'px';
      trayContent.style.height = L.trayH + 'px';
    }
    trayOrder.forEach(function (p, i) {
      var pos = trayCell(i);
      p.el.classList.toggle('snapping', !!animate);
      setTransform(p, pos.x, pos.y);
    });
    if (animate) {
      setTimeout(function () {
        trayOrder.forEach(function (p) { p.el.classList.remove('snapping'); });
      }, 200);
    }
  }

  function putInTray(p, index) {
    p.inTray = true;
    p.rel = null;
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
      p.el.classList.remove('placed', 'fit', 'snapping', 'dragging');
      putInTray(p, trayOrder.length);
    });
    topZ = 10;
    if (layout) {
      pieces.forEach(drawPiece);
      layoutTray(false);
    }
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
      if (hitCtx.isPointInPath(p.hitPath, clientX - r.left, clientY - r.top)) {
        return p;
      }
    }
    return null;
  }

  // ---------- Dragging ----------

  var pending = null; // finger down on a tray piece, not yet dragging
  var drag = null;

  document.addEventListener('pointerdown', function (e) {
    if (drag || pending || !layout) return;
    var p = pieceAt(e.clientX, e.clientY);
    if (!p || p.placed) return;
    unlockAudio();

    if (p.inTray && e.pointerType !== 'mouse') {
      // In the tray, a swipe along the tray scrolls it. Moving the piece
      // towards the board, or holding it still for a moment, picks it up.
      pending = {
        piece: p, id: e.pointerId,
        startX: e.clientX, startY: e.clientY,
        lastX: e.clientX, lastY: e.clientY,
        timer: setTimeout(function () {
          if (pending) startDrag(pending.piece, pending.id, pending.lastX, pending.lastY);
        }, CONFIG.holdToDrag),
      };
      return;
    }
    e.preventDefault();
    startDrag(p, e.pointerId, e.clientX, e.clientY);
  }, { passive: false });

  window.addEventListener('pointermove', function (e) {
    if (pending && e.pointerId === pending.id) {
      pending.lastX = e.clientX;
      pending.lastY = e.clientY;
      var dx = e.clientX - pending.startX;
      var dy = e.clientY - pending.startY;
      var across = layout.side ? Math.abs(dx) : Math.abs(dy);
      var along = layout.side ? Math.abs(dy) : Math.abs(dx);
      if (across > CONFIG.dragStart && across > along) {
        startDrag(pending.piece, pending.id, e.clientX, e.clientY);
      } else if (along > CONFIG.dragStart) {
        cancelPending(); // the tray is scrolling
      }
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    var pos = clampPos(e.clientX - drag.dx, e.clientY - drag.dy);
    setTransform(drag.piece, pos.x, pos.y);
  }, { passive: false });

  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);

  function cancelPending() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending = null;
  }

  function startDrag(p, pointerId, clientX, clientY) {
    cancelPending();
    var start;
    if (p.inTray) {
      // Lift the piece out of the tray onto the play area.
      var r = p.el.getBoundingClientRect();
      start = { x: r.left + layout.pad, y: r.top + layout.pad };
      trayOrder.splice(trayOrder.indexOf(p), 1);
      p.inTray = false;
      play.appendChild(p.el);
      layoutTray(true);
    } else {
      start = { x: p.x, y: p.y };
    }
    p.el.classList.remove('snapping');
    p.el.classList.add('dragging');
    p.el.style.zIndex = 1000;
    setTransform(p, start.x, start.y);
    drag = { piece: p, id: pointerId, dx: clientX - start.x, dy: clientY - start.y };
  }

  function onPointerEnd(e) {
    if (pending && e.pointerId === pending.id) {
      cancelPending();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    var p = drag.piece;
    drag = null;
    p.el.classList.remove('dragging');
    p.el.style.zIndex = ++topZ;

    var L = layout;
    var t = targetPos(p);
    var dist = Math.hypot(p.x - t.x, p.y - t.y);
    var centerX = p.x + L.w / 2, centerY = p.y + L.h / 2;
    var overTray = centerX > L.trayX && centerX < L.trayX + L.trayW &&
      centerY > L.trayY && centerY < L.trayY + L.trayH;

    if (dist <= CONFIG.snapTolerance * Math.min(L.w, L.h)) {
      placePiece(p);
    } else if (overTray) {
      // Back into the tray, where it was dropped.
      var tr = trayEl.getBoundingClientRect();
      var index = trayIndexAt(
        centerX - tr.left + trayEl.scrollLeft,
        centerY - tr.top + trayEl.scrollTop
      );
      putInTray(p, index);
      layoutTray(true);
    } else {
      // Stays where it was dropped.
      p.rel = { x: (p.x - L.boardX) / L.w, y: (p.y - L.boardY) / L.h };
    }
  }

  function placePiece(p) {
    p.placed = true;
    p.rel = null;
    p.el.style.zIndex = 1; // flat on the board, under loose pieces
    p.el.classList.add('snapping');
    drawPiece(p);
    positionPiece(p);
    playClick();
    p.el.classList.remove('fit');
    void p.el.offsetWidth; // restart the glow animation
    p.el.classList.add('fit');
    setTimeout(function () { p.el.classList.remove('snapping'); }, 200);

    if (pieces.every(function (q) { return q.placed; })) {
      setTimeout(showDone, 700);
    }
  }

  // ---------- Completion ----------

  function showDone() {
    document.getElementById('done-title').textContent = T.done;
    doneEl.hidden = false;
  }

  document.getElementById('again').textContent = T.again;
  document.getElementById('again').addEventListener('click', function () {
    doneEl.hidden = true;
    makeEdges();
    shuffle();
  });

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

  // ---------- Block unwanted iPad behaviour ----------

  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (type) {
    document.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
  });
  // No scrolling, pinching or edge swipes on the page. Only the tray may
  // scroll, and not while a piece is being dragged.
  document.addEventListener('touchmove', function (e) {
    if (drag || !trayEl.contains(e.target) || e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });

  // ---------- Start ----------

  var resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!img || !pieces.length) return;
      if (drag) { onResize(); return; } // try again after the drag
      applyLayout();
    }, 100);
  }

  function start() {
    loadingEl.textContent = T.loading;
    img = new Image();
    img.onload = function () {
      var grid = bestGrid(CONFIG.pieceCount, img.naturalWidth / img.naturalHeight);
      cols = grid.cols;
      rows = grid.rows;
      loadingEl.hidden = true;
      makeEdges();
      createPieces();
      shuffle();
      applyLayout();
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
    };
    img.onerror = function () {
      loadingEl.textContent = T.loadError;
    };
    img.src = CONFIG.image;
  }

  start();
})();
