#!/usr/bin/env python3
"""解析 FOA/SIPRI《Nuclear Explosions 1945-1998》第4章逐次資料（pdftotext -layout 輸出）。
用法: pdftotext -layout nuke.pdf nuke.txt && python3 parse_foa.py nuke.txt out_dir
輸出: parsed.json（全部列）、issues.json（OCR 修正與待查列）"""
import re, sys, json, collections

COUNTRIES = {'USA','USSR','UK','FRANCE','CHINA','INDIA','PAKIST'}
TYPE_RE = re.compile(r'^(ATMOSPH|AIRDROP|BALLOON|ROCKET|TOWER|BARGE|WATERSURFACE|SURFACE|CRATER|UW|UG|SHAFT|TUNNEL|GALLERY|MINE|SHIP|SHAFT/\w+|TUNNEL/\w+|UG/\w+)$')
NUMFIX = str.maketrans({'Q':'0','o':'0','O':'0','l':'1','I':'1','i':'1','|':'1','S':'5','s':'5','B':'8',',':'.'})

def num(tok):
    """OCR 修正後轉浮點；回傳 (值, 是否修正過)"""
    t = tok.strip()
    try:
        return float(t), False
    except ValueError:
        pass
    t2 = t.translate(NUMFIX)
    try:
        return float(t2), True
    except ValueError:
        return None, True

def looks_num(tok):
    return re.fullmatch(r'[-+]?[0-9oOlIiQ|]*\.?[0-9oOlIiQ]+', tok) is not None

import difflib
TYPES = ['ATMOSPH','AIRDROP','BALLOON','ROCKET','TOWER','BARGE','WATERSURFACE','SURFACE','CRATER','UW','UG','SHAFT','TUNNEL','GALLERY','MINE','SHIP','SPACE']
CTY_LIST = sorted(COUNTRIES)

def fuzzy_country(t):
    if t in COUNTRIES: return t, False
    m = difflib.get_close_matches(t.strip('.').upper(), CTY_LIST, n=1, cutoff=0.6)
    return (m[0], True) if m else (None, False)

def fuzzy_type(t):
    base = t.split('/')[0]
    suffix = t[len(base):]
    if base in TYPES: return t, False
    m = difflib.get_close_matches(base, TYPES, n=1, cutoff=0.7)
    return ((m[0]+suffix), True) if m else (None, False)

def normalize(s):
    s = re.sub(r'(\d{5,6}\.)\s+(\d)\b', r'\1\2', s)                 # "190000. 0"
    s = re.sub(r'^(\d{6}\s+\S+\s+\d{2})\s+(\d{3})\b', r'\1\2', s)    # ID "63 011"
    s = re.sub(r'(?<=\s)[:.](?=\s)', '', s)                          # 孤立的 : .
    s = s.replace('WATER SU', 'WATERSU')
    return s

VALID_PURPOSE = {'WR','WE','SE','PNE','SAM','FMS','ME','COMBAT','TRANSP'}
TAIL_RE = re.compile(r"[Fx\d'\\\"`.,;:*]*")

def parse(path):
    rows, issues, skipped = [], [], []
    lines = open(path, encoding='utf-8', errors='replace').read().replace('\f','').split('\n')
    start = next(i for i, l in enumerate(lines) if l.startswith('4.   DATA ON NUCLEAR EXPLOSIONS'))
    start = next(i for i in range(start+1, len(lines)) if lines[i].startswith('Date '))
    end = next(i for i in range(start, len(lines)) if lines[i].startswith('Appendix 1') or lines[i].strip().startswith('APPENDIX'))
    for ln in range(start+1, end):
        raw = lines[ln]
        s = normalize(raw.strip())
        if not s: continue
        tok = s.split()
        if not re.fullmatch(r'[0-9OSIl]{6}', tok[0]) or not re.fullmatch(r'\d{5}', tok[2] if len(tok) > 2 else ''):
            continue
        fixes = []
        try:
            date, time, idn = tok[0], tok[1], tok[2]
            if not re.fullmatch(r'\d{6}', date):   # OCR 日期：S→5 等；年份以 ID 前兩碼為準
                d2 = date.translate(NUMFIX)
                date = idn[:2] + d2[2:]
                fixes.append(('date', tok[0], date))
            cty, cf = fuzzy_country(tok[3])
            if not re.fullmatch(r'\d{5}', idn) or cty is None:
                raise ValueError('bad id/country')
            if cf: fixes.append(('country', tok[3], cty))
            si = next(i for i in range(4, len(tok)-4) if re.fullmatch(r'[A-Z]{3}', tok[i]) and looks_num(tok[i+1]) and looks_num(tok[i+2]))
            region = ' '.join(tok[4:si]); src = tok[si]
            lat, f1 = num(tok[si+1]); lon, f2 = num(tok[si+2])
            if f1: fixes.append(('lat', tok[si+1], lat))
            if f2: fixes.append(('lon', tok[si+2], lon))
            k = si+3; nums = []
            while k < len(tok):
                t = tok[k].replace(':', '.').replace('Q', '0').replace('S.', '5.')
                if looks_num(t) or t == '.':
                    v, f = num(t); nums.append(v)
                    if f: fixes.append(('num', tok[k], v))
                    k += 1
                else:
                    break
            mb, ms, dep = (nums + [None]*3)[:3]
            ys = nums[3:]
            yl = ys[0] if len(ys) > 0 else None
            yu = ys[1] if len(ys) > 1 else yl
            rest = tok[k:]
            purpose = rest[0]; rest = rest[1:]
            if purpose not in VALID_PURPOSE and purpose.split('/')[0] not in VALID_PURPOSE:
                pf = difflib.get_close_matches(purpose, sorted(VALID_PURPOSE), n=1, cutoff=0.4)
                fixes.append(('purpose', purpose, pf[0] if pf else 'WR'))
                purpose = pf[0] if pf else 'WR'
            ti = None
            for i, t in enumerate(rest):
                tt, tf = fuzzy_type(t)
                if tt and all(TAIL_RE.fullmatch(a) for a in rest[i+1:]):
                    ti = i; typ = tt
                    if tf: fixes.append(('type', t, tt))
                    break
            if ti is None: raise ValueError('no type')
            name = ' '.join(rest[:ti]); tail = ' '.join(rest[ti+1:])
            rows.append(dict(line=ln+1, date=date, time=time, id=idn, country=cty, region=region, src=src,
                lat=lat, lon=lon, mb=mb, ms=ms, depth=dep, yl=yl, yu=yu, purpose=purpose, name=name, type=typ, tail=tail, raw=raw.strip()))
            if fixes or None in (lat, lon):
                issues.append(dict(line=ln+1, id=idn, fixes=fixes, raw=raw.strip()))
        except Exception as e:
            skipped.append((ln+1, raw, str(e)))
    return rows, issues, skipped

if __name__ == '__main__':
    rows, issues, skipped = parse(sys.argv[1])
    out = sys.argv[2]
    json.dump(rows, open(out+'/parsed.json','w'), ensure_ascii=False)
    json.dump(dict(issues=issues, skipped=skipped), open(out+'/issues.json','w'), ensure_ascii=False, indent=1)
    c = collections.Counter(r['country'] for r in rows)
    print(len(rows), dict(c), 'issues', len(issues), 'skipped', len(skipped))
