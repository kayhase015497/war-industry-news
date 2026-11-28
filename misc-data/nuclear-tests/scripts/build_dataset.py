#!/usr/bin/env python3
"""由 parse_foa.py 的 parsed.json 產生乾淨資料集與驗證報告。
用法: python3 build_dataset.py parsed.json ../data
輸出: tests.json / tests.csv / validation.json"""
import json, sys, csv, collections, math, statistics, re

ZH = {'USA':'美國','USSR':'蘇聯／俄羅斯','UK':'英國','FRANCE':'法國','CHINA':'中國','INDIA':'印度','PAKIST':'巴基斯坦'}
# 與 PDF 第2章總表對照（總數；a=大氣層/水下，u=地下）
PDF_TOTAL = {'USA':1032,'USSR':715,'UK':45,'FRANCE':210,'CHINA':45,'INDIA':3,'PAKIST':2}
PDF_AU = {'USA':(217,815),'USSR':(219,496),'UK':(21,24),'FRANCE':(50,160),'CHINA':(23,22),'INDIA':(0,3),'PAKIST':(0,2)}
# PDF 的「大氣層(a)」含水下；CRATER（淺埋爆坑試爆）PDF 歸地下(u)，已用 PDF 年度總表驗證
ATM = {'ATMOSPH','AIRDROP','BALLOON','ROCKET','TOWER','BARGE','WATERSURFACE','SURFACE','UW','SHIP','SPACE'}

def year(d):
    yy = int(d[:2]); return (1900 if yy >= 45 else 2000) + yy

def hav(a, b):
    R=6371; p1,l1,p2,l2 = map(math.radians,[a[0],a[1],b[0],b[1]])
    h = math.sin((p2-p1)/2)**2 + math.cos(p1)*math.cos(p2)*math.sin((l2-l1)/2)**2
    return 2*R*math.asin(math.sqrt(h))

COORD_OVERRIDE = {   # 已確認的 OCR 斷字錯誤：'3 7.100'、'-13 9.000'、PDF 原列 -116 屬誤植
    '81001': dict(lat=37.1, lon=-116.0, mb=5.6, ms=0.0, depth=0.564, yl=20.0, yu=150.0), '81020': dict(lon=-139.0), '80055': dict(lon=-139.0),
}
COORD_EST = {'62162','68083','78005'}   # 座標明顯錯置／殘缺 → 改用同場址座標，並標示「推定」
PURPOSE_RE = re.compile(r'^([0-9.,;:\\\'`\s()JQ-]*?)\b(WR|WE|SE|PNE|SAM|FMS|ME)\b\s*(.*)$')

def repair_row(r):
    """yield 下限欄被 OCR 破壞時，名稱欄會混入數字；回填 yield 並還原名稱"""
    nm = r['name']
    m = PURPOSE_RE.match(nm) if re.search(r'\d', nm.split(' ')[0] if nm else '') or nm.startswith('0 ') else None
    if m and (r['yl'] is None or re.search(r'\d+\.\d', nm)):
        nums = re.findall(r'\d+\.?\d*', m.group(1))
        if nums:
            yu = float(nums[-1])
            r['yu'] = yu
            r['yl'] = 0.0 if yu == 20.0 and r['type'] not in ('ATMOSPH','TOWER','AIRDROP','SURFACE','BALLOON') else yu
        r['name'] = m.group(3).strip()
    elif r['yl'] is None:
        r['yl'] = r['yu'] = None
    return r

DPRK = [  # 補充資料（非 PDF 來源）：地震學估算，誤差大
    ('2006-10-09','01:35:28',41.294,129.094,4.3,0.5,0.8,0.7,1),
    ('2009-05-25','00:54:43',41.311,129.029,4.7,2,6,3,2),
    ('2013-02-12','02:57:51',41.299,129.004,5.1,6,16,10,3),
    ('2016-01-06','01:30:00',41.300,129.047,5.1,6,10,10,4),
    ('2016-09-09','00:30:01',41.287,129.078,5.3,10,30,25,5),
    ('2017-09-03','03:30:01',41.343,129.036,6.3,140,250,150,6),
]

