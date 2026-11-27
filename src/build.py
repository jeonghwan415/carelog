"""src/ 조각을 합쳐 세 가지 배포본을 만든다.
- index.html               GitHub Pages용: 외부 폰트 없음, 페이지 안에 보안 정책(CSP) 포함
- server/public/index.html 서버용: 서버가 보안 헤더를 붙임
- dist/artifact.html       Claude 앱(아티팩트)용
사용법: python3 src/build.py"""
import os, re
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D)
rd = lambda n: open(os.path.join(D, n), encoding='utf-8').read()
js = rd('core.js') + '\n' + rd('app.js')
assert '</script' not in js
base = rd('shell.html').replace('/*CSS*/', rd('style.css')).replace('/*JS*/', js)
CSP = ("<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'unsafe-inline'; "
       "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
       "connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'\">\n"
       "<meta name=\"referrer\" content=\"no-referrer\">")
pages = re.sub(r'<!--FONTS-->.*?<!--/FONTS-->', '', base, flags=re.S).replace('<!--CSP-->', CSP)
other = base.replace('<!--CSP-->', '').replace('<!--FONTS-->', '').replace('<!--/FONTS-->', '')
os.makedirs(os.path.join(R, 'dist'), exist_ok=True)
for path, html in [('index.html', pages), ('server/public/index.html', other), ('dist/artifact.html', other)]:
    open(os.path.join(R, path), 'w', encoding='utf-8').write(html)
print('built pages', len(pages), '/ server·artifact', len(other))
