"""Draws the game's own signs into src/signs.woff2, for places that no emoji looks like. Run it after changing a drawing:

    pip install fonttools brotli && python3 tools/signs.py

Each sign takes the place of an emoji, so without this font there is still something to see. style.css says which ones.
A drawing is a list of (colour, polygon) from back to front, in a square of 36 by 36 with y down.
"""
from pathlib import Path

from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

SKY, PALE, LIGHT, ROCK, RED, DARK, SAND, PATH = '#ffd9a8', '#e8a878', '#dc8a50', '#c25f34', '#a04428', '#7c3120', '#e6a468', '#f6d2a0'


def rounded(x0, y0, x1, y1, r):
    k = r * 0.3
    return [(x0 + r, y0), (x1 - r, y0), (x1 - k, y0 + k), (x1, y0 + r), (x1, y1 - r), (x1 - k, y1 - k), (x1 - r, y1), (x0 + r, y1), (x0 + k, y1 - k), (x0, y1 - r), (x0, y0 + r), (x0 + k, y0 + k)]


def canyon():
    """Flat-topped cliffs on both sides, a striped tower of rock with a cap in the middle, and the way through."""
    left = [(0, 8), (9, 8), (10, 13), (11.5, 14), (12.5, 21), (14, 22), (15, 30), (0, 30)]
    right = [(36, 5), (28.5, 5), (28, 11), (26.5, 12), (26, 20), (24.5, 21), (23.5, 30), (36, 30)]
    return [
        (SKY, rounded(0, 0, 36, 36, 4)),
        (PALE, [(6, 17), (14, 17), (15, 20), (22, 20), (23, 15), (31, 15), (31, 30), (6, 30)]),
        (ROCK, left), (LIGHT, [(0, 8), (9, 8), (9.5, 10.5), (0, 10.5)]),
        (RED, [(0, 13.5), (10.8, 13.5), (11.5, 14), (12, 17), (0, 17)]),
        (DARK, [(0, 21), (12.5, 21), (14, 22), (14.4, 25), (0, 25)]),
        (ROCK, right), (LIGHT, [(36, 5), (28.5, 5), (28.2, 8), (36, 8)]),
        (RED, [(36, 11.5), (27.2, 11.5), (26.5, 12), (26.3, 16), (36, 16)]),
        (DARK, [(36, 20.5), (25.3, 20.5), (24.5, 21), (24.1, 24.5), (36, 24.5)]),
        (SAND, [(0, 28), (36, 28), (36, 32), (34.8, 34.8), (32, 36), (4, 36), (1.2, 34.8), (0, 32)]),
        (PATH, [(20.5, 28), (24, 28), (21.5, 31), (27, 36), (13, 36), (17.5, 31)]),
        (DARK, [(16.4, 9.5), (20.6, 9.5), (21, 14), (22, 19), (22.4, 30), (14.6, 30), (15, 19), (16, 14)]),
        (LIGHT, [(16.1, 13), (20.9, 13), (21.6, 17), (15.4, 17)]),
        (ROCK, [(15, 20.5), (22, 20.5), (22.3, 26), (14.7, 26)]),
        (LIGHT, [(14.8, 23), (22.2, 23), (22.3, 25), (14.7, 25)]),
        (RED, [(14.5, 6.5), (16, 5), (21, 5), (22.5, 6.5), (22, 9.5), (15, 9.5)]),
    ]


SIGNS = {0x1F3DE: canyon()}

# The same measures as the emoji in vendor/twemoji.woff2
UNIT, WIDE, TOP, SIZE = 512, 512, 446, 506


def main():
    colors, glyphs, layers = [], {'.notdef': TTGlyphPen(None).glyph()}, {}
    for code, drawing in SIGNS.items():
        name = f'u{code:X}'
        outline = TTGlyphPen(None)
        layers[name] = []
        for i, (color, points) in enumerate(drawing):
            if color not in colors:
                colors.append(color)
            pen = TTGlyphPen(None)
            for each in [pen] + ([outline] if i == 0 else []):
                for k, (x, y) in enumerate(points):
                    at = (round((WIDE - SIZE) / 2 + x / 36 * SIZE), round(TOP - y / 36 * SIZE))
                    each.moveTo(at) if k == 0 else each.lineTo(at)
                each.closePath()
            glyphs[f'{name}.{i}'] = pen.glyph()
            layers[name].append((f'{name}.{i}', colors.index(color)))
        glyphs[name] = outline.glyph()
    font = FontBuilder(UNIT, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap({code: f'u{code:X}' for code in SIGNS})
    font.setupGlyf(glyphs)
    # The second number is where the drawing begins, or else every part would move to the left edge.
    font.setupHorizontalMetrics({name: (WIDE, getattr(glyph, 'xMin', 0)) for name, glyph in glyphs.items()})
    font.setupHorizontalHeader(ascent=477, descent=-91)
    font.setupOS2(sTypoAscender=477, sTypoDescender=-91, usWinAscent=477, usWinDescent=91)
    font.setupNameTable({'familyName': 'Adventure Valley Signs', 'styleName': 'Regular'})
    font.setupPost()
    font.font['COLR'] = buildCOLR(layers, version=0)
    font.font['CPAL'] = buildCPAL([[tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1,) for c in colors]])
    font.font.flavor = 'woff2'
    font.save(Path(__file__).parent.parent / 'src' / 'signs.woff2')


main()
