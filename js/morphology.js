// morphology.js - morphological operations on black-and-white masks (section 9).
//
// A mask is a gray image { width, height, data } whose pixels are 0 (black) or 255 (white).
// Every function copies what OpenCV does:
//   cv2.erode, cv2.dilate, cv2.morphologyEx (open, close), cv2.getStructuringElement,
//   cv2.connectedComponents (8 neighbours), cv2.floodFill from the corner (4 neighbours).
// Borders follow OpenCV too: for erosion, pixels outside the image do not count (they cannot
// remove a white pixel); for dilation, pixels outside count as black.

var Morph = {};

// cv2.getStructuringElement(cv2.MORPH_RECT, MORPH_ELLIPSE or MORPH_CROSS, (width, height)); height defaults to width.
// Returns { width, height, ax, ay, from: [...], to: [...] }: in kernel row i, columns from[i] .. to[i]-1 are 1.
// (ax, ay) is the middle of the kernel.
Morph.kernel = function (shape, width, height) {
  height = height || width;
  var r = Math.floor(height / 2), c = Math.floor(width / 2), from = [], to = [];
  var invR2 = r ? 1 / (r * r) : 0;
  for (var i = 0; i < height; i++) {
    var dy = i - r, a = 0, b = width;
    if (shape === 'ellipse') {
      if (Math.abs(dy) <= r) {
        var dx = roundHalfEven(c * Math.sqrt((r * r - dy * dy) * invR2));
        a = Math.max(c - dx, 0);
        b = Math.min(c + dx + 1, width);
      } else { a = 0; b = 0; }
    } else if (shape === 'cross') {
      if (i === r) { a = 0; b = width; } else { a = c; b = c + 1; }
    }
    from.push(a); to.push(b);
  }
  return { width: width, height: height, ax: c, ay: r, from: from, to: to };
};
function roundHalfEven(x) {
  var f = Math.floor(x), d = x - f;
  return d < 0.5 ? f : d > 0.5 ? f + 1 : (f % 2 === 0 ? f : f + 1);
}
Morph.roundHalfEven = roundHalfEven;

