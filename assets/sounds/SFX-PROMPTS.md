# Prompt สร้างไฟล์ SFX (ElevenLabs Sound Effects)

วางไฟล์ที่ได้ในโฟลเดอร์นี้ ตั้งชื่อตามคอลัมน์ "ไฟล์" (`.mp3` / `.wav` / `.ogg`) เกมจะเล่นไฟล์แทนเสียงสังเคราะห์ทันที
ใส่ทีละเสียงได้ เสียงที่ยังไม่มีไฟล์ใช้เสียงสังเคราะห์เหมือนเดิม

## ต่อท้ายทุก prompt

```
Fantasy trading card game sound effect, polished mobile game quality, punchy and clean, no music, no voice, no leading silence, short tail.
```

## ข้อควรระวัง

- **ต้นไฟล์ห้ามมีช่วงเงียบ**: เสียงตั้งเวลาให้ตรงแอนิเมชัน ถ้าเงียบตอนต้นเสียงจะช้ากว่าภาพ
- **ตั้ง Duration เอง** ตามคอลัมน์ "ยาว" (ไม่ใช้ Auto) ถ้าตั้งต่ำกว่าขั้นต่ำของ ElevenLabs ไม่ได้ ให้สร้างแล้วตัดหางเงียบทิ้ง
- **ไม่ต้องมีเสียงก้องยาว**: หลายเสียงเล่นซ้อนกัน ก้องยาวจะฟังขุ่น
- สร้าง 3–4 แบบต่อ prompt แล้วเลือกแบบที่เข้ากับเสียงอื่นที่สุด
- Prompt Influence: ยาวเกิน/มีดนตรีปน → เพิ่ม 10–20% · จืด/เหมือนกันทุกรอบ → ลดลง

## ใหม่: `sagitto…` ท่าปิดเกม "ศรปิดดาราจักร" ของซาจิตโต้-อพอลโลดราก้อน (REVIVAL) (2026-12-25 · มีไฟล์ครบแล้ว)

แนวเสียง: **พลังงานแสงทอง + กลุ่มดาว** ยิ่งใหญ่ อุ่น คม · ห้ามเสียงธนูไม้/ลูกธนูจริง โลหะ เพลง เสียงร้องหรือคณะประสานเสียง
ทดสอบ: `?scenario=sagittofinal` · prompt ครบในตัว **ไม่ต้องต่อท้ายข้อความกลาง** · เสียงหลักอยู่ต้นไฟล์ ห้ามเงียบนำ
"เริ่มที่" = วินาทีนับจากเริ่มท่า (ค่าใน `SAGITTO_MS` · finishers.ts) · เปลี่ยนไฟล์ = วัดจุดดังใหม่ใน `SFX_HIT_AT` และความดังใน `SFX_GAIN` (sfx.ts)

| ไฟล์ | ยาว | Influence | เริ่มที่ (วิ) | ภาพ | Prompt |
|---|---|---|---|---|---|
| `sagittoRise-1` | 1.3s | 55% | 0.00 | ดาวผุดแล้วลากเส้นต่อกันตั้งแต่ 0.75 วิของไฟล์ | Celestial fantasy: a deep cosmic swell as night falls, then tiny stars lighting up one by one with soft glassy pings that quicken and link together, airy and majestic, no voice, no music |
| `sagittoRise-2` | 1.3s | 55% | 0.00 | เหมือนข้างบน (ลองเทียบ) | A holy constellation awakening in a dark sky, low warm hum rising with sparkling star glints connecting in a fast sequence, magical and grand, no melody, no voice, no music |
| `sagittoBow-1` | 0.6s | 60% | 1.35 | คันธนูแสงกางปีก | A giant bow of pure golden light snapping open like dragon wings, quick fiery whoosh with a bright energy ignition, powerful and clean, no metal clank, no voice, no music |
| `sagittoDraw-1` | 1.2s | 60% | 1.80 | ง้างสาย + ดูดพลังเข้าศร · ท้ายไฟล์ต้องตัดห้วน | Drawing a colossal energy bow: a taut string creaking under strain while golden energy is sucked inward, rising pitch and pressure building fast, cut off abruptly at the peak, no release, no voice, no music |
| `sagittoDraw-2` | 1.2s | 60% | 1.80 | เหมือนข้างบน (ลองเทียบ) | Magical power charging into an arrow of light, reverse suction whoosh with crackling plasma and a tightening string, tension climbing to the very end, abrupt stop, no explosion, no voice, no music |
| `sagittoShot-1` | 0.8s | 65% | 3.42 | ปล่อยศร · เสียงดีดอยู่ต้นไฟล์ แล้วพุ่งไกลออกไป 0.28 วิ | A massive bowstring snap at the very first instant, launching a blazing arrow of light, sharp thunderous twang into a searing high-speed whoosh racing away, tight tail, no impact, no voice, no music |
| `sagittoShot-2` | 0.8s | 65% | 3.42 | เหมือนข้างบน (ลองเทียบ) | Supersonic golden energy arrow fired, instant explosive crack with a deep punch, then a piercing beam streak flying into the distance, fast and fierce, no impact at the end, no voice, no music |
| `sagittoHit-1` | 1.0s | 65% | 3.70 | ศรปักไลฟ์ · ซ้อนบน `lethalRing` เดิม = เอาแค่เสียงแหลม ไม่เอาเบส | A blazing arrow of light piercing a crystal barrier, instant sharp stab with bright crystalline cracks spreading outward and sizzling golden energy, quick decay, no bass boom, no explosion, no voice, no music |
| `sagittoNova-1` | 1.5s | 60% | 7.94 | จังหวะปล่อยสโลว์ · ซ้อนบนเสียงแตกเดิม | A golden star bursting into light, radiant energy blast blooming outward with shimmering stardust scattering and fading, bright and triumphant, light on bass, no choir, no voice, no music |

