# Draws the placeholder puzzle picture (tulip field with windmill) as SVG.
# Own work, free to use. Writes scene.svg; render it to JPEG in a browser.
import random
random.seed(7)
W,H=2400,1800
o=[]
a=o.append
a(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
a('''<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f8fd8"/><stop offset="1" stop-color="#bfe3f7"/></linearGradient>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a9fd0"/><stop offset="1" stop-color="#2c6f9e"/></linearGradient>
<radialGradient id="sun"><stop offset="0" stop-color="#fff6b0"/><stop offset=".6" stop-color="#ffd23f"/><stop offset="1" stop-color="#ffb627"/></radialGradient>
</defs>''')
a(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
# sun
a('<circle cx="1950" cy="260" r="210" fill="#fff6c8" opacity=".55"/><circle cx="1950" cy="260" r="150" fill="url(#sun)"/>')
# clouds
def cloud(x,y,s):
    a(f'<g fill="#ffffff" opacity=".95" transform="translate({x},{y}) scale({s})">'
      '<ellipse cx="0" cy="0" rx="120" ry="60"/><ellipse cx="90" cy="-40" rx="100" ry="75"/>'
      '<ellipse cx="200" cy="0" rx="120" ry="60"/><ellipse cx="100" cy="20" rx="160" ry="50"/></g>')
cloud(250,250,1.2); cloud(900,170,0.9); cloud(1350,380,0.7); cloud(560,520,0.6)
# distant hills / tree line
a('<path d="M0 880 Q300 800 600 860 T1200 850 T1800 830 T2400 860 V1000 H0Z" fill="#6aa84f"/>')
for i in range(40):
    x=i*62+random.randint(-15,15); r=random.randint(30,50)
    a(f'<circle cx="{x}" cy="{880-random.randint(0,30)}" r="{r}" fill="#3f7d3a"/>')
# windmill
a('<g transform="translate(560,0)">'
  '<path d="M-70 960 L-40 620 L40 620 L70 960Z" fill="#7a4b2a"/>'
  '<rect x="-25" y="880" width="50" height="80" fill="#3b2414"/>'
  '<rect x="-60" y="760" width="120" height="16" fill="#5a3418"/>'
  '<path d="M-45 620 Q0 560 45 620Z" fill="#4a2c16"/>'
  '<g transform="translate(0,620) rotate(20)" fill="#f2e6cf" stroke="#5a3418" stroke-width="6">'
  + ''.join(f'<g transform="rotate({ang})"><rect x="-8" y="-330" width="16" height="320" fill="#5a3418"/><rect x="8" y="-320" width="60" height="250"/></g>' for ang in (0,90,180,270)) +
  '<circle r="22" fill="#5a3418"/></g></g>')
# farmhouse
a('<g transform="translate(1550,700)">'
  '<rect x="0" y="120" width="360" height="200" fill="#c0392b"/>'
  '<path d="M-30 130 L180 0 L390 130Z" fill="#2f3e46"/>'
  '<rect x="150" y="210" width="70" height="110" fill="#ffffff"/><rect x="160" y="220" width="50" height="100" fill="#1d5c3a"/>'
  '<rect x="40" y="170" width="70" height="60" fill="#fff"/><rect x="48" y="178" width="54" height="44" fill="#9fd3ec"/>'
  '<rect x="250" y="170" width="70" height="60" fill="#fff"/><rect x="258" y="178" width="54" height="44" fill="#9fd3ec"/>'
  '</g>')
# trees by farm
for x in (1460,2000,2120):
    a(f'<rect x="{x-12}" y="880" width="24" height="120" fill="#5b3a1e"/><circle cx="{x}" cy="850" r="80" fill="#2e7d32"/><circle cx="{x+30}" cy="820" r="55" fill="#43a047"/>')
# tulip field: stripes converging in perspective
cols=['#e53935','#fdd835','#ec407a','#fb8c00','#ffffff','#8e24aa','#e53935','#fdd835','#ec407a','#fb8c00']
top=1000; bot=1500; n=len(cols)
a(f'<rect x="0" y="{top}" width="{W}" height="{bot-top}" fill="#4caf50"/>')
vx=1200
for i,c in enumerate(cols):
    x0t=i*W/n; x1t=(i+1)*W/n
    # bottom spread wider
    x0b=vx+(x0t-vx)*2.2; x1b=vx+(x1t-vx)*2.2
    gap=0.12
    l_t=x0t+(x1t-x0t)*gap; r_t=x1t-(x1t-x0t)*gap
    l_b=x0b+(x1b-x0b)*gap; r_b=x1b-(x1b-x0b)*gap
    a(f'<path d="M{l_t} {top} L{r_t} {top} L{r_b} {bot} L{l_b} {bot}Z" fill="{c}"/>')
    # tulip heads dots for texture
    for k in range(60):
        t=random.random()**0.8
        y=top+t*(bot-top)
        lx=l_t+(l_b-l_t)*t; rx=r_t+(r_b-r_t)*t
        x=random.uniform(lx,rx)
        r=4+t*12
        shade='#00000022'
        a(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{r:.1f}" ry="{r*1.2:.1f}" fill="{shade}"/>')
# canal
a(f'<path d="M0 1500 H{W} V1800 H0Z" fill="url(#water)"/>')
for i in range(30):
    x=random.randint(0,W); y=random.randint(1530,1780); w=random.randint(60,180)
    a(f'<rect x="{x}" y="{y}" width="{w}" height="6" rx="3" fill="#ffffff" opacity=".35"/>')
# grass bank
a(f'<path d="M0 1490 Q600 1520 1200 1495 T{W} 1500 V1530 H0Z" fill="#2e7d32"/>')
# little boat
a('<g transform="translate(1700,1620)"><path d="M-140 0 H140 L100 60 H-100Z" fill="#ff7043"/><rect x="-5" y="-150" width="10" height="150" fill="#5b3a1e"/><path d="M5 -140 L110 -20 H5Z" fill="#fff"/></g>')
# ducks
for x,y in ((500,1650),(620,1700),(760,1640)):
    a(f'<g transform="translate({x},{y})"><ellipse rx="40" ry="22" fill="#fff"/><circle cx="32" cy="-24" r="16" fill="#fff"/><path d="M46 -26 l18 4 l-18 4z" fill="#ff9800"/></g>')
a('</svg>')
open('scene.svg','w').write('\n'.join(o))
