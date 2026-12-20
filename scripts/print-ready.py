"""Last step before sending a book to the printer.

Turns the photos into printing inks, then checks both files against Pothi's published rules.
Needs Python with: pip install pymupdf pillow

    python scripts/print-ready.py book.pdf book-cover.pdf out-folder [--profile colour.icc] [--binding hard]

Writes out-folder/inside.pdf and out-folder/cover.pdf. Ends with an error if any check fails.
"""
import argparse, io, pathlib, re, sys
import pymupdf
from PIL import Image, ImageCms

MAC = '/System/Library/ColorSync/Profiles/Generic CMYK Profile.icc'
EDGE = {'hard': (0.787, 6.106, 8.664, 0.157), 'soft': (0.2, 5.83, 8.27, 0.0)}


def photos_to_ink(doc, profile):
    change = ImageCms.buildTransform(ImageCms.createProfile('sRGB'), profile, 'RGB', 'CMYK', renderingIntent=ImageCms.Intent.PERCEPTUAL,
                                     flags=ImageCms.Flags.BLACKPOINTCOMPENSATION)
    done = 0
    for x in range(1, doc.xref_length()):
        if doc.xref_get_key(x, 'Subtype')[1] != '/Image' or doc.xref_get_key(x, 'ColorSpace')[1] != '/DeviceRGB':
            continue
        pic = Image.open(io.BytesIO(doc.xref_stream_raw(x))).convert('RGB')
        # The largest photo on a page is under 3.5 inches, so 1100 dots is still over 300 per inch.
        pic.thumbnail((1100, 1100), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        ImageCms.applyTransform(pic, change).save(out, 'JPEG', quality=90)
        doc.update_stream(x, out.getvalue(), new=False, compress=False)
        doc.xref_set_key(x, 'Width', str(pic.width)); doc.xref_set_key(x, 'Height', str(pic.height))
        doc.xref_set_key(x, 'Filter', '/DCTDecode')
        doc.xref_set_key(x, 'ColorSpace', '/DeviceCMYK')
        doc.xref_set_key(x, 'Decode', '[1 0 1 0 1 0 1 0]')  # JPEGs store ink upside down: 0 means full ink
        done += 1
    return done


def check(inside, cover, binding):
    bad, notes = [], []
    near = lambda a, b: abs(a - b) < 0.02
    n = len(inside)
    if n % 2:
        bad.append(f'{n} pages inside. It must be an even number.')
    for i, p in enumerate(inside):
        w, h = p.rect.width / 72, p.rect.height / 72
        if not (near(w, 5.827) and near(h, 8.268)):
            bad.append(f'Page {i + 1} is {w:.2f} x {h:.2f} inches, not A5.')
    edge, w, h, base = EDGE[binding]
    want = (2 * edge + 2 * w + base + 0.001968 * n, 2 * edge + h)
    got = (cover[0].rect.width / 72, cover[0].rect.height / 72)
    if len(cover) != 1 or not (near(got[0], want[0]) and near(got[1], want[1])):
        bad.append(f'Cover is {got[0]:.3f} x {got[1]:.3f} inches. {n} pages need {want[0]:.3f} x {want[1]:.3f}.')
    for name, d in (('Inside', inside), ('Cover', cover)):
        for x in range(1, d.xref_length()):
            o = d.xref_object(x, compressed=True)
            if '/DeviceRGB' in o:
                bad.append(f'{name}: something still uses screen colours.')
            if re.search(r'/(ca|CA) (0|\.)|/SMask', o):
                bad.append(f'{name}: something is see-through.')
            if ('/Subtype/Form' in o or '/Contents' in o) and '/Image' not in o:
                data = b''.join(d.xref_stream(int(r)) or b'' for r in re.findall(r'/Contents (\d+) 0 R', o)) if '/Contents' in o else d.xref_stream(x) or b''
                if re.search(rb'[\d.] (rg|RG)\b|\bgs\b', data):
                    bad.append(f'{name}: a drawing still uses screen colours or is see-through.')
        for f in {f for p in d for f in p.get_fonts()}:
            if f[1] == 'n/a':
                bad.append(f'{name}: font {f[3]} is not included in the file.')
    low = []
    for i, p in enumerate(inside):
        for info in p.get_image_info():
            x0, _, x1, _ = info['bbox']
            dpi = info['width'] / ((x1 - x0) / 72)
            if dpi < 200:
                low.append((i + 1, round(dpi)))
    if low:
        notes.append(f'{len(low)} photos may look soft in print, for example page {low[0][0]} at {low[0][1]} dots per inch.')
    return sorted(set(bad)), notes


def main():
    a = argparse.ArgumentParser()
    a.add_argument('inside'); a.add_argument('cover'); a.add_argument('out')
    a.add_argument('--profile', default=MAC); a.add_argument('--binding', default='hard', choices=EDGE)
    a = a.parse_args()
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    files = {}
    for name, path in (('inside', a.inside), ('cover', a.cover)):
        d = pymupdf.open(path); changed = photos_to_ink(d, a.profile)
        d.save(out / f'{name}.pdf'); d.close()
        files[name] = pymupdf.open(out / f'{name}.pdf')
        print(f'{name}.pdf: {len(files[name])} pages, {changed} photos changed to ink, {(out / f"{name}.pdf").stat().st_size / 1e6:.1f} MB')
    bad, notes = check(files['inside'], files['cover'], a.binding)
    for x in notes:
        print('Note:', x)
    for x in bad:
        print('PROBLEM:', x)
    print('Ready to send.' if not bad else 'Do not send these files yet.')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
