// Section 9: morphological image processing. On top: the dirty mask. Then three tabs:
// erode and dilate, open and close, fill holes and outline.
// The operations are in morphology.js (they copy OpenCV), the drawing helpers in diagram.js.

var D = Diagram;
function byId(id) { return document.getElementById(id); }
function checked(name) { return document.querySelector('input[name=' + name + ']:checked').value; }
function put(id, svg) { byId(id).innerHTML = svg; }

/* ---------- the two masks ---------- */
var Masks = {};
var maskWaiting = [];
(function () {
  var names = Object.keys(MORPH_IMAGES);
  Promise.all(names.map(function (name) {
    return IP.decode(MORPH_IMAGES[name]).then(function (bmp) {
      Masks[name.replace('morph_', '').replace('_mask', '')] = IP.toGray(IP.readPixels(bmp, bmp.width, bmp.height));
    });
  })).then(function () {
    var waiting = maskWaiting; maskWaiting = null; waiting.forEach(function (fn) { fn(); });
  });
})();
// Run fn when the page and the masks are loaded
function whenReady(fn) { IP.ready(function () { if (maskWaiting) maskWaiting.push(fn); else fn(); }); }

var REAL_SHAPES = 4;   // what we see in morph_dirty_mask.png

function sizeText(size) { return size + ' × ' + size; }
// The Python line that makes the kernel
function kernelCode(shape, size) {
  return shape === 'circle'
    ? 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (' + size + ', ' + size + '))'
    : 'kernel = np.ones((' + size + ', ' + size + '), np.uint8)';
}
function kernelOf(shape, size) { return Morph.kernel(shape === 'circle' ? 'ellipse' : 'rect', size); }
function show(codeId, text) { byId(codeId).innerHTML = IP.highlight(text); }

/* =====================================================================
   On top: what the computer sees
   ===================================================================== */
whenReady(function () {
  IP.draw(byId('m-raw'), Masks.dirty);
  byId('m-raw-live').innerHTML = 'We see ' + REAL_SHAPES + ' shapes. The computer counts <b>' + Morph.countObjects(Masks.dirty) +
    '</b> objects: every speck is an object too.';
});

/* =====================================================================
   Drawings: tiny masks, blue = white pixel (the object), gray = black pixel
   ===================================================================== */
// rows of text ('#' white, '.' black) -> mask
function tiny(rows) {
  var h = rows.length, w = rows[0].length, g = IP.makeGray(w, h);
  rows.forEach(function (row, y) { for (var x = 0; x < w; x++) g.data[y * w + x] = row[x] === '#' ? 255 : 0; });
  return g;
}
var OBJECT = { fill: D.C.dark }, BACK = { fill: '#EEEDE8' };
// A tiny mask as a grid of cells, with a title above it
function cells(x, y, s, mask, title, extra) {
  var rows = [];
  for (var r = 0; r < mask.height; r++) {
    rows.push([]);
    for (var c = 0; c < mask.width; c++) rows[r].push(mask.data[r * mask.width + c] ? 1 : 0);
  }
  var out = D.text(x + mask.width * s / 2, y - 8, title, { bold: true, size: 12 });
  out += D.grid(x, y, s, rows, function (v, r, c) { return extra && extra(r, c, v) || (v ? OBJECT : BACK); });
  return out;
}
var K3 = Morph.kernel('rect', 3);
var BLOCK_AND_SPECK = ['..........', '.####.....', '.####..#..', '.####.....', '.####.....', '..........', '..........'];

whenReady(function () {
  var s = 20, mask = tiny(BLOCK_AND_SPECK), out = '';
  out += cells(10, 30, s, mask, 'mask');
  out += D.window(10, 30, s, 1, 7, 3);
  out += D.text(10, 190, 'the 3 × 3 kernel does not fit in the speck', { anchor: 'start', size: 11 });
  out += cells(230, 30, s, Morph.erode(mask, K3), 'eroded');
  out += D.text(230, 190, 'shapes shrink, the speck is gone', { anchor: 'start', size: 11 });
  out += cells(450, 30, s, Morph.dilate(mask, K3), 'dilated');
  out += D.text(450, 190, 'shapes grow, the speck is a blob', { anchor: 'start', size: 11 });
  put('d-erode', D.svg(660, 205, out, 'A small mask eroded and dilated with a 3 by 3 kernel'));
});

