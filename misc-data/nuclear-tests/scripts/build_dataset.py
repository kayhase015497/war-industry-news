#!/usr/bin/env python3
"""由 parse_foa.py 的 parsed.json 產生乾淨資料集與驗證報告。
用法: python3 build_dataset.py parsed.json ../data
輸出: tests.json / tests.csv / validation.json"""
import json, sys, csv, collections, math, statistics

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

def main(src, outdir):
    rows = json.load(open(src))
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
                flags.append(dict(id=o['id'], date=o['date'], why='座標為 0,0 或缺', name=o['name'], region=o['region']))
            elif hav((o['lat'],o['lon']),(mlat,mlon)) > 800:
                flags.append(dict(id=o['id'], date=o['date'], why='座標離同場址中位數 >800 km', name=o['name'], region=o['region'], lat=o['lat'], lon=o['lon']))
    json.dump(out, open(outdir+'/tests.json','w'), ensure_ascii=False, separators=(',',':'))
    with open(outdir+'/tests.csv','w',newline='',encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
    json.dump(dict(total=total, by_country=ver, coord_flags=flags), open(outdir+'/validation.json','w'), ensure_ascii=False, indent=1)
    print('total', total)
    for k, v in ver.items(): print(k, v)
    print('coord flags', len(flags))
    for f_ in flags: print(f_)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
