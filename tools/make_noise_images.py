"""Make the images of the noise removal lab (section 8).

Run from the project folder, after make_frequency_images.py (it starts from images/sign.png):
    python tools/make_noise_images.py

It writes:
    images/noise_gauss.png        the sign + Gaussian noise (sigma 25)
    images/noise_saltpepper.png   the sign + 10% salt and pepper (5% white, 5% black dots)
    images/noise_salt.png         the sign + 8% salt only (white dots)
    images/noise_pepper.png       the sign + 8% pepper only (black dots)
    images/noise_mixed.png        the sign + Gaussian noise (sigma 20) + 10% salt and pepper
    js/noise-images.js            these five, plus sign.png and sign_stripes.png, as text
"""
import base64
import os

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sign = cv2.imread(os.path.join(ROOT, "images", "sign.png"), cv2.IMREAD_GRAYSCALE)
f = sign.astype(np.float64)
rng = np.random.default_rng(11)


def gauss(img, sigma):
    return np.clip(np.round(img + rng.normal(0, sigma, img.shape)), 0, 255)


def dots(img, salt, pepper):
    out = img.copy()
    r = rng.random(img.shape)
    out[r < salt] = 255
    out[(r >= salt) & (r < salt + pepper)] = 0
    return out


images = {
    "noise_gauss": gauss(f, 25),
    "noise_saltpepper": dots(f, 0.05, 0.05),
    "noise_salt": dots(f, 0.08, 0),
    "noise_pepper": dots(f, 0, 0.08),
    "noise_mixed": dots(gauss(f, 20), 0.05, 0.05),
}
lines = [
    "// The images of the noise removal lab (images/noise_*.png, plus sign.png and sign_stripes.png) as text.",
    "// Made by tools/make_noise_images.py - do not edit by hand.",
    "var NOISE_IMAGES = {",
]
for name in ["sign"] + list(images) + ["sign_stripes"]:
    if name in images:
        img = images[name].astype(np.uint8)
        cv2.imwrite(os.path.join(ROOT, "images", name + ".png"), img)
    else:
        img = cv2.imread(os.path.join(ROOT, "images", name + ".png"), cv2.IMREAD_GRAYSCALE)
    ok, png = cv2.imencode(".png", img)
    lines.append('  %s: "data:image/png;base64,%s",' % (name, base64.b64encode(png.tobytes()).decode()))
lines.append("};")
with open(os.path.join(ROOT, "js", "noise-images.js"), "w") as fh:
    fh.write("\n".join(lines) + "\n")
print("wrote", ", ".join("images/%s.png" % n for n in images), "and js/noise-images.js")
