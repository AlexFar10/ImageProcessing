// Section 8: noise and noise removal. On top: what noise is, MSE / SNR, a demo that adds noise and shows
// its histogram, the "which filter for which noise" map. Then four tabs: mean, order-statistic, adaptive, periodic.
// The filters are in noise.js, the Fourier transform in fft.js.

var D = Diagram;
function blue(v) { return { fill: D.pixel(v), text: String(v) }; }
function green(v) { return D.green(String(v)); }
function strip(x, y, s, values, style) {
  return values.map(function (v, i) { return D.cell(x + i * s, y, s, style(v, i)); }).join('');
}
function put(id, svg) { document.getElementById(id).innerHTML = svg; }
var PATCH = [20, 48, 25, 120];   // a flat part of the sign: rows 20..47, columns 25..119

// Score text when the image is one of the noisy signs (we know the clean one)
function scoreLine(gray, out) {
  if (!Noise.images[IP.source] || IP.source === 'sign') return '';
  var clean = Noise.images.sign;
  return ' Score against the clean sign (lower is better): ' + Noise.score(gray, clean).toFixed(1) + ' → ' + Noise.score(out, clean).toFixed(1) + '.';
}
// Draw the flat patch as a red box on a canvas
function markPatch(canvas) {
  var ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#d64545'; ctx.lineWidth = 2;
  ctx.strokeRect(PATCH[2] + 0.5, PATCH[0] + 0.5, PATCH[3] - PATCH[2] - 1, PATCH[1] - PATCH[0] - 1);
}

/* =====================================================================
   On top: noise, MSE / SNR, the noise demo
   ===================================================================== */

// MSE and SNR on four pixels
(function () {
  var s = 46, x0 = 170, out = '';
  var rows = [['clean', [100, 100, 100, 100], blue], ['noisy', [107, 93, 100, 104], blue],
    ['error', ['+7', '−7', '0', '+4'], green], ['error squared', [49, 49, 0, 16], green]];
  rows.forEach(function (r, i) {
    var y = 10 + i * 52;
    out += D.text(x0 - 14, y + 28, r[0], { anchor: 'end' }) + strip(x0, y, s, r[1], r[2]);
  });
  out += D.text(20, 236, 'MSE = (49 + 49 + 0 + 16) / 4 = 28.5', { anchor: 'start', bold: true });
  out += D.text(20, 258, 'SNR = 100² / 28.5 = 350, that is 10 · log10(350) ≈ 25 dB', { anchor: 'start' });
  put('d-mse', D.svg(420, 270, out, 'Four pixels: errors 7, -7, 0, 4; MSE 28.5; SNR about 25 dB'));
})();