whenReady(function () {
  var s = 18, out = '';
  var speck = tiny(BLOCK_AND_SPECK);
  var hole = tiny(['..........', '.######...', '.######...', '.##.###...', '.######...', '.######...', '..........']);
  var openStep = Morph.erode(speck, K3), closeStep = Morph.dilate(hole, K3);
  out += D.text(10, 16, 'Opening = erode, then dilate', { anchor: 'start', bold: true });
  out += cells(10, 40, s, speck, 'mask') + cells(230, 40, s, openStep, 'erode') + cells(450, 40, s, Morph.dilate(openStep, K3), 'dilate: opened');
  out += D.text(10, 186, 'the speck is gone, the shape has its size back', { anchor: 'start', size: 11 });
  out += D.text(10, 216, 'Closing = dilate, then erode', { anchor: 'start', bold: true });
  out += cells(10, 240, s, hole, 'mask') + cells(230, 240, s, closeStep, 'dilate') + cells(450, 240, s, Morph.erode(closeStep, K3), 'erode: closed');
  out += D.text(10, 386, 'the small hole is filled, the shape has its size back', { anchor: 'start', size: 11 });
  put('d-openclose', D.svg(660, 400, out, 'Opening removes a speck, closing fills a small hole'));
});

whenReady(function () {
  var s = 18, out = '';
  var ring = tiny(['..........', '..######..', '..######..', '..##..##..', '..##..##..', '..######..', '..######..', '..........']);
  var reached = Morph.outside(ring), filled = Morph.fillHoles(ring);
  out += cells(10, 30, s, ring, 'mask');
  out += cells(230, 30, s, ring, 'paint the outside', function (r, c) {
    return reached[r * ring.width + c] ? { fill: D.C.green, stroke: D.C.greenLine } : null;
  });
  out += D.text(230, 188, 'green: reached from the corner', { anchor: 'start', size: 11 });
  out += D.text(10, 188, 'the hole is black, closed in by white', { anchor: 'start', size: 11 });
  out += cells(450, 30, s, filled, 'holes filled');
  out += D.text(450, 188, 'not green = hole: made white', { anchor: 'start', size: 11 });
  put('d-fill', D.svg(660, 205, out, 'Filling a hole: paint the outside from the corner, the rest is a hole'));
});

/* =====================================================================
   1. Erode and dilate
   ===================================================================== */
(function () {
  function update() {
    var size = Number(byId('em-size').value), shape = checked('em-shape'), op = checked('em-op');
    byId('em-size-val').textContent = sizeText(size);
    var src = Masks.dirty, kernel = kernelOf(shape, size);
    var out = op === 'erode' ? Morph.erode(src, kernel) : Morph.dilate(src, kernel);
    IP.draw(byId('em-src'), src); IP.draw(byId('em-dst'), out);
    byId('em-cap').textContent = op === 'erode' ? 'eroded' : 'dilated';
    show('em-code', kernelCode(shape, size) + '\n' + (op === 'erode' ? 'eroded = cv2.erode(mask, kernel)' : 'dilated = cv2.dilate(mask, kernel)'));
    var before = Morph.countObjects(src), after = Morph.countObjects(out);
    var say;
    if (size === 1) say = 'Size 1 changes nothing.';
    else if (op === 'dilate') say = 'The shapes grew and the specks became blobs. The cracks get thinner.';
    else if (after > 20 && size >= 15) say = 'Too big: the real shapes break into pieces.';
    else if (after > REAL_SHAPES + 1) say = 'Some specks are still there. Try a bigger size.';
    else say = 'The specks are gone, but the shapes are smaller too.';
    byId('em-live').textContent = 'Objects: ' + before + ' → ' + after + '. White pixels: ' + Morph.area(src) + ' → ' + Morph.area(out) + '. ' + say;
  }
  ['em-op', 'em-shape'].forEach(function (n) { document.querySelectorAll('input[name=' + n + ']').forEach(function (r) { r.addEventListener('input', update); }); });
  byId('em-size').addEventListener('input', update);
  whenReady(update);
})();

/* =====================================================================
   2. Open and close
   ===================================================================== */