- **ฟีดแบ็กเจ้าของโปรเจกต์ 2026-12-25: ชุดนี้ฟังตลก** (Rise = กริ่ง 3 โน้ต · Draw/Shot แหลมบาง) → ตอนนี้ Rise ไม่ได้ใช้ (ใช้ `gateDrone`) · Draw เบาลง ซ้อน `attackLightBig` · Shot ซ้อน `impact` · ทำไฟล์ใหม่ต้องหนัก มีเบส ห้ามเป็นโน้ต
- **3.00–3.42 วิ ต้องเงียบ** (กลั้นหายใจก่อนปล่อย) = ไม่มีไฟล์ช่วงนี้ และ `sagittoDraw` ห้ามมีหางเกิน 1.2 วิ
- `sagittoHit` เล่นพร้อม `lethalRing` (กระแทกหนัก + สโลว์) และ `sagittoNova` เล่นพร้อม `shatter` + `bigdamage` + `burst` ที่มีอยู่แล้ว = สองไฟล์นี้ห้ามมีเบสหนัก ไม่งั้นขุ่น
- `sagittoHit` ต้องเล่นความเร็วจริง ไม่ช้าตามสโลว์ (`NO_SLOW` · รวม `sagittoNova`)

**ทำก่อน:** `sagittoShot` → `sagittoDraw` → `sagittoHit` (ได้ยินชัดสุด) · **ฟังเทียบก่อนเลือก:** Draw → เงียบ → Shot ต่อกันต้องรู้สึกว่า "อั้นแล้วระเบิดออก"

## ใหม่: ชุดเปิดซอง "แท่นผนึกคอร์" (2026-12-20 · มีไฟล์ครบแล้ว)

แนวเสียงเดียวกับ `gemForm` / `gemShatter`: **Dark Fantasy หินเวท/ผลึกโบราณ** · ห้ามเสียงซองพลาสติกฉีก / กาชา / เหรียญ / คาสิโน / เพลง / เสียงคน (ต้องไม่เหมือนเกมอื่น)
ทดสอบ: `?packs=1` · บังคับให้ขึ้นครบทุกฉาก = พิมพ์ในคอนโซลก่อนซื้อซอง (dev): `__packShow = { shown: 0, tier: 2, upgrades: [1, 2], bolts: [0, 1, 2], cutin: true }`
prompt ชุดนี้ครบในตัว **ไม่ต้องต่อท้ายข้อความกลาง** (ช่อง prompt ใส่ได้จำกัด) · "จุดสำคัญ" = เสียงหลักต้องดังตรงเวลานั้นในไฟล์ (0 = ต้นไฟล์ ห้ามเสียงนำ)

**ทำก่อน (ได้ยินชัดสุด)**

| ไฟล์ | ยาว | จุดสำคัญ | Influence | Prompt |
|---|---|---|---|---|
| `sealBreak` | 1.8s | แตกที่ 0.30 | 60% | Dark fantasy: a magic seal charging for a split second then bursting open, deep arcane boom, crystal dust scattering into a swirling energy vortex, fades out, no voice, no music |
| `crystalGrow` | 0.8s | ร้าวถี่ขึ้นถึงท้าย | 60% | Dark fantasy: crystal rapidly growing and encasing an object, then cracks spreading faster with rising tension, abrupt end, no voice, no music |
| `crystalBreak-1` | 0.9s | 0 | 65% | Dark fantasy: a thick crystal shell exploding outward, sharp stony crack with a bright burst of released magic, shards scattering, quick decay, no voice, no music |
| `crystalBreak-2` | 0.9s | 0 | 65% | Dark fantasy: an ancient crystal prison shattering, heavy crystalline fracture with a glowing energy release, shards flying, tight tail, no voice, no music |
| `gemMosaic` | 1.7s | ครบภาพที่ 0.82 · แตกที่ 1.30 | 55% | Many small magic gems clicking into place faster and faster, locking together with a resonant arcane chime, brief hold, then bursting apart, no voice, no music |
| `coreSet-1` | 0.45s | 0 | 60% | A small magic crystal locking into a stone slot, short solid click with a clear blue arcane ping, tight, no voice, no music |
| `coreSet-2` | 0.45s | 0 | 60% | A glowing crystal core snapping into an ancient stone socket, soft stone tap with a cool magical resonance, tight, no voice, no music |
| `coreSetGold` | 0.6s | 0 | 60% | A golden magic crystal locking into a stone slot, solid click with a warm radiant bell-like resonance and light shimmer, richer tone, no voice, no music |
| `coreSetSoul` | 0.9s | 0 | 65% | Dark fantasy: a crimson soul crystal slamming into a stone altar, deep heavy thud with an ominous pulsing resonance, powerful, no voice, no music |

**ทำทีหลัง (เสียงเสริม ควรเบากว่าชุดบน)**

| ไฟล์ | ยาว | จุดสำคัญ | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|---|
| `packPick` | 0.8s | 0 | 50% | Soft magical gust drawing objects down into a glowing portal while one rises gently, airy arcane swirl, smooth fade, no impact, no voice, no music | เลือกซอง |
| `packSpin` | 0.5s | 0 | 60% | A single subtle stone dial notch turning with a faint magical shimmer, very short and soft, no voice, no music | หมุนวงซองหนึ่งช่อง (เล่นถี่ได้ = ต้องเบา) |
| `coreFly` | 0.45s | ดังขึ้นเรื่อย ๆ ถึงท้าย | 55% | A small glowing crystal streaking through the air toward the listener, quick rising shimmer, ends abruptly, no impact, no voice, no music | คอร์พุ่งมา (`coreSet…` เล่นต่อทันที) |
| `sealTurn` | 0.6s | 0 | 60% | Ancient stone rings of a magic circle rotating and grinding into alignment, low arcane hum rising, no voice, no music | เริ่มลาก/แตะปลดผนึก |
| `cardsRise` | 1.3s | 0 | 50% | A quick stream of eight light magical cards rising and gliding through the air one after another, soft airy flutters with faint sparkles, no impacts, no voice, no music | การ์ดพุ่งลงแถว (**ห้ามเสียงการ์ดกระแทก** · เจ้าของโปรเจกต์เคยให้เอาออก) |
| `rowGlint` | 0.6s | 0 | 50% | A thin sparkle of light sweeping across from left to right, delicate crystalline glitter, very soft, no voice, no music | ประกายวิ่งผ่านแถว |
| `revealRare` | 0.6s | 0 | 55% | A clean blue magical ripple expanding once, soft crystalline ring, short, no voice, no music | หงายได้ R |
| `revealMaster` | 1.0s | 0 | 60% | A radiant golden magical burst, rich resonant chime with falling golden dust, noble and bright, short tail, no voice, no music | หงายได้ M |
| `packCollect` | 0.8s | 0 | 50% | Several magical cards swept away together in one smooth airy rush into a spell book, soft arcane closing shimmer, no voice, no music | เก็บการ์ดทั้งแถว |