// Demo: add noise to the clean sign, show the histogram of the noise
(function () {
  var strengthEl = document.getElementById('nz-strength'), canvas = document.getElementById('nz-hist');
  var SAY = {
    gaussian: 'Gaussian: a bell around 0. Typical of low light and hot sensors.',
    uniform: 'Uniform: a flat block, every value between −a and +a equally likely.',
    saltpepper: 'Salt and pepper: most pixels untouched (the spike at 0), a few pushed to black or white. Dead pixels, bad transmission.',
    rayleigh: 'Rayleigh: only positive, a skewed hump. Range imaging.',
    exponential: 'Exponential: only positive, highest at 0 and falling. Laser imaging.'
  };
  function kind() { return document.querySelector('input[name=nz-kind]:checked').value; }
  function drawHist(noisy, clean) {
    var bins = new Array(66).fill(0);   // noise values -130 .. 130, 4 per bin
    for (var i = 0; i < noisy.data.length; i++) {
      var b = Math.floor((noisy.data[i] - clean.data[i] + 132) / 4);
      if (b >= 0 && b < bins.length) bins[b]++;
    }
    var W = 520, H = 220, x0 = 20, base = H - 30, max = Math.max.apply(null, bins), bw = (W - 2 * x0) / bins.length;
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = D.C.dark;
    // the spike at 0 can dwarf everything else: cut it at the second highest bar x 1.3
    var sorted = bins.slice().sort(function (a, b) { return b - a; }), top = Math.min(max, sorted[1] * 1.3 || max);
    bins.forEach(function (c, i) { var h = Math.min(c, top) / top * (base - 10); ctx.fillRect(x0 + i * bw, base - h, bw - 1, h); });
    ctx.fillStyle = '#000'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillRect(x0, base, W - 2 * x0, 1);
    [-100, -50, 0, 50, 100].forEach(function (v) { var x = x0 + (v + 132) / 4 * bw; ctx.fillRect(x, base, 1, 5); ctx.fillText(String(v), x, base + 18); });
  }
  function draw() {
    var clean = Noise.images.sign, k = kind(), s = Number(strengthEl.value), noisy = Noise.add(clean, k, s);
    document.getElementById('nz-strength-val').textContent = k === 'saltpepper' ? s + '% dots' : 'std ' + s;
    var c = document.getElementById('nz-img');
    IP.draw(c, noisy); markPatch(c);
    drawHist(noisy, clean);
    var mse = Noise.mse(noisy, clean), p = Noise.patch(noisy, PATCH[0], PATCH[1], PATCH[2], PATCH[3]);
    document.getElementById('nz-live').textContent = SAY[k] + (mse === 0 ? ' No noise at strength 0.' :
      ' MSE ' + mse.toFixed(1) + ' · SNR ' + Noise.snr(noisy, clean).toFixed(1) + ' dB · score ' + Noise.score(noisy, clean).toFixed(1) +
      ' · red box: mean ' + p.mean.toFixed(1) + ', spread ' + p.std.toFixed(1) + ' (the clean box is 70 everywhere).');
  }
  var redraw = Filter.onFrame(draw);
  strengthEl.addEventListener('input', redraw);
  document.querySelectorAll('input[name=nz-kind]').forEach(function (r) { r.addEventListener('input', redraw); });
  Noise.ready(draw);
})();

/* =====================================================================
   1. Mean filters
   ===================================================================== */

// One window with a white dot, five ways to average it
(function () {
  var win = [[100, 100, 255], [100, 100, 100], [100, 100, 100]], out = '';
  out += D.text(20, 18, 'a window with one white dot', { anchor: 'start', bold: true, size: 12 });
  out += D.grid(20, 28, 38, win) + D.window(20, 28, 38, 0, 0, 3);
  var res = [['arithmetic', '117.2', 'the dot pulls everything up'], ['geometric', '111.0', 'pulled up less'], ['harmonic', '107.3', 'leans dark'],
    ['contraharmonic, Q = −1.5', '104.7', 'leans dark: the salt almost gone'], ['contraharmonic, Q = +1.5', '152.0', 'wrong sign: the dot grows']];
  res.forEach(function (r, i) {
    var y = 26 + i * 40;
    out += D.text(350, y + 22, r[0], { anchor: 'end', size: 12 }) + D.cell(360, y, 34, green(r[1])) + D.text(404, y + 22, r[2], { anchor: 'start', size: 11 });
  });
  put('d-means', D.svg(600, 226, out, 'Five means of a window with eight 100s and one 255: 117.2, 111.0, 107.3, 104.7 and 152.0'));
})();

