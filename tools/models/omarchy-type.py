"""Rebuild the Omarchy-only web font and Blender sign outlines.

Requires fonttools and brotli. Run from project root. Source artwork and
font are from Omarchy 4.6.1. See public/notices/omarchy.txt.
"""
import json
import os
import sys
from pathlib import Path
from xml.etree import ElementTree

from fontTools import subset
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

root = Path(os.environ.get('OMARCHY_PATH', '/usr/share/omarchy'))
brand = Path('src/brand')
font = TTFont(root / 'default/fonts/omarchy/omarchy.ttf')
# The pack's enamel badge follows a curved surface. Split the square-cornered
# emblem at horizontal edges so each band can conform to the shell in 3D.
glyph = font['glyf'][font.getBestCmap()[0xe900]]
edges, start = [], 0
for end in glyph.endPtsOfContours:
    pts = list(glyph.coordinates[start:end + 1])
    assert all(x == x1 or y == y1 for (x, y), (x1, y1) in zip(pts, pts[1:] + pts[:1]))
    edges.append(list(zip(pts, pts[1:] + pts[:1])))
    start = end + 1
ys = sorted({y for x, y in glyph.coordinates})
bands = []
for bottom, top in zip(ys, ys[1:]):
    spans = []
    for outline in edges:
        xs = sorted(x for (x, y), (_, y1) in outline if min(y, y1) <= bottom < max(y, y1))
        spans.extend(zip(xs[::2], xs[1::2]))
    for x0, x1 in sorted(spans):
        if bands and bands[-1][1] == bottom and x0 <= bands[-1][2]:
            bands[-1][2] = max(x1, bands[-1][2])
        else:
            bands.append([x0, bottom, x1, top])
(brand / 'enamel.json').write_text(json.dumps(bands, separators=(',', ':'))+'\n')
if '--badge' in sys.argv:
    sys.exit(0)
s = subset.Subsetter()
s.populate(text='omarchy', unicodes=[0xe900])
s.subset(font)
# Remove metadata for other emblems no longer in the subset.
for idx in (0, 13, 14):
    font['name'].removeNames(nameID=idx)
font['name'].setName('Copyright (c) David Heinemeier Hansson', 0, 3, 1, 1033)
font['name'].setName('https://github.com/omacom/omarchy/blob/master/LICENSE', 14, 3, 1, 1033)
font.flavor = 'woff2'
font.save(brand / 'omarchy.woff2')

# The seven SVG paths fit on a single piece of metal. Preserve their
# relative positions as a Blender font glyph instead of spacing them by hand.
pen = TTGlyphPen(None)
word = TransformPen(pen, (4, 0, 0, -4, 0, 1140))
for path in ElementTree.parse(brand / 'omarchy.svg').iter('{http://www.w3.org/2000/svg}path'):
    parse_path(path.get('d'), word)
fb = FontBuilder(1536, isTTF=True)
fb.setupGlyphOrder(['.notdef', 'wordmark', 'emblem'])
fb.setupCharacterMap({0xe950:'wordmark', 0xe900:'emblem'})
fb.setupGlyf({'.notdef':TTGlyphPen(None).glyph(), 'wordmark':pen.glyph(),
              'emblem':font['glyf'][font.getBestCmap()[0xe900]]})
fb.setupHorizontalMetrics({'.notdef':(0, 0), 'wordmark':(4860, 0), 'emblem':(1024, 0)})
fb.setupHorizontalHeader(ascent=1240, descent=-296)
fb.setupNameTable(dict(familyName='Circuit City sign masters', styleName='Regular',
                       copyright='Copyright (c) David Heinemeier Hansson'))
fb.setupOS2(sTypoAscender=1240, sTypoDescender=-296, usWinAscent=1240, usWinDescent=296)
fb.setupPost()
fb.save('art/claude/lib/omarchy-signs.ttf')
