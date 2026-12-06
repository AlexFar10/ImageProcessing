// Section 9: morphological image processing. On top: the dirty mask, the kernel, the plan. Then seven tabs:
// erode and dilate, open and close, fill holes and outline, gray images, top-hat and black-hat, count the rice, cheat sheet.
// The operations are in morphology.js (they copy OpenCV), the animations in morph-anim.js, the drawing helpers in diagram.js.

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

/* =====================================================================
   Helpers for the new parts
   ===================================================================== */
var cache = {};
// Compute something heavy once per key
function memo(key, make) { return key in cache ? cache[key] : (cache[key] = make()); }
function ellipse(size) { return Morph.kernel('ellipse', size); }
function brighten(img, factor) {   // for dark pictures like a black-hat: multiply to see them
  var out = new Uint8Array(img.data.length);
  for (var i = 0; i < out.length; i++) out[i] = Math.min(255, img.data[i] * factor);
  return { width: img.width, height: img.height, data: out };
}
function pairOf(out, a, ta, b, tb) { out.append(IP.el('div', { class: 'grid-2' }, IP.figure(a, ta), IP.figure(b, tb))); }
function cleanMask(mask, openSize, closeSize, closeFirst) {
  var o = ellipse(openSize), c = ellipse(closeSize);
  return closeFirst ? Morph.open(Morph.close(mask, c), o) : Morph.close(Morph.open(mask, o), c);
}
// The grain mask of the rice pipeline for a top-hat size
function riceMask(size) {
  return memo('rice-mask-' + size, function () {
    var top = memo('rice-top-' + size, function () { return Morph.topHat(Masks.grains, ellipse(size)); });
    var mask = Morph.otsuMask(top);
    return Morph.close(Morph.open(mask, ellipse(3)), ellipse(3));
  });
}
function riceCount(size) {
  var areas = Morph.objectAreas(riceMask(size));
  return { objects: areas.length, median: Morph.median(areas), estimate: Morph.estimate(areas) };
}
// The text mask of the page: black-hat, then Otsu
function textMask(size) {
  return memo('text-' + size, function () {
    var bh = memo('bh-' + size, function () { return Morph.blackHat(Masks.document, ellipse(size)); });
    return Morph.otsuMask(bh);
  });
}
function grayOpenClose(img, size) {
  var k = ellipse(size);
  return memo('oc-' + size, function () { return Morph.grayClose(Morph.grayOpen(img, k), k); });
}

/* =====================================================================
   The kernel gallery (above the tabs)
   ===================================================================== */
(function () {
  function draw() {
    var size = Number(checked('kg-size')), s = size > 9 ? 13 : 18, out = '', gap = 50;
    ['rect', 'ellipse', 'cross'].forEach(function (shape, k) {
      var kernel = Morph.kernel(shape, size), x0 = 10 + k * (size * s + gap);
      out += D.text(x0 + size * s / 2, 18, { rect: 'RECT', ellipse: 'ELLIPSE', cross: 'CROSS' }[shape], { bold: true });
      for (var i = 0; i < size; i++) for (var j = 0; j < size; j++) {
        var on = j >= kernel.from[i] && j < kernel.to[i];
        out += D.cell(x0 + j * s, 26 + i * s, s, on ? D.purple('') : { fill: '#F4F3EE' });
      }
    });
    put('d-kernels', D.svg(20 + 3 * size * s + 2 * gap, 36 + size * s, out, 'Three kernel shapes of the chosen size: square, round, cross'));
  }
  document.querySelectorAll('input[name=kg-size]').forEach(function (r) { r.addEventListener('input', draw); });
  draw();
})();

/* =====================================================================
   Animations
   ===================================================================== */
var K3 = Morph.kernel('rect', 3);
var ANIM_BLOCK = ['............', '.#####......', '.#####...#..', '.#####......', '.#####..##..', '.#####......', '............', '............', '............'];
var ANIM_HOLE = ['............', '.####.#####.', '.####.#####.', '.##########.', '.###.######.', '.##########.', '............', '............', '............'];
var ANIM_RING = ['..........', '..######..', '..######..', '..##..##..', '..##..##..', '..######..', '..######..', '..........'];
var ANIM_SHAPE = ['............', '.#######....', '.#######....', '.#######....', '.#######....', '.#######....', '............', '............', '............'];
var ANIM_GRAY = [[110, 112, 115, 118, 120, 118, 116, 114], [111, 250, 116, 119, 121, 119, 117, 115], [112, 114, 117, 120, 10, 120, 118, 116],
  [113, 115, 118, 121, 123, 121, 119, 117], [114, 116, 119, 122, 124, 122, 120, 118], [115, 117, 120, 123, 125, 123, 121, 119]];

MorphAnim.passes(byId('an-erode'), { title: 'Erosion: the kernel slides', task: 'The 3 × 3 kernel visits every pixel. A pixel stays white only if all the kernel pixels are white.',
  rows: ANIM_BLOCK, passes: [{ op: 'erode', kernel: K3 }], labels: ['mask', 'eroded'] });
MorphAnim.passes(byId('an-dilate'), { title: 'Dilation: the kernel slides', task: 'A pixel turns white if the kernel touches at least one white pixel.',
  rows: ANIM_BLOCK, passes: [{ op: 'dilate', kernel: K3 }], labels: ['mask', 'dilated'] });
MorphAnim.passes(byId('an-open'), { title: 'Opening: erode, then dilate', task: 'Two passes. The speck dies in the first one and cannot come back in the second.',
  rows: ANIM_BLOCK, passes: [{ op: 'erode', kernel: K3 }, { op: 'dilate', kernel: K3 }], labels: ['mask', 'after erode', 'after dilate = opened'] });
MorphAnim.passes(byId('an-close'), { title: 'Closing: dilate, then erode', task: 'Two passes. The crack and the hole are filled in the first one, and the shape shrinks back in the second.',
  rows: ANIM_HOLE, passes: [{ op: 'dilate', kernel: K3 }, { op: 'erode', kernel: K3 }], labels: ['mask', 'after dilate', 'after erode = closed'] });