(function () {
  var qEl = document.getElementById('mf-q');
  function kind() { return document.querySelector('input[name=mf-kind]:checked').value; }
  function draw() {
    var g = IP.gray(), k = kind(), Q = Number(qEl.value), out;
    document.getElementById('mf-q-label').hidden = k !== 'contra';
    document.getElementById('mf-q-val').textContent = Q;
    out = k === 'arithmetic' ? Noise.arithmetic(g, 3) : k === 'geometric' ? Noise.geometric(g, 3) : k === 'harmonic' ? Noise.harmonic(g, 3) : Noise.contraharmonic(g, 3, Q);
    IP.draw(document.getElementById('mf-src'), g);
    IP.draw(document.getElementById('mf-dst'), Filter.toGray(out));
    document.getElementById('mf-cap').textContent = (k === 'contra' ? 'contraharmonic, Q = ' + Q : k) + ' mean, 3 × 3';
    var say = k === 'contra'
      ? (Q > 0 ? 'Q > 0 leans bright: black dots (pepper) vanish, white dots (salt) grow.' : Q < 0 ? 'Q < 0 leans dark: white dots (salt) vanish, black dots (pepper) grow.' : 'Q = 0 is the plain arithmetic mean.')
      : k === 'arithmetic' ? 'A plain blur: Gaussian noise gets calmer, edges and dots get smeared.'
      : k === 'geometric' ? 'Like the arithmetic mean, a little less blurry; black dots (0) pull it down hard.'
      : 'The harmonic mean leans dark: good on salt, bad on pepper.';
    document.getElementById('mf-live').textContent = say + scoreLine(g, out);
  }
  var redraw = Filter.onFrame(draw);
  qEl.addEventListener('input', redraw);
  document.querySelectorAll('input[name=mf-kind]').forEach(function (r) { r.addEventListener('input', redraw); });
  Noise.ready(draw);
  IP.onChange(draw);
})();

/* =====================================================================
   2. Order-statistic
   ===================================================================== */

(function () {
  var win = [[100, 100, 255], [100, 100, 100], [100, 100, 100]], sorted = [100, 100, 100, 100, 100, 100, 100, 100, 255], out = '';
  out += D.text(20, 18, 'the 9 neighbours', { anchor: 'start', bold: true, size: 12 });
  out += D.grid(20, 28, 36, win) + D.window(20, 28, 36, 0, 0, 3);
  out += D.arrow(140, 82, 190, 82, 'sort');
  out += D.text(200, 18, 'sorted', { anchor: 'start', bold: true, size: 12 });
  out += strip(200, 64, 36, sorted, function (v, i) { return i === 0 || i === 4 || i === 8 ? green(v) : blue(v); });
  [['min', 0], ['median', 4], ['max', 8]].forEach(function (m) { out += D.text(200 + m[1] * 36 + 18, 120, m[0], { size: 11, bold: true }); });
  out += D.text(200, 146, 'min = 100, median = 100: the dot is gone. max = 255 keeps it.', { anchor: 'start', size: 12 });
  put('d-sorted', D.svg(540, 160, out, 'Nine neighbours with one 255, sorted: min 100, median 100, max 255'));
})();

(function () {
  function val(name) { return document.querySelector('input[name=' + name + ']:checked').value; }
  function draw() {
    var g = IP.gray(), k = val('of-kind'), n = Number(val('of-size')), out;
    out = k === 'median' ? Noise.median(g, n) : k === 'min' ? Noise.min(g, n) : k === 'max' ? Noise.max(g, n)
      : k === 'midpoint' ? Noise.midpoint(g, n) : Noise.alphaTrimmed(g, n, n === 3 ? 2 : 6);
    IP.draw(document.getElementById('of-src'), g);
    IP.draw(document.getElementById('of-dst'), Filter.toGray(out));
    document.getElementById('of-cap').textContent = (k === 'alpha' ? 'alpha-trimmed (d = ' + (n === 3 ? 2 : 6) + ')' : k) + ', ' + n + ' × ' + n;
    var say = k === 'median' ? 'The median: dots vanish, edges stay sharp; a big window can erase thin lines.'
      : k === 'min' ? 'Min: every white dot vanishes, but black dots grow into blobs. Only for salt.'
      : k === 'max' ? 'Max: every black dot vanishes, but white dots grow into blobs. Only for pepper.'
      : k === 'midpoint' ? 'Midpoint = (min + max) / 2: fine for uniform noise, hopeless with dots.'
      : 'Alpha-trimmed: drop the extremes, average the rest. Good on mixed noise.';
    document.getElementById('of-live').textContent = say + scoreLine(g, out);
  }
  ['of-kind', 'of-size'].forEach(function (n) { document.querySelectorAll('input[name=' + n + ']').forEach(function (r) { r.addEventListener('input', draw); }); });
  Noise.ready(draw);
  IP.onChange(draw);
})();