**ไฟล์ในเกม = ปรับแล้วจากต้นฉบับ `source/pack/`**: ตัดเสียงนำ + ความดังเท่ากันตามบทบาท + ตัดหาง · `coreFly` = กลับด้าน (ดังขึ้นจนถึงจังหวะฝัง) · `crystalGrow` = ต้นไฟล์ + กลับด้านซ้อน (ดังขึ้นจนแตกที่ 0.82) · `gemMosaic` = ต้นฉบับ + `coreSetGold` ที่ 0.81 (ต่อครบ) + `crystalBreak-2` ที่ 1.28 (แตก) · `sealBreak` เล่นตรงจังหวะซองแตก (ไม่มีช่วงชาร์จในไฟล์) · เปลี่ยนไฟล์ = ปรับแบบเดียวกันใหม่

X / XX ใช้เสียงเดิม (`xrare`) · ถ้าจุดสำคัญของไฟล์ที่ต้องดังต้นไฟล์ไม่ได้อยู่ที่ 0 ให้ตัดเสียงนำทิ้ง

## ทำใหม่: `whoosh` / `impact` (2026-12-06 · ไฟล์เดิมไม่เข้ากับฉาก)

ไฟล์เดิมสร้างจาก prompt "สัตว์พุ่งชน / ชกลำตัว" แต่เกมใช้สองเสียงนี้กับ **การ์ด** เกือบทุกจังหวะ (ผู้โจมตีชนเป้าใช้ `attackHit` แยกแล้ว)
สร้างใหม่แล้ววางทับไฟล์เดิม: `whoosh-1.wav`, `whoosh-2.wav`, `impact-1.wav`, `impact-2.wav` (เกมสุ่มสลับแบบไม่ซ้ำครั้งก่อน · จะทำ 3 แบบก็ได้ `-3`)
แต่ละแบบควรฟังเป็นเสียงเดียวกันคนละเทค ไม่ใช่คนละนิสัย (ใช้ prompt หลักเดียวกัน ต่างกันแค่รายละเอียดท้าย)

| ไฟล์ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|
| `whoosh-1` | 0.35s | 50% | Magical trading card swept quickly through the air, light airy swoosh with a soft shimmering sparkle trail, clean and fast, no creature, no wind storm, no impact | การ์ดบินลงสนาม / เบรฟบินไปรวมร่าง / ร่างแยก / เมจิค-เบิร์สบินลงแทรช / U Trigger บินออก / ร่างที่ถูกทำลายแตก-สลาย / ม่าน On Stage / ป้าย Final Blow / ฉาก VS และวาร์ปตอนเริ่มเกม / วาร์ปหน้าไตเติล (แทน `titleWarp`) |
| `whoosh-2` | 0.35s | 50% | Magical trading card swept quickly through the air, airy swoosh rising slightly in pitch with a faint glittering tail, clean and fast, no creature, no wind storm, no impact | เหมือน `whoosh-1` (สุ่มสลับ) |
| `impact-1` | 0.4s | 50% | Heavy magical card slammed down onto a stone table, deep solid thud with a short bright energy crack on top, punchy and tight, no body hit, no explosion, no rumble tail | การ์ด X-rare กระแทกลงสนาม (ซ้อนกับ `bigdamage`) / Final Blow / Soul Drive / On Stage พิเศษ / เหรียญตก / ฉาก VS / ร่างถูกทำลาย / แสงวาบเข้าหน้าหลัก (แทน `titleEnter`) |
| `impact-2` | 0.4s | 50% | Heavy magical card slammed down onto a stone table, deep solid thud with a short crystalline energy snap, punchy and tight, no body hit, no explosion, no rumble tail | เหมือน `impact-1` (สุ่มสลับ) |

**ฟังเทียบก่อนเลือก:** `whoosh` ต้องเบากว่า `swish` (ประกาศโจมตี) และไม่ทับ `place` ที่ตามมาทันที · `impact` เล่นพร้อม `bigdamage` บ่อย ให้เป็นหัวกระแทกสั้น ๆ ส่วนเสียงทุ้มยาวให้ `bigdamage` ทำ

## ใหม่: `xrare_cut-in/IDOL` เสียง Cut-in X-Rare เผ่าดีว่า (2026-12-19 · ไม่มีไฟล์ = ชุดเสียงกลางเดิม whoosh + xrare + impact)

ภาพ (ธีมเวทีไอดอล · ~2.5 วิ): เจ็มแตก → **การ์ดทุบกลางเวที** (จังหวะทุบ = ต้นไฟล์) → สปอตไลต์ 6 ดวงสาดลงเวที · แท่งไฟเชียร์โบกในหมู่ผู้ชม · ดาว/โน้ตเพลง/หัวใจ/กระดาษสีปลิว · ป้ายชื่อเลื่อนเข้า → ฉากค้างแล้วจาง
ยาวเท่าไฟล์ธาตุอื่น (~2.8 วิ) · **จุดกระแทกอยู่ต้นไฟล์** (เสียงดังเต็มที่ภายใน ~0.05 วิ · ถ้ามีช่วงดังขึ้นนำหน้า วัดจุด -6 dB แล้วใส่ `SFX_HIT_AT.cutinIdol`) · วางไฟล์ชื่อ `IDOL.wav` ในโฟลเดอร์ `xrare_cut-in/`
**ห้ามร้องเพลง/เนื้อร้อง/เสียงพูด** (เสียงเชียร์ฝูงชนได้ในแบบ A) · ห้ามทำนองเพลงยาว (BGM ace เล่นต่อ)

