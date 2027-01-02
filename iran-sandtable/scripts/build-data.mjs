// 沙盤內容與動畫腳本：改這個檔案後 npm run build
import fs from 'node:fs';
const gulf = JSON.parse(fs.readFileSync(new URL('gulf.json', import.meta.url), 'utf8'));
const tables = [
  { slug: 'all', region: [20.5, 32.5, 40.2, 62.5] },
  { slug: 'gulf', region: [21.8, 45.0, 31.2, 58.6] },
  { slug: 'levant', region: [29.3, 33.4, 33.9, 39.4] }
].map(t => ({ ...t, table: true }));
const APPROX = ' ⚠️ 座標為概略位置。', CLAIM = ' ⚠️ 伊朗單方說法，未經獨立證實。';
const P = {   // id: [緯度, 經度, 名稱, 類型, 標籤, 說明, 來源]
  mashhad: [36.30, 59.61, '馬什哈德', 'confirmed', '💥 美以打擊', '最高領袖穆吉塔巴．哈米尼的地下掩體遭打擊；《紐約時報》與Axios等報導，革命衛隊司令瓦希迪當時在場。兩人狀況未獲確認。' + APPROX, 'Iran International、紐約時報、Axios'],
  tehran: [35.69, 51.39, '德黑蘭', 'confirmed', '💥 美以打擊', '第一副總統阿雷夫、國會議長卡利巴夫、司法總監埃傑伊、內政部長莫梅尼的住所據報遭打擊；鄰近的卡拉季也傳出爆炸。' + APPROX, '伊朗媒體'],
  fordow: [34.885, 50.996, '福多核設施', 'confirmed', '☢️ 核設施遭打擊', '伊朗原子能組織稱無輻射外洩風險。', '伊朗原子能組織'],
  isfahan: [32.65, 51.67, '伊斯法罕', 'confirmed', '💥 傳出爆炸', '1月2日凌晨傳出爆炸的城市之一。' + APPROX, '半島電視台'],
  nojeh: [35.21, 48.65, '諾傑空軍基地', 'confirmed', '💥 周邊遭打擊', '位於哈馬丹省，據報基地周邊遭打擊。', '伊朗媒體'],
  sanandaj: [35.31, 47.0, '薩南達季石化廠', 'confirmed', '💥 遭打擊', '據報石化廠遭打擊。⚠️ 標在薩南達季市區，非廠區精確位置。', '伊朗媒體'],
  tabriz: [38.08, 46.29, '大不里士', 'confirmed', '💥 傳出爆炸', '1月2日凌晨傳出爆炸的城市之一。' + APPROX, '伊朗媒體'],
  ahvaz: [31.32, 48.67, '阿瓦士', 'confirmed', '💥 傳出爆炸', '1月2日凌晨傳出爆炸的城市之一。' + APPROX, '伊朗媒體'],
  shiraz: [29.59, 52.58, '設拉子', 'confirmed', '💥 傳出爆炸', '1月2日凌晨傳出爆炸的城市之一。' + APPROX, '伊朗媒體'],
  farsi: [27.993, 50.172, '法爾西島', 'confirmed', '💣 GBU-43「炸彈之母」', '革命衛隊海軍前哨，位於布什爾西南約120公里。美軍中央司令部證實對一座伊朗島嶼投下GBU-43，但未公布島名；美國官員向福斯新聞證實是法爾西島，影像比對結果也相符。', '美軍中央司令部、福斯新聞、The War Zone'],
  palmachim: [31.90, 34.69, '帕勒馬希姆基地', 'capital', '🎯 伊朗聲稱擊中', '伊朗媒體列出的以色列目標之一。' + CLAIM, 'IRNA、Tasnim、Fars'],
  haifa: [32.82, 35.0, '海法', 'capital', '🎯 伊朗聲稱擊中', '伊朗媒體稱擊中海法的基地與國防工業、國防部相關設施。⚠️ 標在市區，非設施位置。' + CLAIM, 'IRNA、Tasnim、Fars'],
  jordan: [31.75, 36.75, '約旦領空', 'possible', '🛡️ 攔截7枚', '約旦軍方稱攔截7枚進入領空的飛彈。⚠️ 攔截位置為示意。', '約旦軍方'],
  kharj: [24.06, 47.58, '哈吉', 'possible', '🛡️ 攔截5枚', '沙烏地國防部稱攔截並摧毀5枚射向哈吉的彈道飛彈；伊朗則聲稱擊中哈吉的美軍基地。⚠️ 攔截位置為示意。', '沙烏地國防部、伊朗媒體'],
  salem: [29.35, 47.52, '阿里薩勒姆基地', 'capital', '🎯 伊朗聲稱擊中', '伊朗聲稱擊中科威特境內這座基地的雷達；科威特已啟動防空。' + CLAIM, '伊朗媒體'],
  minhad: [25.03, 55.37, '明哈德基地', 'capital', '🎯 伊朗聲稱擊中', '伊朗媒體列出的阿聯目標之一。' + CLAIM, '伊朗媒體'],
  liwa: [23.13, 53.77, '利瓦', 'capital', '🎯 伊朗聲稱擊中', '伊朗媒體列出的阿聯目標之一。⚠️ 標在利瓦綠洲一帶，非基地精確位置。' + CLAIM, '伊朗媒體'],
  sirabu: [25.23, 54.22, '西爾阿布努艾爾島', 'capital', '🎯 伊朗聲稱擊中', '伊朗聲稱擊中島上的薩德系統、電子戰設施與油槽。' + CLAIM, '伊朗媒體'],
  dubai: [25.27, 55.30, '杜拜', 'possible', '⚠️ 攔截碎片致1死2傷', '防空攔截碎片擊中建築物，1名印度籍人士死亡、2人受傷。' + APPROX, '阿聯官方、Gulf News'],
  doha: [25.29, 51.53, '卡達', 'possible', '🛡️ 啟動防空', '卡達啟動防空並發布警報。⚠️ 標在杜哈。', '綜合報導']
};
const loc = k => { const [la, lo, nameLocal, type, tag, desc, source] = P[k]; return { k, latlng: [la, lo], nameLocal, type, tag, desc, source }; };
const at = k => P[k].slice(0, 2), BLUE = '#58b4ff', RED = '#ff3d1f';
// 美以打擊：正上方低空落下，不畫來向（起飛基地與航線未公布）
const drop = (ks, t0, gap, o = {}) => ks.map((k, i) => ({ kind: 'drop', to: at(k), color: BLUE, t: t0 + i * gap, d: 1.5, end: 'hit', ...o }));
// 伊朗反擊：共用單一示意起點
const arc = (from, to, t, end, o = {}) => ({ kind: 'arc', from, to, color: RED, t, d: 3.2, end, ...o });
const IR = [33.4, 52.2], salvo = (from, k, n, t, gap, spread, o = {}) => Array.from({ length: n }, (_, i) => { const a = i - (n - 1) / 2; return arc(from, [P[k][0] + a * spread * 0.55, P[k][1] + a * spread], t + i * gap, 'intercept', o); });
const maps = [
  { slug: 'strike', tb: 'all', label: '美以空襲', time: '伊朗時間1月2日凌晨', dur: 13,
    text: '美國與以色列再度聯合空襲伊朗，以色列稱「真聯盟行動」，美方延續「史詩怒火行動」。攻擊波及至少27省，鎖定高層官員、福多核設施、飛彈發射場與防空系統。',
    marks: ['mashhad', 'tehran', 'fordow', 'isfahan', 'nojeh', 'sanandaj', 'tabriz', 'ahvaz', 'shiraz', 'farsi'],
    fx: [...drop(['tehran', 'mashhad', 'fordow', 'isfahan', 'nojeh', 'tabriz', 'sanandaj', 'ahvaz', 'shiraz', 'farsi'], 0.3, 0.55), ...drop(['tehran', 'mashhad', 'fordow'], 6.6, 0.5)] },
  { slug: 'moab', tb: 'gulf', label: '炸彈之母', time: '伊朗時間1月2日凌晨', dur: 10, focus: ['farsi', 0.62],
    text: '美軍在波斯灣對一座革命衛隊據點投下GBU-43「炸彈之母」。中央司令部稱該島被用來威脅荷莫茲海峽航運，但未公布島名；美國官員指是法爾西島。',
    marks: ['farsi', 'shiraz'], fx: [{ kind: 'drop', to: at('farsi'), color: BLUE, t: 1.2, d: 2.6, end: 'hit', w: 2.4, big: 2.6 }] },
  { slug: 'counter', tb: 'all', label: '伊朗反擊', time: '遇襲約10分鐘後', dur: 14,
    text: '伊朗稱遇襲10分鐘內就展開回應。革命衛隊啟動「明確勝利」行動，以彈道飛彈與無人機攻擊以色列和波灣的美軍目標；正規軍則啟動「黎明」無人機行動。',
    marks: ['palmachim', 'haifa', 'jordan', 'kharj', 'salem', 'minhad', 'liwa', 'sirabu', 'doha'],
    fx: [arc(IR, at('haifa'), 0.3, 'claim'), arc(IR, at('palmachim'), 0.8, 'claim'), ...salvo(IR, 'jordan', 7, 1.2, 0.3, 0.42), arc(IR, at('salem'), 2.6, 'claim', { d: 2.4 }), ...salvo(IR, 'kharj', 5, 3.2, 0.3, 0.42, { d: 2.8 }), arc(IR, at('sirabu'), 5.0, 'claim', { d: 2.6 }), arc(IR, at('minhad'), 5.4, 'claim', { d: 2.6 }), arc(IR, at('liwa'), 5.8, 'claim', { d: 2.8 })] },
  { slug: 'israel', tb: 'levant', label: '以色列與約旦', time: '1月2日', dur: 12,
    text: '以色列多地響起警報，鐵穹等防空系統運作。約旦軍方稱攔截7枚進入領空的飛彈。伊朗聲稱擊中帕勒馬希姆與海法，以色列與西方多稱成功攔截。',
    marks: ['palmachim', 'haifa', 'jordan'],
    fx: [...Array.from({ length: 7 }, (_, i) => ({ kind: 'in', from: [32.9 - i * 0.28, 39.2], to: [32.35 - i * 0.2, 36.3 + (i % 3) * 0.28], color: RED, t: 0.3 + i * 0.45, d: 2.2, end: 'intercept' })), { kind: 'in', from: [33.3, 39.2], to: at('haifa'), color: RED, t: 3.4, d: 2.8, end: 'claim' }, { kind: 'in', from: [32.6, 39.2], to: at('palmachim'), color: RED, t: 4.2, d: 2.8, end: 'claim' }] },
  { slug: 'gulf', tb: 'gulf', label: '波灣防空', time: '1月2日', dur: 14,
    text: '沙烏地稱攔截5枚射向哈吉的彈道飛彈；科威特、阿聯、卡達啟動防空。攔截碎片在杜拜擊中建築物，造成1死2傷。伊朗則聲稱擊中科威特與阿聯多處基地。',
    marks: ['kharj', 'salem', 'minhad', 'liwa', 'sirabu', 'dubai', 'doha'],
    fx: [...salvo([30.6, 52.0], 'kharj', 5, 0.3, 0.4, 0.3), arc([30.6, 52.0], at('salem'), 2.4, 'claim', { d: 2.4 }), arc([30.6, 52.0], at('sirabu'), 3.6, 'claim', { d: 2.8 }), arc([30.6, 52.0], at('minhad'), 4.2, 'claim', { d: 2.8 }), arc([30.6, 52.0], at('liwa'), 4.8, 'claim', { d: 3 }), arc([30.6, 52.0], [25.42, 55.2], 6.2, 'intercept', { d: 2.8 })] },
  { slug: 'oil', tb: 'gulf', label: '石油碼頭警告', time: '台灣時間1月2日晚間9時30分起', dur: 11,
    text: '伊朗警告，自德黑蘭時間1月2日下午5時（台灣時間晚間9時30分）起，油輪不得停靠波斯灣與阿曼灣的石油碼頭，違者將遭打擊。',
    marks: [], fx: [],
    polygons: [['波斯灣', 'persian gulf'], ['阿曼灣', 'gulf of oman']].filter(([, k]) => gulf[k]).map(([t, k]) => ({ points: gulf[k], fillColor: '#ff8a3d', fillOpacity: 0.26, borderColor: '#ffb066', borderWeight: 2, popup: { title: t + '（示意範圍）', tag: '🛢️ 伊朗警告油輪不得停靠', desc: '伊朗的警告針對波斯灣與阿曼灣的石油碼頭。⚠️ 水域以一般地理範圍示意，不是官方劃定的禁區。', source: 'Gulf News' } })) }
].map(m => ({ slug: m.slug, tb: m.tb, label: m.label, time: m.time, text: m.text, focus: m.focus && [...at(m.focus[0]), m.focus[1]], region: tables.find(t => t.slug === m.tb).region, table: true, detail: { dur: m.dur, fx: m.fx, locations: m.marks.map(loc), polygons: m.polygons || [], lines: [] } }));
const paragraphs = [
  '最高領袖穆吉塔巴．哈米尼與革命衛隊司令瓦希迪的狀況尚未確認。伊朗媒體報導，最高領袖駐國安會代表賈利利、最高國家安全委員會副秘書長巴格里．卡尼身亡。',
  '伊朗紅新月會主席稱，全國31省中至少27省遭到攻擊。伊朗官方相關媒體稱至少49人死亡。',
  '伊朗還聲稱擊中哈立德國王基地與薩德系統，並提到卡達、約旦、阿曼等地；因位置不明確，沒有標在圖上。敘利亞與伊拉克已關閉領空。',
  '⚠️ 伊朗的戰果多來自官媒，以色列與西方多稱成功攔截，命中與傷亡細節大多未獲獨立證實。資訊截至台灣時間1月2日下午。'
];
const sources = ['張威翔製作', '半島電視台', 'Iran International', 'Gulf News', '福斯新聞', 'The War Zone', 'Sabq', 'IRNA', 'Tasnim', 'Fars'];
fs.writeFileSync(new URL('../src/assets/data.json', import.meta.url), JSON.stringify({ tables, maps, paragraphs, sources }));
console.log('scenes', maps.map(m => `${m.slug}:${m.detail.locations.length}/${m.detail.fx.length}`).join(' '));