/* =====================================================================
   3. Adaptive
   ===================================================================== */

(function () {
  var flat = [[70, 95, 45], [70, 100, 40], [70, 60, 80]], edge = [[70, 70, 190], [70, 70, 190], [70, 70, 190]], out = '';
  out += D.text(20, 18, 'flat area (only noise)', { anchor: 'start', bold: true, size: 12 }) + D.grid(20, 28, 34, flat) + D.window(20, 28, 34, 1, 1, 1);
  out += D.text(140, 50, 'local spread² = 361 ≤ noise² = 625', { anchor: 'start', size: 12 });
  out += D.text(140, 70, 'weight = min(625 / 361, 1) = 1', { anchor: 'start', size: 12 });
  out += D.text(140, 90, 'out = local mean = 70 (the 100 is noise)', { anchor: 'start', size: 12, bold: true });
  var y = 150;
  out += D.text(20, y - 10, 'edge (real detail)', { anchor: 'start', bold: true, size: 12 }) + D.grid(20, y, 34, edge) + D.window(20, y, 34, 1, 1, 1);
  out += D.text(140, y + 22, 'local spread² = 3200, much more than 625', { anchor: 'start', size: 12 });
  out += D.text(140, y + 42, 'weight = 625 / 3200 = 0.2', { anchor: 'start', size: 12 });
  out += D.text(140, y + 62, 'out = 190 − 0.2 · (190 − 110) = 174: stays bright', { anchor: 'start', size: 12, bold: true });
  put('d-adaptive', D.svg(560, 260, out, 'A flat window gets its local mean; an edge window keeps most of its pixel'));
})();

(function () {
  function draw() {
    var g = IP.gray(), k = document.querySelector('input[name=af-kind]:checked').value, out, extra = '';
    if (k === 'local') {
      var p = Noise.patch(g, PATCH[0], PATCH[1], PATCH[2], PATCH[3]), nv = p.std * p.std;
      out = Noise.adaptiveLocal(g, 7, nv);
      extra = ' Noise strength from the red box: spread ' + p.std.toFixed(1) + ', noise_var = ' + nv.toFixed(0) + '.';
    } else out = k === 'mean7' ? Noise.arithmetic(g, 7) : k === 'median7' ? Noise.median(g, 7) : Noise.adaptiveMedian(g, 7);
    var c = document.getElementById('af-src');
    IP.draw(c, g); markPatch(c);
    IP.draw(document.getElementById('af-dst'), Filter.toGray(out));
    document.getElementById('af-cap').textContent = { mean7: 'mean 7 × 7', local: 'adaptive 7 × 7', median7: 'median 7 × 7', amedian: 'adaptive median' }[k];
    var say = k === 'mean7' ? 'A big mean: the noise is gone, but so is the sharpness of the letters.'
      : k === 'local' ? 'Adaptive: flat areas are smoothed like the mean, edges stay almost untouched.'
      : k === 'median7' ? 'A big median: dots are gone, but corners get rounded and thin parts thin out.'
      : 'Adaptive median: only the dots are replaced, every other pixel keeps its value.';
    document.getElementById('af-live').textContent = say + extra + scoreLine(g, out);
  }
  document.querySelectorAll('input[name=af-kind]').forEach(function (r) { r.addEventListener('input', draw); });
  Noise.ready(draw);
  IP.onChange(draw);
})();

/* =====================================================================
   4. Periodic
   ===================================================================== */

