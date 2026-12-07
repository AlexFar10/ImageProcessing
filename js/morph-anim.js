// morph-anim.js - step by step animations for section 9.
//
//   MorphAnim.passes(el, opts)   the kernel slides over a small image, pixel by pixel (erode, dilate, open, close, outline)
//   MorphAnim.fill(el, opts)     the flood fill grows from the corner, then the holes turn white
//
// A small image is a list of text rows: '#' white pixel, '.' black pixel (or a list of lists of numbers for gray).
// Every animation has Reset, Back, Play / Pause, Step and a speed choice.

var MorphAnim = {};

(function () {
  var D = Diagram;
  var OBJECT = { fill: D.C.dark }, BACK = { fill: '#EEEDE8' }, EMPTY = { fill: '#fff', stroke: '#A9A79B', dash: true };   // not computed yet: dashed, so it is not mistaken for a white pixel

  function parse(rows) {
    return rows.map(function (r) { return typeof r === 'string' ? r.split('').map(function (c) { return c === '#' ? 1 : 0; }) : r.slice(); });
  }

  // Controls shared by all animations. api: { reset(), frame(f), last }
  function player(el, api) {
    var f = -1, timer = null;
    var speed = IP.el('select', { 'aria-label': 'speed' });
    [['slow', 500], ['normal', 160], ['fast', 40]].forEach(function (s, i) { speed.appendChild(IP.el('option', { value: s[1], text: s[0], selected: i === 1 ? '' : null })); });
    speed.value = '160';
    var play = IP.el('button', { class: 'btn', type: 'button', text: '▶ Play' });
    var back = IP.el('button', { class: 'btn secondary', type: 'button', text: '◀ Back' });
    var step = IP.el('button', { class: 'btn secondary', type: 'button', text: 'Step ▶' });
    var reset = IP.el('button', { class: 'btn secondary', type: 'button', text: 'Reset' });
    var bar = IP.el('div', { class: 'controls' }, play, back, step, reset, IP.el('label', {}, 'speed ', speed));
    function show() { api.frame(f); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } play.textContent = f >= api.last ? '↺ Again' : '▶ Play'; }
    function tick() { if (f >= api.last) { stop(); return; } f++; show(); if (f >= api.last) stop(); }
    play.onclick = function () {
      if (timer) { stop(); return; }
      if (f >= api.last) { f = -1; show(); }
      play.textContent = '⏸ Pause';
      timer = setInterval(tick, Number(speed.value));
    };
    speed.onchange = function () { if (timer) { clearInterval(timer); timer = setInterval(tick, Number(speed.value)); } };
    step.onclick = function () { stop(); if (f < api.last) { f++; show(); } stop(); };
    back.onclick = function () { stop(); if (f > -1) { f--; show(); } stop(); };
    reset.onclick = function () { stop(); f = -1; show(); };
    show();
    return bar;
  }

  /* ---------------- the kernel slides ---------------- */
  // opts: { title, rows, passes: [{ op: 'erode' | 'dilate', kernel }], labels: [...], gray, after: { label, make(grids) } }
  MorphAnim.passes = function (el, opts) {
    var g = Games.shell(el, 'Animation', opts.title, opts.task || '');
    el.querySelector('.game-head').dataset.type = 'Animation';
    el.querySelector('.restart').remove();
    var first = parse(opts.rows), H = first.length, W = first[0].length, gray = !!opts.gray;
    var grids = [first];
    // the result of each pass (min for erode, max for dilate; outside pixels are ignored)
    function windowOf(grid, x, y, kernel) {
      var vals = [];
      for (var i = 0; i < kernel.height; i++) for (var j = kernel.from[i]; j < kernel.to[i]; j++) {
        var yy = y + i - kernel.ay, xx = x + j - kernel.ax;
        if (yy >= 0 && yy < H && xx >= 0 && xx < W) vals.push(grid[yy][xx]);
      }
      return vals;
    }
    opts.passes.forEach(function (p, k) {
      var out = [];
      for (var y = 0; y < H; y++) {
        out.push([]);
        for (var x = 0; x < W; x++) {
          var vals = windowOf(grids[k], x, y, p.kernel);
          out[y].push(p.op === 'erode' ? Math.min.apply(null, vals) : Math.max.apply(null, vals));
        }
      }
      grids.push(out);
    });
    var extra = opts.after ? opts.after.make(grids) : null;
    var count = opts.passes.length, per = W * H, last = count * per - 1;
    var shown = grids.length + (extra ? 1 : 0);
    var s = Math.max(12, Math.min(26, Math.floor((700 - (shown - 1) * 36) / (shown * W))));
    var svgBox = IP.el('div'), say = IP.el('p', { class: 'live' });

    function cell(v) {
      if (gray) return { fill: D.pixel(v), text: String(v), size: Math.max(8, s * 0.4) };
      return v ? OBJECT : BACK;
    }
    function drawGrid(x0, y0, grid, title, upTo, hot, windowAt, kernel) {
      var out = D.text(x0 + W * s / 2, y0 - 8, title, { bold: true, size: 12 });
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var idx = y * W + x, st = upTo === undefined || idx <= upTo ? cell(grid[y][x]) : EMPTY;
        if (hot === idx) st = { fill: st.fill, stroke: D.C.greenLine, text: st.text, size: st.size };
        out += D.cell(x0 + x * s, y0 + y * s, s, st);
      }
      if (hot !== undefined && hot >= 0) {   // the strong green frame on top
        var hx = hot % W, hy = (hot - hx) / W;
        out += '<rect x="' + (x0 + hx * s) + '" y="' + (y0 + hy * s) + '" width="' + s + '" height="' + s + '" fill="none" stroke="' + D.C.greenLine + '" stroke-width="3"/>';
      }
      if (windowAt) {   // the kernel: every kernel pixel inside the image gets a purple frame
        for (var i = 0; i < kernel.height; i++) for (var j = kernel.from[i]; j < kernel.to[i]; j++) {
          var yy = windowAt.y + i - kernel.ay, xx = windowAt.x + j - kernel.ax;
          if (yy >= 0 && yy < H && xx >= 0 && xx < W)
            out += '<rect x="' + (x0 + xx * s) + '" y="' + (y0 + yy * s) + '" width="' + s + '" height="' + s + '" fill="' + D.C.kernel + '" fill-opacity="0.35" stroke="' + D.C.kernelLine + '" stroke-width="2"/>';
        }
      }
      return out;
    }
    function frame(f) {
      var pass = f < 0 ? 0 : Math.floor(f / per), pos = f < 0 ? -1 : f % per, body = '', gap = 36;
      var xs = function (i) { return 10 + i * (W * s + gap); };
      for (var i = 0; i < grids.length; i++) {
        var label = (opts.labels && opts.labels[i]) || (i === 0 ? 'mask' : 'result ' + i);
        var title = label, upTo, hot, win, ker;
        upTo = hot = win = ker = undefined;
        if (i === 0) { upTo = undefined; }
        else if (i - 1 < pass) { upTo = undefined; }
        else if (i - 1 === pass) { upTo = pos; hot = pos >= 0 ? pos : undefined; }
        else { upTo = -1; }
        if (f >= 0 && i === pass && pos >= 0) { win = { x: pos % W, y: Math.floor(pos / W) }; ker = opts.passes[pass].kernel; }
        body += drawGrid(xs(i), 34, grids[i], title, upTo, hot, win, ker);
        if (i < grids.length - 1 || extra) body += D.arrow(xs(i) + W * s + 6, 34 + H * s / 2, xs(i + 1) - 6, 34 + H * s / 2);
      }
      if (extra) {
        var done = f >= last;
        body += drawGrid(xs(grids.length), 34, extra.grid, extra.label, done ? undefined : -1);
      }
      svgBox.innerHTML = D.svg(10 + shown * (W * s + gap), 34 + H * s + 12, body, opts.title);
      // the sentence under the picture
      if (f < 0) { say.textContent = 'Press Play, or Step to go one pixel at a time. The purple frame is the kernel.'; return; }
      var p = opts.passes[pass], x = pos % W, y = Math.floor(pos / W), vals = windowOf(grids[pass], x, y, p.kernel);
      var where = 'Pixel (row ' + y + ', column ' + x + '): ', result = grids[pass + 1][y][x], text;
      if (gray) {
        text = where + 'the kernel covers ' + vals.join(', ') + '. ' + (p.op === 'erode' ? 'Erosion takes the smallest: ' : 'Dilation takes the largest: ') + result + '.';
      } else {
        var white = vals.filter(function (v) { return v; }).length;
        if (p.op === 'erode') text = where + white + ' of ' + vals.length + ' kernel pixels are white → ' + (result ? 'all of them, so it stays white.' : 'not all of them, so it turns black.');
        else text = where + white + ' of ' + vals.length + ' kernel pixels are white → ' + (result ? 'at least one, so it turns white.' : 'none, so it stays black.');
      }
      if (opts.passes.length > 1) text = (pass === 0 ? 'Step 1 (' + p.op + '). ' : 'Step 2 (' + p.op + '). ') + text;
      if (f >= last) text += (extra ? ' Done. ' + extra.say : ' Done.');
      say.textContent = text;
    }
    g.body.append(svgBox, say, player(el, { frame: frame, last: last }));
  };

  /* ---------------- the flood fill grows ---------------- */
  // opts: { title, rows } - the corner (0, 0) must be black
  MorphAnim.fill = function (el, opts) {
    var g = Games.shell(el, 'Animation', opts.title, opts.task || '');
    el.querySelector('.restart').remove();
    var grid = parse(opts.rows), H = grid.length, W = grid[0].length;
    // layers of the flood fill: layer 0 is the corner, then its black neighbours (4 directions), and so on
    var layerOf = []; for (var y = 0; y < H; y++) layerOf.push(new Array(W).fill(-1));
    var frontier = [[0, 0]], layers = 0;
    layerOf[0][0] = 0;
    while (frontier.length) {
      var next = [];
      frontier.forEach(function (c) {
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nx = c[0] + d[0], ny = c[1] + d[1];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || grid[ny][nx] || layerOf[ny][nx] >= 0) return;
          layerOf[ny][nx] = layers + 1; next.push([nx, ny]);
        });
      });
      if (next.length) layers++;
      frontier = next;
    }
    var last = layers + 1;   // the last frame turns the holes white
    var s = Math.max(14, Math.min(28, Math.floor(320 / W))), svgBox = IP.el('div'), say = IP.el('p', { class: 'live' });
    function frame(f) {
      var body = '', gap = 60, holes = 0;
      var title = ['mask', f >= last ? 'holes filled' : 'paint from the corner'];
      for (var k = 0; k < 2; k++) {
        var x0 = 10 + k * (W * s + gap);
        body += D.text(x0 + W * s / 2, 26, title[k], { bold: true, size: 12 });
        for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
          var st = grid[y][x] ? OBJECT : BACK, reached = layerOf[y][x] >= 0 && layerOf[y][x] <= f;
          if (k === 1) {
            if (f >= last) st = grid[y][x] || layerOf[y][x] < 0 ? OBJECT : BACK;
            else if (reached) st = { fill: D.C.green, stroke: D.C.greenLine };
          }
          if (k === 1 && f >= last && !grid[y][x] && layerOf[y][x] < 0) st = { fill: D.C.dark, stroke: D.C.greenLine };
          body += D.cell(x0 + x * s, 34 + y * s, s, st);
        }
      }
      body += D.arrow(10 + W * s + 8, 34 + H * s / 2, 10 + W * s + gap - 8, 34 + H * s / 2);
      svgBox.innerHTML = D.svg(20 + 2 * W * s + gap, 34 + H * s + 12, body, opts.title);
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (!grid[y][x] && layerOf[y][x] < 0) holes++;
      say.textContent = f < 0 ? 'Press Play. The paint starts in the corner (0, 0).'
        : f < last ? 'Step ' + f + ': the green paint spreads to the black pixels next to it (up, down, left, right). It cannot cross white.'
        : 'The paint cannot get in: the black pixels it never reached (' + holes + ' of them) are inside the shape. They are holes, so they turn white.';
    }
    g.body.append(svgBox, say, player(el, { frame: frame, last: last }));
  };
})();
