# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "opencv-python-headless"]
# ///
"""4096 x 2048 garden panorama for the window: gamma 2.2 with highlights kept to 6x white."""
import os, numpy as np
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2
h = cv2.imread('assets-src/sky/garden_nook_4k.hdr', cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)
assert h.shape[:2] == (2048, 4096), h.shape
print('median', np.median(h), 'p99', np.percentile(h, 99), 'max', h.max())
c = np.clip(h / 6, 0, 1); s = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
cv2.imwrite('public/data/sky.webp', np.rint(s * 255).astype('uint8'), [cv2.IMWRITE_WEBP_QUALITY, 88])
