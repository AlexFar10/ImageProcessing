// noise.js - noise and noise removal for section 8.
//
// Images are gray { width, height, data }. Results are decimals { width, height, data: Float32Array },
// drawn with Filter.toGray. Each filter copies the Python line of the lab (in the comment above it).

var Noise = {};

// Average difference to the clean image (our score, lower is better)
Noise.score = function (img, clean) {
  var s = 0;
  for (var i = 0; i < img.data.length; i++) s += Math.abs(Math.min(255, Math.max(0, img.data[i])) - clean.data[i]);
  return s / img.data.length;
};
// MSE = mean of the squared errors; SNR = 10 log10(mean(clean²) / MSE)
Noise.mse = function (img, clean) {
  var s = 0;
  for (var i = 0; i < img.data.length; i++) { var e = img.data[i] - clean.data[i]; s += e * e; }
  return s / img.data.length;
};
Noise.snr = function (img, clean) {
  var p = 0;
  for (var i = 0; i < clean.data.length; i++) p += clean.data[i] * clean.data[i];
  return 10 * Math.log10(p / clean.data.length / Noise.mse(img, clean));
};
// Mean and spread (std) of a rectangle, like patch = g[r0:r1, c0:c1]; patch.mean(), patch.std()
Noise.patch = function (g, r0, r1, c0, c1) {
  var s = 0, s2 = 0, n = 0;
  for (var r = r0; r < r1; r++) for (var c = c0; c < c1; c++) { var v = g.data[r * g.width + c]; s += v; s2 += v * v; n++; }
  var mean = s / n;
  return { mean: mean, std: Math.sqrt(s2 / n - mean * mean) };
};

/* ---------- adding noise (for the demo; the lab images come from tools/make_noise_images.py) ---------- */

// A random number generator that gives the same numbers every time (seeded)
function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// kind: 'gaussian', 'uniform', 'rayleigh', 'exponential' (strength = std), 'saltpepper' (strength = % of dots)
Noise.add = function (clean, kind, strength) {
  var rand = rng(7), out = IP.makeGray(clean.width, clean.height), s = strength;
  for (var i = 0; i < clean.data.length; i++) {
    var v = clean.data[i], u = rand();
    if (kind === 'gaussian') v += s * Math.sqrt(-2 * Math.log(1 - u)) * Math.cos(2 * Math.PI * rand());
    else if (kind === 'uniform') v += s * Math.sqrt(3) * (2 * u - 1);                     // between -a and a, std s
    else if (kind === 'rayleigh') v += Math.sqrt(-4 * s * s / (4 - Math.PI) * Math.log(1 - u));   // a = 0, b = 4 s² / (4 - π)
    else if (kind === 'exponential') v += -s * Math.log(1 - u);                             // a = 1 / s
    else if (kind === 'saltpepper') { if (u < s / 200) v = 255; else if (u < s / 100) v = 0; }
    out.data[i] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return out;
};

/* ---------- mean filters: cv2.blur does the averaging (reflect-101 borders, like OpenCV) ---------- */

// x = g + 1, so there is never a 0 (for the logs and the divisions)
function plus1(g, fn) {
  var f = Filter.make(g.width, g.height);
  for (var i = 0; i < g.data.length; i++) f.data[i] = fn(g.data[i] + 1);
  return f;
}
function boxOf(f, k) { return Filter.box(f, k, 'reflect'); }

// cv2.blur(g, (k, k))
Noise.arithmetic = function (g, k) { return boxOf(Filter.fromGray(g), k); };
// np.exp(cv2.blur(np.log(g + 1.0), (k, k))) - 1
Noise.geometric = function (g, k) {
  var b = boxOf(plus1(g, Math.log), k);
  for (var i = 0; i < b.data.length; i++) b.data[i] = Math.exp(b.data[i]) - 1;
  return b;
};
// 1 / cv2.blur(1 / (g + 1), (k, k)) - 1
Noise.harmonic = function (g, k) {
  var b = boxOf(plus1(g, function (x) { return 1 / x; }), k);
  for (var i = 0; i < b.data.length; i++) b.data[i] = 1 / b.data[i] - 1;
  return b;
};
// cv2.blur(x ** (Q + 1), (k, k)) / cv2.blur(x ** Q, (k, k)) - 1
Noise.contraharmonic = function (g, k, Q) {
  var top = boxOf(plus1(g, function (x) { return Math.pow(x, Q + 1); }), k), bottom = boxOf(plus1(g, function (x) { return Math.pow(x, Q); }), k);
  for (var i = 0; i < top.data.length; i++) top.data[i] = top.data[i] / bottom.data[i] - 1;
  return top;
};

/* ---------- order-statistic filters: sort the k x k neighbours, pick one ---------- */

// pick(sorted list) -> value. edge: 'replicate' (cv2.medianBlur) or 'skip' (cv2.erode / dilate leave the outside out)
function ranked(g, k, pick, edge) {
  var w = g.width, h = g.height, r = (k - 1) / 2, out = Filter.make(w, h), win = [];
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      win.length = 0;
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          var yy = y + dy, xx = x + dx;
          if (yy < 0 || yy >= h || xx < 0 || xx >= w) {
            if (edge === 'skip') continue;
            yy = Math.max(0, Math.min(h - 1, yy)); xx = Math.max(0, Math.min(w - 1, xx));
          }
          win.push(g.data[yy * w + xx]);
        }
      }
      win.sort(function (a, b) { return a - b; });
      out.data[y * w + x] = pick(win);
    }
  }
  return out;
}
Noise.median = function (g, k) { return ranked(g, k, function (s) { return s[(s.length - 1) / 2]; }, 'replicate'); };   // cv2.medianBlur(g, k)
Noise.min = function (g, k) { return ranked(g, k, function (s) { return s[0]; }, 'skip'); };                        // cv2.erode
Noise.max = function (g, k) { return ranked(g, k, function (s) { return s[s.length - 1]; }, 'skip'); };             // cv2.dilate
Noise.midpoint = function (g, k) { return ranked(g, k, function (s) { return (s[0] + s[s.length - 1]) / 2; }, 'replicate'); };
// alpha-trimmed: drop the d/2 darkest and d/2 brightest, average the rest
Noise.alphaTrimmed = function (g, k, d) {
  return ranked(g, k, function (s) {
    var sum = 0;
    for (var i = d / 2; i < s.length - d / 2; i++) sum += s[i];
    return sum / (s.length - d);
  }, 'replicate');
};

