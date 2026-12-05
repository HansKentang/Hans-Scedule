import re, subprocess

def head(path):
    return subprocess.check_output(['git','show','HEAD:'+path]).decode('utf-8')

def one(s, old, new, label):
    n = s.count(old)
    assert n == 1, (label, 'anchor count', n)
    return s.replace(old, new, 1)

wj = open('js/hub-visuals.js', encoding='utf-8').read()
wc = open('css/style.css', encoding='utf-8').read()

# --- JS: helpers (taken verbatim from the verified working tree) ---
hs = wj.index("/* The ring is the pomodoro's clock face")
he = wj.index('function _adhdSectorPath', hs)
helpers = wj[hs:he]

js = head('js/hub-visuals.js')
js = one(js, 'function _lxRing(pct, label) {', helpers + 'function _lxRing(pct, label) {', 'helper insert')

js = one(js,
    '        var pOffset = 326.73 - (326.73 * pct / 100);\n        var _pomoStyle = _getPomoStyle(uid);',
    '        var pOffset = 326.73 - (326.73 * pct / 100);\n        var _pRingD = _pomoRingSize(effW, clampH);\n        var _pomoStyle = _getPomoStyle(uid);',
    'pRingD')

rs = js.index("          _pomoBody = _pomoWrap('pw-ring',")
re_ = js.index("+ '<span class=\"pomo-dots\">' + pDots + '</span>' + _pomoCtl() + '</div>');\n", rs) + len("+ '<span class=\"pomo-dots\">' + pDots + '</span>' + _pomoCtl() + '</div>');\n")
old_render = js[rs:re_]

ws = wj.index('          var _pTight = (effW - 58) < 300;')
we = wj.index("+ '<div class=\"pw-ring-body\">' + _pHead + _pomoCtl() + '</div>');\n", ws) + len("+ '<div class=\"pw-ring-body\">' + _pHead + _pomoCtl() + '</div>');\n")
new_render = wj[ws:we]
assert 'pw-ring-head' in new_render and '--pomo-ring-d' in new_render
js = one(js, old_render, new_render, 'ring render')

js = one(js,
    "    var finalH = parseInt(bubble.style.height) || curH;\n    resizeTip.textContent = Math.round(finalW) + ' × ' + Math.round(finalH);",
    "    var finalH = parseInt(bubble.style.height) || curH;\n    _refreshPomoRingSize(bubble);\n    resizeTip.textContent = Math.round(finalW) + ' × ' + Math.round(finalH);",
    'mousemove resize')
js = one(js,
    '    _fitTextWidgets();\n    resizeTip.style.display = \'none\';',
    '    _fitTextWidgets();\n    _refreshPomoRingSize(bubble);\n    resizeTip.style.display = \'none\';',
    'mouseup resize')

# --- CSS ---
cs = wc.index('.pw-ring-body .w-act { align-self: flex-start; flex-wrap: wrap; }')
ce = wc.index('/* ── 2 · CYCLE', cs)
new_css_block = wc[cs:ce]
assert 'pw-ring-head' in new_css_block and 'is-short' in new_css_block

css = head('css/style.css')
css = one(css,
    '.pomo-ring {\n  position: relative;\n  width: 96px;\n  height: 96px;',
    '.pomo-ring {\n  --pomo-ring-d: 84px;\n  position: relative;\n  width: var(--pomo-ring-d);\n  height: var(--pomo-ring-d);',
    'ring base')
css = one(css,
    '.pw-ring .pomo-ring { width: 84px; height: 84px; flex: 0 0 auto; }\n.pw-ring .pomo-ring .pomo-time { font-size: var(--w-lead); }',
    '/* The ring follows the tile, like the analog clock face: JS writes\n   --pomo-ring-d from the bubble\'s measured width/height on every render. */\n'
    '.pw-ring .pomo-ring { width: var(--pomo-ring-d, 84px); height: var(--pomo-ring-d, 84px); flex: 0 0 auto; }\n'
    '.pw-ring .pomo-ring .pomo-time { font-size: clamp(0.85rem, calc(var(--pomo-ring-d, 84px) * 0.24), 1.6rem); }',
    'ring rule')
css = one(css,
    '.pw-ring-body .w-act { align-self: flex-start; }',
    new_css_block.rstrip() + '\n',
    'control block')
css = one(css,
    '  .pw-ring .pomo-ring { width: 92px; height: 92px; }',
    '  .pw-ring .pomo-ring { width: min(var(--pomo-ring-d, 84px), 110px); height: min(var(--pomo-ring-d, 84px), 110px); }',
    'mobile cap')

# --- version bumps, from HEAD values ---
pages = ['admin','finance','friends','gallery','goals','index','login','premium','progress','schedule']
html = {}
for f in pages:
    s = head(f + '.html')
    s, n = re.subn(r'style\.css\?v=(\d+)', lambda m: 'style.css?v=' + str(int(m.group(1)) + 1), s)
    assert n == 1, (f, 'css bump', n)
    if f == 'index.html':
        s, n2 = re.subn(r'hub-visuals\.js\?v=(\d+)', lambda m: 'hub-visuals.js?v=' + str(int(m.group(1)) + 1), s)
        assert n2 == 1, ('index js bump', n2)
    html[f + '.html'] = s

sw = head('service-worker.js')
sw, n = re.subn(r'haven-schedule-v(\d+)', lambda m: 'haven-schedule-v' + str(int(m.group(1)) + 1), sw)
assert n == 1, ('cache bump', n)

blobs = {'js/hub-visuals.js': js, 'css/style.css': css, 'service-worker.js': sw}
blobs.update(html)
for path, content in blobs.items():
    h = subprocess.check_output(['git','hash-object','-w','--stdin'], input=content.encode('utf-8')).decode().strip()
    subprocess.check_call(['git','update-index','--cacheinfo','100644,' + h + ',' + path])
    print(path, h[:10])
print('staged', len(blobs), 'files')