(function () {
  var out = '';
  function spectrum(x, keep) {
    var s = '<rect x="' + x + '" y="30" width="150" height="100" fill="#111"/>';
    [[-40, 1], [0, 0], [40, 1]].forEach(function (d) {
      var on = keep === 'all' || (keep === 'dots' ? d[1] : !d[1]);
      s += '<circle cx="' + (x + 75 + d[0] * 1.3) + '" cy="80" r="' + (d[1] ? 6 : 9) + '" fill="' + (on ? (d[1] ? D.C.green : '#fff') : '#111') + '" stroke="' + (d[1] ? D.C.greenLine : '#888') + '" stroke-dasharray="' + (on ? '0' : '3 2') + '"/>';
    });
    return s;
  }
  out += D.text(95, 20, 'the spectrum', { bold: true, size: 12 }) + spectrum(20, 'all');
  out += D.text(95, 150, 'stripes = the two green dots', { size: 11 });
  out += D.arrow(180, 80, 220, 55) + D.arrow(180, 80, 220, 130);
  out += spectrum(230, 'rest').replace('y="30"', 'y="0"').replace(/cy="80"/g, 'cy="50"');
  out += D.text(390, 54, 'notch reject: the sign, no stripes', { anchor: 'start', size: 12, bold: true });
  out += spectrum(230, 'dots').replace('y="30"', 'y="110"').replace(/cy="80"/g, 'cy="160"');
  out += D.text(390, 164, 'notch pass: only the stripes', { anchor: 'start', size: 12, bold: true });
  put('d-notch', D.svg(600, 214, out, 'Deleting the two dots removes the stripes; keeping only the dots gives the stripes alone'));
})();

(function () {
  // the two dots of the lab: F[118:123, 118:123] and F[118:123, 198:203] of the shifted spectrum
  function onDot(dx, dy) { return Math.abs(dy) <= 2 && (Math.abs(dx + 40) <= 2 || Math.abs(dx - 40) <= 2); }
  function draw() {
    var g = Noise.images.sign_stripes, k = document.querySelector('input[name=pf-kind]:checked').value, out, F = FFT.fft2(g), scale = FFT.logMax(F);
    IP.draw(document.getElementById('pf-src'), g);
    if (k === 'median') {
      out = Noise.median(g, 5);
      IP.draw(document.getElementById('pf-spec'), FFT.picture(F, scale));
      IP.draw(document.getElementById('pf-dst'), Filter.toGray(out));
    } else {
      var G = FFT.multiply(F, FFT.mask(g.width, g.height, function (dx, dy) { return onDot(dx, dy) === (k === 'pass') ? 1 : 0; }));
      out = FFT.ifft2(G);
      IP.draw(document.getElementById('pf-spec'), FFT.picture(G, scale));
      IP.draw(document.getElementById('pf-dst'), Filter.toGray(out, k === 'pass' ? 'offset' : 'clip'));
    }
    document.getElementById('pf-cap').textContent = k === 'reject' ? 'notch reject' : k === 'pass' ? 'notch pass (around gray 128)' : 'median 5 × 5';
    var clean = Noise.images.sign, before = Noise.score(g, clean).toFixed(1);
    document.getElementById('pf-live').textContent = k === 'reject'
      ? 'Only the two dots are deleted: the stripes are gone, the letters stay sharp. Score ' + before + ' → ' + Noise.score(out, clean).toFixed(1) + '.'
      : k === 'pass' ? 'Only the two dots are kept: what you see is the stripe pattern itself, the noise that was added.'
      : 'The median sees only pixels: the stripes are too wide to be "dots", so they stay. Score ' + before + ' → ' + Noise.score(out, clean).toFixed(1) + '.';
  }
  document.querySelectorAll('input[name=pf-kind]').forEach(function (r) { r.addEventListener('input', draw); });
  Noise.ready(draw);
})();

/* =====================================================================
   Exercises: code with dropdowns (one per tab)
   ===================================================================== */