// Shared engine. wantAll = true: erosion (every kernel pixel must be white); false: dilation (any one).
function slide(img, kernel, wantAll) {
  var w = img.width, h = img.height, src = img.data, out = new Uint8Array(w * h);
  var size = kernel.height, ax = kernel.ax, ay = kernel.ay;
  // prefix sums of white pixels along each row: sum[y][x] = white pixels in columns 0..x-1
  var sums = new Int32Array((w + 1) * h);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) sums[y * (w + 1) + x + 1] = sums[y * (w + 1) + x] + (src[y * w + x] ? 1 : 0);
  }
  // result[y][x] starts as "yes" for erosion (all) and "no" for dilation (any)
  if (wantAll) out.fill(255);
  for (var i = 0; i < size; i++) {
    if (kernel.to[i] <= kernel.from[i]) continue;
    var dy = i - ay, left = kernel.from[i] - ax, right = kernel.to[i] - 1 - ax;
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

/* =====================================================================
   Gray images: erosion = smallest value under the kernel, dilation = largest.
   ===================================================================== */

// The smallest (or largest) value in the window [x + left, x + right] of every row, outside pixels ignored
function rowExtreme(src, w, h, left, right, wantMin) {
  var out = new Uint8Array(w * h), queue = new Int32Array(w);
  for (var y = 0; y < h; y++) {
    var base = y * w, head = 0, tail = 0, next = 0;
    for (var x = 0; x < w; x++) {
      var hi = Math.min(x + right, w - 1), lo = Math.max(x + left, 0);
      while (next <= hi) {
        var v = src[base + next];
        while (tail > head && (wantMin ? src[base + queue[tail - 1]] >= v : src[base + queue[tail - 1]] <= v)) tail--;
        queue[tail++] = next++;
      }
      while (head < tail && queue[head] < lo) head++;
      out[base + x] = head < tail ? src[base + queue[head]] : (wantMin ? 255 : 0);
    }
  }
  return out;
}

function slideGray(img, kernel, wantMin) {
  var w = img.width, h = img.height, out = new Uint8Array(w * h), cache = {};
  out.fill(wantMin ? 255 : 0);
  for (var i = 0; i < kernel.height; i++) {
    if (kernel.to[i] <= kernel.from[i]) continue;
    var left = kernel.from[i] - kernel.ax, right = kernel.to[i] - 1 - kernel.ax, key = left + ',' + right;
    var rows = cache[key] || (cache[key] = rowExtreme(img.data, w, h, left, right, wantMin));
    var dy = i - kernel.ay;
    for (var y = 0; y < h; y++) {
      var yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (var x = 0; x < w; x++) {
        var v = rows[yy * w + x], p = y * w + x;
        if (wantMin ? v < out[p] : v > out[p]) out[p] = v;
      }
    }
  }
  return { width: w, height: h, data: out };
}

// cv2.erode / cv2.dilate on a gray image
Morph.grayErode = function (img, kernel) { return slideGray(img, kernel, true); };
Morph.grayDilate = function (img, kernel) { return slideGray(img, kernel, false); };
Morph.grayOpen = function (img, kernel) { return Morph.grayDilate(Morph.grayErode(img, kernel), kernel); };
Morph.grayClose = function (img, kernel) { return Morph.grayErode(Morph.grayDilate(img, kernel), kernel); };

function difference(a, b) {   // a - b, never below 0 (cv2.subtract)
  var out = new Uint8Array(a.data.length);
  for (var i = 0; i < out.length; i++) out[i] = Math.max(0, a.data[i] - b.data[i]);
  return { width: a.width, height: a.height, data: out };
}
// cv2.morphologyEx(img, cv2.MORPH_TOPHAT, kernel): image - opening (small bright details)
Morph.topHat = function (img, kernel) { return difference(img, Morph.grayOpen(img, kernel)); };
// cv2.morphologyEx(img, cv2.MORPH_BLACKHAT, kernel): closing - image (small dark details)
Morph.blackHat = function (img, kernel) { return difference(Morph.grayClose(img, kernel), img); };
// cv2.morphologyEx(img, cv2.MORPH_GRADIENT, kernel) on a gray image
Morph.grayGradient = function (img, kernel) { return difference(Morph.grayDilate(img, kernel), Morph.grayErode(img, kernel)); };

// The threshold cv2.threshold(img, 0, 255, cv2.THRESH_OTSU) picks
Morph.otsu = function (img) {
  var hist = new Array(256).fill(0), n = img.data.length, i;
  for (i = 0; i < n; i++) hist[img.data[i]]++;
  var mu = 0;
  for (i = 0; i < 256; i++) mu += i * hist[i] / n;
  var q1 = 0, mu1 = 0, best = 0, bestT = 0, eps = 1.1920929e-7;
  for (i = 0; i < 256; i++) {
    var p = hist[i] / n;
    mu1 *= q1; q1 += p;
    var q2 = 1 - q1;
    if (Math.min(q1, q2) < eps || Math.max(q1, q2) > 1 - eps) continue;
    mu1 = (mu1 + i * p) / q1;
    var mu2 = (mu - q1 * mu1) / q2, sigma = q1 * q2 * (mu1 - mu2) * (mu1 - mu2);
    if (sigma > best) { best = sigma; bestT = i; }
  }
  return bestT;
};
// cv2.threshold(img, t, 255, THRESH_BINARY or THRESH_BINARY_INV)
Morph.threshold = function (img, t, inverse) {
  var out = new Uint8Array(img.data.length);
  for (var i = 0; i < out.length; i++) out[i] = (img.data[i] > t) !== !!inverse ? 255 : 0;
  return { width: img.width, height: img.height, data: out };
};
// Otsu, then threshold
Morph.otsuMask = function (img, inverse) { return Morph.threshold(img, Morph.otsu(img), inverse); };

// The area of every white object (8 neighbours): areas = stats[1:, cv2.CC_STAT_AREA]
Morph.objectAreas = function (img) {
  var w = img.width, h = img.height, seen = new Uint8Array(w * h), stack = [], areas = [];
  for (var start = 0; start < w * h; start++) {
    if (!img.data[start] || seen[start]) continue;
    var area = 0;
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      var p = stack.pop(), x = p % w, y = (p - x) / w;
      area++;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var q = ny * w + nx;
        if (img.data[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    areas.push(area);
  }
  return areas;
};
Morph.median = function (list) {
  var s = list.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
// The real count from the areas: an object of about 2 x the median area is 2 grains
Morph.estimate = function (areas) {
  var med = Morph.median(areas), total = 0;
  areas.forEach(function (a) { total += Math.max(1, roundHalfEven(a / med)); });
  return total;
};

// Mean absolute difference of two gray images: np.abs(a - b).mean()
Morph.mae = function (a, b) {
  var sum = 0;
  for (var i = 0; i < a.data.length; i++) sum += Math.abs(a.data[i] - b.data[i]);
  return sum / a.data.length;
};

// pixel at (x, y) with the border mirrored without repeating the edge (OpenCV's default for blur)
function reflect(i, n) { return i < 0 ? -i : i >= n ? 2 * n - 2 - i : i; }
// cv2.medianBlur(img, 3)
Morph.median3 = function (img) {
  var w = img.width, h = img.height, out = new Uint8Array(w * h), win = new Array(9);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var k = 0;
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) win[k++] = img.data[Math.min(Math.max(y + dy, 0), h - 1) * w + Math.min(Math.max(x + dx, 0), w - 1)];   // median: edge pixels repeated
    win.sort(function (a, b) { return a - b; });
    out[y * w + x] = win[4];
  }
  return { width: w, height: h, data: out };
};
// cv2.GaussianBlur(img, (5, 5), 0): weights 1 4 6 4 1 in both directions
Morph.gauss5 = function (img) {
  var w = img.width, h = img.height, tmp = new Float64Array(w * h), out = new Uint8Array(w * h), wt = [1, 4, 6, 4, 1], x, y, k;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    var s = 0;
    for (k = -2; k <= 2; k++) s += wt[k + 2] * img.data[y * w + reflect(x + k, w)];
    tmp[y * w + x] = s;
  }
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    var t = 0;
    for (k = -2; k <= 2; k++) t += wt[k + 2] * tmp[reflect(y + k, h) * w + x];
    out[y * w + x] = Math.floor((t + 128) / 256);
  }
  return { width: w, height: h, data: out };
};

// Every white object with its area and box: [{ area, x0, y0, x1, y1 }], like cv2.connectedComponentsWithStats
Morph.objectsInfo = function (img) {
  var w = img.width, h = img.height, seen = new Uint8Array(w * h), stack = [], list = [];
  for (var start = 0; start < w * h; start++) {
    if (!img.data[start] || seen[start]) continue;
    var info = { area: 0, x0: w, y0: h, x1: 0, y1: 0 };
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      var p = stack.pop(), x = p % w, y = (p - x) / w;
      info.area++;
      if (x < info.x0) info.x0 = x; if (x > info.x1) info.x1 = x;
      if (y < info.y0) info.y0 = y; if (y > info.y1) info.y1 = y;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var q = ny * w + nx;
        if (img.data[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    list.push(info);
  }
  return list;
};