(function () {
  function update() {
    var size = Number(byId('oc-size').value), op = checked('oc-op');
    byId('oc-size-val').textContent = sizeText(size);
    var src = Masks.dirty, kernel = Morph.kernel('ellipse', size), out;
    if (op === 'open') out = Morph.open(src, kernel);
    else if (op === 'close') out = Morph.close(src, kernel);
    else out = Morph.close(Morph.open(src, kernel), kernel);
    IP.draw(byId('oc-src'), src); IP.draw(byId('oc-dst'), out);
    byId('oc-cap').textContent = { open: 'opened', close: 'closed', both: 'opened, then closed' }[op];
    var k = 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (' + size + ', ' + size + '))\n';
    show('oc-code', k + (op === 'open' ? 'opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)'
      : op === 'close' ? 'closed = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)'
      : 'opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)\ncleaned = cv2.morphologyEx(opened, cv2.MORPH_CLOSE, kernel)'));
    var after = Morph.countObjects(out), say;
    if (size === 1) say = 'Size 1 changes nothing.';
    else if (after < REAL_SHAPES) say = 'Too big: a real shape was deleted.';
    else if (op === 'close') say = 'Small holes and cracks are filled (the circle is one piece again), but the specks stay.';
    else if (op === 'open') say = after > REAL_SHAPES + 1 ? 'Some specks survive. Try a bigger size.' : 'The specks are gone and the shapes keep their size, but the crack still cuts the circle in two.';
    else say = after === REAL_SHAPES ? 'Clean: exactly the ' + REAL_SHAPES + ' real shapes.' : 'Still dirty. Try a bigger size.';
    byId('oc-live').textContent = 'Objects: ' + Morph.countObjects(src) + ' → ' + after + '. ' + say;
  }
  document.querySelectorAll('input[name=oc-op]').forEach(function (r) { r.addEventListener('input', update); });
  byId('oc-size').addEventListener('input', update);
  whenReady(update);
})();

/* =====================================================================
   3. Fill holes and outline
   ===================================================================== */
(function () {
  function update() {
    var op = checked('fh-op'), src = Masks.cells, filled = Morph.fillHoles(src), out, code, cap, say;
    var lead = 'inverted = cv2.bitwise_not(cells)\ncv2.floodFill(inverted, flood_mask, (0, 0), 0)\nfilled = cv2.bitwise_or(cells, inverted)';
    if (op === 'original') { out = src; cap = 'original'; code = 'cells = cv2.imread("morph_cells_mask.png", cv2.IMREAD_GRAYSCALE)'; say = 'The cells have ' + Morph.countHoles(src) + ' holes.'; }
    else if (op === 'filled') { out = filled; cap = 'holes filled'; code = lead; say = 'Holes: ' + Morph.countHoles(src) + ' → 0. White pixels added: ' + (Morph.area(filled) - Morph.area(src)) + '.'; }
    else if (op === 'thin') {
      out = Morph.subtract(filled, Morph.erode(filled, Morph.kernel('rect', 3))); cap = 'thin outline';
      code = lead + '\noutline = cv2.subtract(filled, cv2.erode(filled, np.ones((3, 3), np.uint8)))';
      say = 'Only the border pixels are left: ' + Morph.area(out) + ' white pixels, 1 pixel thick.';
    } else {
      out = Morph.gradient(filled, Morph.kernel('rect', 5)); cap = 'thick outline';
      code = lead + '\noutline = cv2.morphologyEx(filled, cv2.MORPH_GRADIENT, np.ones((5, 5), np.uint8))';
      say = 'Grown minus shrunk gives a thicker outline: ' + Morph.area(out) + ' white pixels.';
    }
    IP.draw(byId('fh-src'), src); IP.draw(byId('fh-dst'), out);
    byId('fh-cap').textContent = cap;
    show('fh-code', code);
    byId('fh-live').textContent = say;
  }
  document.querySelectorAll('input[name=fh-op]').forEach(function (r) { r.addEventListener('input', update); });
  whenReady(update);
})();

/* =====================================================================
   Exercises (fill in the blanks)
   ===================================================================== */
var SETUP = 'import cv2\nimport numpy as np\n\ndef count_objects(mask):\n    return cv2.connectedComponents(mask)[0] - 1\n\n';

Games.fillBlanks(byId('ex-erode'), {
  title: 'Exercise: erode and dilate',
  task: 'Count the objects in <code>morph_dirty_mask.png</code>, erode it with a 5 × 5 kernel, then dilate it and compare the white area.',
  parts: [
    SETUP + 'mask = cv2.imread("morph_dirty_mask.png", cv2.IMREAD_GRAYSCALE)\nkernel = np.ones((5, 5), np.uint8)\n\neroded = cv2.',
    { answer: 'erode', options: ['erode', 'dilate', 'blur'], hint: 'Erosion makes white shapes smaller: cv2.erode.' },
    '(mask, ', { answer: 'kernel', options: ['kernel', '5', 'mask'], hint: 'Give it the 5 × 5 kernel made above.' },
    ')\ndilated = cv2.', { answer: 'dilate', options: ['dilate', 'erode', 'add'], hint: 'Dilation makes white shapes bigger: cv2.dilate.' },
    '(mask, kernel)\nprint(count_objects(mask), count_objects(eroded))             # prints ',
    { answer: '66 5', options: ['66 5', '66 66', '5 66'], hint: 'Erosion removes the specks, so the count drops from 66 to 5 (the 4 shapes, with the circle cut in two by its crack).' },
    '\nprint(cv2.countNonZero(mask), cv2.countNonZero(dilated))   # prints ',
    { answer: '61159 68653', options: ['61159 68653', '61159 53642', '68653 61159'], hint: 'Dilation adds white pixels, so the second number is bigger. (53642 is the area after erosion.)' }
  ],
  explain: 'Erosion takes 66 objects down to 5. Dilation adds white pixels: 61159 → 68653. Change 5 to 3 and to 25 and run again.',
  onCorrect: function (out) {
    var k = Morph.kernel('rect', 5), m = Masks.dirty;
    out.append(IP.el('div', { class: 'grid-3' }, IP.figure(m, 'mask'), IP.figure(Morph.erode(m, k), 'eroded'), IP.figure(Morph.dilate(m, k), 'dilated')));
  }
});