MorphAnim.fill(byId('an-fill'), { title: 'Fill the holes: paint from the corner', task: 'The green paint spreads from the corner. Whatever it cannot reach is a hole.', rows: ANIM_RING });
MorphAnim.passes(byId('an-outline'), { title: 'Outline: mask minus eroded', task: 'Erode the shape, then keep only what the erosion took away.',
  rows: ANIM_SHAPE, passes: [{ op: 'erode', kernel: K3 }], labels: ['mask', 'eroded'],
  after: { label: 'mask − eroded', make: function (grids) {
    return { label: 'mask − eroded', grid: grids[0].map(function (row, y) { return row.map(function (v, x) { return v && !grids[1][y][x] ? 1 : 0; }); }),
      say: 'Only the border pixels are left: that is the outline.' };
  } } });
MorphAnim.passes(byId('an-gray-erode'), { title: 'Gray erosion: the smallest value', task: 'On a gray image the kernel takes the smallest value under it. The bright speck (250) vanishes and the dark speck (10) grows.',
  rows: ANIM_GRAY, gray: true, passes: [{ op: 'erode', kernel: K3 }], labels: ['gray image', 'eroded'] });
MorphAnim.passes(byId('an-gray-dilate'), { title: 'Gray dilation: the largest value', task: 'The kernel takes the largest value under it: the opposite. The bright speck grows, the dark speck vanishes.',
  rows: ANIM_GRAY, gray: true, passes: [{ op: 'dilate', kernel: K3 }], labels: ['gray image', 'dilated'] });

/* =====================================================================
   Tab 1: games and exercises
   ===================================================================== */
whenReady(function () {
  Games.predict(byId('game-erode-predict'), {
    title: 'How many objects?', task: 'Predict what the program prints.',
    rounds: function () {
      var mask = Masks.dirty;
      function round(size, explain) {
        var eroded = Morph.erode(mask, Morph.kernel('rect', size)), n = Morph.countObjects(eroded);
        var wrong = [66, 5, 18, 17, 4].filter(function (v) { return v !== n; });
        return Games.pickRound({
          code: 'kernel = np.ones((' + size + ', ' + size + '), np.uint8)\neroded = cv2.erode(mask, kernel)\nprint(count_objects(eroded))',
          question: 'The mask has 66 objects. What does this print?', explain: explain,
          reveal: function (out) { pairOf(out, mask, 'mask: 66 objects', eroded, 'eroded ' + size + ' × ' + size + ': ' + n + ' objects'); }
        }, [String(n)].concat(Games.shuffle(wrong).slice(0, 2).map(String)));
      }
      return Games.shuffle([
        round(3, 'A 3 × 3 kernel kills the single-pixel specks, but the bigger ones survive.'),
        round(9, 'The specks are gone: 5 objects (4 shapes, and the circle is cut in two by its crack).'),
        round(25, 'Too big: the kernel is wider than the thin parts of the real shapes, so they break into pieces.')
      ]);
    }
  });

  var SIZES_SETUP = 'import cv2\nimport numpy as np\n\ndef count_objects(mask):\n    return cv2.connectedComponents(mask)[0] - 1\n\nmask = cv2.imread("morph_dirty_mask.png", cv2.IMREAD_GRAYSCALE)\n\n';
  Games.fillBlanks(byId('ex-sizes'), {
    title: 'Exercise: a table of sizes',
    task: 'Erode with bigger and bigger kernels and count the objects each time. Where does it start to help? Where does it start to hurt?',
    parts: [
      SIZES_SETUP + 'for size in (3, 5, 9, 15, 25):\n    kernel = np.ones((',
      { answer: 'size, size', options: ['size, size', 'size', '3, 3'], hint: 'A square kernel has the same number of rows and columns: (size, size).' },
      '), np.uint8)\n    eroded = cv2.', { answer: 'erode', options: ['erode', 'dilate'], hint: 'We are shrinking the white shapes.' },
      '(mask, kernel)\n    print(size, count_objects(eroded))\n\n# the last line printed   ',
      { answer: '25 17', options: ['25 17', '25 66', '25 5'], hint: 'Size 3 leaves 18, 5 and 9 leave 5, 15 leaves 6. At 25 the real shapes break up: 17.' }
    ],
    explain: 'The counts are 18, 5, 5, 6, 17. Size 5 is where it starts to help, and size 25 is where it starts to hurt.',
    onCorrect: function (out) {
      var rows = [3, 5, 9, 15, 25].map(function (size) {
        var e = Morph.erode(Masks.dirty, Morph.kernel('rect', size));
        return IP.figure(e, size + ' × ' + size + ': ' + Morph.countObjects(e) + ' objects');
      });
      out.append(IP.el('div', { class: 'grid-3' }, rows[0], rows[1], rows[2]), IP.el('div', { class: 'grid-2', style: 'margin-top:1rem' }, rows[3], rows[4]));
    }
  });

  Games.fillBlanks(byId('ex-smallest'), {
    title: 'Exercise: the smallest kernel that works',
    task: 'Write a function that tries odd sizes and returns the first one that leaves at most 5 objects.',
    parts: [
      SIZES_SETUP + 'def smallest_kernel_size(mask):\n    for size in range(3, 40, ',
      { answer: '2', options: ['1', '2', '3'], hint: 'Kernel sizes must be odd: 3, 5, 7, … so we count in steps of 2.' },
      '):\n        kernel = np.ones((size, size), np.uint8)\n        eroded = cv2.erode(mask, kernel)\n        if count_objects(eroded) ',
      { answer: '<= 5', options: ['<= 5', '== 66', '> 5'], hint: 'We stop as soon as at most 5 objects are left.' },
      ':\n            return ', { answer: 'size', options: ['size', 'kernel', 'eroded'], hint: 'The function must give back the kernel size.' },
      '\n\nprint(smallest_kernel_size(mask))   # prints ', { answer: '5', options: ['3', '5', '9'], hint: 'Size 3 still leaves 18 objects; size 5 leaves 5.' }
    ],
    explain: 'The loop tries 3 (18 objects), then 5 (5 objects) and returns 5. Why is 25 a bad idea? It also erodes the real shapes.'
  });
});