/* ---------- adaptive filters ---------- */

// out = x - min(noise_var / local_var, 1) * (x - local_mean), on a k x k window
Noise.adaptiveLocal = function (g, k, noiseVar) {
  var x = Filter.fromGray(g), sq = Filter.make(g.width, g.height);
  for (var i = 0; i < x.data.length; i++) sq.data[i] = x.data[i] * x.data[i];
  var mu = boxOf(x, k), m2 = boxOf(sq, k), out = Filter.make(g.width, g.height);
  for (i = 0; i < x.data.length; i++) {
    var v = m2.data[i] - mu.data[i] * mu.data[i];
    out.data[i] = x.data[i] - Math.min(v > 0 ? noiseVar / v : 1, 1) * (x.data[i] - mu.data[i]);
  }
  return out;
};
// Adaptive median: grow the window (3, 5, ... up to kmax) while the median is itself a min or max;
// then keep the pixel if it is not a min or max, otherwise use the median. Borders: replicate.
Noise.adaptiveMedian = function (g, kmax) {
  var w = g.width, h = g.height, out = Filter.make(w, h), win = [];
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var v = g.data[y * w + x], res = v;
      for (var k = 3; ; k += 2) {
        var r = (k - 1) / 2;
        win.length = 0;
        for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
          win.push(g.data[Math.max(0, Math.min(h - 1, y + dy)) * w + Math.max(0, Math.min(w - 1, x + dx))]);
        }
        win.sort(function (a, b) { return a - b; });
        var lo = win[0], med = win[(win.length - 1) / 2], hi = win[win.length - 1];
        if (lo < med && med < hi) { res = lo < v && v < hi ? v : med; break; }
        if (k + 2 > kmax) { res = med; break; }
      }
      out.data[y * w + x] = res;
    }
  }
  return out;
};

/* ---------- the images of this page: offered in the image bar ---------- */
Noise.images = {};
var noiseWaiting = [];
(function () {
  var names = Object.keys(NOISE_IMAGES), colors = {};
  Promise.all(names.map(function (name) {
    return IP.decode(NOISE_IMAGES[name]).then(function (bmp) {
      colors[name] = IP.readPixels(bmp, bmp.width, bmp.height);
      Noise.images[name] = IP.toGray(colors[name]);
    });
  })).then(function () {
    names.forEach(function (name) { if (name !== 'sign_stripes') IP.addSource(name, name + '.png', colors[name]); });
    var waiting = noiseWaiting; noiseWaiting = null; waiting.forEach(function (fn) { fn(); });
  });
})();
Noise.ready = function (fn) { IP.ready(function () { if (noiseWaiting) noiseWaiting.push(fn); else fn(); }); };
