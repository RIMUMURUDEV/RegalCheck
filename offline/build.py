from pathlib import Path
root=Path(__file__).parent
html=(root/'page.html').read_text(encoding='utf8')
for name in ['model','ui']:
    html=html.replace('/*'+name.upper()+'*/',(root/(name+'.js')).read_text(encoding='utf8'))
(root/'RegalCheck.html').write_text(html,encoding='utf8')