Games.fillBlanks(byId('ex-openclose'), {
  title: 'Exercise: clean the mask',
  task: 'Open the mask to remove the specks, close it to fill the crack, and do both to get the 4 shapes.',
  parts: [
    SETUP + 'mask = cv2.imread("morph_dirty_mask.png", cv2.IMREAD_GRAYSCALE)\nkernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))   # a round 5 x 5 kernel\n\nopened = cv2.morphologyEx(mask, cv2.',
    { answer: 'MORPH_OPEN', options: ['MORPH_OPEN', 'MORPH_CLOSE', 'MORPH_GRADIENT'], hint: 'Opening removes the specks: MORPH_OPEN.' },
    ', kernel)\nclosed = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)\ncleaned = cv2.morphologyEx(',
    { answer: 'opened', options: ['mask', 'opened', 'closed'], hint: 'First open (no specks), then close that result.' },
    ', cv2.MORPH_CLOSE, kernel)\nprint(count_objects(opened), count_objects(closed), count_objects(cleaned))   # prints ',
    { answer: '5 65 4', options: ['5 65 4', '4 65 5', '66 66 4'], hint: 'Opening leaves the crack (5). Closing leaves the specks (65). Both: the 4 real shapes.' }
  ],
  explain: 'Opening: 5 objects (specks gone, crack left). Closing: 65 (crack filled, specks left). Opening, then closing: 4.',
  onCorrect: function (out) {
    var k = Morph.kernel('ellipse', 5), m = Masks.dirty, o = Morph.open(m, k);
    out.append(IP.el('div', { class: 'grid-3' }, IP.figure(o, 'opened'), IP.figure(Morph.close(m, k), 'closed'), IP.figure(Morph.close(o, k), 'cleaned')));
  }
});

Games.fillBlanks(byId('ex-fill'), {
  title: 'Exercise: fill the holes, get the outline',
  task: 'Fill the holes of <code>morph_cells_mask.png</code> with a flood fill from the corner, then keep only the outline.',
  parts: [
    'import cv2\nimport numpy as np\n\ncells = cv2.imread("morph_cells_mask.png", cv2.IMREAD_GRAYSCALE)\ninverted = cv2.bitwise_not(cells)                         # background white, cells black\nheight, width = cells.shape\nflood_mask = np.zeros((height + 2, width + 2), np.uint8)   # floodFill wants a mask 2 pixels bigger\n\ncv2.floodFill(inverted, flood_mask, (0, 0), ',
    { answer: '0', options: ['0', '255', '1'], hint: 'Paint the outside background black (0): only the holes stay white.' },
    ')\nfilled = cv2.bitwise_or(', { answer: 'cells', options: ['cells', 'inverted', 'flood_mask'], hint: 'Add the holes (left in inverted) to the original cells.' },
    ', inverted)\nprint(cv2.countNonZero(filled) - cv2.countNonZero(cells))   # prints ',
    { answer: '5326', options: ['5326', '74155', '0'], hint: 'It prints how many white pixels were added: the holes. (74155 is the white area of filled.)' },
    '\n\noutline = cv2.subtract(filled, cv2.', { answer: 'erode', options: ['erode', 'dilate', 'bitwise_not'], hint: 'Shrink the cells, then subtract: the rim is what the erosion took away.' },
    '(filled, np.ones((3, 3), np.uint8)))\nprint(cv2.countNonZero(outline))   # prints ', { answer: '3676', options: ['3676', '74155', '0'], hint: 'Only the 1-pixel rim of each cell is left, a few thousand pixels.' }
  ],
  explain: 'The flood fill paints the outside, so what stays white in inverted are the holes: 5326 pixels. Filled minus eroded leaves a rim of 3676 pixels.',
  onCorrect: function (out) {
    var c = Masks.cells, f = Morph.fillHoles(c);
    out.append(IP.el('div', { class: 'grid-3' }, IP.figure(c, 'cells'), IP.figure(f, 'filled'), IP.figure(Morph.subtract(f, Morph.erode(f, Morph.kernel('rect', 3))), 'outline')));
  }
});
