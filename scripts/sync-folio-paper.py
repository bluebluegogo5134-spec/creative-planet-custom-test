"""Generate the visual-only notebook layer from the approved source checkout."""
from pathlib import Path
from sys import argv
import base64, hashlib, json, re

source=Path(argv[1])
root=Path(__file__).resolve().parent.parent
shared=(source/'src/folio-paper.css').read_text()
scopes={
 'paper':':is(.home-stack, .page-hero + .content-stack)',
 'home':'.home-stack',
 'projects':':is(.page-hero-projects + .content-stack)',
 'connection':':is(.page-hero-connection + .content-stack)',
 'plan':':is(.page-hero-plan + .content-stack)',
}
for name,css in scopes.items():
    shared=shared.replace('.folio-'+name,css)
# The test app retains its own HTML structure, copy, and functions. Its
# decorative letterforms use the same approved assets over existing labels.
marks=[
 ('current',24,'.home-stack .current-project-card .eyebrow'),
 ('week',29,'.home-stack .week-card .section-heading h2'),
 ('recent',29,'.home-stack .recent-card .section-heading h2, :is(.page-hero-connection + .content-stack) .records-card .section-heading h2'),
 ('projects',29,':is(.page-hero-projects + .content-stack) .project-page-heading h2'),
 ('boundaries',26,':is(.page-hero-plan + .content-stack) .weekly-goal-card .eyebrow'),
]
asset_dir=source/'src/assets/paper-ink'
widths=json.loads((asset_dir/'widths.json').read_text())
for name,h,selector in marks:
    art=base64.b64encode((asset_dir/(name+'.webp')).read_bytes()).decode()
    w=round(widths[name]*h/100,1)
    selector=f':is({selector}):is(p,h2)'
    shared+=f'''
{selector} {{ position: relative; min-height: {h}px; min-width: min(100%, {w}px); color: transparent; }}
{selector}::after {{
  content: ""; position: absolute; inset: 0 auto 0 0; width: min(100%, {w}px);
  background: url("data:image/webp;base64,{art}") left center / 100% auto no-repeat; pointer-events: none;
}}
@media print, (forced-colors: active) {{
 {selector} {{ color: CanvasText; }}
 {selector}::after {{ content: none; }}
}}
'''
filename='folio-paper-'+hashlib.sha256(shared.encode()).hexdigest()[:9]+'.css'
(root/'assets'/filename).write_text(shared)
index=root/'index.html'
html=re.sub(r'\s*<link rel="stylesheet" href="./assets/folio-paper-[0-9a-f]+\.css">\n','\n',index.read_text())
index.write_text(html.replace('</head>',f'<link rel="stylesheet" href="./assets/{filename}">\n</head>'))
print(filename)
