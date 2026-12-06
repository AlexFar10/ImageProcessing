"""Print what every exercise solution prints for the test images.

Use it to check that the "Expected values" tables on the website are right:
    cd images
    python ../tools/check_expected.py            (or pass another image path)
"""
import sys

import cv2
import numpy as np

path = sys.argv[1] if len(sys.argv) > 1 else "landscape.png"
img = cv2.imread(path)
print("== Section 1 ==")
print(img.shape)
print(img.dtype)
print(img.min(), img.max(), round(img.mean(), 2))
h, w = img.shape[:2]
print(img[h // 2, w // 2])
img2 = img.copy()
img2[0:50, 0:50] = 0
print(round(img2.mean(), 2))

print("== Section 2 ==")
b, g, r = cv2.split(img.astype(np.float64))
avg = np.round((b + g + r) / 3).astype(np.uint8)
weighted = 0.114 * b + 0.587 * g + 0.299 * r
weighted = np.clip(np.round(weighted), 0, 255).astype(np.uint8)
ref = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
print(round(avg.mean(), 2), round(weighted.mean(), 2), round(ref.mean(), 2))
print(avg[h // 2, w // 2], weighted[h // 2, w // 2], ref[h // 2, w // 2])
diff = np.abs(weighted.astype(int) - ref.astype(int))
print(np.count_nonzero(diff), diff.max())


def quantize(gray, levels):
    step = 256 / levels
    q = np.floor(gray.astype(np.float64) / step) * step + step / 2
    return np.clip(q, 0, 255).astype(np.uint8)


def floyd_steinberg(gray, levels=2):
    f = gray.astype(np.float64)
    step = 255 / (levels - 1)
    h, w = f.shape
    for y in range(h):
        for x in range(w):
            old = f[y, x]
            new = np.round(old / step) * step
            f[y, x] = new
            err = old - new
            if x + 1 < w: f[y, x + 1] += err * 7 / 16
            if y + 1 < h:
                if x > 0: f[y + 1, x - 1] += err * 3 / 16
                f[y + 1, x] += err * 5 / 16
                if x + 1 < w: f[y + 1, x + 1] += err * 1 / 16
    return np.clip(f, 0, 255).astype(np.uint8)


print("== Section 3 ==")
gray = ref
q4 = quantize(gray, 4)
print(np.unique(q4), round(q4.mean(), 2))
fs = floyd_steinberg(gray, 2)
print(np.unique(fs), round(fs.mean(), 2))
print(round(gray.mean(), 2), np.count_nonzero(fs == 255))

print("== Section 4 ==")
hist = np.bincount(gray.ravel(), minlength=256)
print(len(hist), hist.sum(), gray.size)
print(hist.argmax(), hist.max())
print(np.count_nonzero(hist))
H = np.cumsum(hist)
print(H[127], H[-1])

print("== Section 6 (spatial filtering exercises) ==")
same = np.array([[0, 0, 0], [0, 1, 0], [0, 0, 0]], np.float32)
blur = np.ones((3, 3), np.float32) / 9
print(np.array_equal(cv2.filter2D(gray, -1, same), gray), np.array_equal(cv2.filter2D(gray, -1, blur), cv2.blur(gray, (3, 3))))
flat = np.full((5, 5), 100, np.uint8)
print(cv2.blur(flat, (3, 3), borderType=cv2.BORDER_CONSTANT)[0, 0], cv2.blur(flat, (3, 3), borderType=cv2.BORDER_REFLECT)[0, 0])
# the next ones use edges.png / noisy.png, next to this script's image
import os
folder = os.path.dirname(os.path.abspath(path))
clean = cv2.imread(os.path.join(folder, "edges.png"), cv2.IMREAD_GRAYSCALE)
noisy = cv2.imread(os.path.join(folder, "noisy.png"), cv2.IMREAD_GRAYSCALE)
print([round(cv2.absdiff(cv2.blur(noisy, (k, k)), clean).mean(), 2) for k in (3, 5, 7, 9)])
print([round(cv2.absdiff(cv2.GaussianBlur(noisy, (0, 0), s), clean).mean(), 2) for s in (1, 1.5, 2, 3)])
gx = cv2.Sobel(clean, cv2.CV_32F, 1, 0)
gy = cv2.Sobel(clean, cv2.CV_32F, 0, 1)
v, h = cv2.convertScaleAbs(gx), cv2.convertScaleAbs(gy)
print(v[60, 20], h[60, 20], v[20, 60], h[20, 60])

print("== Section 7 (frequency filtering exercises) ==")
sign = cv2.imread(os.path.join(folder, "sign.png"), cv2.IMREAD_GRAYSCALE).astype(np.float32)
hh, ww = sign.shape
yy, xx = np.ogrid[:hh, :ww]
dist = np.sqrt((xx - ww // 2) ** 2 + (yy - hh // 2) ** 2)
low30 = np.exp(-dist ** 2 / (2 * 30 ** 2))
dots = np.ones((hh, ww), np.float32)
cv2.circle(dots, (ww // 2 - 40, hh // 2), 3, 0, -1)
cv2.circle(dots, (ww // 2 + 40, hh // 2), 3, 0, -1)


def freq_filter(img, mask):
    return np.fft.ifft2(np.fft.ifftshift(np.fft.fftshift(np.fft.fft2(img)) * mask)).real


def score(img):
    return round(float(np.abs(np.clip(img, 0, 255) - sign).mean()), 1)


for name, mask in [("sign_noisy", low30), ("sign_stripes", dots), ("scan_damaged", dots * low30)]:
    img = cv2.imread(os.path.join(folder, name + ".png"), cv2.IMREAD_GRAYSCALE).astype(np.float32)
    print(name, score(img), score(freq_filter(img, mask)))
print(round(float(freq_filter(sign, 1 - low30)[200, 260])))

print("== Section 8 (noise removal exercises) ==")
clean8 = cv2.imread(os.path.join(folder, "sign.png"), cv2.IMREAD_GRAYSCALE).astype(np.float64)


def read8(name):
    return cv2.imread(os.path.join(folder, name + ".png"), cv2.IMREAD_GRAYSCALE)


def score8(a):
    return round(float(np.abs(np.clip(np.asarray(a, np.float64), 0, 255) - clean8).mean()), 1)


xp = read8("noise_pepper").astype(np.float64) + 1
print(score8(read8("noise_pepper")), score8(cv2.blur(xp ** 2.5, (3, 3)) / cv2.blur(xp ** 1.5, (3, 3)) - 1))
sp = read8("noise_saltpepper")
print(score8(sp), score8(cv2.medianBlur(sp, 3)), score8(cv2.erode(read8("noise_salt"), np.ones((3, 3), np.uint8))))
xg = read8("noise_gauss").astype(np.float64)
mu = cv2.blur(xg, (7, 7))
out = xg - np.minimum(xg[20:48, 25:120].var() / (cv2.blur(xg * xg, (7, 7)) - mu * mu), 1) * (xg - mu)
print(score8(mu), score8(out))
st = read8("sign_stripes").astype(np.float64)
F = np.fft.fftshift(np.fft.fft2(st))
F[118:123, 118:123] = 0
F[118:123, 198:203] = 0
print(score8(st), score8(np.fft.ifft2(np.fft.ifftshift(F)).real))



print("== Section 9 (morphology exercises) ==")
mask9 = cv2.imread(os.path.join(folder, "morph_dirty_mask.png"), cv2.IMREAD_GRAYSCALE)
cells9 = cv2.imread(os.path.join(folder, "morph_cells_mask.png"), cv2.IMREAD_GRAYSCALE)


def count_objects(m):
    return cv2.connectedComponents(m)[0] - 1


box5 = np.ones((5, 5), np.uint8)
round5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
print(count_objects(mask9), count_objects(cv2.erode(mask9, box5)))
print(cv2.countNonZero(mask9), cv2.countNonZero(cv2.dilate(mask9, box5)))
opened9 = cv2.morphologyEx(mask9, cv2.MORPH_OPEN, round5)
closed9 = cv2.morphologyEx(mask9, cv2.MORPH_CLOSE, round5)
print(count_objects(opened9), count_objects(closed9), count_objects(cv2.morphologyEx(opened9, cv2.MORPH_CLOSE, round5)))
inverted9 = cv2.bitwise_not(cells9)
cv2.floodFill(inverted9, np.zeros((cells9.shape[0] + 2, cells9.shape[1] + 2), np.uint8), (0, 0), 0)
filled9 = cv2.bitwise_or(cells9, inverted9)
print(cv2.countNonZero(filled9) - cv2.countNonZero(cells9))
print(cv2.countNonZero(cv2.subtract(filled9, cv2.erode(filled9, np.ones((3, 3), np.uint8)))))

noisy9 = cv2.imread(os.path.join(folder, "morph_noisy_gray.png"), cv2.IMREAD_GRAYSCALE)
clean9 = cv2.imread(os.path.join(folder, "morph_noisy_gray_clean.png"), cv2.IMREAD_GRAYSCALE)
ell3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
smooth9 = cv2.morphologyEx(cv2.morphologyEx(noisy9, cv2.MORPH_OPEN, ell3), cv2.MORPH_CLOSE, ell3)


def error9(a):
    return np.abs(a.astype(int) - clean9.astype(int)).mean()


print(round(error9(noisy9), 1), round(error9(smooth9), 2), round(error9(cv2.medianBlur(noisy9, 3)), 2))
doc9 = cv2.imread(os.path.join(folder, "morph_document.png"), cv2.IMREAD_GRAYSCALE)
bh9 = cv2.morphologyEx(doc9, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
text9 = cv2.threshold(bh9, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]
rect9 = lambda w, h: cv2.getStructuringElement(cv2.MORPH_RECT, (w, h))
print(count_objects(text9), count_objects(cv2.dilate(text9, rect9(15, 5))), count_objects(cv2.dilate(text9, rect9(120, 5))))
rice9 = cv2.imread(os.path.join(folder, "morph_grains.png"), cv2.IMREAD_GRAYSCALE)
top9 = cv2.morphologyEx(rice9, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (51, 51)))
grain9 = cv2.threshold(top9, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]
ell3b = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
grain9 = cv2.morphologyEx(cv2.morphologyEx(grain9, cv2.MORPH_OPEN, ell3b), cv2.MORPH_CLOSE, ell3b)
count9, _, stats9, _ = cv2.connectedComponentsWithStats(grain9)
areas9 = stats9[1:, cv2.CC_STAT_AREA]
print(count9 - 1, int(sum(max(1, round(a / np.median(areas9))) for a in areas9)))