/* =====================================================================
   Tab 2: games
   ===================================================================== */
whenReady(function () {
  Games.orderLines(byId('game-order-clean'), {
    title: 'Write clean_mask',
    task: 'Put the lines of the function in order. Open first, then close.',
    lines: [
      { text: 'def clean_mask(binary_mask, open_size=5, close_size=5):' },
      { text: '    kernel_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (open_size, open_size))', needs: [0], hint: 'A line inside the function must come after the def line.' },
      { text: '    kernel_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_size, close_size))', needs: [0], hint: 'A line inside the function must come after the def line.' },
      { text: '    opened = cv2.morphologyEx(binary_mask, cv2.MORPH_OPEN, kernel_open)', needs: [0, 1], hint: 'The opening needs its kernel first.' },
      { text: '    cleaned = cv2.morphologyEx(opened, cv2.MORPH_CLOSE, kernel_close)', needs: [0, 2, 3], hint: 'The closing works on the opened mask, so it comes after the opening.' },
      { text: '    return cleaned', needs: [0, 4], hint: 'return is the last line: cleaned must exist.' }
    ],
    explain: 'The two kernels can be made in any order, but the opening comes before the closing, and return comes last.'
  });

  Games.liveCode(byId('game-live-clean'), {
    title: 'Break it on purpose',
    task: 'Change the sizes and the order. How many objects are left? Target: 4.',
    parts: [
      'cleaned = clean_mask(mask, open_size=', { id: 'o', type: 'range', value: 5, min: 1, max: 41, step: 2, label: 'open size' },
      ', close_size=', { id: 'c', type: 'range', value: 5, min: 1, max: 41, step: 2, label: 'close size' },
      ')    # order: ', { id: 'order', type: 'select', value: 'oc', label: 'order', options: [{ value: 'oc', label: 'open first, then close' }, { value: 'co', label: 'close first, then open' }] }
    ],
    render: function (v, out) {
      var result = cleanMask(Masks.dirty, v.o, v.c, v.order === 'co'), n = Morph.countObjects(result);
      out.append(IP.el('div', { class: 'grid-2' }, IP.figure(Masks.dirty, 'mask: 66 objects'), IP.figure(result, 'cleaned: ' + n + ' objects')));
      var why = n === 4 ? 'Exactly the 4 real shapes.' : n < 4 ? 'Too big: the opening deleted a real shape.' : n > 5 ? 'Still too many: the open size is too small for the specks.' : 'The crack still cuts the circle in two: the close size is too small.';
      if (n === 4 && v.order === 'co') why += ' Here the order does not matter. It would if a speck touched a shape.';
      return { kind: n === 4 ? 'good' : 'info', msg: n + ' objects', why: why };
    }
  });

  Games.predict(byId('game-open-whatif'), {
    title: 'What happens if…?', task: '',
    rounds: function () {
      var mask = Masks.dirty;
      function round(code, result, title, explain, correct, wrongs) {
        return Games.pickRound({
          code: code, question: 'How many objects does the result have?', explain: explain,
          reveal: function (out) { pairOf(out, mask, 'mask: 66 objects', result, title); }
        }, [String(correct)].concat(wrongs.map(String)));
      }
      var o61 = Morph.countObjects(cleanMask(mask, 61, 5)), o3 = Morph.countObjects(Morph.open(mask, ellipse(3)));
      var cl = Morph.close(mask, ellipse(5)), sw = cleanMask(mask, 5, 5, true);
      return Games.shuffle([
        round('cleaned = clean_mask(mask, open_size=61)', cleanMask(mask, 61, 5), 'open 61: ' + o61 + ' objects',
          'A 61 × 61 kernel is bigger than the real shapes, so opening deletes them too.', o61, [4, 66]),
        round('kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))\nclosed = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)', cl, 'closed: ' + Morph.countObjects(cl) + ' objects',
          'Closing fills the crack but cannot remove white specks: 65 objects.', Morph.countObjects(cl), [4, 5]),
        round('kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))\nopened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)', Morph.open(mask, ellipse(3)), 'open 3: ' + o3 + ' objects',
          'A 3 × 3 kernel is too small: the bigger specks survive.', o3, [5, 66]),
        round('opened = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)   # close first…\ncleaned = cv2.morphologyEx(opened, cv2.MORPH_OPEN, kernel)    # …then open', sw, 'close, then open: ' + Morph.countObjects(sw) + ' objects',
          'On this image the order makes no difference. It would if a speck touched a shape: closing would glue it on.', Morph.countObjects(sw), [5, 65])
      ]);
    }
  });
});

/* =====================================================================
   Tab 3: spot the bug
   ===================================================================== */
whenReady(function () {
  Games.spotBug(byId('game-bug-fill'), {
    title: 'Fill the holes: find the bug',
    task: 'This code should fill the holes of the cells, but the result is a white rectangle. Click the wrong line.',
    lines: [
      'cells = cv2.imread("morph_cells_mask.png", cv2.IMREAD_GRAYSCALE)',
      'inverted = cv2.bitwise_not(cells)',
      'height, width = cells.shape',
      'flood_mask = np.zeros((height + 2, width + 2), np.uint8)',
      'cv2.floodFill(inverted, flood_mask, (0, 0), 255)',
      'filled = cv2.bitwise_or(cells, inverted)'
    ],
    bug: 4,
    hints: {
      0: 'Reading the image is fine.',
      1: 'Fine: after the inversion the background is white and the cells are black.',
      2: 'Fine: we only need the size for the next line.',
      3: 'Fine: floodFill wants a mask that is 2 pixels bigger.',
      5: 'Fine: OR adds the leftover white (the holes) to the cells.'
    },
    explain: 'The outside is already white in the inverted mask, so painting it 255 changes nothing, and the OR makes everything white. Paint it 0: then only the holes stay white.',
    show: function (out) {
      var all = { width: Masks.cells.width, height: Masks.cells.height, data: new Uint8Array(Masks.cells.data.length).fill(255) };
      pairOf(out, all, 'with 255 (bug)', Morph.fillHoles(Masks.cells), 'with 0 (correct)');
    }
  });
});