def main(src, outdir):
    rows = [repair_row(r) for r in json.load(open(src))]
    for r in rows:
        r.update(COORD_OVERRIDE.get(r['id'], {}))
    out, flags = [], []
    for r in rows:
        y = year(r['date']); mo = int(r['date'][2:4]); da = int(r['date'][4:6])
        base = r['type'].split('/')[0]
        cat = 'atm' if base in ATM else 'ug'
        yl, yu = r['yl'] or 0.0, r['yu'] if r['yu'] is not None else (r['yl'] or 0.0)
        y_mean = (yl + yu) / 2
        salvo = None
        t = r['tail'].replace('F','').replace('x','').strip()
        if t.isdigit(): salvo = int(t)
        hms = r['time']
        out.append(dict(id=r['id'], date=f"{y:04d}-{mo:02d}-{da:02d}", time_gmt=hms, country=r['country'], country_zh=ZH[r['country']],
            region=r['region'], source=r['src'], lat=r['lat'], lon=r['lon'], mb=r['mb'], ms=r['ms'], depth_km=r['depth'],
            yield_low_kt=yl, yield_up_kt=yu, yield_kt=round(y_mean,4), purpose=r['purpose'], name=r['name'], type=r['type'],
            category=cat, salvo_n=salvo, footnote=('F' in r['tail']), pdf_line=r['line']))
    # 座標補齊：0,0／缺／推定列 → 同 (國家, 場址) 其他列座標的中位數
    reg = collections.defaultdict(list)
    for o in out:
        if o['lat'] is not None and not (o['lat'] == 0 and o['lon'] == 0) and o['id'] not in COORD_EST:
            reg[(o['country'], o['region'])].append((o['lat'], o['lon']))
    for o in out:
        o['coord_est'] = False
        if o['lat'] is None or (o['lat'] == 0 and o['lon'] == 0) or o['id'] in COORD_EST:
            pts = reg.get((o['country'], o['region']))
            if pts:
                o['lat'] = round(statistics.median(p[0] for p in pts), 3); o['lon'] = round(statistics.median(p[1] for p in pts), 3)
                o['coord_est'] = True
            else:
                o['lat'] = o['lon'] = None
    # 驗證 1：各國總數
    c = collections.Counter(o['country'] for o in out)
    au = collections.Counter((o['country'], o['category']) for o in out)
    ver = {}
    for k, v in PDF_TOTAL.items():
        ver[k] = dict(pdf=v, parsed=c[k], diff=c[k]-v, atm_pdf=PDF_AU[k][0], atm=au[(k,'atm')], ug_pdf=PDF_AU[k][1], ug=au[(k,'ug')])
    total = dict(pdf=2052, parsed=len(out))
    # 驗證 2：座標離群（同 region 中位數 > 800 km，或 0,0）
    byreg = collections.defaultdict(list)
    for o in out: byreg[(o['country'], o['region'])].append(o)
    for key, lst in byreg.items():
        pts = [(o['lat'], o['lon']) for o in lst if o['lat'] is not None and not (o['lat']==0 and o['lon']==0)]
        if not pts: continue
        mlat = statistics.median(p[0] for p in pts); mlon = statistics.median(p[1] for p in pts)
        for o in lst:
            if o['lat'] is None or (o['lat']==0 and o['lon']==0):
                flags.append(dict(id=o['id'], date=o['date'], why='座標缺漏、無同場址可推定', name=o['name'], region=o['region']))
            elif hav((o['lat'],o['lon']),(mlat,mlon)) > 800:
                flags.append(dict(id=o['id'], date=o['date'], why='座標離同場址中位數 >800 km', name=o['name'], region=o['region'], lat=o['lat'], lon=o['lon']))
    dprk = [dict(id=f'KP{n:02d}', date=d, time_gmt=t.replace(':',''), country='DPRK', country_zh='北韓', region='PUNGGYE-RI', source='估計值',
                 lat=la, lon=lo, mb=mb, ms=None, depth_km=None, yield_low_kt=a, yield_up_kt=b, yield_kt=c, purpose='WR', name=f'第{n}次', type='UG', category='ug',
                 salvo_n=None, footnote=False, pdf_line=None, coord_est=False, supplement=True) for d, t, la, lo, mb, a, b, c, n in DPRK]
    for o in out: o['supplement'] = False
    json.dump(out + dprk, open(outdir+'/tests.json','w'), ensure_ascii=False, separators=(',',':'))
    with open(outdir+'/tests.csv','w',newline='',encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=list((out+dprk)[0].keys())); w.writeheader(); w.writerows(out+dprk)
    json.dump(dict(total=total, by_country=ver, coord_flags=flags), open(outdir+'/validation.json','w'), ensure_ascii=False, indent=1)
    print('total', total)
    for k, v in ver.items(): print(k, v)
    print('coord flags', len(flags))
    for f_ in flags: print(f_)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
