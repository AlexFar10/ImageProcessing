// Section 9: morphological image processing. On top: the dirty mask, the kernel, the plan. Then five tabs:
// erode and dilate, open and close, fill holes and outline, gray images, cheat sheet.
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
      var gray = IP.toGray(IP.readPixels(bmp, bmp.width, bmp.height));
      // Some browsers (Safari, Brave, privacy modes) add tiny random noise when a canvas is read back.
      // A black-and-white mask must stay exactly 0 or 255, or erode and dilate spread that noise into a texture.
      if (/_mask$/.test(name)) for (var i = 0; i < gray.data.length; i++) gray.data[i] = gray.data[i] > 127 ? 255 : 0;
      Masks[name.replace('morph_', '').replace('_mask', '')] = gray;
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
    var out = op === 'erode' ? Morph.erode(src, kernel)
      : op === 'dilate' ? Morph.dilate(src, kernel)
      : op === 'open' ? Morph.open(src, kernel)
      : op === 'close' ? Morph.close(src, kernel)
      : op === 'ed' ? Morph.dilate(Morph.erode(src, kernel), kernel)
      : Morph.erode(Morph.dilate(src, kernel), kernel);
    IP.draw(byId('em-src'), src); IP.draw(byId('em-dst'), out);
    byId('em-cap').textContent = { erode: 'eroded', dilate: 'dilated', open: 'opened', close: 'closed', ed: 'eroded, then dilated', de: 'dilated, then eroded' }[op];
    show('em-code', kernelCode(shape, size) + '\n' + {
      erode: 'eroded = cv2.erode(mask, kernel)',
      dilate: 'dilated = cv2.dilate(mask, kernel)',
      open: 'opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)',
      close: 'closed = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)',
      ed: 'eroded = cv2.erode(mask, kernel)\nresult = cv2.dilate(eroded, kernel)   # the same as MORPH_OPEN',
      de: 'dilated = cv2.dilate(mask, kernel)\nresult = cv2.erode(dilated, kernel)   # the same as MORPH_CLOSE'
    }[op]);
    var before = Morph.countObjects(src), after = Morph.countObjects(out);
    var say;
    if (size === 1) say = 'Size 1 changes nothing.';
    else if (op === 'dilate') say = 'The shapes grew and the specks became blobs. The cracks get thinner.';
    else if (op === 'open' || op === 'ed') say = after < REAL_SHAPES ? 'Too big: a real shape was deleted.' : 'The specks are gone and the shapes got their size back.';
    else if (op === 'close' || op === 'de') say = 'Small holes and cracks are filled, and the shapes keep their size. The specks stay.';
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
  task: 'Count the objects in <code>morph_dirty_mask.png</code>, erode it with a 5 × 5 kernel, and dilate it. Look at the pictures.',
  parts: [
    SETUP + 'mask = cv2.imread("morph_dirty_mask.png", cv2.IMREAD_GRAYSCALE)\nkernel = np.ones((5, 5), np.uint8)\n\neroded = cv2.',
    { answer: 'erode', options: ['erode', 'dilate', 'blur'], hint: 'Erosion makes white shapes smaller: cv2.erode.' },
    '(mask, ', { answer: 'kernel', options: ['kernel', '5', 'mask'], hint: 'Give it the 5 × 5 kernel made above.' },
    ')\ndilated = cv2.', { answer: 'dilate', options: ['dilate', 'erode', 'add'], hint: 'Dilation makes white shapes bigger: cv2.dilate.' },
    '(mask, kernel)\n\nprint(count_objects(mask), count_objects(eroded))   # prints 66 5\n# 66 objects before, 5 after the erosion: the specks are gone (what is left are the 4 shapes,\n# and the circle is cut in two by its crack). Look at dilated in the picture: nothing to print.'
  ],
  explain: 'Erosion takes the 66 objects of the mask down to 5, dilation makes the white shapes bigger. Change 5 to 3 and to 25 and run again.',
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
    ', cv2.MORPH_CLOSE, kernel)\nprint(count_objects(opened), count_objects(closed), count_objects(cleaned))   # prints 5 65 4\n# opened: 5 (specks gone, the crack still cuts the circle in two)\n# closed: 65 (crack filled, but the specks are still there)\n# cleaned: 4 (opening, then closing: exactly the 4 shapes)'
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
    ', inverted)\nprint(cv2.countNonZero(filled) - cv2.countNonZero(cells))   # prints 5326\n# the white pixels the fill added: the number of pixels in all the holes',
    '\n\noutline = cv2.subtract(filled, cv2.', { answer: 'erode', options: ['erode', 'dilate', 'bitwise_not'], hint: 'Shrink the cells, then subtract: the rim is what the erosion took away.' },
    '(filled, np.ones((3, 3), np.uint8)))\nprint(cv2.countNonZero(outline))   # prints 3676\n# the white pixels of the outline: only the 1-pixel rim of each cell is left'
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
        var wrong = Games.shuffle([66, 5, 100, 17, 4].filter(function (v) { return v !== n; })).slice(0, 2);
        return Games.pickRound({
          code: 'kernel = np.ones((' + size + ', ' + size + '), np.uint8)\neroded = cv2.erode(mask, kernel)\nprint(count_objects(eroded))',
          question: 'The mask has 66 objects. What does this print?', explain: explain,
          reveal: function (out) { pairOf(out, mask, 'mask: 66 objects', eroded, 'eroded ' + size + ' × ' + size + ': ' + n + ' objects'); }
        }, [String(n)].concat(wrong.map(String)));
      }
      return Games.shuffle([
        round(3, 'A 3 × 3 kernel kills the single-pixel specks, but the bigger ones survive.'),
        round(9, 'The specks are gone: what is left are the 4 shapes, and the circle is cut in two by its crack.'),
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
      '(mask, kernel)\n    print(size, count_objects(eroded))\n\n# prints one line per size: the kernel size, then the number of objects left\n# 3 18\n# 5 5\n# 9 5\n# 15 6\n# 25 17'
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
      '\n\nprint(smallest_kernel_size(mask))   # prints 5\n# size 3 still leaves 18 objects, size 5 leaves 5: the first size that works'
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
      '(noisy, 3)\n\nprint(round(error(noisy), 1), round(error(smooth), 2), round(error(median), 2))   # prints ' + f(e.noisy).slice(0, 3) + ' ' + f(e.oc3) + ' ' + f(e.median) + '\n# the average distance to the clean picture (lower is better): noisy, open + close, median'
    ],
    explain: 'Open + close takes the error from ' + f(e.noisy).slice(0, 3) + ' to ' + f(e.oc3) + ' with no threshold. The median is even better on this noise; Gauss would only reach ' + f(e.gauss) + '.',
    onCorrect: function (out) {
      out.append(IP.el('div', { class: 'grid-3' }, IP.figure(noisy, 'noisy'), IP.figure(grayOpenClose(noisy, 3), 'open + close'), IP.figure(Morph.median3(noisy), 'median')));
    }
  });
});

/* =====================================================================
   Tab 5: cheat sheet: every operator on one test shape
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
  var tiles = [['input', g], ['erode', er], ['dilate', di], ['open', op], ['close', cl], ['gradient', Morph.gradient(g, k)]];
  var box = byId('cheat-grid');
  tiles.forEach(function (t) {
    var fig = IP.figure(t[1], t[0]); fig.querySelector('canvas').style.imageRendering = 'pixelated'; box.append(fig);
  });
});
