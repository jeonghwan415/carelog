"""src/ 의 조각을 합쳐 index.html(정적 사이트)과 server/public/index.html 을 만든다.
사용법: python3 src/build.py"""
import os
D = os.path.dirname(os.path.abspath(__file__))
R = os.path.dirname(D)
rd = lambda n: open(os.path.join(D, n), encoding='utf-8').read()
js = rd('core.js') + '\n' + rd('app.js')
assert '</script' not in js
html = rd('shell.html').replace('/*CSS*/', rd('style.css')).replace('/*JS*/', js)
for out in [os.path.join(R, 'index.html'), os.path.join(R, 'server', 'public', 'index.html')]:
    open(out, 'w', encoding='utf-8').write(html)
print('built', len(html), 'chars')