| แบบ | ยาว | Influence | Prompt |
|---|---|---|---|
| A (มีเสียงเชียร์) | 2.8s | 50% | Idol concert stage reveal for a card game: a punchy bright stage impact as spotlights slam on, sparkling magical shimmer and confetti pops, an excited arena crowd cheer swelling up then fading, glittering chime tail, no singing, no lyrics, no music melody |
| B (ไม่มีคน) | 2.8s | 50% | Magical idol stage entrance for a card game: a bright punchy impact with a burst of stage lights switching on, glittering sparkles, twinkling star chimes and fluttering confetti, uplifting shimmering energy that fades out, no voice, no singing, no music melody |

**ฟังเทียบก่อนเลือก:** วางแล้วฟังทั้งฉาก (`?scenario=cutin` แล้วเรียก `__cutin('idol')` ในคอนโซล หรือลงการ์ดดีว่าจริง) · จุดกระแทกต้องตรงตอนการ์ดทุบ · เสียงเชียร์ไม่ควรดังกลบเสียงกระแทก

## ใหม่: `gemForm` / `gemPulse` / `gemShatter` ฉากนำก่อน Cut-in X-Rare (2026-12-19 · มีไฟล์แล้ว: รอบ 3 Dark Fantasy)

ภาพ (ยาว 0.56 วิ): กระดานมืดลง → **เจ็มสีของการ์ด** (คริสตัลเหลี่ยม) โผล่กลางจอ หมุนขณะขยาย ~0.16 วิ → **เต้น 2 จังหวะ** เหมือนหัวใจ (0.16 / 0.26 วิ) แสงสีธาตุเต้นตาม → **แตกเป็นเสี่ยงคริสตัล** (0.41 วิ) พร้อมแสงจ้า แล้วการ์ดทุบเข้าฉาก Cut-in ทันที
`gemShatter` ดังพร้อมเสียง Cut-in ตามธาตุ (`xrare_cut-in/`) = **ต้องสั้นและแหลม** ไม่แย่งเสียงทุบ · ทุกไฟล์ **เสียงหลักอยู่ต้นไฟล์ ห้ามเสียงนำ** · ใช้กับทุกสี = ห้ามมีไฟ/น้ำ/ลมเฉพาะธาตุ

**แนวเสียง (รอบ 3 · Dark Fantasy · เจ้าของโปรเจกต์ 2026-12-19)**: รอบ 1 = แก้ว/คริสตัลจริงแตก "ไม่เข้า Theme สุด ๆ" · รอบ 2 = anime card game (hologram/ดิจิทัล) → เจ้าของโปรเจกต์ขอแนว **Dark Fantasy**
→ เจ็มเป็น **หินเวทต้องสาป/ผลึกโบราณ**: ทุ้ม หนัก มืด มีมนตร์ · ก้องแบบห้องหินได้นิดเดียว (หางสั้น) · ห้ามดิจิทัล / hologram / แก้วใส / เพลง / เสียงร้องหรือกระซิบ (ใช้กับทุกสี ห้ามเสียงคน)

| ไฟล์ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|
| `gemForm-1` | 0.3s | 60% | Dark fantasy: an ancient cursed gemstone awakening, low ominous magical hum swelling up with a dark arcane shimmer and faint stone resonance, mysterious and heavy, no voice, no digital, no music | เจ็มโผล่กลางจอ (ต้นฉากนำ) |
| `gemForm-2` | 0.3s | 60% | Dark fantasy: a sealed magic crystal stirring to life, deep rising sorcerous drone with a cold glimmer of dark energy, short and tense, no voice, no whoosh tail, no music | เหมือน `gemForm-1` (สุ่มสลับ) |
| `gemPulse` | 0.35s | 65% | Dark fantasy: a single deep heartbeat of a cursed living gemstone, heavy muffled bass throb with a dark magical resonance, ominous and tight, no voice, no drum kit, no digital, short tail | เจ็มเต้น (เล่น 2 ครั้ง ห่างกัน ~0.1 วิ) |
| `gemShatter-1` | 0.5s | 65% | Dark fantasy: an ancient cursed gemstone cracking open and unleashing sealed power, sharp dark crystalline crack with a burst of black magic energy and a heavy deep impact, quick decay, no voice, no digital, no glass tinkle, no music | เจ็มแตก (ตรงจังหวะการ์ดทุบ) |
| `gemShatter-2` | 0.5s | 65% | Dark fantasy: a magic seal stone breaking apart, brutal stony crystal fracture with a dark sorcerous energy release and a deep ominous thud, snappy and tight, no voice, no explosion rumble, no music | เหมือน `gemShatter-1` (สุ่มสลับ) |

**ฟังเทียบก่อนเลือก:** วางในเกมแล้วฟังทั้งฉาก (`?scenario=summon` ลงการ์ดจากมือ) ไม่ใช่ฟังเดี่ยว · `gemPulse` สองครั้งติดกันต้องฟังเป็นจังหวะหัวใจ ไม่ใช่กลองชุด · `gemShatter` ดังพร้อมเสียงทุบตามธาตุ = ต้องจบเร็วและเบากว่าเสียงทุบ (ไม่งั้นลดความดังไฟล์ลง ~3–6 dB)

## ใหม่: `soulClash` ฉากเปิดเกม โซลคอร์สองฝั่งชนกัน (2026-12-16 · เดิมใช้ `impact` = การ์ดกระแทกโต๊ะ ไม่เข้ากับภาพ)

ภาพ: โซลคอร์ฟ้า (ซ้าย) กับแดง (ขวา) พุ่งโค้งเข้ากลางจอ **เร่งความเร็วขึ้นเรื่อย ๆ 0.88 วิ** → **ชนกัน**: แสงวาบ + คลื่นกระแทกเป็นวง + สายฟ้าแตกออก 0.36 วิ + จอสั่น → (ต่อด้วยวงเวทย์เกิดขึ้น)
ไฟล์ทำเสียงพุ่งเข้ามานำหน้าได้ → บอกเวลาจุดชนในไฟล์ (เช่น 0.85 วิ) แล้วใส่ใน `SFX_HIT_AT.soulClash` (sfx.ts) เกมจะเริ่มเล่นก่อนให้จุดชนตรงภาพ · ยังไม่มีไฟล์ = เสียงสังเคราะห์ (ชนอย่างเดียว)
**ห้ามเสียงการ์ด / โลหะ / แก้วแตก** · ห้ามเสียงร้อง · หางสั้น (เสียงวงเวทย์ / เบสทุ้ม `gateDrone` เล่นต่อทันที)

