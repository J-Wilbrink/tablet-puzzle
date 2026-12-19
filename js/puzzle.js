// Puzzel voor Oma — step 1: one fixed image, 12 square pieces, drag and snap.
(function () {
  'use strict';

  var CONFIG = {
    image: 'images/nederland/tulpenveld-molen.jpg',
    pieceCount: 12,
    // A piece snaps when dropped within this fraction of a piece size from its spot.
    snapTolerance: 0.4,
    margin: 16, // space around everything, in CSS pixels
    gap: 24, // space between the board and the loose pieces
    looseSpacing: 1.15, // loose-piece cell size, relative to a piece
  };

  var T = window.TEXT;
  var play = document.getElementById('play');
  var boardEl = document.getElementById('board');
  var loadingEl = document.getElementById('loading');
  var doneEl = document.getElementById('done');

  var img = null;
  var cols = 0;
  var rows = 0;
  var pieces = [];
  var layout = null; // pixel sizes, recomputed on every resize
  var topZ = 10;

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
        var squareness = Math.abs(Math.log(pieceAspect));
        var countDiff = Math.abs(total - count) / count;
        var score = squareness + countDiff;
        if (!best || score < best.score) best = { cols: c, rows: r, score: score };
      }
    }
    return best;
  }

  // ---------- Layout ----------

  // Fit the board and a tidy grid of loose-piece cells into the screen, either
  // side by side or stacked, choosing whichever gives the biggest pieces.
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

    // Piece size is expressed as width w; height is w * ratio.
    var ratio = (img.naturalHeight / rows) / (img.naturalWidth / cols);
    var sp = CONFIG.looseSpacing;
    var n = pieces.length;
    var best = null;

    for (var lc = 1; lc <= n; lc++) {
      var lr = Math.ceil(n / lc);
      // Side by side: board left, loose cells right.
      var wSide = Math.min(
        (W - g) / (cols + lc * sp),
        H / (Math.max(rows, lr * sp) * ratio)
      );
      // Stacked: board on top, loose cells below.
      var wStack = Math.min(
        W / Math.max(cols, lc * sp),
        (H - g) / ((rows + lr * sp) * ratio)
      );
      if (!best || wSide > best.w) best = { w: wSide, side: true, lc: lc, lr: lr };
      if (wStack > best.w) best = { w: wStack, side: false, lc: lc, lr: lr };
    }

    var w = Math.floor(best.w);
    var h = Math.floor(w * ratio);
    var boardW = w * cols;
    var boardH = h * rows;
    var looseW = best.lc * w * sp;
    var looseH = best.lr * h * sp;
    var boardX, boardY, looseX, looseY;

    if (best.side) {
      var totalW = boardW + g + looseW;
      boardX = areaX + (W - totalW) / 2;
      looseX = boardX + boardW + g;
      boardY = areaY + (H - boardH) / 2;
      looseY = areaY + (H - looseH) / 2;
    } else {
      var totalH = boardH + g + looseH;
      boardY = areaY + (H - totalH) / 2;
      looseY = boardY + boardH + g;
      boardX = areaX + (W - boardW) / 2;
      looseX = areaX + (W - looseW) / 2;
    }

    return {
      w: w, h: h,
      boardX: Math.round(boardX), boardY: Math.round(boardY),
      boardW: boardW, boardH: boardH,
      looseX: looseX, looseY: looseY, looseCols: best.lc,
      minX: padL, minY: padT,
      maxX: rect.width - padR, maxY: rect.height - padB,
    };
  }

  function applyLayout() {
    layout = computeLayout();
    var L = layout;
    boardEl.style.left = L.boardX + 'px';
    boardEl.style.top = L.boardY + 'px';
    boardEl.style.width = L.boardW + 'px';
    boardEl.style.height = L.boardH + 'px';
    // Faint grid lines show where pieces go.
    boardEl.style.backgroundImage =
      'linear-gradient(to right, var(--board-line) 1px, transparent 1px),' +
      'linear-gradient(to bottom, var(--board-line) 1px, transparent 1px)';
    boardEl.style.backgroundSize = L.w + 'px ' + L.h + 'px';

    pieces.forEach(function (p) {
      drawPiece(p);
      positionPiece(p);
    });
  }

  // ---------- Pieces ----------

  function createPieces() {
    pieces = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var canvas = document.createElement('canvas');
        canvas.className = 'piece';
        var p = {
          col: c, row: r,
          el: canvas,
          placed: false,
          cell: 0, // index of the loose cell it starts in
          rel: null, // once moved: position in piece units relative to the board
        };
        canvas.addEventListener('pointerdown', onPointerDown.bind(null, p));
        pieces.push(p);
        play.appendChild(canvas);
      }
    }
  }

  function drawPiece(p) {
    var L = layout;
    var dpr = window.devicePixelRatio || 1;
    var canvas = p.el;
    canvas.style.width = L.w + 'px';
    canvas.style.height = L.h + 'px';
    canvas.width = Math.round(L.w * dpr);
    canvas.height = Math.round(L.h * dpr);
    var sw = img.naturalWidth / cols;
    var sh = img.naturalHeight / rows;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, p.col * sw, p.row * sh, sw, sh, 0, 0, canvas.width, canvas.height);
  }

  function targetPos(p) {
    return {
      x: layout.boardX + p.col * layout.w,
      y: layout.boardY + p.row * layout.h,
    };
  }

  function cellPos(index) {
    var L = layout;
    var sp = CONFIG.looseSpacing;
    var c = index % L.looseCols;
    var r = Math.floor(index / L.looseCols);
    var pad = (sp - 1) / 2;
    return {
      x: L.looseX + (c * sp + pad) * L.w,
      y: L.looseY + (r * sp + pad) * L.h,
    };
  }

  function currentPos(p) {
    if (p.placed) return targetPos(p);
    if (p.rel) {
      return clampPos(
        layout.boardX + p.rel.x * layout.w,
        layout.boardY + p.rel.y * layout.h
      );
    }
    return cellPos(p.cell);
  }

  // Keep at least most of the piece on screen.
  function clampPos(x, y) {
    var L = layout;
    return {
      x: Math.min(Math.max(x, L.minX), L.maxX - L.w),
      y: Math.min(Math.max(y, L.minY), L.maxY - L.h),
    };
  }

  function setTransform(p, x, y) {
    p.x = x;
    p.y = y;
    p.el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  }

  function positionPiece(p) {
    var pos = currentPos(p);
    setTransform(p, pos.x, pos.y);
  }

  function shuffle() {
    var order = pieces.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = order[i]; order[i] = order[j]; order[j] = t;
    }
    pieces.forEach(function (p, i) {
      p.placed = false;
      p.rel = null;
      p.cell = order[i];
      p.el.classList.remove('placed', 'fit', 'snapping', 'dragging');
      p.el.style.zIndex = 10;
      positionPiece(p);
    });
    topZ = 10;
  }

  // ---------- Dragging ----------

  var drag = null;

  function onPointerDown(p, e) {
    if (p.placed || drag) return;
    e.preventDefault();
    unlockAudio();
    p.el.setPointerCapture(e.pointerId);
    p.el.classList.remove('snapping');
    p.el.classList.add('dragging');
    p.el.style.zIndex = ++topZ + 1000; // above everything while dragging
    drag = {
      piece: p,
      id: e.pointerId,
      dx: e.clientX - p.x,
      dy: e.clientY - p.y,
    };
    p.el.addEventListener('pointermove', onPointerMove);
    p.el.addEventListener('pointerup', onPointerUp);
    p.el.addEventListener('pointercancel', onPointerUp);
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    var pos = clampPos(e.clientX - drag.dx, e.clientY - drag.dy);
    setTransform(drag.piece, pos.x, pos.y);
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = drag.piece;
    drag = null;
    p.el.removeEventListener('pointermove', onPointerMove);
    p.el.removeEventListener('pointerup', onPointerUp);
    p.el.removeEventListener('pointercancel', onPointerUp);
    p.el.classList.remove('dragging');
    p.el.style.zIndex = topZ;

    var t = targetPos(p);
    var dist = Math.hypot(p.x - t.x, p.y - t.y);
    var tolerance = CONFIG.snapTolerance * Math.min(layout.w, layout.h);

    if (dist <= tolerance) {
      placePiece(p);
    } else {
      // Stays where it was dropped.
      p.rel = {
        x: (p.x - layout.boardX) / layout.w,
        y: (p.y - layout.boardY) / layout.h,
      };
    }
  }

  function placePiece(p) {
    p.placed = true;
    p.rel = null;
    p.el.style.zIndex = 1; // flat on the board, under loose pieces
    p.el.classList.add('snapping', 'placed');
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
  // No scrolling, pinching or edge swipes on the page itself.
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });

  // ---------- Start ----------

  var resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!img) return;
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
      createPieces();
      applyLayout();
      shuffle();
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
