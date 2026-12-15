#!/usr/bin/env python3
"""Tag every local script in the SCRAPPERS pages with a hash of its contents (?v=...), so after an
update a browser never runs a new page with an old cached script. Run before each deploy."""
import hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent / 'scrappers'
for page in ('index.html', 'tune.html'):
    p = root / page
    html = p.read_text()
    def tag(m):
        name = m.group(2)
        f = root / name
        if not f.exists():
            return m.group(0)
        v = hashlib.sha1(f.read_bytes()).hexdigest()[:10]
        return f'{m.group(1)}{name}?v={v}{m.group(3)}'
    html = re.sub(r'(<script src=")([\w.-]+\.js)(?:\?v=\w+)?(")', tag, html)
    p.write_text(html)
    print(page, 'stamped')