/* =====================================================================
   Tab 4: gray images
   ===================================================================== */
(function () {
  function update() {
    var size = Number(byId('gr-size').value), op = checked('gr-op'), noisy = Masks.noisy_gray, clean = Masks.noisy_gray_clean, k = ellipse(size), out, code, cap, err = true;
    byId('gr-size-val').textContent = sizeText(size);
    var kernelLine = 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (' + size + ', ' + size + '))\n';
    if (op === 'noisy') { out = noisy; cap = 'noisy'; code = 'noisy = cv2.imread("morph_noisy_gray.png", cv2.IMREAD_GRAYSCALE)'; }
    else if (op === 'open') { out = memo('go-' + size, function () { return Morph.grayOpen(noisy, k); }); cap = 'opened'; code = kernelLine + 'opened = cv2.morphologyEx(noisy, cv2.MORPH_OPEN, kernel)'; }
    else if (op === 'close') { out = memo('gc-' + size, function () { return Morph.grayClose(noisy, k); }); cap = 'closed'; code = kernelLine + 'closed = cv2.morphologyEx(noisy, cv2.MORPH_CLOSE, kernel)'; }
    else if (op === 'both') { out = grayOpenClose(noisy, size); cap = 'opened, then closed'; code = kernelLine + 'opened = cv2.morphologyEx(noisy, cv2.MORPH_OPEN, kernel)\nsmooth = cv2.morphologyEx(opened, cv2.MORPH_CLOSE, kernel)'; }
    else if (op === 'median') { out = memo('med', function () { return Morph.median3(noisy); }); cap = 'median 3 × 3'; code = 'median = cv2.medianBlur(noisy, 3)'; }
    else if (op === 'gauss') { out = memo('gauss', function () { return Morph.gauss5(noisy); }); cap = 'Gauss 5 × 5'; code = 'gauss = cv2.GaussianBlur(noisy, (5, 5), 0)'; }
    else {
      err = false;
      var base = op === 'edges' ? grayOpenClose(noisy, 3) : noisy, k3 = ellipse(3);
      out = brighten(Morph.grayGradient(base, k3), 3); cap = op === 'edges' ? 'gradient of the smoothed picture (×3 brighter)' : 'gradient of the noisy picture (×3 brighter)';
      code = 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))\nedges = cv2.morphologyEx(' + (op === 'edges' ? 'smooth' : 'noisy') + ', cv2.MORPH_GRADIENT, kernel)';
    }
    IP.draw(byId('gr-clean'), clean); IP.draw(byId('gr-src'), noisy); IP.draw(byId('gr-dst'), out);
    byId('gr-cap').textContent = cap; show('gr-code', code);
    var base0 = Morph.mae(noisy, clean).toFixed(2), say = {
      noisy: 'The dots are the error: the picture is on average ' + base0 + ' gray levels away from the clean one.',
      open: 'Opening removes the bright dots, but the dark ones are still there.',
      close: 'Closing removes the dark dots, but the bright ones are still there.',
      both: 'Both kinds of dots are gone, with no threshold. A bigger kernel starts to eat real detail.',
      median: 'The median is hard to beat on pure salt and pepper.',
      gauss: 'Gauss smears every dot into its neighbours instead of removing it: the error barely drops.',
      edges: 'On the smoothed picture the edges are clean.', 'edges-noisy': 'Every dot is an edge of its own: a mess. Smooth first.'
    }[op];
    byId('gr-live').textContent = (err ? 'Error: ' + base0 + ' → ' + Morph.mae(out, clean).toFixed(2) + ' (lower is better). ' : '') + say;
  }
  document.querySelectorAll('input[name=gr-op]').forEach(function (r) { r.addEventListener('input', update); });
  byId('gr-size').addEventListener('input', update);
  whenReady(update);
})();

whenReady(function () {
  var noisy = Masks.noisy_gray, clean = Masks.noisy_gray_clean;
  var e = {
    noisy: Morph.mae(noisy, clean), oc3: Morph.mae(grayOpenClose(noisy, 3), clean), oc5: Morph.mae(grayOpenClose(noisy, 5), clean),
    median: Morph.mae(Morph.median3(noisy), clean), gauss: Morph.mae(Morph.gauss5(noisy), clean)
  };
  function f(x) { return x.toFixed(2); }
  Games.predict(byId('game-gray-rank'), {
    title: 'Who wins?', task: 'The noisy picture has an error of ' + f(e.noisy) + '. Predict the errors.',
    rounds: function () {
      return [
        Games.pickRound({ question: 'Which has the <b>lowest</b> error?', explain: 'Median ' + f(e.median) + ', open + close ' + f(e.oc3) + ', Gauss ' + f(e.gauss) + '. The median is hard to beat on salt and pepper.' },
          ['median 3 × 3', 'open + close 3 × 3', 'Gauss 5 × 5']),
        Games.pickRound({ question: 'Which one is <b>almost useless</b> on salt and pepper?', explain: 'Gauss only brings the error from ' + f(e.noisy) + ' to ' + f(e.gauss) + ': it spreads every dot over its neighbours instead of removing it.' },
          ['Gauss 5 × 5', 'median 3 × 3', 'open + close 3 × 3']),
        Games.pickRound({ question: 'Open + close with a <b>5 × 5</b> kernel instead of 3 × 3. The error is…', explain: f(e.oc3) + ' with 3 × 3 and ' + f(e.oc5) + ' with 5 × 5. A bigger kernel is stronger, but it also starts to remove real detail.' },
          ['a bit higher (' + f(e.oc5) + ')', 'a bit lower', 'exactly the same'])
      ];
    }
  });

  Games.fillBlanks(byId('ex-gray'), {
    title: 'Exercise: clean a gray photo',
    task: 'Open, then close the gray image (no threshold!) and compare with the median. The error is the average distance to the clean picture.',
    parts: [
      'import cv2\nimport numpy as np\n\nnoisy = cv2.imread("morph_noisy_gray.png", cv2.IMREAD_GRAYSCALE)\nclean = cv2.imread("morph_noisy_gray_clean.png", cv2.IMREAD_GRAYSCALE)\n\ndef error(image):\n    return np.abs(image.astype(int) - clean.astype(int)).mean()\n\nkernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))\nopened = cv2.morphologyEx(noisy, cv2.',
      { answer: 'MORPH_OPEN', options: ['MORPH_OPEN', 'MORPH_CLOSE', 'MORPH_GRADIENT'], hint: 'First remove the bright dots: opening.' },
      ', kernel)\nsmooth = cv2.morphologyEx(opened, cv2.', { answer: 'MORPH_CLOSE', options: ['MORPH_OPEN', 'MORPH_CLOSE', 'MORPH_TOPHAT'], hint: 'Then fill the dark dots: closing.' },
      ', kernel)\nmedian = cv2.', { answer: 'medianBlur', options: ['blur', 'medianBlur', 'GaussianBlur'], hint: 'The median of the neighbours: cv2.medianBlur.' },
      '(noisy, 3)\nprint(round(error(noisy), 1), round(error(smooth), 2), round(error(median), 2))   # prints ',
      { answer: f(e.noisy).slice(0, 3) + ' ' + f(e.oc3) + ' ' + f(e.median), options: [f(e.noisy).slice(0, 3) + ' ' + f(e.oc3) + ' ' + f(e.median), f(e.noisy).slice(0, 3) + ' ' + f(e.median) + ' ' + f(e.oc3), f(e.noisy).slice(0, 3) + ' ' + f(e.noisy).slice(0, 3) + ' ' + f(e.median)], hint: 'The noisy picture is the worst (' + f(e.noisy).slice(0, 3) + '). The median is the best here.' }
    ],
    explain: 'Open + close takes the error from ' + f(e.noisy).slice(0, 3) + ' to ' + f(e.oc3) + ' with no threshold. The median is even better on this noise; Gauss would only reach ' + f(e.gauss) + '.',
    onCorrect: function (out) {
      out.append(IP.el('div', { class: 'grid-3' }, IP.figure(noisy, 'noisy'), IP.figure(grayOpenClose(noisy, 3), 'open + close'), IP.figure(Morph.median3(noisy), 'median')));
    }
  });
});

