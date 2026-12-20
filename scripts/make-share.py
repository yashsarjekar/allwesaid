"""Draws the picture shown when someone shares a link to the site: 1200 x 630, the example cover and one line.
Run once after changing the cover: .venv/bin/python scripts/make-share.py (needs Pillow and the fonts from `npm run assets`)."""
from PIL import Image, ImageDraw, ImageFont

W, H, INK, SUN, CREAM = 1200, 630, (44, 26, 64), (255, 181, 46), (250, 243, 232)
img = Image.new("RGB", (W, H), INK)
cover = Image.open("public/pictures/cover.webp").convert("RGB")
ch = 520
cover = cover.resize((round(cover.width * ch / cover.height), ch), Image.LANCZOS)
shadow = Image.new("RGB", cover.size, (24, 12, 36))
img.paste(shadow, (98, 69))
img.paste(cover, (86, 55))

d = ImageDraw.Draw(img)
big, small = ImageFont.truetype("public/fonts/latin-bold.ttf", 66), ImageFont.truetype("public/fonts/latin.ttf", 32)
x = 86 + cover.width + 70
d.text((x, 150), "Your WhatsApp", font=big, fill=CREAM)
d.text((x, 228), "chat, as a book", font=big, fill=SUN)
d.text((x, 340), "Photos, emoji and Hindi in place.", font=small, fill=CREAM)
d.text((x, 386), "Read every page free.", font=small, fill=CREAM)
d.text((x, 480), "All We Said", font=ImageFont.truetype("public/fonts/latin-bold.ttf", 34), fill=SUN)
img.save("public/pictures/share.jpg", quality=86, optimize=True, progressive=True)
print("public/pictures/share.jpg", img.size)