| ไฟล์ | ยาว | Influence | Prompt |
|---|---|---|---|
| `soulClash-1` | 1.6s | 50% | Two glowing magical energy orbs streak in from opposite sides, a rising accelerating whoosh with humming energy, then they violently collide at about 0.9 seconds: a bright crackling energy burst with sizzling electric lightning and a deep shockwave thump, quick decay, no card, no metal, no glass |
| `soulClash-2` | 1.6s | 50% | Blue and red spirit energy rushing toward each other with a swelling whoosh, then a sharp explosive energy clash at the midpoint, electric arcs crackling outward and a punchy low boom, tight short tail, no music, no voice, no glass shattering |

**ฟังเทียบก่อนเลือก:** จุดชนต้องชัดเป็นจังหวะเดียว (ไม่เป็นชุดระเบิดยาว) · หลังชนต้องเงียบลงเร็ว ไม่บังเสียงช่วงวงเวทย์

## ใหม่: `negate` การ์ดไร้ผล (2026-12-16 · เสียงเดิม = แตก + สูญสลาย ชวนสับสนกับถูกทำลาย)

เล่นตอนเมจิค/เบิร์สไร้ผล และการ์ดบนสนามสูญเสียเอฟเฟกต์ ภาพ: การ์ดยกขึ้น → **ไฟฟ้าช็อตในการ์ด ~1.1 วิ** → **การ์ดดับเป็นสีเทา** (เริ่มที่ ~0.35 วิของไฟล์)
ยังไม่มีไฟล์ = เสียงสังเคราะห์ (`negateSynth` ใน sfx.ts) · วางไฟล์ `negate.mp3` = ใช้แทนทันที · หลายแบบ `negate-1`, `negate-2`
**ห้ามมีเสียงแก้วแตก / ระเบิด / กระแทกทุ้ม** (ต้องแยกจากการ์ดถูกทำลายให้ออก) · ต้นไฟล์ไม่มีช่วงเงียบ (ช็อตเริ่มทันที)

| ไฟล์ | ยาว | Influence | Prompt |
|---|---|---|---|
| `negate-1` | 0.8s | 60% | Violent electric short circuit, instant loud zap and aggressive sparking crackle, then an abrupt fast power cut that drops out sharply, snappy and tight, no glass shattering, no explosion, no slow fade |
| `negate-2` | 0.8s | 60% | Sharp magical energy surge instantly blocked, harsh electric jolt with rapid sizzling sparks, then a quick hard electrical shutdown, punchy and fast, no breaking sound, no boom, no reverb tail |

(รอบแรก 1.2s / 45% "descending power-down whine" ได้เสียงเอื่อยเกินไป · เจ้าของโปรเจกต์ 2026-12-16)

**ฟังเทียบก่อนเลือก:** ต้องฟังเป็น "ไฟดับ / พลังหมด" ไม่ใช่ "แตก" · ไม่ทับเสียง `swish` (การ์ดยกขึ้น) ที่เล่นก่อนหน้าเล็กน้อย

## ใหม่: `lethalRing` วงระเบิดตอน Life เป็น 0 (2026-12-09)

เล่นตรงจังหวะที่ Life ของคนแพ้หมด (ทั้งโจมตีตรงและเอฟเฟกต์) พร้อมวงระเบิดใหญ่ที่จุดชน แล้วภาพเข้าสโลว์โมชัน
**ไฟล์นี้เล่นความเร็วจริง ไม่ถูกทำให้ช้าตามภาพ** (เสียงอื่นช้าลงเหลือ 25% ตอนสโลว์) จึงต้องยาวครอบทั้งช่วงสโลว์เอง: ระเบิด (0 วิ) → ค้างแบบเวลาหยุด → ไต่ความตึงจนถึง ~4.2 วิ
จังหวะ "ปล่อย" ที่ 4.24 วิมีเสียงของตัวเองแล้ว (`shatter` + `bigdamage` + `burst` + จอสั่น) **ท้ายไฟล์ห้ามมีเสียงกระแทกปิด** ให้จบห้วน ๆ ก่อนถึงจังหวะนั้น
ยังไม่มีไฟล์ = ใช้ `bigdamage` (ช้าตามภาพ) เหมือนเดิม · ทำหลายแบบได้ `lethalRing-1.wav`, `lethalRing-2.wav`