/* =====================================================================
   Tab 5: top-hat and black-hat
   ===================================================================== */
(function () {   // a profile of brightness along one line: bump, dip, slow ramp
  var n = 64, signal = [], i;
  for (i = 0; i < n; i++) signal.push(Math.round(80 + i * 1.2 + (i >= 18 && i < 23 ? 60 : 0) - (i >= 42 && i < 47 ? 60 : 0)));
  var line = { width: n, height: 1, data: Uint8Array.from(signal) };
  whenReady(function () {
    var k = Morph.kernel('rect', 13, 1), opened = Morph.grayOpen(line, k), closed = Morph.grayClose(line, k);
    var w = 210, h = 120, sx = w / n;
    function path(data, color, dash, lift) {
      var d = '';
      for (var j = 0; j < n; j++) d += (j ? 'L' : 'M') + (j * sx + 3).toFixed(1) + ' ' + (h - 10 - (data[j] - (lift || 0)) * 0.5).toFixed(1);
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2"' + (dash ? ' stroke-dasharray="5 3"' : '') + '/>';
    }
    function diff(a, b) { return Array.prototype.map.call(a, function (v, j) { return Math.max(0, v - b[j]); }); }
    function sub(a, b) { return Array.prototype.map.call(a, function (v, j) { return Math.max(0, v - b[j]); }); }
    var out = '', panels = [
      ['the line (a bump, a dip)', [[signal, D.C.dark, false]]],
      ['opening: the bump is cut', [[signal, '#B8B6AB', false], [opened.data, '#B8B6AB' && D.C.kernelLine, true]]],
      ['top-hat = line − opening', [[sub(signal, opened.data), D.C.greenLine, false]], 0],
      ['closing: the dip is filled', [[signal, '#B8B6AB', false], [closed.data, D.C.kernelLine, true]]],
      ['black-hat = closing − line', [[sub(closed.data, signal), D.C.greenLine, false]], 0]
    ];
    var xs = [10, 240, 470, 240, 470];
    panels.forEach(function (p, idx) {
      var x0 = idx < 3 ? 10 + idx * 230 : 10 + (idx - 3) * 230 + 230, y0 = idx < 3 ? 26 : 176;
      if (idx === 3) x0 = 10; if (idx === 4) x0 = 240;
      out += D.text(x0 + w / 2, y0 - 8, p[0], { bold: true, size: 11 });
      out += '<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + h + '" fill="#fff" stroke="#D3D1C7"/><g transform="translate(' + x0 + ',' + y0 + ')">';
      p[1].forEach(function (c) { out += path(c[0], c[1], c[2], p[2]); });
      out += '</g>';
    });
    put('d-tophat', D.svg(690, 320, out, 'A brightness line with a bump and a dip, and what opening, closing, top-hat and black-hat do to it'));
  });
})();

