"""별 모양 앱 아이콘(PNG)을 표준 라이브러리만으로 만든다. 사용법: python tools/make_icons.py"""
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BG = (0xFF, 0xF6, 0xD8)
STAR = (0xFF, 0xB3, 0x00)
SUB = 4  # 세로 방향 세부 샘플 수 (부드러운 가장자리)


def star_polygon(cx, cy, r_out, r_in):
    pts = []
    for i in range(10):
        r = r_out if i % 2 == 0 else r_in
        a = -math.pi / 2 + i * math.pi / 5
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def coverage_rows(size, poly):
    """각 픽셀이 별 안에 얼마나 들어가는지(0~1) 계산"""
    cov = [[0.0] * size for _ in range(size)]
    edges = list(zip(poly, poly[1:] + poly[:1]))
    for y in range(size):
        for s in range(SUB):
            sy = y + (s + 0.5) / SUB
            xs = []
            for (x1, y1), (x2, y2) in edges:
                if (y1 <= sy < y2) or (y2 <= sy < y1):
                    xs.append(x1 + (sy - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                for x in range(max(0, int(a)), min(size, int(b) + 1)):
                    overlap = min(b, x + 1) - max(a, x)
                    if overlap > 0:
                        cov[y][x] += overlap / SUB
    return cov


def write_png(path, size, star_scale):
    c = size / 2
    poly = star_polygon(c, c * 1.04, size * star_scale, size * star_scale * 0.45)
    cov = coverage_rows(size, poly)
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            t = min(1.0, cov[y][x])
            raw.extend(round(BG[i] * (1 - t) + STAR[i] * t) for i in range(3))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)

    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)
    print('made', os.path.relpath(path, ROOT), size)


def main():
    out = os.path.join(ROOT, 'icons')
    os.makedirs(out, exist_ok=True)
    write_png(os.path.join(out, 'icon-192.png'), 192, 0.42)
    write_png(os.path.join(out, 'icon-512.png'), 512, 0.42)
    write_png(os.path.join(out, 'icon-maskable-512.png'), 512, 0.30)  # 안전 영역 안쪽으로 작게
    write_png(os.path.join(out, 'apple-touch-icon.png'), 180, 0.40)


if __name__ == '__main__':
    main()