var CLEAN = 'clean = cv2.imread("sign.png", cv2.IMREAD_GRAYSCALE).astype(np.float64)\n';
var SCORE = 'score = lambda a: round(float(np.abs(np.clip(a, 0, 255) - clean).mean()), 1)\n';
function pair(out, a, capA, b, capB) { out.append(IP.el('div', { class: 'grid-2' }, IP.figure(a, capA), IP.figure(b, capB))); }

Games.fillBlanks(document.getElementById('ex-mean'), {
  title: 'Exercise: the right side of Q',
  task: 'Remove the black dots of <code>noise_pepper.png</code> with a contraharmonic mean.',
  parts: [
    'g = cv2.imread("noise_pepper.png", cv2.IMREAD_GRAYSCALE)\n' + CLEAN + 'x = g.astype(np.float64) + 1          # + 1, so there is never a 0 to divide by\nQ = ',
    { answer: '1.5', options: ['-1.5', '0', '1.5'], hint: 'Pepper = black dots: lean bright, so Q > 0.' },
    '                               # pepper = black dots\nout = cv2.blur(x ** (Q ', { answer: '+', options: ['+', '-'], hint: 'The top uses Q + 1, the bottom Q.' },
    ' 1), (3, 3)) / cv2.blur(x ** Q, (3, 3)) - 1\nprint(round(float(np.abs(g - clean).mean()), 1), round(float(np.abs(np.clip(out, 0, 255) - clean).mean()), 1))   # prints ',
    { answer: '8.3 3.2', options: ['8.3 3.2', '8.3 55.0', '3.2 8.3'], hint: 'First the noisy image, then the filtered one. 55.0 is what the wrong sign of Q gives.' }
  ],
  explain: 'Q = 1.5 leans bright and removes the pepper: 8.3 → 3.2. With Q = −1.5 the black dots grow: 55.0.',
  onCorrect: function (out) { var g = Noise.images.noise_pepper; pair(out, g, 'noise_pepper.png', Filter.toGray(Noise.contraharmonic(g, 3, 1.5)), 'Q = 1.5'); }
});

Games.fillBlanks(document.getElementById('ex-order'), {
  title: 'Exercise: median and min',
  task: 'Clean <code>noise_saltpepper.png</code> with a median, and <code>noise_salt.png</code> (white dots only) with a min.',
  parts: [
    CLEAN + 'score = lambda a: round(float(np.abs(a - clean).mean()), 1)\ng = cv2.imread("noise_saltpepper.png", cv2.IMREAD_GRAYSCALE)\nmed = cv2.',
    { answer: 'medianBlur', options: ['blur', 'medianBlur', 'erode'], hint: 'Sort and take the middle: cv2.medianBlur.' },
    '(g, ', { answer: '3', options: ['3', '4', '9'], hint: 'The window must be odd (4 gives an error); 3 × 3 is enough for single dots.' },
    ')\nsalt = cv2.imread("noise_salt.png", cv2.IMREAD_GRAYSCALE)\nlow = cv2.', { answer: 'erode', options: ['erode', 'dilate'], hint: 'White dots: keep the darkest neighbour, the min, which is cv2.erode.' },
    '(salt, np.ones((3, 3), np.uint8))     # min: keeps the darkest neighbour\nprint(score(g), score(med), score(low))   # prints ',
    { answer: '12.5 0.5 4.8', options: ['12.5 0.5 4.8', '12.5 12.2 4.8', '12.5 0.5 82.9'], hint: '12.2 would be a mean; 82.9 is what dilate (max) does to white dots.' }
  ],
  explain: 'The median takes salt and pepper from 12.5 to 0.5; the min (erode) removes the white dots: 4.8.',
  onCorrect: function (out) { var g = Noise.images.noise_saltpepper; pair(out, g, 'noise_saltpepper.png', Filter.toGray(Noise.median(g, 3)), 'median 3 × 3'); }
});

