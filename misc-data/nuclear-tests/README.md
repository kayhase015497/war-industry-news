# 全球核試爆資料（FOA／SIPRI《Nuclear Explosions 1945-1998》）

重現方式：
```
pdftotext -layout nuke.pdf nuke.txt
python3 scripts/parse_foa.py nuke.txt <工作目錄>     # → parsed.json、issues.json
python3 scripts/build_dataset.py <工作目錄>/parsed.json data   # → data/tests.json、tests.csv、validation.json
```
驗證結果見 `data/validation.json`（各國總數、大氣層／地下分項對照 PDF 第2章總表）。
