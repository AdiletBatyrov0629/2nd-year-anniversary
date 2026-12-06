from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

PUBLIC = Path(__file__).resolve().parents[1] / "public"
NEAREST = Image.Resampling.NEAREST

def cat(draw, x, y, color, shade):
    for box, tint in [
        ((0, 4, 26, 23), shade), ((2, 5, 24, 20), color),
        ((2, 0, 8, 8), color), ((18, 0, 24, 8), color),
        ((4, 3, 6, 7), "#d69599"), ((20, 3, 22, 7), "#d69599"),
        ((5, 10, 9, 14), "#f3bd5c"), ((17, 10, 21, 14), "#f3bd5c"),
        ((7, 10, 9, 14), "#211a25"), ((19, 10, 21, 14), "#211a25"),
        ((7, 10, 7, 10), "#fff4de"), ((19, 10, 19, 10), "#fff4de"),
        ((8, 16, 18, 20), "#f2e7d3"), ((12, 15, 14, 16), "#ce8591"),
        ((2, 21, 7, 24), shade), ((19, 21, 24, 24), shade)
    ]:
        left, top, right, bottom = box
        draw.rectangle((x + left, y + top, x + right, y + bottom), fill=tint)

icon = Image.new("RGB", (36, 36), "#14111a")
cat(ImageDraw.Draw(icon), 5, 5, "#927e9a", "#54435f")
icon.resize((180, 180), NEAREST).save(PUBLIC / "apple-touch-icon.png")

cover = Image.new("RGB", (240, 126), "#14111a")
d = ImageDraw.Draw(cover)
d.rectangle((6, 6, 233, 119), fill="#1f1929", outline="#6c4a49")
d.rectangle((9, 9, 230, 116), outline="#382b40")
for x,y in [(126,31), (143,38), (152,21), (205,28), (217,48), (137,78), (221,79), (205,89), (173,106)]:
    d.point((x,y), fill="#c4a08b")
d.polygon([(121,77),(179,61),(224,77),(200,94),(167,108),(143,96)], fill="#4c3a6b")
d.polygon([(121,77),(179,60),(224,76),(164,91)], fill="#697653")
d.polygon([(121,77),(164,91),(167,108),(141,97)], fill="#3f3054")
d.polygon([(164,91),(224,76),(198,96),(167,108)], fill="#594678")
d.rectangle((143, 89, 146, 99), fill="#4f3b68")
d.rectangle((188, 91, 193, 103), fill="#594678")
cat(d, 137, 53, "#8d7999", "#503e58")
cat(d, 182, 48, "#bb774e", "#784631")
d.rectangle((170, 80, 183, 82), fill="#a27c6a")
d.rectangle((173, 73, 180, 80), fill="#ce6d38")
d.rectangle((175, 68, 178, 79), fill="#ef9a3e")
d.rectangle((176, 74, 179, 79), fill="#f9cf73")
for x,y,tint in [(173,60,"#f3bd5c"),(179,64,"#f3bd5c"),(181,54,"#d89638"),(210,66,"#7cd9b8"),(129,65,"#7cd9b8")]:
    d.rectangle((x,y,x+1,y+1),fill=tint)

def font(size):
    for name in ("C:/Windows/Fonts/consolab.ttf", "DejaVuSansMono-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)

d.text((20, 24), "7 ДЕКАБРЯ", font=font(8), fill="#7cd9b8")
d.text((18, 32), "03:11", font=font(32), fill="#f3bd5c")
d.text((20, 68), "ОСТРОВ СНЭКОВ", font=font(11), fill="#f2e7d3")
d.line((20, 89, 104, 89), fill="#8b6458")
d.text((20, 95), "2 ГОДА", font=font(8), fill="#c0aebd")
cover.resize((1200, 630), NEAREST).save(PUBLIC / "og-cover.png", optimize=True)