| ไฟล์ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|
| `lethalRing` (แบบ G3 · หัวกระแทกหนักขึ้น · แนะนำ) | 4.2s | 70% | Anime card game finishing blow: massive heavy slam with a deep bass thump lands instantly, loud bright glossy hologram shatter like a life gauge breaking, strong digital shockwave, slow-motion airy whoosh, abrupt end. No explosion, no music | Life เป็น 0 · แบบ G + หัวเสียงหนักขึ้น (เจ้าของโปรเจกต์ขอ) · หางสั้น = เกมยืดให้เอง (`fillMs`) |
| `lethalRing` (แบบ G2 · ลากยาวเต็ม) | 4.2s | 75% | Anime card game KO: crisp powerful instant hit, bright glossy hologram glass shatter, clean digital shockwave, then a continuous slow-motion airy whoosh with rising tension sustained to the very end, no fade, no silence, no music | Life เป็น 0 · แบบ G ได้เสียงสั้นกว่า 4.2 วิ = มีช่องเงียบ · ได้ก้อนสั้นอีก = เพิ่ม Influence · **เกมช่วยแล้ว**: เสียงที่ได้ยินจริงสั้นกว่าช่วงสโลว์ = หลังหัวเสียง 0.5 วิ ค่อย ๆ ยืดช้าลงจนถึงจังหวะปล่อย (`fillMs` ใน sfx.ts · ตัดหางเงียบในไฟล์ออกก่อนคำนวณ) |
| `lethalRing` (แบบ G · แนวเกมการ์ดอนิเมะ คม/เงาวาว) | 4.2s | 65% | Anime card battle game finishing blow: crisp powerful hit lands instantly, bright glossy hologram shatter like a life gauge breaking, clean digital shockwave, then slow-motion airy whoosh, rising tension, abrupt end. No explosion, no music | Life เป็น 0 · เจ้าของโปรเจกต์อยากได้ฟีลแบบเกมการ์ดดิจิทัลยุคใหม่ (ไม่ใส่ชื่อเกมอื่นใน prompt: บรรยายลักษณะเสียงแทน) · สั้นสุด 172 ตัวอักษร: "Anime card game KO: crisp powerful instant hit, bright glossy hologram glass shatter, clean digital shockwave, slow-motion airy whoosh, rising tension, abrupt end. No music" |
| `lethalRing` (แบบ F2 · หัวหนักขึ้น) | 4.2s | 65% | Fighting game KO: a massive bone-crushing slam hits instantly, loud heavy thud as a crystal core violently shatters into glass and stone shards, then slow-motion hit-stop, low whoosh, rising rumble, abrupt end. No explosion, no magic | Life เป็น 0 · เจ้าของโปรเจกต์ขอให้ช่วงต้นกระแทกกว่าแบบ F (สั้นสุด 164 ตัวอักษร: "KO: massive instant slam, loud heavy thud, crystal core violently shattering into shards, then slow-motion whoosh, rising rumble, abrupt end. No explosion, no magic") |
| `lethalRing` (แบบ F สั้น · คอร์ไลฟ์เม็ดสุดท้ายแตก) | 4.2s | 60% | Fighting game KO hit: a heavy crystal core shatters under a brutal blow, deep thud with glass and stone shards breaking, then slow-motion hit-stop, low stretched whoosh, rising rumble, abrupt end. No explosion, no magic, no music | Life เป็น 0 · ไม่ใช่เสียงระเบิด · prompt เดิมยาวเกินช่องของ ElevenLabs (229 ตัวอักษร · สั้นกว่านี้อีก: "KO hit, heavy crystal core shattering under a brutal blow, deep thud, glass shards, slow-motion whoosh, rising rumble, abrupt end. No explosion, no magic") |
| `lethalRing` (แบบ E · ฟันจบแบบเกมต่อสู้) | 4.2s | 60% | Fighting game critical KO strike sound effect, a brutal heavy slash connecting at the very first frame, sharp blade swish into a deep bone-crushing impact thud, freeze frame hit-stop with a long low stretched whoosh and a rising tense heartbeat rumble, cut off abruptly at the end, physical and punchy, not an explosion, not cinematic, no magic, no sparkles, no thunder, no music, no voice | Life เป็น 0 · ไม่ใช่เสียงระเบิด |
| `lethalRing` (แบบ D · แนวเกม ไม่เวทมนตร์) | 4.2s | 60% | Fighting game KO finishing hit sound effect, a huge heavy punch impact and explosive blast at the very first frame, crunchy arcade-style smash with a fat bass thump and debris scatter, a round blast wave popping outward, then a slow-motion freeze with a low warped whoosh and a rising tense rumble, cut off abruptly at the end, physical and gritty, not cinematic, no magic, no sparkles, no chimes, no thunder, no music, no voice | Life เป็น 0 (FINAL BLOW) · แบบ C ด้านล่าง = เวทมนตร์เกินไป |
| `lethalRing` (แบบ C · แนวเกม ไม่ใช่หนัง) | 4.2s | 60% | Fighting game KO finishing hit sound effect, a huge punchy magical energy blast at the very first frame, crunchy arcade-style hit with a bright burst of sparkles and a fat bass thump, energy ring popping outward, then a slow-motion freeze with a game-like warping whoosh and a rising magical charge hum, cut off abruptly at the end, fantasy card game style, not cinematic, no trailer boom, no thunder, no music, no voice | Life เป็น 0 (FINAL BLOW) · เจ้าของโปรเจกต์ไม่อยากได้แนว Cinematic (แบบ A/A2 ด้านล่าง = แนวหนัง) |
| `lethalRing` (แบบ A2) | 4.2s | 60% | Devastating cinematic finishing blow, massive bomb explosion at the very first frame: heavy punchy detonation thump, colossal sub-bass boom, crunching distortion and shattering glass debris all at once, violent air-pressure shockwave blast pushing outward, then slow-motion aftermath with a deep reverse suction whoosh and heavy pulsing rumble swelling louder, cut off abruptly at the end, no thunder, no lightning, no music, no voice | Life เป็น 0 (FINAL BLOW) · เล่นพร้อม `attackHit` + `impact` ที่จุดชน · (แบบ A เดิมได้เสียงฟ้าผ่า: ตัด "thunderclap crack" ออก) |
| `lethalRing` (แบบ B) | 4.2s | 60% | Fatal knockout hit, gigantic bomb-like detonation instantly at the start with a cracking whip snap and massive low-end thump that rattles, shockwave ring tearing through the air, followed by a time-stopped bullet-time drone with ominous rising pressure and heartbeat-like sub pulses, abrupt cut at the end, no music, no voice | เหมือนแบบ A (ลองเทียบ) |

**ฟังเทียบ:** ทดสอบบน dev server ด้วยสนามทดลอง `?online=local&scenario=lethal` (ไลฟ์หมดจากเอฟเฟกต์) / `?online=local&scenario=lethaldirect` (โจมตีตรง) · หัวเสียงต้องมาทันทีที่ 0 วิ (ตรงกับวงระเบิด) · ช่วงกลางต้องเบาพอให้ได้ยินเสียงอื่นที่ถูกยืดช้าซ้อนอยู่

## ยังไม่มีไฟล์ (ทำชุดนี้ก่อน · ตรวจเมื่อ 2026-11-21)

มีไฟล์แล้ว 25 ชื่อ ส่วนชื่อด้านล่างยังใช้เสียงสังเคราะห์อยู่ (เรียงตามความถี่ที่ได้ยินในเกม)

