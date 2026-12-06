"""Embed the two masks of the morphology lab (section 9) as text.

Run from the project folder:
    python tools/make_morphology_images.py

It reads:
    images/morph_dirty_mask.png   4 shapes + 62 white specks + a thin crack across the circle
    images/morph_cells_mask.png   10 round cells, most with holes
    images/morph_noisy_gray.png, morph_noisy_gray_clean.png   a gray picture with salt and pepper, and the clean one
    images/morph_document.png     a page of text with a shadow on one side
    images/morph_grains.png       44 grains of rice, the light changes from left to right
and writes js/morphology-images.js (the same PNG files as text, so the page also works from file://).
"""
import base64
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
names = ["morph_dirty_mask", "morph_cells_mask", "morph_document", "morph_grains", "morph_noisy_gray", "morph_noisy_gray_clean"]
lines = [
    "// The masks of the morphology lab (images/morph_*.png) as text.",
    "// Made by tools/make_morphology_images.py - do not edit by hand.",
    "var MORPH_IMAGES = {",
]
for name in names:
    with open(os.path.join(ROOT, "images", name + ".png"), "rb") as fh:
        lines.append('  %s: "data:image/png;base64,%s",' % (name, base64.b64encode(fh.read()).decode()))
lines.append("};")
with open(os.path.join(ROOT, "js", "morphology-images.js"), "w") as fh:
    fh.write("\n".join(lines) + "\n")
print("wrote js/morphology-images.js")