Games.fillBlanks(document.getElementById('ex-adaptive'), {
  title: 'Exercise: the adaptive filter',
  task: 'Measure the noise on a flat patch of <code>noise_gauss.png</code>, then filter more where the image is flat.',
  parts: [
    CLEAN + SCORE + 'x = cv2.imread("noise_gauss.png", cv2.IMREAD_GRAYSCALE).astype(np.float64)\nnoise_var = x[20:48, 25:120].',
    { answer: 'var', options: ['mean', 'var', 'max'], hint: 'The strength of the noise is its spread squared: the variance.' },
    '()          # a flat patch: there is only noise\nmu = cv2.blur(x, (7, 7))                    # local mean\nvar = cv2.blur(x * x, (7, 7)) - mu ',
    { answer: '* mu', options: ['* mu', '+ mu', '/ mu'], hint: 'variance = mean of the squares − the square of the mean.' },
    '     # local variance\nout = x - np.minimum(noise_var / var, ', { answer: '1', options: ['0', '1', '7'], hint: 'The weight goes from 0 (keep the pixel) to 1 (use the mean); never more than 1.' },
    ') * (x - mu)\nprint(score(mu), score(out))   # prints ', { answer: '9.2 6.5', options: ['9.2 6.5', '6.5 9.2', '9.2 9.2'], hint: 'The plain 7 × 7 mean first, then the adaptive one, which keeps the edges.' }
  ],
  explain: 'noise_var from the flat patch (about 25²), the local variance from two blurs, the weight capped at 1: the mean scores 9.2, the adaptive filter 6.5.',
  onCorrect: function (out) {
    var g = Noise.images.noise_gauss, p = Noise.patch(g, PATCH[0], PATCH[1], PATCH[2], PATCH[3]);
    pair(out, Filter.toGray(Noise.arithmetic(g, 7)), 'mean 7 × 7', Filter.toGray(Noise.adaptiveLocal(g, 7, p.std * p.std)), 'adaptive 7 × 7');
  }
});

Games.fillBlanks(document.getElementById('ex-periodic'), {
  title: 'Exercise: delete the two dots',
  task: 'Remove the stripes of <code>sign_stripes.png</code> by zeroing the two dots of its spectrum.',
  parts: [
    CLEAN + SCORE + 'g = cv2.imread("sign_stripes.png", cv2.IMREAD_GRAYSCALE).astype(np.float64)\nF = np.fft.fftshift(np.fft.fft2(g))\nF[118:123, 118:123] = 0                     # the left dot (160 - 40)\nF[118:123, ',
    { answer: '198:203', options: ['118:123', '158:163', '198:203'], hint: 'The right dot is at column 160 + 40 = 200. 158:163 is the middle: the brightness of the whole image.' },
    '] = 0                     # the right dot (160 + 40)\nout = np.fft.ifft2(np.fft.', { answer: ['ifftshift', 'fftshift'], options: ['ifftshift', 'fft2', 'fftshift'], hint: 'Undo the shift before the inverse transform.' },
    '(F)).real\nprint(score(g), score(out))   # prints ', { answer: '24.0 1.9', options: ['24.0 1.9', '1.9 24.0', '24.0 21.4'], hint: '21.4 is what a median gets: it cannot see the stripes.' }
  ],
  explain: 'The dots are at columns 120 and 200 of row 120; deleting both takes the score from 24.0 to 1.9. (For even sizes fftshift and ifftshift do the same.)',
  onCorrect: function (out) {
    var g = Noise.images.sign_stripes, mask = FFT.mask(g.width, g.height, function (dx, dy) { return Math.abs(dy) <= 2 && (Math.abs(dx + 40) <= 2 || Math.abs(dx - 40) <= 2) ? 0 : 1; });
    pair(out, g, 'sign_stripes.png', Filter.toGray(FFT.ifft2(FFT.multiply(FFT.fft2(g), mask))), 'out');
  }
});