(function () {
  function update() {
    var stage = checked('th-stage'), size = Number(byId('th-size').value), gw = Number(byId('th-w').value), gh = Number(byId('th-h').value);
    byId('th-size-val').textContent = sizeText(size); byId('th-w-val').textContent = gw; byId('th-h-val').textContent = gh;
    var doc = Masks.document, out, cap, code, say;
    var bhLine = 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (' + size + ', ' + size + '))\nblackhat = cv2.morphologyEx(doc, cv2.MORPH_BLACKHAT, kernel)';
    var otsuLine = '\ntext = cv2.threshold(blackhat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]';
    if (stage === 'doc') {
      out = doc; cap = 'the page'; code = 'doc = cv2.imread("morph_document.png", cv2.IMREAD_GRAYSCALE)';
      say = 'Text on a page, with a shadow on the right. One threshold for the whole page will have a hard time.';
    } else if (stage === 'naive') {
      out = memo('naive', function () { return Morph.otsuMask(doc, true); }); cap = 'Otsu directly';
      code = 'naive = cv2.threshold(doc, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]';
      say = 'The shadow turned white: ' + Morph.area(out) + ' white pixels, but the text is only about ' + Morph.area(textMask(25)) + '. The right side of the page is lost in the shadow.';
    } else if (stage === 'blackhat') {
      out = brighten(memo('bh-' + size, function () { return Morph.blackHat(doc, ellipse(size)); }), 3); cap = 'black-hat (×3 brighter, to see it)'; code = bhLine;
      say = size < 11 ? 'Too small: the kernel fits inside the strokes, so only the edges of the letters are found.' : size > 71 ? 'Very big: it still works here because the shadow changes slowly. Close to the shadow size it would start to fail.' : 'Only the small dark details are left: the letters. The shadow is gone.';
    } else if (stage === 'text') {
      out = textMask(size); cap = 'black-hat, then threshold'; code = bhLine + otsuLine;
      say = Morph.countObjects(out) + ' objects: letters and dots. Compare with the direct threshold.';
    } else {
      var glued = Morph.dilate(textMask(size), Morph.kernel('rect', gw, gh)); out = glued; cap = 'dilated ' + gw + ' × ' + gh;
      code = bhLine + otsuLine + '\nglue_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (' + gw + ', ' + gh + '))\nglued = cv2.dilate(text, glue_kernel)';
      var n = Morph.countObjects(glued);
      say = n + ' objects. ' + (gw === 15 && gh === 5 ? 'The 24 words. The gap inside a word is small, between words about 24 pixels.' : gw >= 100 ? 'Whole lines are glued together.' : gh === 1 ? 'Height 1: the dots on i and j stay separate, so you get extra objects.' : 'Change the width: about 15 glues letters into words, about 120 words into lines.');
    }
    IP.draw(byId('th-src'), doc); IP.draw(byId('th-dst'), out); byId('th-cap').textContent = cap; show('th-code', code);
    byId('th-live').textContent = say;
  }
  document.querySelectorAll('input[name=th-stage]').forEach(function (r) { r.addEventListener('input', update); });
  ['th-size', 'th-w', 'th-h'].forEach(function (id) { byId(id).addEventListener('input', update); });
  whenReady(update);
})();

whenReady(function () {
  var doc = Masks.document;
  var text5 = textMask(5), text25 = textMask(25), n5 = Morph.countObjects(text5), n25 = Morph.countObjects(text25);
  var wordsH1 = Morph.dilate(text25, Morph.kernel('rect', 15, 1)), words = Morph.dilate(text25, Morph.kernel('rect', 15, 5)), lines = Morph.dilate(text25, Morph.kernel('rect', 120, 5));
  var naive = Morph.otsuMask(doc, true);
  Games.predict(byId('game-doc-whatif'), {
    title: 'What happens if…?', task: '',
    rounds: function () {
      var code = 'text = cv2.threshold(blackhat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]\nprint(count_objects(text))';
      return Games.shuffle([
        Games.pickRound({ code: 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))\nblackhat = cv2.morphologyEx(doc, cv2.MORPH_BLACKHAT, kernel)\n' + code, question: 'With a 25 × 25 kernel the text has ' + n25 + ' objects. With 5 × 5?',
          explain: 'The kernel fits inside the thick strokes, so the letters come out hollow and break into more pieces.',
          reveal: function (out) { pairOf(out, text25, '25 × 25: ' + n25 + ' objects', text5, '5 × 5: ' + n5 + ' objects'); } },
          [String(n5), String(n25), '1']),
        Games.pickRound({ code: 'glue_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 1))\nwords = cv2.dilate(text, glue_kernel)\nprint(count_objects(words))', question: 'With a height of 5 you get 24 words. With a height of 1?',
          explain: 'A kernel one pixel high does not reach the dots of the i and j, so they stay separate objects.',
          reveal: function (out) { pairOf(out, words, 'glue 15 × 5: 24 objects', wordsH1, 'glue 15 × 1: ' + Morph.countObjects(wordsH1) + ' objects'); } },
          [String(Morph.countObjects(wordsH1)), '24', '7']),
        Games.pickRound({ code: 'glue_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (120, 5))\nlines = cv2.dilate(text, glue_kernel)\nprint(count_objects(lines))', question: 'A much wider kernel glues the words of a line. How many objects?',
          explain: 'The page has 7 lines of text, and each one becomes a single shape.',
          reveal: function (out) { pairOf(out, text25, 'text', lines, 'glue 120 × 5: ' + Morph.countObjects(lines) + ' objects'); } },
          ['7', '24', '144']),
        Games.pickRound({ code: 'naive = cv2.threshold(doc, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]\nprint(cv2.countNonZero(naive))', question: 'The text itself is about ' + Morph.area(text25) + ' white pixels. What does the direct threshold give?',
          explain: 'About ten times more: the shadow counts as "dark" and turns white.',
          reveal: function (out) { pairOf(out, text25, 'text: ' + Morph.area(text25), naive, 'Otsu directly: ' + Morph.area(naive)); } },
          ['about 10 times more', 'about the same', 'about half'])
      ]);
    }
  });

  Games.fillBlanks(byId('ex-doc'), {
    title: 'Exercise: read the page, count words and lines',
    task: 'Black-hat the page, threshold it, then glue the letters into words and the words into lines.',
    parts: [
      'import cv2\nimport numpy as np\n\ndef count_objects(mask):\n    return cv2.connectedComponents(mask)[0] - 1\n\ndoc = cv2.imread("morph_document.png", cv2.IMREAD_GRAYSCALE)\nkernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))\nblackhat = cv2.morphologyEx(doc, cv2.',
      { answer: 'MORPH_BLACKHAT', options: ['MORPH_TOPHAT', 'MORPH_BLACKHAT', 'MORPH_GRADIENT'], hint: 'The letters are small DARK details on a brighter page: black-hat.' },
      ', kernel)\ntext = cv2.threshold(blackhat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]\n\nword_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (',
      { answer: '15', options: ['3', '15', '120'], hint: 'Wide enough to glue the letters of a word, but smaller than the gap between words (about 24 pixels).' },
      ', 5))\nwords = cv2.dilate(text, word_kernel)\nprint(count_objects(text), count_objects(words))   # prints ', { answer: '144 24', options: ['144 24', '24 144', '144 7'], hint: 'Letters and dots first (144), then the 24 words.' },
      '\n\nline_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (',
      { answer: '120', options: ['15', '120', '5'], hint: 'Much wider: it must cross the gaps between words.' },
      ', 5))\nlines = cv2.dilate(text, line_kernel)\nprint(count_objects(lines))   # prints ', { answer: '7', options: ['7', '24', '30'], hint: 'The page has 7 lines of text.' }
    ],
    explain: 'The direct threshold fails on the shadow, black-hat does not: 144 letters and dots, 24 words, 7 lines.',
    onCorrect: function (out) { out.append(IP.el('div', { class: 'grid-3' }, IP.figure(text25, 'text'), IP.figure(words, '24 words'), IP.figure(lines, '7 lines'))); }
  });
});

