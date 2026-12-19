// Puzzel voor Oma — the screens: choose a picture, choose the number of
// pieces, puzzle, and the finished message.
(function () {
  'use strict';

  // The piece counts on offer. The grid adapts to each picture's shape, so the
  // real number of pieces can differ a little (for example 12 x 8 = 96).
  var PIECE_OPTIONS = [12, 24, 48, 100];
  // Up to this many pieces, a faint version of the picture shows on the board.
  var GHOST_UP_TO = 24;

  var T = window.TEXT;
  var $ = function (id) { return document.getElementById(id); };

  var library = null;
  var currentCategory = null;
  var chosenImage = null;

  // ---------- Screens ----------

  var screens = ['screen-choose', 'screen-pieces', 'screen-puzzle'];

  function show(id) {
    screens.forEach(function (s) { $(s).hidden = s !== id; });
  }

  // ---------- Choose a picture ----------

  function showChooser() {
    Puzzle.stop();
    renderCategories();
    renderGrid();
    show('screen-choose');
  }

  function renderCategories() {
    var nav = $('categories');
    nav.textContent = '';
    library.categories.forEach(function (cat) {
      var hasImages = library.images.some(function (img) { return img.category === cat.id; });
      if (!hasImages) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'button category';
      b.textContent = cat.name;
      b.setAttribute('aria-pressed', cat.id === currentCategory ? 'true' : 'false');
      b.addEventListener('click', function () {
        currentCategory = cat.id;
        renderCategories();
        renderGrid();
        $('grid').scrollTop = 0;
      });
      nav.appendChild(b);
    });
  }

  function renderGrid() {
    var grid = $('grid');
    grid.textContent = '';
    library.images.forEach(function (img) {
      if (img.category !== currentCategory) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      var pic = document.createElement('img');
      pic.src = img.thumb;
      pic.alt = '';
      pic.draggable = false;
      var label = document.createElement('span');
      label.textContent = img.title;
      b.appendChild(pic);
      b.appendChild(label);
      b.addEventListener('click', function () { showPieces(img); });
      grid.appendChild(b);
    });
  }

  // ---------- Choose number of pieces ----------

  function showPieces(img) {
    chosenImage = img;
    var box = $('piece-options');
    box.textContent = '';
    var thumb = new Image();
    thumb.src = img.thumb;

    PIECE_OPTIONS.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'piece-option';
      var canvas = document.createElement('canvas');
      var label = document.createElement('span');
      label.textContent = T.pieces(n);
      b.appendChild(canvas);
      b.appendChild(label);
      b.addEventListener('click', function () { startPuzzle(n); });
      box.appendChild(b);

      var draw = function () { drawGridPreview(canvas, thumb, n); };
      if (thumb.complete && thumb.naturalWidth) draw();
      else thumb.addEventListener('load', draw);
    });
    show('screen-pieces');
  }

  // The picture with the puzzle grid drawn over it.
  function drawGridPreview(canvas, thumb, n) {
    var box = 220;
    var dpr = window.devicePixelRatio || 1;
    var scale = Math.min(box / thumb.naturalWidth, box / thumb.naturalHeight);
    var w = Math.round(thumb.naturalWidth * scale);
    var h = Math.round(thumb.naturalHeight * scale);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.drawImage(thumb, 0, 0, w, h);
    var grid = Puzzle.bestGrid(n, thumb.naturalWidth / thumb.naturalHeight);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var c = 1; c < grid.cols; c++) {
      var x = Math.round(c * w / grid.cols) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (var r = 1; r < grid.rows; r++) {
      var y = Math.round(r * h / grid.rows) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  // ---------- Puzzle ----------

  function startPuzzle(n) {
    closePhoto();
    show('screen-puzzle');
    Puzzle.start({
      image: chosenImage.file,
      pieces: n,
      ghost: n <= GHOST_UP_TO,
      onDone: showDone,
      onZoom: updateZoomButtons,
    });
  }

  function updateZoomButtons(state) {
    $('zoom-in').disabled = !state.canZoomIn;
    $('zoom-out').disabled = !state.canZoomOut;
  }

  $('zoom-in').addEventListener('click', function () { Puzzle.zoomIn(); });
  $('zoom-out').addEventListener('click', function () { Puzzle.zoomOut(); });

  // "Bekijk foto": the whole picture over the board, below the buttons.
  function openPhoto() {
    $('photo-image').src = chosenImage.file;
    $('photo').style.top = $('puzzle-bar').getBoundingClientRect().bottom + 'px';
    $('photo').hidden = false;
    $('photo-button').setAttribute('aria-pressed', 'true');
  }

  function closePhoto() {
    $('photo').hidden = true;
    $('photo-button').setAttribute('aria-pressed', 'false');
  }

  $('photo-button').addEventListener('click', function () {
    if ($('photo').hidden) openPhoto();
    else closePhoto();
  });
  // Tapping anywhere on the photo closes it too.
  $('photo').addEventListener('click', closePhoto);

  // The other buttons close the photo first.
  ['zoom-in', 'zoom-out', 'hint', 'restart', 'stop'].forEach(function (id) {
    $(id).addEventListener('click', closePhoto, true);
  });

  $('hint').addEventListener('click', function () { Puzzle.hint(); });

  $('restart').addEventListener('click', function () {
    confirmDialog(T.restartConfirm, function () { Puzzle.restart(); });
  });

  // Finished: the whole picture, large, with a gentle message.
  function showDone() {
    closePhoto();
    $('done-image').src = chosenImage.file;
    $('done').hidden = false;
  }

  $('done-next').addEventListener('click', function () {
    $('done').hidden = true;
    showChooser();
  });

  $('stop').addEventListener('click', function () {
    confirmDialog(T.stopConfirm, showChooser);
  });

  $('pieces-back').addEventListener('click', showChooser);

  // ---------- Confirmation with large Ja / Nee buttons ----------

  var onConfirmYes = null;

  function confirmDialog(text, onYes) {
    $('confirm-text').textContent = text;
    onConfirmYes = onYes;
    $('confirm').hidden = false;
  }

  $('confirm-yes').addEventListener('click', function () {
    $('confirm').hidden = true;
    if (onConfirmYes) onConfirmYes();
    onConfirmYes = null;
  });

  $('confirm-no').addEventListener('click', function () {
    $('confirm').hidden = true;
    onConfirmYes = null;
  });

  // ---------- Block unwanted iPad behaviour ----------

  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (type) {
    document.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
  });
  // No page scrolling, pinching or edge swipes. Only the lists marked
  // "scroll" (the picture grid and the tray) may scroll, and not while a
  // piece is being dragged.
  document.addEventListener('touchmove', function (e) {
    var scrollable = e.target.closest && e.target.closest('.scroll');
    if (Puzzle.isDragging() || !scrollable || e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });

  // ---------- Start ----------

  function fillText() {
    $('choose-title').textContent = T.chooseTitle;
    $('pieces-title').textContent = T.piecesTitle;
    $('pieces-back').textContent = T.back;
    $('stop').textContent = T.stop;
    $('zoom-in').textContent = T.zoomIn;
    $('zoom-out').textContent = T.zoomOut;
    $('photo-button').textContent = T.photo;
    $('photo-close').textContent = T.close;
    $('hint').textContent = T.hint;
    $('restart').textContent = T.restart;
    $('done-title').textContent = T.done;
    $('done-next').textContent = T.nextPuzzle;
    $('confirm-yes').textContent = T.yes;
    $('confirm-no').textContent = T.no;
  }

  function init() {
    fillText();
    var msg = $('app-message');
    msg.textContent = T.loading;
    msg.hidden = false;
    fetch('images/library.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      })
      .then(function (data) {
        library = data;
        var first = library.categories.find(function (cat) {
          return library.images.some(function (img) { return img.category === cat.id; });
        });
        currentCategory = first ? first.id : null;
        msg.hidden = true;
        showChooser();
      })
      .catch(function () {
        msg.textContent = T.libraryError;
      });
  }

  init();
})();
