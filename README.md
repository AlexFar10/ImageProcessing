# Image Processing Lab – interactive site

A small website for the Image Processing lab (2nd year). Students learn the first labs, histograms
binarization spatial and frequency filtering and noise removal and morphology by playing with images and Python/OpenCV code.

Plain HTML, CSS and JavaScript. No frameworks, no build step, no server, no external libraries,
no tracking. It works on GitHub Pages and when `index.html` is opened straight from the folder.

## Publish on GitHub Pages

1. Push this folder to a GitHub repository.
2. Settings → Pages → "Deploy from a branch" → choose the branch and the `/ (root)` folder.

## Files

```
index.html            home page
grid.html             1. The image as a grid of numbers (labs 1–2)
color.html            2. Color and grayscale (lab 3)
quantization.html     3. Quantization and dithering (lab 3)
histograms.html       4. Histograms
binarization.html     5. Binarization (lab: histograms and binarization)
spatial.html          6. Spatial filtering (lab 5): the kernel and a step-by-step demo on top, then tabs Borders, Blur, Edges, Sharpening
kernel.html, edges.html  old addresses, they only redirect to spatial.html
frequency.html        7. Frequency filtering (lab 6): layers and the spectrum on top, then tabs Lowpass, Highpass, Stripes, Fix the scan
noise.html            8. Noise and noise removal (lab 7): noise, MSE / SNR and the filter map on top, then tabs Mean filters, Order-statistic, Adaptive, Periodic
morphology.html       9. Morphology (lab 8): the kernel on top, then tabs Erode and dilate, Open and close, Outline, Gray images, Cheat sheet
glossary.html         Glossary (built from js/glossary-data.js)

css/style.css         all styles; light and dark colors are variables at the top
js/core.js            header, image loading, image operations, code blocks, pop-ups, expected values
js/games.js           the 7 reusable game types
js/glossary-data.js   every term: short text for the pop-up, page where it is explained
js/test-image.js      landscape.png as text (generated, do not edit)
js/filter-images.js   noisy.png and edges.png as text (generated, do not edit)
js/filter.js          spatial filtering for section 6: correlation, borders, box, Gaussian, Sobel
js/diagram.js         helpers that draw the SVG illustrations of sections 6-7
js/fft.js             the Fourier transform (any image size), masks, spectrum pictures for section 7
js/frequency-images.js the sign images as text (generated, do not edit)
js/noise.js           noise and the noise filters of section 8 (mean, order-statistic, adaptive), MSE, SNR
js/morphology.js       erode, dilate, open, close, gray versions, objects and areas (copies OpenCV; the top-hat, black-hat, Otsu and fill-holes code is kept for a later tab but not used on the page yet)
js/morph-anim.js      the step by step animations (kernel slides; the flood fill drawing is kept for a later tab)
js/morphology-images.js the masks and photos of section 9 as text (generated, do not edit)
js/noise-images.js    the noisy sign images as text (generated, do not edit)
js/pages/*.js         the demos and games of each section

images/landscape.png  the test image used by the site and the Python exercises
images/noisy.png      edges.png + Gaussian noise (sigma 45)
images/edges.png      sharp shapes, thin lines and text, for edge detection
tools/make_test_image.py   draws landscape.png and regenerates js/test-image.js
tools/make_filter_images.py makes noisy.png and edges.png and regenerates js/filter-images.js
images/sign*.png, images/scan_damaged.png  the cafe sign: clean, noisy, striped, both (section 7)
tools/make_frequency_images.py makes the sign images and regenerates js/frequency-images.js
images/noise_*.png    the sign with Gaussian, salt and pepper, salt, pepper and mixed noise (section 8)
images/morph_*.png    the masks and photos of section 9: dirty mask, noisy gray (and clean), morph_text; morph_cells_mask.png, morph_document.png and morph_grains.png are kept for a later tab but not used yet
tools/make_morphology_images.py embeds them as js/morphology-images.js
tools/make_noise_images.py makes the noise_*.png images and regenerates js/noise-images.js
tools/check_expected.py    prints what every exercise solution prints (to check the site)
```

## How things fit together

- **Same numbers as Python.** Every operation in `js/core.js` copies the Python line it stands for
  (the line is in the comment above it). `cv2.cvtColor(..., COLOR_BGR2GRAY)` uses OpenCV's exact
  whole-number formula, checked against OpenCV for all 16.7 million colors. Rounding follows NumPy
  (halves go to the even number).
- **Expected values are computed live** by the site, for the test image and for an uploaded photo.
  To double-check them against real Python, run (needs numpy and opencv-python):

  ```
  cd images
  python ../tools/check_expected.py              # test image
  python ../tools/check_expected.py my_photo.png # a photo saved with "Save my photo as PNG"
  ```

- **Photos** are shrunk to at most 480 px per side, kept in `sessionStorage` for the open tab, and
  never leave the browser. "Save my photo as PNG" downloads exactly those pixels, so Python gets
  the same numbers.
- **The test image is embedded** in `js/test-image.js` because browsers block reading pixels from
  image files when a page is opened from the folder (file://). If you change `landscape.png`, run
  `python tools/make_test_image.py` (or re-embed your own PNG the same way).

## Editing

- **After changing a .js or .css file**, raise the `?v=…` number in the `<script>` / `<link>` tags of every page
  (e.g. `sed -i '' 's/?v=20261031/?v=20261101/g' *.html`). Otherwise browsers may keep the old file for up to 10 minutes.

- **Look:** light theme only, four colors (text, muted gray, blue accent, red for mistakes), set at the top of `css/style.css`. Every topic page has `<section class="part">` blocks (usually Theory, Demo, Code, Quick questions; Binarization has no Code part; Spatial filtering has the kernel idea on top and four topic tabs, each with story, drawing, demo, a fill-in code exercise and one question); `buildLayout()` in `js/core.js` turns them into tabs and sidebar links.
- **Text** is plain HTML in each page. Underline a glossary word with
  `<span class="term" data-term="pixel">pixels</span>`; the id must exist in `js/glossary-data.js`.
- **New glossary term:** add an entry to `js/glossary-data.js`; the glossary page and pop-ups update by themselves.
- **Code blocks:** `<div class="code"><pre>...</pre></div>` gets colors and a Copy button automatically
  (write `<` as `&lt;` inside HTML).
- **Quick questions:** copy a `<div class="quiz">` block; mark the right button with `data-correct`.
- **Games:** see the comment at the top of `js/games.js`; each section's `js/pages/*.js` shows examples.