| # | ไฟล์ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|---|
| 1 | `hover` | 0.04s | 80% | Extremely subtle soft UI tick, barely audible, airy and high | ชี้การ์ด/ปุ่มเมนู (ได้ยินบ่อยมาก ต้องเบาที่สุด) |
| 2 | `swish` | 0.2s | 55% | Quick sword-like swish, declaring an attack, sharp and energetic | ประกาศโจมตี / ป้องกัน |
| 3 | `error` | 0.3s | 75% | Soft negative UI buzz, two short low tones, not harsh | ทำ action ไม่ได้ |
| 4 | `buff` | 0.3s | 40% | Power up, quick three-note ascending sparkle | BP+ / ได้ไลฟ์ |
| 5 | `burst` | 1.0s | 35% | Hidden trap card bursts open, sudden dark explosive whoomp with a dramatic brass-like stab | ป้ายใหญ่ CATALYZE ฯลฯ / Final Blow |
| 6 | `duelStart` | 0.9s | 40% | Massive magical gate unlocking and opening, deep mechanical rumble rising into a bright energy shimmer, anticipation building, no final hit | ฉากเปิดเกม ป้าย "GATE OPEN" (ประตูเปิด · เสียงต้องค้างความตื่นเต้นไว้ให้ KAIHO!! ทุบต่อ) |
| 6.1 | `kaiho` | 1.2s | 45% | Colossal cinematic impact slam, huge low boom with explosive crack at the very start, shockwave whoosh and deep rumble tail, battle has begun | ฉากเปิดเกม ป้าย "KAIHO!!" กระแทกลง (จุดกระแทกต้องอยู่ต้นไฟล์ · ไม่มีไฟล์ = ใช้ bigdamage) |
| 6.2 | `titleWarp` | 3.0s | 55% | Pharaoh tomb seal bursts open with a heavy stone boom and golden crack, then a continuous swirling sandstorm rush with a mystical hum, rising in pitch for the full 3 seconds, no silence, no music | หน้าไตเติล แตะเริ่ม → ฉากวาร์ป (สไตล์ "อียิปต์ ฟาโรห์" · prompt สั้น: ช่อง prompt ของ ElevenLabs ใส่ได้จำกัด ไม่ต้องต่อท้ายข้อความกลาง · Impact ที่ 0 วิพอดี = ตรงกับนิ้วแตะ · เสียงต้องเต็ม 3 วิ: ได้ก้อนสั้นกลางไฟล์ = เพิ่ม Influence · `titleEnter` เล่นต่อที่ 2.8 วิ) |
| 6.3 | `gateDrone` | 7.0s | 60% | Dark fantasy ominous low drone, deep sub bass rumble with a slow swelling dark pad, ancient temple atmosphere, no melody, no percussion, no music beat | ฉากเปิดเกม ประตูผนึก: เบสต่ำต่อเนื่องตลอดฉาก (ไม่มีไฟล์ = สังเคราะห์ `gateDrone` ใน sfx.ts) |
| 6.4 | `gateGrind` | 0.9s | 55% | Heavy ancient stone door grinding and rumbling with rattling iron chains, ground trembling, no rhythmic wind, no propeller | ช่วงพื้นสั่นก่อนประตูเปิด (ห้ามเสียงลมตีเป็นจังหวะ: เจ้าของโปรเจกต์ไม่ชอบเสียงแบบใบพัด) |
| 6.5 | `chainBreak` | 0.6s | 60% | Massive iron chain and ancient padlock snapping and shattering, sharp metallic crack at the very start, metal pieces scattering | แม่กุญแจแตก + โซ่ขาด (จุดขาดต้องอยู่ต้นไฟล์) |
| 6.6 | `gateOpen` | 2.0s | 60% | Massive ancient stone gate bursting open: heavy deep bass impact at the very start, cracking stone, a powerful dark energy rush blasting outward, long low rumbling tail. No voices, no choir, no music, no drums | ประตูผนึกเปิด (เล่นพร้อมบานแยก · จุดกระแทกต้องอยู่ต้นไฟล์ · ห้ามเสียงร้อง: เจ้าของโปรเจกต์ไม่เอาเสียงคณะนักร้อง) |
| 6.3 | `titleEnter` | 1.0s | 45% | Stepping through a portal into a bright welcoming world, instant airy bloom of white light with a soft round low whoomp and a crystalline chime shimmer right at the start, gentle sparkles floating down in the tail, warm and uplifting, not aggressive, no explosion, no crack | หน้าไตเติล โหลดเสร็จ → แสงวาบขาว (ขาวเต็มจอที่ 0.18 วิ · เปลี่ยนหน้าที่ 0.52 วิ) เข้าหน้าหลัก · หัวเสียงต้องมาทันที (ไม่มีไฟล์ = ใช้ impact) |
| 7 | `win` | 1.5s | 35% | Short victory fanfare sting, triumphant bright brass and chime | ป้ายชนะ / หน้าผลการแข่ง |
| 8 | `resolve` | 0.5s | 40% | Effect resolves, quick magical swoosh rising up and releasing | ป้าย RESOLVE |
| 9 | `chain` | 0.25s | 60% | Short metallic chain clink | ป้าย CHAIN |
| 10 | `tick` | 0.12s | 75% | Tiny soft notification tick | ป้ายเล็ก |

### ยืมไฟล์อื่นอยู่ (ไม่ใช่เสียงสังเคราะห์ · ทำเพิ่มได้ถ้าอยากให้แต่ละแบบฟังต่างกัน)

ไม่มีไฟล์ของตัวเอง = เล่นไฟล์ของเสียงอื่นแทน (`ALIAS` ใน `apps/web/src/sfx.ts`)

| ไฟล์ | ตอนนี้ใช้ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|---|
| `magic` | `activate` | 0.8s | 35% | Casting a spell card, magical energy swelling up then a bright arcane chord | ใช้เมจิก [Main] |
| `flash` | `activate` | 0.5s | 35% | Instant counter-spell, sharp electric zap with a fast bright shimmer, urgent | ใช้ [Flash] |
| `burstCard` | `activate` | 0.8s | 40% | Face-down trap card flipping open, sharp paper snap followed by a dark magical surge | การ์ด Burst ทำงาน |

