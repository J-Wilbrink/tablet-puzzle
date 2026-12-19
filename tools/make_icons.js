// Draws the app icon (a green jigsaw piece on cream) as PNG files in icons/.
// Only needed if the icon design changes. Needs Node.js and Playwright:
//   node tools/make_icons.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const SIZES = { 'icon-180.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

const page = `<canvas id="c"></canvas><script>
// Same tab shape as the puzzle pieces (js/puzzle.js).
var TAB = [[0.25,0,0.42,0.02,0.40,0.10],[0.36,0.40,0.30,1.00,0.50,1.00],
           [0.70,1.00,0.64,0.40,0.60,0.10],[0.58,0.02,0.75,0,1,0]];
function piece(ox, oy, w, signs, tabF) {
  var p = new Path2D(), tab = tabF * w, cs = [[0,0],[w,0],[w,w],[0,w]];
  p.moveTo(ox, oy);
  for (var i = 0; i < 4; i++) {
    var a = cs[i], b = cs[(i + 1) % 4], len = w;
    var dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len, nx = dy, ny = -dx, s = signs[i];
    var pt = function (t, n) { return [ox + a[0] + dx*t*len + nx*n*tab*s, oy + a[1] + dy*t*len + ny*n*tab*s]; };
    TAB.forEach(function (g) {
      var c1 = pt(g[0], g[1]), c2 = pt(g[2], g[3]), e = pt(g[4], g[5]);
      p.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]);
    });
  }
  p.closePath();
  return p;
}
function draw(size) {
  var c = document.getElementById('c'); c.width = c.height = size;
  var x = c.getContext('2d'), k = size / 512;
  x.fillStyle = '#f4efe6'; x.fillRect(0, 0, size, size); // full square: iOS rounds the corners
  var p = piece(146 * k, 146 * k, 220 * k, [1, -1, 1, -1], 0.27);
  x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 18 * k; x.shadowOffsetY = 8 * k;
  x.fillStyle = '#2e7d32'; x.fill(p); x.restore();
  x.lineWidth = 6 * k; x.strokeStyle = 'rgba(255,255,255,.55)'; x.stroke(p);
  return c.toDataURL('image/png');
}
</script>`;

(async () => {
  const browser = await chromium.launch();
  const tab = await browser.newPage();
  await tab.setContent(page);
  for (const [name, size] of Object.entries(SIZES)) {
    const url = await tab.evaluate((s) => draw(s), size);
    const file = path.join(__dirname, '..', 'icons', name);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', file);
  }
  await browser.close();
})();
