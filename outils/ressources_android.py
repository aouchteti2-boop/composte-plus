"""Convertit les icônes Lucide, l'illustration et les polices du web en ressources Android (à lancer après npm install dans web/)."""
import glob, json, os, re, subprocess
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WEB = ROOT + '/web/'; RES = ROOT + '/android/app/src/main/res/'
OUT = RES + 'drawable/'; NS = 'xmlns:android="http://schemas.android.com/apk/res/android"'
ICONS = 'apple coffee egg leaf wheat sprout cooking-pot recycle house truck book-open user bell plus calendar arrow-left chevron-right chevron-down check log-out lock pencil scale layers list-checks circle-alert info trophy languages map-pin qr-code'.split()

MIRROR = ' android:autoMirrored="true"'   # flèches inversées en arabe

def circle(cx, cy, r): return f'M{cx - r:g},{cy:g}a{r:g},{r:g} 0 1,0 {2 * r:g},0a{r:g},{r:g} 0 1,0 {-2 * r:g},0z'
def shape(t, a):
    n = lambda k: float(a.get(k, 0))
    if t == 'path': return a['d']
    if t == 'circle': return circle(n('cx'), n('cy'), n('r'))
    if t == 'line': return f"M{a['x1']},{a['y1']}L{a['x2']},{a['y2']}"
    if t == 'rect':
        x, y, w, h, r = n('x'), n('y'), n('width'), n('height'), float(a.get('rx') or a.get('ry') or 0); c = f'a{r:g},{r:g} 0 0,1 '
        return f'M{x + r:g},{y:g}h{w - 2 * r:g}{c}{r:g},{r:g}v{h - 2 * r:g}{c}{-r:g},{r:g}h{-(w - 2 * r):g}{c}{-r:g},{-r:g}v{-(h - 2 * r):g}{c}{r:g},{-r:g}z'
    raise ValueError(t)

for i in ICONS:
    # Un ancien nom renvoie vers le fichier de l'icône actuelle.
    source = i; alias = re.search(r"from '\./([\w-]+)\.mjs'", open(f'{WEB}node_modules/lucide-react/dist/esm/icons/{i}.mjs').read())
    if alias: source = alias[1]
    r = subprocess.run(['node', '--input-type=module', '-e', f"const m=await import('{WEB}node_modules/lucide-react/dist/esm/icons/{source}.mjs');console.log(JSON.stringify(m.__iconData.node))"], capture_output=True, text=True, check=True)
    paths = ''.join(f'\n    <path android:pathData="{shape(t, a)}" android:strokeColor="#000000" android:strokeWidth="2" android:strokeLineCap="round" android:strokeLineJoin="round" />' for t, a in json.loads(r.stdout))
    open(f"{OUT}ic_{i.replace('-', '_')}.xml", 'w').write(f'<?xml version="1.0" encoding="utf-8"?>\n<vector {NS} android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"{MIRROR if i in ('arrow-left', 'chevron-right', 'log-out') else ''}>{paths}\n</vector>\n')

s = open(WEB + 'src/art.tsx').read(); s = s[s.index('<rect width="800" height="900"'):s.rindex('</svg>;')]
out, stack = [], [{}]
for closing, t, raw, _ in re.findall(r'<(/?)(\w+)([^>]*?)(/?)>', s):
    a = dict(re.findall(r'([\w-]+)=\{?"?([^"}]+)"?\}?', raw))
    if t == 'g':
        stack.pop() if closing else stack.append(a); continue
    a = {**stack[-1], **a}; x = f'    <path android:pathData="{shape(t, a)}"'
    if a.get('fill') != 'none' and 'fill' in a: x += f' android:fillColor="{a["fill"]}"'
    if 'stroke' in a: x += f' android:strokeColor="{a["stroke"]}" android:strokeWidth="{a.get("strokeWidth", 1)}" android:strokeLineCap="round" android:strokeAlpha="{a.get("opacity", 1)}"'
    out.append(x + ' />')
body = '\n'.join(out); body = re.sub(r'#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])"', r'#\1\1\2\2\3\3"', body)
open(OUT + 'soil.xml', 'w').write(f'<?xml version="1.0" encoding="utf-8"?>\n<vector {NS} android:width="400dp" android:height="450dp" android:viewportWidth="800" android:viewportHeight="900">\n{body}\n</vector>\n')

for f in glob.glob(RES + 'font/*'): os.remove(f)
for family, weight, name in [('bricolage-grotesque', 700, 'bricolage_bold'), ('instrument-sans', 400, 'instrument_regular'), ('instrument-sans', 600, 'instrument_semibold')]:
    font = instantiateVariableFont(TTFont(f'{WEB}node_modules/@fontsource-variable/{family}/files/{family}-latin-wght-normal.woff2'), {'wght': weight}); font.flavor = None; font.save(f'{RES}font/{name}.ttf')
