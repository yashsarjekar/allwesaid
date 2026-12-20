# Rewrites any invisible character in the source as a visible \uXXXX escape.
import sys, unicodedata
for p in sys.argv[1:]:
    s = open(p, encoding='utf-8', newline='').read()
    o = ''.join('\\u%04x' % ord(c) if (unicodedata.category(c) in ('Cf', 'Cc', 'Zl', 'Zp') and c not in '\n\t') or c in '  ️︀￼' else c for c in s)
    if o != s: open(p, 'w', encoding='utf-8', newline='').write(o); print('fixed', p, sum(a != b for a, b in zip(s, o)) and '')