/* =====================================================================
   Tab 6: count the rice
   ===================================================================== */
(function () {   // the pipeline as boxes
  var steps = ['top-hat', 'Otsu', 'open', 'close', 'count'], out = '', x = 10;
  steps.forEach(function (name, i) {
    out += '<rect x="' + x + '" y="12" width="100" height="40" rx="8" fill="' + D.C.light + '" stroke="' + D.C.dark + '"/>' + D.text(x + 50, 37, name, { bold: true, size: 13 });
    if (i < steps.length - 1) out += D.arrow(x + 104, 32, x + 126, 32);
    x += 130;
  });
  out += D.text(60, 72, 'flatten the light', { size: 11 }) + D.text(190, 72, 'make the mask', { size: 11 }) + D.text(320, 72, 'remove specks', { size: 11 }) + D.text(450, 72, 'fill holes', { size: 11 }) + D.text(580, 72, 'objects + areas', { size: 11 });
  put('d-rice-pipe', D.svg(660, 84, out, 'The pipeline: top-hat, Otsu, open, close, count'));
})();

(function () {
  function update() {
    var stage = checked('rc-stage'), size = Number(byId('rc-size').value), rice = Masks.grains, out, cap, say;
    byId('rc-size-val').textContent = sizeText(size);
    var src = byId('rc-src'), dst = byId('rc-dst');
    IP.draw(src, rice);
    if (stage === 'rice') { out = rice; cap = 'the photo'; say = 'The light changes from left to right. There are 44 grains, but some touch.'; }
    else if (stage === 'naive') {
      out = memo('rice-naive', function () { return Morph.otsuMask(rice); }); cap = 'Otsu directly';
      say = 'Useless: ' + Morph.countObjects(out) + ' objects. The background changes too much for one threshold.';
    } else if (stage === 'tophat') {
      out = memo('rice-top-' + size, function () { return Morph.topHat(rice, ellipse(size)); }); cap = 'top-hat ' + size + ' × ' + size;
      say = 'The background is flat now and only the grains are left. The kernel must be bigger than a grain (about 40 pixels long).';
    } else if (stage === 'mask') {
      out = riceMask(size); cap = 'threshold, open, close'; say = Morph.countObjects(out) + ' objects in the mask.';
    } else {
      out = rice; var mask = riceMask(size), info = Morph.objectsInfo(mask), med = Morph.median(info.map(function (o) { return o.area; }));
      cap = 'counted: red = touching grains';
      var c = riceCount(size); say = 'Objects: ' + c.objects + ' · median area: ' + Math.round(c.median) + ' · estimate from the areas: ' + c.estimate + ' (real: 44).';
      IP.draw(dst, rice); var ctx = dst.getContext('2d'); ctx.lineWidth = 1;
      info.forEach(function (o) { ctx.strokeStyle = o.area > 1.6 * med ? '#d64545' : '#2f9e44'; ctx.strokeRect(o.x0 + 0.5, o.y0 + 0.5, o.x1 - o.x0, o.y1 - o.y0); });
    }
    if (stage !== 'count') IP.draw(dst, out);
    byId('rc-cap').textContent = cap; byId('rc-live').textContent = say;
  }
  document.querySelectorAll('input[name=rc-stage]').forEach(function (r) { r.addEventListener('input', update); });
  byId('rc-size').addEventListener('input', update);
  whenReady(update);
})();

