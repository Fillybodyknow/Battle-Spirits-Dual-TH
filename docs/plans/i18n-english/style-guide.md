# คู่มือแปลข้อความการ์ด TH → EN (ร่าง v0.1 · รอเจ้าของโปรเจกต์ตรวจ)

หลักการ: **มีคำ/รูปประโยคจากการ์ดอังกฤษทางการ = ใช้ตามทางการก่อนเสมอ** (เจ้าของโปรเจกต์กำหนด · อ้างอิง BS32-M039 The SengokuPrincess Turel) · **แปลจากข้อความไทยของเรา** (ผ่านการตีความตาม Ruling แล้ว) ไม่แปลจากญี่ปุ่นตรง ๆ ·
รูปประโยคเดียวกันในภาษาไทย = รูปประโยคเดียวกันในภาษาอังกฤษ **ทุกใบ** (ห้ามแปลให้สละสลวยต่างกัน) ·
ข้อความอังกฤษใช้แสดงผลเท่านั้น: engine / สคริปต์การ์ด / attachScripts ยังอ่านข้อความไทยเหมือนเดิม

## 1. รูปประโยคที่มีผลต่อกติกา (ห้ามเปลี่ยน)

อ้างอิง `docs/rules/13-รวมข้อควรทราบ.md` + ตารางใน CLAUDE.md

| # | ไทย | อังกฤษ (ตายตัว) | ความหมายตามกติกา |
|---|---|---|---|
| 1 | (ไม่มีคำว่าสามารถ) "เสื่อมสภาพ…2 ตัว" | คำสั่งตรง ๆ: "Exhaust 2 opposing Spirits." | บังคับ ทำเท่าที่ทำได้ |
| 2 | "สามารถ X" (ผู้เล่นเลือกทำ) | "You can X." (ประธาน = You) | เลือกไม่ทำได้ ทำแล้วต้องทำเต็ม |
| 2b | "สปิริตนี้สามารถ…ได้" (ความสามารถ/สิทธิ์ของการ์ด) | "This Spirit can …" (ประธาน = การ์ด) | ไม่ใช่ตัวเลือกของเอฟเฟกต์ |
| 3 | "สามารถ X, เพื่อ Y" | "You can X to Y." | ต้องทำได้ทั้งสองท่อน · **ห้ามใช้ "and" / "then" แทน "to"** |
| 4 | "หลังจากเอฟเฟกต์นี้ทำงาน, Y" | "After this effect resolves, Y." | ท่อนหน้าทำไม่ได้ ท่อนหลังยังเกิด · มีจังหวะให้การ์ดที่รอย้าย |
| 5 | "หลังจากนั้น Y" | "Then, Y." | ทำต่อทันที |
| 6 | "เมื่อเป็นเช่นนั้น, Y" | "If you do, Y." | ท่อนหน้าต้องสำเร็จก่อน |
| 7 | "ถ้า X, Y" | "If X, Y." | เงื่อนไขตอนทำงาน |
| 8 | "เมื่อ X, Y" (trigger กลางบรรทัด) | "When X, Y." | |
| 9 | "A. หรือ, B." / "A หรือ B" (เลือกผล) | "Choose one: A; or B." | เลือกอย่างใดอย่างหนึ่ง · "/" ในตัวกรอง (แดง/ม่วง) คงเป็น "/" |
| 10 | "ในเทิร์นนี้, …" | "This turn, …" | ติดจนจบเทิร์น |
| 11 | "ในการต่อสู้นี้, …" | "This battle, …" | |
| 12 | "ในเกมนี้" / "จนกระทั่งจบเกม" | "For the rest of the game, …" / "Until the end of the game, …" | |
| 13 | ไม่บอกระยะเวลา ("สปิริตนี้ BP+3000") | ไม่ใส่ระยะเวลาเพิ่ม: "This Spirit gets BP +3000." | engine = จนจบการต่อสู้ (ไม่เขียนเพิ่มในข้อความ) |
| 14 | "ไม่เกิน N" / "ตั้งแต่ N (ขึ้นไป)" | "N or less" / "N or more" | รวม N |
| 15 | "ต่อ X 1 …, Y" | "For each X, Y." (ขึ้นต้นประโยค) | |
| 16 | "…1 ตัว" ในเป้าคอร์ (กติกา 13 ข้อ 11) | ต้องคง "1 opposing Spirit" ไว้เสมอ | มี "1 ตัว" = เป้าเดียว |
| 17 | "…แทน" | "… instead." | |
| 18 | "เมื่อเอฟเฟกต์นี้ X ไม่ได้, Y" | "If this effect could not X, Y." | |
| 19 | "ถือว่า…" | "is treated as …" | |
| 20 | "แต่ว่า …" | "However, …" | |
| 21 | "เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง" | "(Once per turn)" ท้ายบรรทัด | นับรวมชื่อเดียวกัน (engine) |
| 22 | "ไม่รับผลเอฟเฟกต์…" | "is unaffected by … effects" | |
| 23 | "…ไม่ได้" (ห้าม) | "cannot …" | |