**แนะนำ:** `hover` / `tick` / `click` ได้ยินบ่อยที่สุด ให้ทั้งสามฟังเป็นชุดเดียวกัน (เสียงแก้วใสคล้ายกัน คนละความดัง)

### เสียงใหม่ที่เสนอ (ต้องแก้โค้ดก่อนถึงจะได้ยิน)

| ไฟล์ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|
| `lose` | 1.5s | 35% | Short defeat sting, low descending brass and soft fading choir, somber but not depressing | หน้าผลการแข่งตอนแพ้ (ตอนนี้ใช้ `fade`) |
| `block` | 0.35s | 55% | Fantasy shield raised to block, solid metal clang with a short magical barrier hum | ประกาศป้องกัน (ตอนนี้ใช้ `swish` เหมือนประกาศโจมตี) |

## รายการ (เรียงจากสำคัญมากไปน้อย)

| # | ไฟล์ | ยาว | Influence | Prompt | เล่นเมื่อ |
|---|---|---|---|---|---|
| 1 | `click` | 0.08s | 75% | Crisp soft UI button click, subtle glassy tick, very short | กดปุ่ม |
| 2 | `impact` | 0.4s | 50% | Heavy magical card slammed down onto a stone table, deep solid thud with a short bright energy crack on top, punchy and tight, no body hit, no explosion, no rumble tail | การ์ดกระแทกลงสนาม / ร่างถูกทำลาย / เหรียญตก (ดูหัวข้อ "ทำใหม่") |
| 3 | `whoosh` | 0.35s | 50% | Magical trading card swept quickly through the air, light airy swoosh with a soft shimmering sparkle trail, clean and fast, no creature, no wind storm, no impact | การ์ดบิน / ร่างแตกสลาย (ดูหัวข้อ "ทำใหม่") |
| 4 | `swish` | 0.2s | 55% | Quick sword-like swish, declaring an attack, sharp and energetic | ประกาศโจมตี |
| 5 | `place` | 0.3s | 55% | Card slammed onto a stone table, solid low thump with slight magical shimmer | การ์ดลงสนาม |
| 6 | `draw` | 0.2s | 75% | Single playing card sliding off a deck, crisp paper slide | จั่วการ์ด |
| 7 | `shatter` | 0.5s | 50% | Magical crystal creature shattering into glass shards, bright breaking burst | ถูกทำลาย |
| 8 | `damage` | 0.35s | 55% | Player takes damage, muffled punchy hit with a short downward distorted tone | เสียไลฟ์ |
| 9 | `bigdamage` | 0.8s | 50% | Massive direct hit to the player, deep boom with rumble and distortion, screen shake feeling | โดนโจมตีตรง |
| 10 | `core` | 0.15s | 75% | Small glowing gem placed down, tiny crystalline clink with a bright sparkle | ย้าย Core |
| 11 | `activate` | 0.5s | 40% | Card ability activates, quick ascending magical chime with soft sparkle | เอฟเฟกต์ทำงาน |
| 12 | `magic` | 0.8s | 35% | Casting a spell card, magical energy swelling up then a bright arcane chord | ใช้เมจิก [Main] |
| 13 | `flash` | 0.5s | 35% | Instant counter-spell, sharp electric zap with a fast bright shimmer, urgent | ใช้ [Flash] |
| 14 | `burst` | 1.0s | 35% | Hidden trap card bursts open, sudden dark explosive whoomp with a dramatic brass-like stab | Burst ทำงาน |
| 15 | `xrare` | 1.2s | 35% | Legendary card summon charge-up, energy rising rapidly into a powerful deep cinematic hit | Cut-in X-Rare (*) |
| 16 | `turn` | 1.2s | 35% | New turn begins, deep resonant gong-like tone with a soft airy shimmer | เทิร์นใหม่ |
| 17 | `step` | 0.4s | 40% | Battle phase start, short heroic rising swoosh with a metallic ring | ATTACK STEP |
| 18 | `chainLock` | 0.9s | 55% | Heavy iron chain locking into place, metal clank with deep low thud and ringing metal | Chain 2 ล็อก |
| 19 | `chainIn` | 0.5s | 40% | Magic card flying into a stack, rising wind rush with sparkle | การ์ดพุ่งเข้ากอง Chain |
| 20 | `chainRattle` | 0.4s | 55% | Metal chain links rattling quickly as a chain is pulled taut | โซ่ลากมาต่อ |
| 21 | `chainLockHeavy` | 1.2s | 50% | Massive iron chain slamming shut, very heavy metal impact with double thud and low resonance | Chain 3+ ล็อก |
| 22 | `chainNumber` | 0.35s | 70% | Bright metallic number flip, short high chime | เลข Chain พลิก |
| 23 | `chainDrone` | 1.3s | 35% | Low ominous magical hum, steady and dark, fading out at the end | ช่วงค้างของฉาก Chain |
| 24 | `fade` | 0.7s | 40% | Spirit dissolving into dust, soft descending airy fade | สูญสลาย |
| 25 | `buff` | 0.3s | 40% | Power up, quick three-note ascending sparkle | BP+ / ได้ไลฟ์ |
| 26 | `error` | 0.3s | 75% | Soft negative UI buzz, two short low tones, not harsh | ทำ action ไม่ได้ |
| 27 | `win` | 1.5s | 35% | Short victory fanfare sting, triumphant bright brass and chime | ชนะ |
| 28 | `hover` | 0.04s | 80% | Extremely subtle soft UI tick, barely audible | ชี้การ์ด |
| 29 | `resolve` | 0.5s | 40% | Effect resolves, quick magical swoosh rising up and releasing | RESOLVE |
| 30 | `chain` | 0.25s | 60% | Short metallic chain clink | ป้าย CHAIN |
| 31 | `tick` | 0.12s | 75% | Tiny soft notification tick | ป้ายเล็ก |

(*) `xrare`: ตอน Cut-in เกมเล่น `whoosh` → `xrare` → `impact` → `bigdamage` ซ้อนกันตรงจังหวะทุบอยู่แล้ว
ดังนั้น `xrare` ควรเป็นช่วงชาร์จที่จบด้วยการกระแทกสั้น ๆ ไม่ใช่เสียงระเบิดยาว
