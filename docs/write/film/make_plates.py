"""Grey plates for the film and the gate's picture, from J. M. Flagg's 1917 poster (public domain, ../plates/CREDITS.md).
   python3 make_plates.py <flagg.jpg, 3840 px wide>      needs pillow, numpy, opencv-python
   Coordinates are "poster units": the poster measured on a 900 unit wide copy. film.js uses the same units.
   The halftone dots are not here: film.js prints them live, so they stay sharp at any zoom."""
import sys, os, cv2, numpy as np
from PIL import Image
src = cv2.imread(sys.argv[1]); K = src.shape[1] / 900; HERE = os.path.dirname(os.path.abspath(__file__)); DOCS = os.path.join(HERE, '..', '..')
raw = np.clip(cv2.cvtColor(src, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255 / .90, 0, 1); raw = cv2.GaussianBlur(raw, (0, 0), 1.3)   # the litho's own grain goes, our dots replace it
h, w = raw.shape; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / K
def poly(pts, r):
    m = np.zeros(raw.shape, np.float32); cv2.fillPoly(m, [np.array([[round(a * K), round(b * K)] for a, b in pts], np.int32)], 1.); return cv2.GaussianBlur(m, (0, 0), r * K)
def keep(a, name, box, q=88):
    x0, y0, x1, y1 = [round(v * K) for v in box]; Image.fromarray((np.clip(a[y0:y1, x0:x1], 0, 1) * 255).astype(np.uint8)).save(os.path.join(HERE, name), quality=q); print(name, x1 - x0, y1 - y0, os.path.getsize(os.path.join(HERE, name)))
# no army insignia: the hat band's stars are inked over (the film puts a lens there)
band = poly([(346, 192), (400, 180), (455, 176), (511, 180), (520, 240), (470, 246), (410, 256), (350, 268)], 1.2)
g = raw * (1 - band) + (.13 + .05 * np.sin(xx / 9)) * band
# signature, lettering and border: back to bare paper; the coat ends in dry brush strokes
rag = 752 + 10 * np.sin(xx / 7.) + 7 * np.sin(xx / 2.9 + 1) - np.clip((xx - 560) / 60, 0, 1) * 22
m = np.clip((rag - yy) / 5, 0, 1) * (xx > 64) * (xx < 832) * (yy > 64); g = np.maximum(g, np.clip((g - .86) * 4, 0, 1)) * m + (1 - m)
keep(g, 'poster.jpg', (150, 64, 850, 1114))
# the same eyes with the irises painted out, and the irises alone: the film slides them, then puts them back where Flagg did
EYES = [((408.1, 320.5), 7.6, [(399, 324), (400.5, 319.7), (403, 316.5), (408, 315.2), (415, 316.2), (420, 319.4), (421.3, 322.5), (418, 326), (412.5, 329), (406, 329.3), (401, 327.5)]),
        ((486.9, 310.9), 7.8, [(475.6, 312.5), (478, 309), (482.5, 306.5), (488, 305.8), (495, 306.8), (501, 309), (505, 310.6), (500, 314.7), (492.5, 318), (485, 317.8), (478.7, 315)])]
for i, ((cx, cy), r, p) in enumerate(EYES):
    lid = np.clip((yy - (cy - 5.6)) / 5, 0, 1); d = np.hypot(xx - cx, yy - cy); hole = np.clip((r - d) / .9, 0, 1) * poly(p, .35)
    keep(g * (1 - hole) + (.2 + .62 * lid) * hole, f'white{i}.png', (cx - 22, cy - 13, cx + 22, cy + 13)); keep(poly(p, .35), f'open{i}.png', (cx - 22, cy - 13, cx + 22, cy + 13)); keep(raw, f'iris{i}.png', (cx - 9, cy - 9, cx + 9, cy + 9))
# the hall, from the payment film's plate, with its dots blurred back into greys
hall = cv2.GaussianBlur(cv2.imread(os.path.join(DOCS, 'receipt/plates/hall.png'), 0), (0, 0), 3.2); cv2.imwrite(os.path.join(HERE, 'hall.jpg'), hall, [cv2.IMWRITE_JPEG_QUALITY, 88])