## 1b. วลีที่พบบ่อย (มาตรฐานจากชุดนำร่อง bs01–bs04 · ใช้ให้ตรงทุกใบ)

| ไทย | อังกฤษ |
|---|---|
| ถ้าใช้ (โซลคอร์) ร่วมในการจ่ายคอสต์[อัญเชิญ] | If a Soul Core was used to pay the [summon] cost, |
| (ถ้า/เมื่อ) สปิริตนี้มี (โซลคอร์) วางอยู่ | If / When this Spirit has a Soul Core on it, |
| นอกจากนี้ … ด้วย | also … |
| เบรฟที่รวมร่างอยู่ | Brave that is currently Braved |
| การ์ดสปิริตนี้ในมือ จะสามารถอัญเชิญได้ … จากรีเสิร์ฟเท่านั้น (Quick) | You can summon this Spirit card from your hand, but the cores used to pay its cost and set its level must come from your Reserve only. |
| จะสามารถ…ได้ (ความสามารถของการ์ด ไม่มีผู้เล่นเป็นประธาน) | can … (ไม่ใส่ "You") |
| ไม่เกิน N ใบ/ตัว (จำนวนการ์ด) | up to N |
| ต่อจำนวน X 1 … | for each X … (ไม่ต้องคงเลข 1) |
| เทิร์นละ 1 ครั้ง (กลางบรรทัด) | (Once per turn) ท้ายบรรทัด |
| ยักษ์ | Ogre |
| Evolution: สามารถนำคอร์บนสปิริตเรากี่เม็ดก็ได้มาวางบนสปิริตนี้ | Flash Evolution: You can move any number of cores from your Spirits onto this Spirit. |
| เซ็นโงคุฮิเมะ X | The SengokuPrincess X (ตามการ์ดทางการ BS32-M039) |
| เอฟเฟกต์ของคู่แข่ง (ต้นเหตุ) | opposing effect(s) — "destroyed by opposing effects" (การ์ดทางการ) |
| Ultra Shield : แดง/ม่วง … | Ultra Shield: Red/Purple — This … is unaffected by … (ขีด " — " เว้นวรรคสองข้าง · Heavy Shield เหมือนกัน) |
| (U Trigger : นำการ์ดใบบนสุดเด็คคู่แข่ง 1 ใบไปวางที่แทรช. ถ้า…ต่ำกว่า… ถือว่าฮิต) | (U Trigger: Put the top card of your opponent's deck into the trash. If that card's cost is lower than this Ultimate's, it hits.) |
| [Soul Burst]: หลังจาก… | [Soul Burst] After …: |
| คีย์เวิร์ดที่ไทยไม่มีโคลอน (Kagemusha / Summon Bolt / Solo Part / Critical Hit …) | ใส่ ":" หลังคีย์เวิร์ด |
| ทีม X (ไม่มีวงเล็บ) | Team X (เช่น "Team Shiny Heart Spirits") |
| ชื่อที่มีฉายาในวงเล็บเหลี่ยม [ฉายา] ชื่อ | [Epithet] Name (คงวงเล็บ) |
| ภูต (นำหน้าชื่อ) | Sprite |

## 2. หัวบรรทัด (ตัวแปลงในหน้าเว็บต้องตัดหัวได้เหมือนฉบับไทย)

| ไทย | อังกฤษ |
|---|---|
| `[Lv1][Lv2]` | `[LV1][LV2]` |
| `[รวมร่าง]` / `[รวมร่างขวา]` / `[รวมร่างซ้าย]` | `[Braved]` / `[Braved Right]` / `[Braved Left]` |
| เมื่อสปิริตนี้ถูกอัญเชิญ / เมื่ออัลติเมทนี้ถูกอัญเชิญ | (When Summoned) |
| เมื่อเบรฟนี้ถูกอัญเชิญ | (When this Brave is Summoned) |
| เมื่อเน็กซัสนี้ถูกวาง | (When Deployed) |
| เมื่อสปิริตนี้โจมตี / ป้องกัน / โจมตี/ป้องกัน | (When Attacking) / (When Blocking) / (When Attacking/Blocking) |
| …ขณะรวมร่าง | (When Attacking while Braved) |
| เมื่อสปิริตนี้ถูกทำลาย | (When Destroyed) |
| เมื่อสปิริตนี้ถูกทำลายโดยคู่แข่ง | (When Destroyed by the Opponent) |
| เมื่อสปิริตนี้สูญสลาย/ถูกทำลายโดยคู่แข่ง | (When Depleted/Destroyed by the Opponent) |
| เมื่อสปิริตนี้ Advent | (When Advented) |
| แอทแท็คสเต็ปของเรา / ของคู่แข่ง / ของผู้เล่นทุกคน | [Your Attack Step] / [Opponent's Attack Step] / [Either Attack Step] |
| เมนสเต็ป / สตาร์ทสเต็ป / เอนด์สเต็ป / ดรอว์สเต็ป ของเรา | [Your Main Step] / [Your Start Step] / [Your End Step] / [Your Draw Step] |
| เทิร์นของเรา / ของคู่แข่ง | [Your Turn] / [Opponent's Turn] |
| เมื่อเริ่มแอทแท็คสเต็ปของคู่แข่ง | (At the Start of the Opponent's Attack Step) |
| ระหว่าง Seal | During Seal |
| เมจิค `[Flash]` / `[Main]` | `[Flash]` / `[Main]` |
| Burst: หลังจากเราเสียไลฟ์ | Burst: After you lose Life |
| Burst: หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง | Burst: After one of your Spirits is destroyed by the opponent |
| 《เงื่อนไขอัญเชิญ : ไลฟ์เราไม่เกิน 3》 | 《Summon Condition: Your Life is 3 or less》 |
| Brave: รวมร่างกับสปิริตคอสต์ตั้งแต่ 3 ขึ้นไป, ผู้รวมร่าง BP+3000 | Brave: Braves with a Spirit with cost 3 or more. Braved Spirit BP +3000 |
| Accel : คอสต์ 4 (ลดคอสต์ แดง2) (ใช้ได้จากในมือเท่านั้น): | Accel: Cost 4 (Reduction: Red 2) (From hand only): |
| Advent : [เงื่อนไขร่างต้น] [จังหวะ]: | Advent: [source condition] [timing]: |

## 3. คำศัพท์ (ใช้ตัวพิมพ์ใหญ่ตามนี้)

**ประเภท/โซน**: สปิริต Spirit · อัลติเมท Ultimate · เน็กซัส Nexus · เมจิค Magic · เบรฟ Brave · คอร์ core · (โซลคอร์) Soul Core · ไลฟ์ Life · รีเสิร์ฟ Reserve · แทรช trash · วอยด์ Void · เด็ค deck · มือ hand · เจ็ม Gem · เผ่า family (ในข้อความใช้ `[Ten Crowns]`)

**การกระทำ**: อัญเชิญ summon · วาง (เน็กซัส) deploy · เสื่อมสภาพ exhaust · ฟื้นสภาพ refresh · ทำลาย destroy · สูญสลาย deplete · จั่ว draw · ทิ้ง (มือ) discard · ทิ้งใบบนสุดเด็ค discard the top N cards of … deck · นำกลับขึ้นมือ return … to its owner's hand · สั่งใช้เบิร์ส activate a Burst · ป้องกัน block · โจมตี attack · ส่งคอร์ไลฟ์ไปที่รีเสิร์ฟ send … core from … Life to … Reserve · นำคอร์จากวอยด์วางบน put … core from the Void on … · อัญเชิญไม่จ่ายคอสต์ summon without paying its cost · โดยไม่สนเงื่อนไขอัญเชิญ ignoring its summon condition · โดยเรียงลำดับได้ in any order · ออกจากเกม remove from the game · รูปแบบเสื่อมสภาพ/เดียวกัน exhausted / in the same state

**นอกมือ** = Removed Zone (คำทางการจากการ์ดอังกฤษ BS32-M039) · "วางแสดงนอกมือ" = put … in your Removed Zone face-up

**ฝั่ง** (ตามการ์ดทางการ): การ์ด/เอฟเฟกต์ "…ของคู่แข่ง" = **opposing** ("1 opposing Spirit", "all opposing Spirits", "opposing effects") · ผู้เล่นคู่แข่ง / ไลฟ์ เด็ค มือ ของคู่แข่ง = your opponent / your opponent's Life · "ของเรา" = your · "เรา" (ผู้เล่น) = you

**คีย์เวิร์ดที่เป็นอังกฤษอยู่แล้ว = คงไว้ตรงตัว**: Flash, Burst, Soul Burst, Brave, Rush, Rage, True-Rage, Ultra Shield, Heavy Shield, Soul Drive, U Trigger, Double U Trigger, U Hand, Accel, Advent, Seal, Quick Seal, Constellation Seal, Leap, Catalyze, Kagemusha, Bunshin, Mealtiply, Plunder, Spirit Soul, Infinite Blade, Assault, Charge, On Stage, My Unit, Solo Part, Evolution, Quick … · คำอธิบายในวงเล็บหลังคีย์เวิร์ด = แปล

## 4. ชื่อการ์ด / เผ่า

- เราไม่มีข้อความญี่ปุ่นใน repo (มีแค่ภาพการ์ดชุดใหม่ใน `cards-list/`): ชื่อ = **ชื่อเฉพาะ (คาตาคานะ) ถอดกลับเป็นตัวสะกดอังกฤษ** + **ฉายาแปลความหมาย** (เช่น มังกรยุทธ์จักรพรรดิดาบ → Sword-Emperor War Dragon)
- ชื่อที่ถอดเสียงจากไทยกำกวม (เช่น เซ็ตโต-ดราก้อน) = ติดป้าย `?` ในตารางแปล รอเทียบภาพการ์ด/ชื่อญี่ปุ่น
- เผ่า / คำที่เจ้าของโปรเจกต์ตั้งเอง = ตารางเดียว `glossary` (สร้างครั้งเดียวแล้วตรวจ): ห้ามแปลเผ่าเดียวกันสองแบบ
- คำที่ตกลงแล้วในภาษาไทย (`docs/cards-import.md`): 次代 รุ่นใหม่ = Next Generation · 新生 ร่างคืนจุติ = Reborn · 起導者 ผู้ปลุกกระตุ้น = Awakener · 先導者 ผู้ชี้นำ = Guide (คนละเผ่า) — ทั้งหมดรอเจ้าของโปรเจกต์ยืนยัน

## 5. ตรวจอัตโนมัติ (ทุกใบ ก่อนรับคำแปล)

1. ตัวเลขทุกตัว (BP, คอสต์, จำนวน, Lv) ในไทย = ในอังกฤษ ครบและเท่ากัน
2. จำนวน "สามารถ" (แบบผู้เล่นเลือก) = จำนวน "You can" (ประธาน You)
3. "เพื่อ" ↔ "to", "หลังจากเอฟเฟกต์นี้ทำงาน" ↔ "After this effect resolves", "หลังจากนั้น" ↔ "Then", "เมื่อเป็นเช่นนั้น" ↔ "If you do", "ในเทิร์นนี้" ↔ "This turn", "ในการต่อสู้นี้" ↔ "This battle", "แทน" ↔ "instead"
4. ป้าย [Lv…] / [รวมร่าง…] / คีย์เวิร์ด / สี ครบเท่ากัน
5. จำนวนบรรทัดเอฟเฟกต์เท่ากัน (สคริปต์อ้างบรรทัดตามลำดับ)
6. ใบที่ไม่ผ่าน → ส่งให้โมเดลระดับสูงตรวจซ้ำ / เจ้าของโปรเจกต์ตัดสิน
