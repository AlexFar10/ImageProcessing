// morphology.js - morphological operations on black-and-white masks (section 9).
//
// A mask is a gray image { width, height, data } whose pixels are 0 (black) or 255 (white).
// Every function copies what OpenCV does:
//   cv2.erode, cv2.dilate, cv2.morphologyEx (open, close), cv2.getStructuringElement,
//   cv2.connectedComponents (8 neighbours), cv2.floodFill from the corner (4 neighbours).
// Borders follow OpenCV too: for erosion, pixels outside the image do not count (they cannot
// remove a white pixel); for dilation, pixels outside count as black.

var Morph = {};

// cv2.getStructuringElement(cv2.MORPH_RECT or cv2.MORPH_ELLIPSE, (size, size)).
// Returns { size, anchor, from: [...], to: [...] }: in kernel row i, columns from[i] .. to[i]-1 are 1.
Morph.kernel = function (shape, size) {
  var r = Math.floor(size / 2), c = r, from = [], to = [];
  var invR2 = r ? 1 / (r * r) : 0;
  for (var i = 0; i < size; i++) {
    var dy = i - r, a = 0, b = size;
    if (shape === 'ellipse') {
      if (Math.abs(dy) <= r) {
        var dx = roundHalfEven(c * Math.sqrt((r * r - dy * dy) * invR2));
        a = Math.max(c - dx, 0);
        b = Math.min(c + dx + 1, size);
      } else { a = 0; b = 0; }
    }
    from.push(a); to.push(b);
  }
  return { size: size, anchor: r, from: from, to: to };
};
function roundHalfEven(x) {
  var f = Math.floor(x), d = x - f;
  return d < 0.5 ? f : d > 0.5 ? f + 1 : (f % 2 === 0 ? f : f + 1);
}

// Shared engine. wantAll = true: erosion (every kernel pixel must be white); false: dilation (any one).
function slide(img, kernel, wantAll) {
  var w = img.width, h = img.height, src = img.data, out = new Uint8Array(w * h);
  var size = kernel.size, anchor = kernel.anchor;
  // prefix sums of white pixels along each row: sum[y][x] = white pixels in columns 0..x-1
  var sums = new Int32Array((w + 1) * h);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) sums[y * (w + 1) + x + 1] = sums[y * (w + 1) + x] + (src[y * w + x] ? 1 : 0);
  }
  // result[y][x] starts as "yes" for erosion (all) and "no" for dilation (any)
  if (wantAll) out.fill(255);
  for (var i = 0; i < size; i++) {
    if (kernel.to[i] <= kernel.from[i]) continue;
    var dy = i - anchor, left = kernel.from[i] - anchor, right = kernel.to[i] - 1 - anchor;
    for (y = 0; y < h; y++) {
      var yy = y + dy;
      if (yy < 0 || yy >= h) continue;               // outside: no effect
      var base = yy * (w + 1);
      for (x = 0; x < w; x++) {
        var a = x + left < 0 ? 0 : x + left, b = x + right >= w ? w - 1 : x + right;
        var count = b >= a ? sums[base + b + 1] - sums[base + a] : 0;
        var full = b < a || count === b - a + 1;       // all white (an empty part of the window does not count)
        if (wantAll) { if (!full) out[y * w + x] = 0; }
        else if (count > 0) out[y * w + x] = 255;
      }
    }
  }
  return { width: w, height: h, data: out };
}

// cv2.erode(mask, kernel): white shapes shrink
Morph.erode = function (img, kernel) { return slide(img, kernel, true); };
// cv2.dilate(mask, kernel): white shapes grow
Morph.dilate = function (img, kernel) { return slide(img, kernel, false); };
// cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel): erode, then dilate
Morph.open = function (img, kernel) { return Morph.dilate(Morph.erode(img, kernel), kernel); };
// cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel): dilate, then erode
Morph.close = function (img, kernel) { return Morph.erode(Morph.dilate(img, kernel), kernel); };

// cv2.countNonZero(mask)
Morph.area = function (img) {
  var n = 0;
  for (var i = 0; i < img.data.length; i++) if (img.data[i]) n++;
  return n;
};

// cv2.connectedComponents(mask)[0] - 1: how many separate white objects (touching corners count as touching)
Morph.countObjects = function (img) {
  var w = img.width, h = img.height, seen = new Uint8Array(w * h), stack = [], count = 0;
  for (var start = 0; start < w * h; start++) {
    if (!img.data[start] || seen[start]) continue;
    count++;
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      var p = stack.pop(), x = p % w, y = (p - x) / w;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var q = ny * w + nx;
        if (img.data[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
  }
  return count;
};

// The black pixels you can reach from the corner (0, 0) without crossing white (4 neighbours),
// like cv2.floodFill(inverted, flood_mask, (0, 0), 0). Returns a Uint8Array: 1 = reached.
Morph.outside = function (img) {
  var w = img.width, h = img.height, reached = new Uint8Array(w * h), stack = [];
  if (!img.data[0]) { reached[0] = 1; stack.push(0); }
  while (stack.length) {
    var p = stack.pop(), x = p % w, y = (p - x) / w;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var nx = x + d[0], ny = y + d[1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
      var q = ny * w + nx;
      if (!img.data[q] && !reached[q]) { reached[q] = 1; stack.push(q); }
    });
  }
  return reached;
};

// Fill the holes: everything that is not outside becomes white
Morph.fillHoles = function (img) {
  var reached = Morph.outside(img), out = new Uint8Array(img.data.length);
  for (var i = 0; i < out.length; i++) out[i] = reached[i] ? 0 : 255;
  return { width: img.width, height: img.height, data: out };
};

// cv2.subtract(a, b): white where a is white and b is not
Morph.subtract = function (a, b) {
  var out = new Uint8Array(a.data.length);
  for (var i = 0; i < out.length; i++) out[i] = a.data[i] && !b.data[i] ? 255 : 0;
  return { width: a.width, height: a.height, data: out };
};

// cv2.morphologyEx(mask, cv2.MORPH_GRADIENT, kernel): dilated minus eroded, a thick outline
Morph.gradient = function (img, kernel) { return Morph.subtract(Morph.dilate(img, kernel), Morph.erode(img, kernel)); };

// How many holes: black pieces that are not outside (see Morph.outside)
Morph.countHoles = function (img) {
  var reached = Morph.outside(img), holes = new Uint8Array(img.data.length);
  for (var i = 0; i < holes.length; i++) holes[i] = !img.data[i] && !reached[i] ? 255 : 0;
  return Morph.countObjects({ width: img.width, height: img.height, data: holes });
};