whenReady(function () {
  Games.orderLines(byId('game-order-rice'), {
    title: 'The pipeline',
    task: 'Put the lines in order: top-hat, threshold, clean, count.',
    lines: [
      { text: 'rice = cv2.imread("morph_grains.png", cv2.IMREAD_GRAYSCALE)' },
      { text: 'kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (51, 51))' },
      { text: 'tophat = cv2.morphologyEx(rice, cv2.MORPH_TOPHAT, kernel)', needs: [0, 1], hint: 'The top-hat needs the photo and its kernel.' },
      { text: 'mask = cv2.threshold(tophat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]', needs: [2], hint: 'Threshold the top-hat, not the raw photo.' },
      { text: 'small_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))' },
      { text: 'mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, small_kernel)', needs: [3, 4], hint: 'Opening cleans the mask, so it comes after the threshold.' },
      { text: 'mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, small_kernel)', needs: [4, 5], hint: 'Open first, then close.' },
      { text: 'count, labels, stats, centroids = cv2.connectedComponentsWithStats(mask)', needs: [6], hint: 'Count only after the mask is clean.' },
      { text: 'areas = stats[1:, cv2.CC_STAT_AREA]', needs: [7], hint: 'The areas come from the statistics of the count.' }
    ],
    explain: 'Top-hat, then threshold, then open and close, and only then count. The two kernels and the imread can be made in any order before they are used.'
  });

  var c15 = riceCount(15), c51 = riceCount(51), c71 = riceCount(71), naive = Morph.otsuMask(Masks.grains), naiveN = Morph.countObjects(naive);
  Games.predict(byId('game-rice-whatif'), {
    title: 'What happens if…?', task: '',
    rounds: function () {
      function mk(code, question, correct, wrongs, explain, result, title) {
        return Games.pickRound({ code: code, question: question, explain: explain, reveal: function (out) { pairOf(out, Masks.grains, 'the photo', result, title); } }, [correct].concat(wrongs));
      }
      return Games.shuffle([
        mk('tophat = cv2.morphologyEx(rice, cv2.MORPH_TOPHAT, kernel)    # kernel is (15, 15)', 'A grain is about 40 pixels long. The mask after top-hat 15 has…', c15.objects + ' objects (too many)', [c51.objects + ' objects (about right)', '1 object'],
          'A kernel shorter than a grain only finds the middle of each grain, so the grains break into pieces: ' + c15.objects + ' objects and a wrong estimate (' + c15.estimate + ').', riceMask(15), 'top-hat 15: ' + c15.objects + ' objects'),
        mk('mask = cv2.threshold(rice, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]    # no top-hat', 'Otsu straight on the photo gives…', naiveN + ' objects (a mess)', [c51.objects + ' objects (about right)', '4 objects'],
          'The background changes from left to right, so one threshold cannot work.', naive, 'Otsu directly: ' + naiveN + ' objects'),
        mk('tophat = cv2.morphologyEx(rice, cv2.MORPH_TOPHAT, kernel)    # kernel is (71, 71) instead of (51, 51)', 'A bigger top-hat kernel (71) gives…', 'the same count (' + c71.objects + ')', ['many more objects', 'no objects'],
          'Any kernel clearly bigger than a grain (and smaller than the light changes) works: ' + c51.objects + ' with 51, ' + c71.objects + ' with 71.', riceMask(71), 'top-hat 71: ' + c71.objects + ' objects')
      ]);
    }
  });

  Games.fillBlanks(byId('ex-rice'), {
    title: 'Mini-project: count the grains',
    task: 'Count the grains in <code>morph_grains.png</code>, then correct the count for touching grains with the areas.',
    parts: [
      'import cv2\nimport numpy as np\n\nrice = cv2.imread("morph_grains.png", cv2.IMREAD_GRAYSCALE)\nsize = ',
      { answer: '51', options: ['5', '15', '51'], hint: 'Bigger than a grain (about 40 pixels long): 51. With 15 the grains break into pieces.' },
      '\nkernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))\ntophat = cv2.morphologyEx(rice, cv2.',
      { answer: 'MORPH_TOPHAT', options: ['MORPH_TOPHAT', 'MORPH_BLACKHAT', 'MORPH_OPEN'], hint: 'The grains are small BRIGHT details on a darker background: top-hat.' },
      ', kernel)\nmask = cv2.threshold(tophat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]\n\nsmall_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))\nmask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, small_kernel)\nmask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, small_kernel)\n\ncount, labels, stats, centroids = cv2.',
      { answer: 'connectedComponentsWithStats', options: ['connectedComponents', 'connectedComponentsWithStats', 'findContours'], hint: 'We need the area of every object, not only the count.' },
      '(mask)\nareas = stats[',
      { answer: '1:', options: [':', '1:', '0:'], hint: 'Row 0 is the background. The grains start at row 1.' },
      ', cv2.CC_STAT_AREA]\nmedian_area = np.median(areas)\nestimate = int(sum(max(1, round(area / median_area)) for area in areas))\nprint(count - 1, estimate)   # prints ',
      { answer: c51.objects + ' ' + c51.estimate, options: [c51.objects + ' ' + c51.estimate, c51.estimate + ' ' + c51.objects, c51.objects + ' ' + c51.objects], hint: 'The direct count is lower (touching grains count as one), the estimate from the areas is 44.' }
    ],
    explain: c51.objects + ' objects, because some grains touch. An object of about twice the median area counts as 2 grains: estimate ' + c51.estimate + ', the real number.',
    onCorrect: function (out) {
      var mask = riceMask(51), info = Morph.objectsInfo(mask), med = Morph.median(info.map(function (o) { return o.area; }));
      var canvas = IP.canvasOf(Masks.grains), ctx = canvas.getContext('2d');
      info.forEach(function (o) { ctx.strokeStyle = o.area > 1.6 * med ? '#d64545' : '#2f9e44'; ctx.strokeRect(o.x0 + 0.5, o.y0 + 0.5, o.x1 - o.x0, o.y1 - o.y0); });
      out.append(IP.el('div', { class: 'grid-2' }, IP.figure(mask, 'mask'), IP.el('figure', { class: 'figure' }, canvas, IP.el('figcaption', { text: 'red = touching grains' }))));
    }
  });
});

/* =====================================================================
   Tab 7: cheat sheet: every operator on one test shape
   ===================================================================== */
whenReady(function () {
  var w = 120, h = 90, g = IP.makeGray(w, h), seed = 5;
  function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function set(x, y, v) { if (x >= 0 && y >= 0 && x < w && y < h) g.data[y * w + x] = v; }
  for (var y = 15; y < 70; y++) for (var x = 20; x < 80; x++) set(x, y, 255);          // the shape
  for (y = 15; y < 48; y++) { set(65, y, 0); set(66, y, 0); }                                // a crack
  for (y = 38; y < 42; y++) for (x = 36; x < 40; x++) set(x, y, 0);                          // a small hole
  for (y = 39; y < 41; y++) for (x = 80; x < 115; x++) set(x, y, 255);                       // a thin wire
  for (var i = 0; i < 40; i++) { var sx = Math.floor(rand() * w), sy = Math.floor(rand() * h); if (g.data[sy * w + sx] === 0) { set(sx, sy, 255); if (i % 3 === 0) set(sx + 1, sy, 255); } }   // specks
  var k = ellipse(5), er = Morph.erode(g, k), di = Morph.dilate(g, k), op = Morph.open(g, k), cl = Morph.close(g, k);
  var tiles = [['input', g], ['erode', er], ['dilate', di], ['open', op], ['close', cl], ['gradient', Morph.gradient(g, k)], ['top-hat', Morph.subtract(g, op)], ['black-hat', Morph.subtract(cl, g)]];
  var box = byId('cheat-grid');
  tiles.forEach(function (t) {
    var fig = IP.figure(t[1], t[0]); fig.querySelector('canvas').style.imageRendering = 'pixelated'; box.append(fig);
  });
});
