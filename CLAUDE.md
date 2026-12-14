# CLAUDE.md

คู่มือสำหรับ Claude ที่เปิดโปรเจกต์นี้ครั้งแรก อ่านไฟล์นี้ก่อนลงมือ

## แอปนี้คืออะไร

**Battle Eternal Duel** (เดิมชื่อ Battle Spirits Dual TH · repo ยังใช้ชื่อเดิม): เว็บแอปเล่นการ์ดเกม Battle Spirits ภาษาไทย (กติกายุค Double Drive) สองคน
เล่นเครื่องเดียวสลับกัน หรือดวลออนไลน์ผ่าน Firebase · ติดตั้งเป็นเว็บแอป (PWA) ได้ · เล่นบนคอม มือถือ และ iPad (แนวนอน)

- เว็บจริง: https://battle-eternal-duel.app/ (โดเมนจดที่ Cloudflare Registrar · Cloudflare Pages โปรเจกต์ `battle-spirits-eternal-duel` = https://battle-spirits-eternal-duel.pages.dev/ · deploy อัตโนมัติเมื่อ push เข้า `main`)
  เว็บเก่า https://fillybodyknow.github.io/Battle-Spirits-Dual-TH/ = หน้าพาไปเว็บใหม่ (`legacy-redirect/` + workflow `legacy-github-pages.yml` รันเอง)
- หน้าตาและฟีลการเล่นอ้างอิงแนว Yu-Gi-Oh Master Duel (เจ้าของโปรเจกต์ส่งภาพมาเทียบบ่อย) แต่ **ออกแบบเองทั้งหมด** ห้ามคัดลอกภาพ/โลโก้/asset ของเกมอื่น
- **กติกา: `docs/rules/`** (เจ้าของโปรเจกต์รวบรวม 14 เรื่อง, สารบัญใน README) อ่านส่วนที่เกี่ยวข้องก่อนแก้ engine หรือเขียนสคริปต์การ์ด
  อ้างในคอมเมนต์/เทสต์ด้วยเลขไฟล์ + ข้อ (`// กติกา 02 ข้อ 6.1`)
  เอกสารเดิม: `assets/Battle Spirits — คู่มือกติกาเกมสำหรับวางโครงเว็บแอป.pdf` (ขัดกันให้ถือ `docs/rules/`)
- **งานค้าง (ทำต่อจากเครื่องไหนก็ได้): อ่านหัวข้อ "สถานะล่าสุด (ส่งต่องาน)" บนสุดของ `docs/cards-import.md` ก่อนเสมอ** — งานนำการ์ดเข้าเกมทีละสี (แผนชุด, ความคืบหน้า, ขั้นตอน, คำที่ตกลงแล้ว) วัตถุดิบอยู่ใน `cards-list/`
  จบงานแต่ละครั้งให้อัปเดตหัวข้อนั้น (ความจำของ Claude แยกตามเครื่อง: สิ่งที่เครื่องอื่นต้องรู้ต้องอยู่ใน repo)
- **งานที่วางแผนไว้ (ยังไม่ทำ): `docs/plans/`** — แต่ละเรื่องเป็นโฟลเดอร์ (README = แผน + สถานะ + ภาพตัวอย่าง) · ทำเสร็จแล้วลบโฟลเดอร์นั้น · ตอนนี้: `cloudflare-realtime/` (ย้ายระบบออนไลน์ไป Cloudflare Durable Objects ช่วงสิ้นปี 2026 · บัญชียังอยู่ Firebase) · `mobile-touch-ui/` (ปุ่มใหญ่ขึ้น + แตะดูการ์ดบนมือถือ · **รอเจ้าของโปรเจกต์ตัดสินใจ** ถามก่อนเริ่ม) · `i18n-english/` (ภาษาอังกฤษ: คู่มือแปลการ์ด `style-guide.md` + ตัวอย่าง · แปลตอนแสดงผลเท่านั้น engine ยังเป็นไทย)
- เจ้าของโปรเจกต์คุยภาษาไทย: ตอบเป็นภาษาไทย ข้อความใน UI และคอมเมนต์ในโค้ดเป็นภาษาไทย

## โครงสร้าง (npm workspaces, TypeScript, ESM)

```
packages/cards/    ข้อมูลการ์ด + ภาษาสคริปต์เอฟเฟกต์
  src/text-format.ts   ตัวแปลงไฟล์การ์ดภาษาไทย (.text) → JSON (import แค่ type: รันด้วย node ตรง ๆ ได้)
  src/abilities.ts     DSL เอฟเฟกต์ (Step / Condition / CardFilter / TriggerEvent / Ability) + attachScripts
  src/schema.ts, database.ts, deck.ts (validateDeck: ≥40 ใบ, ชื่อเดียวกัน ≤3 + Banlist), rarity.ts
  src/banlist.ts       Banlist (ชื่อการ์ด → 0 ห้าม / 1 / 2 ใบ) = DEFAULT_DECK_RULES.restricted บังคับทุกโหมด · แก้รายการ = เปลี่ยน updated · เทสต์เช็กว่าชื่อมีอยู่จริง
  data/<set>.json, <set>-deck.json   สร้างจาก npm run cards (ห้ามแก้มือ)
  data/<set>-scripts.ts               สคริปต์เอฟเฟกต์ เขียนมือ ผูกกับการ์ดด้วย "ชื่อการ์ด"
packages/engine/   กฎเกมแบบ pure + deterministic: applyAction(state, action, db) → { state, events }
  src/game.ts    action handlers (summon, declareAttack, endMain, drawStep, …) + ลำดับสเต็ปในเทิร์น
  src/effects.ts คิวเอฟเฟกต์, trigger, การเลือกของผู้เล่น (PendingChoice), execStep/resolveChoice
  src/rules.ts   เลเวล, BP, matchesFilter, conditionHolds, ลดคอสต์ ฯลฯ
  src/ctx.ts     helper เปลี่ยน state (destroy, leaveField, loseLife, payCost, …)
  test/          vitest ตามชุดการ์ด (sd02…sd04, bs01, manual-draw, …)
apps/web/          React 19 + Vite + Tailwind v4 + Zustand
  src/store.ts     store กลาง: dispatch action, eventsToFx (แปลง event → ไทม์ไลน์แอนิเมชัน), holds, online
  src/decks.ts     Starter Deck + เด็คที่จัดเอง (localStorage) + รหัสเด็คแบบ "c:..." สำหรับส่งออนไลน์
  src/components/  Board, Fx (แอนิเมชันทั้งหมด), Controls (แถบกลาง/ตัวเลือก), Hud, MatchIntro, StepSelect, DrawPrompt, …
  src/screens/     Home, Lobby, DeckViewer, DeckBuilder
  src/online/      transport (Firebase / local) — ออนไลน์ = ส่ง action เข้าห้อง ทั้งสองเครื่อง apply ตามลำดับเดียวกัน
  src/touch.ts     จอสัมผัส: กดค้างดูการ์ด, ป้ายหมุนจอ, ล็อกแนวนอน
  index.html       สคริปต์ viewport: ย่อทั้งหน้าให้พอดีจอ (กระดาน 1280×860, หน้าเมนู ×640) บนมือถือ/iPad
docs/rules/        กติกาเกม 14 เรื่อง (README = สารบัญ)
assets/
  files/cards/<ต้นรหัส>/*.text  การ์ดทั้งหมด แยกโฟลเดอร์ตามต้นรหัสที่พิมพ์บนการ์ด (BS31/, SD32/, BSC23/, PX/ …) แยกไฟล์ตามประเภทได้
                              ทุกใบมี "รหัส:" + "ชุด:" (ชุดในเกม BS01… ที่การ์ดอยู่ → data/<ชุด>.json + สคริปต์ <ชุด>-scripts.ts)
  files/SD1.text … SD4.text   Starter Deck (รายการเด็คอย่างเดียว อ้างชื่อการ์ดจาก cards/)
                              สคริปต์ของการ์ดที่อยู่ใน Starter ด้วย: `...SD0n_SCRIPTS` ใน bs0n-scripts.ts
  files/แม่แบบการ์ด.txt        แม่แบบการเขียนการ์ด (ไม่ถูกอ่านเป็นชุดการ์ด)
  images/cards/<ต้นรหัส>/<cardNo>.webp   ภาพการ์ด (โฟลเดอร์ตามต้นรหัสเหมือนไฟล์การ์ด) (โหลดอัตโนมัติด้วย glob ตามชื่อไฟล์ = cardNo)
  images/card-thumbs/                 ภาพย่อกว้าง 360px จาก npm run thumbs (CardFace ใช้เมื่อแสดงเล็กกว่าภาพย่อ ใหญ่กว่านั้นสลับเป็นภาพเต็มเอง)
scripts/build-cards.ts       npm run cards
scripts/legacy-colors.mjs    สร้าง apps/web/src/legacy-colors.css (สี hex สำรองให้ Chrome < 111)
```

## คำสั่ง

```sh
npm run dev -- --port 4352          # dev server (ใช้พอร์ตนี้เป็นประจำ)
npm run typecheck
npm run build -w @bs/web
npm run cards                        # แปลง assets/files → packages/cards/data (รันทุกครั้งที่แก้ไฟล์การ์ด)
npm run thumbs                       # สร้างภาพการ์ดย่อ (รันทุกครั้งที่เพิ่ม/เปลี่ยนภาพการ์ด · ไม่รัน = ใช้ภาพเต็มแทน ไม่พังแต่หนักกว่า)
cd /d && npx vitest run --root /d/Coding/Battle-Spirits-Dual-TH   # เทสต์ทั้งหมด (Windows: รันจากรากไดรฟ์แบบนี้)
```

ก่อนบอกว่าเสร็จ: typecheck + เทสต์ + build ต้องผ่าน และงาน UI ควรเปิดดูจริงในเบราว์เซอร์ (ดู "ทดสอบ UI")

## การ์ด: จากไฟล์ข้อความถึงเอฟเฟกต์ที่ทำงาน

1. **เขียนการ์ด** ใน `assets/files/cards/<ต้นรหัส>/` (ดู `แม่แบบการ์ด.txt`) หัวข้อที่ไม่มีค่าไม่ต้องเขียน, เลเวลแบบสั้น `Lv1 1 3000`
   - **"ชุด:"** = ชุดในเกม (BS01, BS02 … / SD01) ที่การ์ดอยู่ ต้องมีทุกใบ · โฟลเดอร์ = ต้นรหัสที่พิมพ์บนการ์ด (BS31-C003 → cards/BS31/) ตัวแปลงตรวจว่าตรงกัน
   - **รหัสการ์ด = รหัสที่พิมพ์บนการ์ดจริง (ล่างขวา)** รูปแบบ `<ชุด>-<ระดับ><เลข>`: "BS31 C 003/114" → `BS31-C003`, "BS19 X 08" → `BS19-X08`, "BSC23 X CP01" → `BSC23-XCP01`, โปรโม "X PX15" → `PX-X15`
     ใส่ในช่อง "รหัส:" ทุกใบ (ตัวแปลงตรวจรูปแบบ + ระดับต้องตรงกับ "การ์ดระดับ") · ชุดในเกม (BS01…) = ช่อง "ชุด:" → `set` ของข้อมูลการ์ด (ชุดเดียวรวมการ์ดจากหลายต้นรหัส)
   - **ถอดสัญลักษณ์ลดคอสต์จากภาพ: นับให้ครบ 6 ช่องรอบแสงแฟลร์** (บน 2 · ซ้ายติดแฟลร์ 1 · ขวา 1 · ล่าง 2) · ช่องซ้ายถูกแสงบังจนตกหล่นบ่อย (86.8.6 แก้ไป 90 ใบ) · เจ็ม (มุมขวาล่าง) ไม่มี = ไม่ต้องใส่ "Gem symbol:" (อิมาจินเบรฟหลายใบไม่มีเจ็ม)
   - การ์ดหนึ่งใบเขียนข้อมูลเต็ม **ที่เดียว** · Starter Deck ใส่แค่ชื่อในรายการเด็ค · ชื่อ/รหัสซ้ำ = error
   - ฟอย: ในรายการเด็ค `ชื่อการ์ด 3 (ฟอยรุ้ง 1, ฟอยขาว 1)`
   - ต่างอาร์ต (การ์ดใบเดียวกันคนละภาพ เช่น BSC23-XCP01 / BSC23-XCP01-2): เขียนซ้ำด้วยชื่อเดียวกันและ "ชุด:" เดียวกัน ข้อมูลต้องเหมือนกันทุกช่องยกเว้นรหัส · พิมพ์รหัสเดียวกัน = ใบที่สองต่อท้าย `-2`
     (ลิมิตในเด็คนับตามชื่อ = รวมกันไม่เกิน 3, สคริปต์ใช้ร่วมกัน, รายการเด็คอ้างชื่อ = ใบแรก)
   - การ์ด REVIVAL (ป้าย REVIVAL บนภาพ ความสามารถเปลี่ยนจากใบเดิม) ที่ใบเดิมมีในเกมแล้ว: ชื่อต่อท้าย `" (REVIVAL)"` + สคริปต์ของตัวเอง ·
     ลิมิตเด็ค/Banlist นับรวมกับใบเดิม (กฎทางการ) ผ่าน `deckName()` ใน banlist.ts (นับจำนวนตามชื่อที่ไหน ใช้ `deckName` ด้วย) · การ์ดชื่อเดียวกันคนละความสามารถแบบอื่น = ต่อท้ายชื่อแยก แล้วเพิ่มใน `SAME_NAME_SUFFIXES` · **เทียบชื่อญี่ปุ่นเต็ม (รวมฉายาใน [ ]) ก่อนตัดสินว่าชื่อเดียวกัน** (บทเรียน: PX14 กรีเฟีย [お嬢様アイドル] ≠ BS26 [歌姫令嬢] เคยถูกนับเป็นชื่อเดียวกัน)
2. `npm run cards`
3. **เขียนสคริปต์** ใน `packages/cards/data/<set>-scripts.ts`: `Record<ชื่อการ์ด, CardScript>` ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
   (array = บรรทัดเดียวหลายความสามารถ, `null` = ยังไม่รองรับ) · จำนวนช่องต้องเท่าจำนวนบรรทัด ไม่งั้น attachScripts โยน error
4. ชุดใหม่ (ค่า "ชุด:" ใหม่): เพิ่ม import + loader ใน `packages/cards/src/index.ts` และใส่ใน `loadAllCards()` (web ใช้ db รวมทุกชุด)
5. กลไกที่ DSL ยังไม่มี: เพิ่ม type ใน `abilities.ts` → จัดการใน `effects.ts` (execStep/resolveChoice) / `rules.ts` / `game.ts`
6. เขียนเทสต์ใน `packages/engine/test/<set>.test.ts` (ดู helper `setup/put/act/choose/passAll` ใน `bs01.test.ts`)

### กลไกที่มีใน DSL แล้ว (ดู type เต็มใน `abilities.ts`) — เช็กก่อนเพิ่มของใหม่

- **trigger (`on`)**: summon, attack, block, destroyed / destroyedByOpponent / depletedByOpponent (ถูกถอดคอร์จนสูญสลาย),
  allyDestroyed (subject: soul / byOpponent), allyExhausted / oppExhausted (รวมตอนโจมตี/ป้องกัน), lifeLost (step `draw.perLifeLost`),
  endStep, oppAttackStepStart, oppDrew, oppBurstActivated (`zone: 'hand'`), allySummoned (subject: fromTrash / minCost / paidWithSoul)
  · ตัวเลือกของ trigger: `ownTurnOnly`, `oppTurnOnly`, `attackStepOnly`, `mainStepOnly`, `granted` (Brave), `if`
- **ability kind ถาวร**: staticBp, extraSymbol (`granted` ได้), symbolAlsoColor, summonSymbol, costBoost, levelCostBoost,
  trashCost / trashCostAll (`zone: 'hand'` = คอสต์ในมือ), opponentNoRefresh, coreRemovalImmune, handImmune, quickAnyCores, burstAlsoOn,
  replaceDestroy (`mill` / `millSelf` / `discard`), drawStep (`before` = ก่อนจั่ว + step `addDrawStepDraw`)
- **กดใช้เอง**: `activated` (Flash ของการ์ดบนสนาม, `maxPerTurn`), `trashSummon` (อัญเชิญจากแทรช), evolution, quick
- **ในการต่อสู้นี้**: restrictBlockers, battleNoFlash, battleNoBurst, lifeOnBattlerGone, refreshOnBattleWin, chooseBlockers (`filter`)
- **ในเทิร์นนี้**: buffAllies (`state.turnBuffs` ตัวที่ลงทีหลังก็ได้), opponentCannotAttack, turnTrigger · ล็อกฟื้นสภาพ: `exhaustOpponent.lockRefresh`
- **คอสต์**: `baseCost` (คอสต์ในมือ/แทรช), `fieldCost` (บนสนาม: รวมคอสต์ Brave ที่รวมร่าง + costBoost; filter `ignoreBraveCost`),
  `destroyChosenOpponent.costFrom` ('self' / 'subject')
- **เงื่อนไขเฉพาะ trigger อัญเชิญ**: `summonedFromDeck` (ตรวจใน `holds` ของ effects.ts ใช้ซ้อนใน `all`/`not` ไม่ได้)
- **BS04**: `effectImmune` (Ultra Shield / "ไม่รับผลเอฟเฟกต์...ของคู่แข่ง" ตามสี/ประเภทการ์ดต้นเหตุ ตรวจด้วย `effectBlocked` = ตัวช่วย `hits()` ใน execStep
  ทุก step ที่เลือก/ทำกับการ์ดคู่แข่งต้องกรองด้วย `hits`), `bounceOpponent` (`to`: มือ/บนสุด/ใต้สุดเด็ค, `anySide`, `costFrom`) / `bounceAllOpponent` / `bounceToBottom`,
  `blockWhileExhausted`, `battleUnblockable` / `unblockableThisTurn`, `battleNoHandFlash`, `battleStaysOnDestroy`, `useMagicFromHandFree`, `handCostDelta`,
  `negateOpponentNexus`, trigger `oppEndStep` / `oppHandIncreased` / `oncePerTurnByName`, เงื่อนไข `noLifeDamageThisTurn` / `oppTurn` / `selfInBattle` / `attackerFamily`
- **มือเพิ่มขึ้นโดยเอฟเฟกต์** (trigger `oppHandIncreased` + เบิร์ส `afterOpponentHandIncreased`): ตรวจรวมที่ `noteHandGains` ใน effects.ts (เทียบมือก่อน/หลังทุก step และหลัง resolveChoice: การ์ดใหม่เข้ามือของผู้ควบคุมเอฟเฟกต์ = นับทุกทาง) · ดรอว์สเต็ป (รวม "จั่ว +N") ไม่นับ (เจ้าของโปรเจกต์กำหนด) · การ์ดที่ไปอยู่นอกมือ (`shownCards`) ไม่นับเป็นมือ (`handSnap` · กติกา 14 ข้อ 1 · 86.3.0) · **step ใหม่ห้ามเรียก `handIncreasedByEffect` เอง** (นับซ้ำ)
- **นอกมือ** (กติกา 14 ข้อ 1): การ์ดยังอยู่ใน `hand` + อยู่ใน `state.shownCards` · step ที่เลือกจาก "ในมือ" (summonFromHand / summonFromHandFree / useMagicFromHandFree / setBurstFromHand / ทิ้งการ์ด)
  ใช้ `handCards` = ไม่รวมนอกมือ · การ์ดที่เขียน "ในมือ/นอกมือ" ใส่ `withShown: true` ในตัวกรอง · หน้าเว็บแสดงในโซน `OutsideZone` บนสนาม (ไม่อยู่ในพัดการ์ดในมือ)
- **subject ของ trigger รองรับ `anyOf`** (เผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ]: `subject: { ...EMPEROR_OR_CROWN }`) · คีย์ใหม่ใน subject ต้องตรวจใน `subjectMatches` (effects.ts) ไม่งั้นถูกละทิ้งเงียบ ๆ (86.8.6: anyOf เคยถูกละทิ้ง = ทุกเผ่า) · เบิร์สที่ระบุต้นเหตุ ("หลังจากสปิริตเผ่า [ดีว่า] ของเรา…") = `burst.subjectFilter` (pendBurst จด `subjects` ทุกตัว)
- **การ์ดที่กำลังใช้ Accel ไม่ใช่การ์ดในมือ** (`handCards` ไม่รวม sourceId ของคิวที่ `accel`)
- **"เมื่อสปิริตของเรา…ถูกอัญเชิญ" (`allySummoned`) ของการ์ดบนสนาม ไม่ทำงานตอนการ์ดใบนั้นเองถูกอัญเชิญ** (Q&A ทางการ Q5238 บิยาคี · ตรวจทั้งหมดแล้ว 86.3.0): การ์ดที่ตัวเองเข้าเงื่อนไข subject ได้ ต้องใส่ `other: true` ใน subject (เว้นแต่ข้อความเขียนรวมตัวเอง เช่น "สปิริตนี้หรือ…")
- "เมื่อสปิริตของเราถูกอัญเชิญ" (`allySummoned`) อัญเชิญหลายตัวพร้อมกันในครั้งเดียว = ทำงานครั้งเดียว (กติกาทั่วไป เจ้าของโปรเจกต์กำหนด) · แต่เอฟเฟกต์ที่สั่งอัญเชิญแยกเป็นหลายคำสั่ง ("อัญเชิญ…1 ใบ. นอกจากนี้ อัญเชิญ…อีก 1 ตัว" เช่น คำสาปวิญญาณย้อนกลับ) = นับแยกครั้ง (No.25 โกรวซเลเบรชั่นได้ 2 เม็ด · เจ้าของโปรเจกต์ยืนยัน 86.7.7) · trigger อื่นที่อยากได้แบบเดียวกันใส่ `oncePerBatch`
- **เบรฟ (กติกา 03/04)**: สีของการ์ดบนสนามรวมสีเบรฟที่รวมร่าง = `cardColors` (ใช้แทน `def.colors` ทุกจุดที่เช็กสีการ์ดบนสนาม) ·
  ร่างต้นออกจากสนาม → step ภายใน `braveFate` แทรกต่อจากเอฟเฟกต์ปัจจุบัน (ไม่คงอยู่ = **ไปที่เดียวกับร่างต้น** มือ/บนสุด-ใต้สุดเด็ค/แทรช ตามกฎทางการ: `leaveField(..., { braveTo })` → `braveFate.to` → `braveTrash.to` · รีเสิร์ฟไม่พอ Lv1 / ถูกห้ามคงอยู่ = ตามร่างต้นไปไม่ถาม · ถูกแยกด้วยเอฟเฟกต์ (`separateBrave`) / ร่างต้นไปเป็นเบิร์ส = แทรช · เบรฟขึ้นมือนับเป็นมือเพิ่มของผู้ควบคุมเอฟเฟกต์ที่นำร่างต้นออก (`QueuedEffect.handGainBy`), คงอยู่ = `placeCores.noSummon` วางจากรีเสิร์ฟเท่านั้น) ·
  "เมื่อเบรฟนี้ถูกอัญเชิญ" ทำงานทั้งลงเป็นสปิริตและรวมร่างทุกทาง (ตรวจที่ Lv ต่ำสุด `braveSummonLevel`) · **อัญเชิญการ์ดเบรฟ (ทั้งรวมร่างทันทีและลงในรูปแบบสปิริต) ≠ "สปิริตถูกอัญเชิญ"** (ルールマニュアル エターナル ブレイヴ「ブレイヴカードをスピリット状態で召喚しても、スピリットの召喚とは扱われません」· เจ้าของโปรเจกต์ยืนยัน 86.9.2: `allySummoned` ส่ง `subjectBraved` = ปลุกเฉพาะ "เมื่อเบรฟ…ถูกอัญเชิญ") · ลงเดี่ยวเสร็จแล้วอยู่บนสนาม = นับเป็นสปิริตตามปกติ · ดึงคอร์จากสนามมาวางตอนอัญเชิญด้วยเอฟเฟกต์ = `checkDepletion` ก่อน trigger อัญเชิญ
- **สถานะรอ (待機状態) ตามกฎทางการ ルールマニュアル Ver.17.0** (https://www.battlespirits.com/news/2026/rule-manual-eternal17-revised.php + Q&A 消滅に関して Q5 · เจ้าของโปรเจกต์สั่งให้ตรงทางการ 86.6.2): `checkDepletion` / `depleteByOpponent` / `destroy` / `destroyOpponentBrave` → `depleteToTrash` (ctx.ts) = ออกจากสนามทันที (trigger สูญสลาย/ถูกทำลายเกิดตอนนี้) แต่พักไว้ที่ `state.depleting` ยังไม่อยู่ในแทรช → `flushDepleting` ลงแทรชเมื่อคิวเอฟเฟกต์ว่าง (เอฟเฟกต์นั้น + ที่เกิดต่อจบหมด · ก่อนเบิร์ส) / ท้าย applyAction · ย้ายคอร์เอง (`moveCores`) = ลงทันที · การ์ดที่รอมี `card.waiting` (`level` = Lv ก่อนรอ → cardLevel) คอร์/เบรฟยังอยู่บนการ์ด (`finishWaiting` = กลับเข้า field ชั่วคราวแล้ว `leaveField` ตอนลงแทรช) · เจ็ม / countAllies / staticSources นับการ์ดที่รอด้วย (`presentIds` / `waitingOf` ใน rules.ts) · **ย้ายจริงเมื่อเอฟเฟกต์ที่ทำให้รอ + trigger ที่เกิดจากมันจบ** (`waiting.behind` = จำนวนเอฟเฟกต์ที่รอคิวอยู่ก่อน → `flushDueWaiting` ต้น drainQueue) ไม่รอเอฟเฟกต์อื่นที่ไม่เกี่ยว ·
  **กลับขึ้นมือ/เด็ค (`returnCard`) ก็รอ** (`waiting.to`, มือเพิ่มนับตอนย้ายจริง = `waiting.gainBy` → noteHandGains) · step ที่ต้องจัดการการ์ดที่ปลายทางต่อทันที (เรียงบนสุด/ใต้สุดเด็ค) เรียก `settleWaiting` ก่อน · `returnSelfToHand` ของการ์ดที่รอลงแทรช = เปลี่ยนเป็นรอขึ้นมือ (เทวดา โปรติเอล · ข้อ 8) · บนสนาม / replaceDestroy.toHand (แทนที่ = ไม่ได้ถูกทำลาย) / ร่างแยก Bunshin ยังย้ายทันที · ระหว่างรอ: step ที่อ้างการ์ดใบนั้นเจาะจง (ตัวเอง / subject เช่น "นำการ์ดนี้ขึ้นมือ" / "อัญเชิญตัวที่ถูกทำลายกลับ") หยิบได้ผ่าน `inMyTrash` / `takeFromTrash` / `detach` ใน effects.ts · การเลือก/นับจากแทรชทั่วไป (`myTrash`, trashHas) ไม่เห็น = **step ใหม่ที่หยิบการ์ดเจาะจงจากแทรชต้องใช้ `inMyTrash` + `takeFromTrash`** · หน้าเว็บ: `WaitingCard` / `useWaiting` ใน Board.tsx (จาง + ป้ายปลายทาง + คอร์ · ต่อท้ายแถวเมื่อภาพแตกจบ · เน็กซัสอยู่แถวเน็กซัส) ·
  ยังไม่รู้คำตอบทางการ (หา Q&A ก่อนแก้): โจมตี/ป้องกัน/เสื่อม/ฟื้นสภาพ/วาง-ถอดคอร์การ์ดที่รอ (ตอนนี้ทำไม่ได้: อยู่นอก field) · "คงอยู่บนสนาม" ·
  **คอร์บนการ์ดที่รอ: ผู้เล่นใช้จ่ายคอสต์ / วางบนการ์ดที่อัญเชิญได้** (เจ้าของโปรเจกต์กำหนด 86.7.0 · ทางการยังไม่ตอบตรง ๆ: `locateCore` หาใน `state.depleting` + `usableCores` ใน effects.ts + `waitingCores` ใน bot.ts + คอร์ใน `WaitingCard` เป็น `board`) · เอฟเฟกต์ที่เล็ง/ย้ายคอร์ของการ์ดบนสนามยังไม่เห็นการ์ดที่รอ (Q31511 / Q31574) ·
  ข้อจำกัด: ผู้เล่นเลือกให้เอฟเฟกต์ที่รอคิวอยู่ก่อนทำก่อน trigger ของการรอ = อาจย้ายเร็วไป (นับจากจำนวนคิว) · 2VS2 เน็กซัสที่รอยังไม่แสดงบนเว็บ
- **เบิร์สที่ถูกสั่งใช้แบบไม่สนเงื่อนไข** (Catalyze = โซลเบิร์ส, ยูสึกิ = เบิร์สที่ถูกทิ้ง ทุกแบบ): ไม่มี "การ์ดต้นเหตุ" ของเงื่อนไขเบิร์ส (`item.subjectId` ว่าง, `item.catalyzed`)
  สคริปต์เบิร์สห้ามผูกเป้ากับการ์ดต้นเหตุ (ตัวที่ถูกอัญเชิญ/ทำลาย/โจมตี/เมจิคที่ใช้) เว้นแต่ข้อความการ์ดเจาะจงจริง ๆ — ข้อความทั่วไป "สปิริต 1 ตัว" = ให้ผู้เล่นเลือกเป้าเอง
  (บทเรียน: มาคินะเคยผูกกับตัวที่เพิ่งอัญเชิญ → Catalyze แล้วไม่ทำอะไร) · ข้อความที่แยกกรณี Catalyze ไว้ (ฟอร์ซโคล์ท) ใช้เงื่อนไข `catalyzed`
- **BS05**: `alsoMagic` / `grantMagic` (สปิริตใช้เป็นเมจิคได้ = `handMagic` ใน rules.ts, ใน store ใช้ `handMagicTimings`), `cannotAttack`, `voidFromLife`,
  Charge (`charged` + `bpMinusBoost` / `coreRemovalBoost` = `chargeBonus`), ล็อกโจมตี/ป้องกัน `disableChosenOpponent` (`state.turnLocks`), `negateOpponentsThisTurn` (`effectsLost`),
  `battleExhaustedBlock`, `blockTax`, `battleColorless`, `symbolsZeroThisTurn`, เบิร์ส `afterOpponentAttack`, trigger `unblocked` / `oppAttack` / `startStep` / `milledAny`,
  เน็กซัสถูกวาง = trigger `summon`, `activated.granted` (Flash ที่เบรฟให้ร่างหลัก),
  `destroyRefreshedByEffect` (ฟื้นสภาพด้วยเอฟเฟกต์ต้องผ่าน `refreshByEffect` ใน effects.ts เสมอ),
  `braveNotCounted` (เบรฟไม่นับในจำนวนเบรฟของผู้รวมร่าง: `braveRoom` / `braveToSwap`), subject `fromHand` (ใช้เมจิคจากในมือ ไม่ใช่นอกมือ)
- **BS06**: Kagemusha (`kagemusha` / `kagemushaNoSoul` / `kagemushaFree`: ดักใน resolveChoice ของ step ใน `KAGE_STEPS` แล้วบังคับเป้าด้วย `item.kageForce` ใน `ask()`),
  Charge `refreshCountBoost` / `exhaustCountBoost`, `braveSlots` (`braveLimit`), `grantQuick` (ใช้ `quickAbility()` แทนการหา ability quick ตรง ๆ),
  `noMill`, `multiDrawPunish`, `opponentNoReduction`, `lifeDamageCap`, step `lifeShieldThisTurn` / `forceAttackChosen` (`state.forcedAttack`) / `moveSourceBrave` /
  `setBurstFromField` / `battleImmune` / `catalyze.then` (หลังจากเบิร์สนั้นถูกสั่งใช้), เบิร์ส `afterOpponentSummonEffect` (item.onSummon, เลือก "ไม่ใช้" = item.declined = เปิดไม่ได้ ตามกฎทางการ 9-1-2 / Q411)
- **BS07**: ข้อมูลการ์ด `teams` ("ทีม:") / `magicTypes` ("ไทป์: เพลง") / เบรฟ `braveCondition.family` (ตรวจด้วย `braveFits`),
  On Stage (ฉากขึ้นเวทีในหน้าเว็บ = event `summoned.onStage` → idol `onStage` ใน IdolFx + บินจาก `center` · เวลา `ON_STAGE_*` ใน store · `onStage` event ตอนกลับใต้เด็คเหลือป้ายเล็ก) (`onStage` ability + action `onStage`, step ภายใน `onStageLeave`/`onStageDone`, trigger `onStage`/`allyOnStage`, `onStageReplace`, เงื่อนไข `summonedByOnStage`/`summonedBy`),
  เพลงบนฟิลด์ = `players[p].songs` (step `placeThisSong`/`songFromHand`/`songToTrash`/`songToHand`, เงื่อนไข `songsAtLeast`, `staticBp.perSongs`),
  Solo Part = `destroyImmune` (`soloPart`, ตรวจใน `destroyCard`), My Unit = step `myUnit` (`battle.unit`, เงื่อนไข `inUnit`),
  ตัวคูณ "ต่อจำนวน..." = `per` บน step (`CountPer`), `when` (if/else), `extraSteps` (`afterAttackStep` ใน game.ts), `blockLevelSum` (`battle.levelBlock`),
  `unblockableByCost`, `selfCostIf`, `burstOnDiscard`, trigger `allyBlock`/`oppMagicUse` (`negateSubjectMagic`), ตัวกรอง `team`/`sameTeamAs`/`notSelf`/`hasSoloPart`/`hasOnStage`
- **BS08**: อัลติเมทอัญเชิญได้ (ไม่รวมร่าง) · `《เงื่อนไขอัญเชิญ: ไลฟ์เราไม่เกิน N》` ในไฟล์การ์ด → `summonCondition` (ตรวจด้วย `summonConditionOk`, หน้าเว็บซ่อนปุ่มอัญเชิญถ้าไม่ครบ) · เจ็ม `อัลติเมท`,
  Showdown = trigger `oppStartStep` + step `showdown.then` (คู่แข่งระบุเป้า, `showdownBp`, event `showdown`), Soul Drive = step `soulToVoid` (event `soulDrive` → ฉากบีบโซลคอร์จนแตก idol `soulDrive` ใน IdolFx · เวลา `SOUL_DRIVE_*` ใน store · keyframes `sd-*`),
  Spirit Soul = `summonSymbol.filter`, Infinite Blade = `chooseBlockers.direct` + `unexhaustSelf`, Evolution ที่ได้รับ = `grantEvolution` (ใช้ `hasEvolutionNow` ทั้ง engine และเว็บ),
  คีย์เวิร์ดในข้อความ = ตัวกรอง `textIncludes` (Rush / Showdown ฯลฯ), `noEffectText`, `sameFamilyAs`, `notInBattle` · ถาวร `coreFloor`, `cannotBlockLowerBp`, `colorAlso`, `noLifeFromVoid`, `effectImmune.exceptNamed`,
  ในเทิร์นนี้: `summonBans` / `turnSymbolBuffs` / `lifeCapOne` / `turnNoAttack` / `attackShiftTurn` · เทิร์นถัดไป `skipSteps` · ในการต่อสู้ `battle.lifeOnBlocked`, `blockTax.discard`,
  `bounceAllOpponent.to: 'deckTop'` (เรียงด้วย `toDeckTop` ซึ่งใช้เด็คของเจ้าของการ์ด) · trigger `ownMainStepStart` / `allyBurstActivated` / `allySoulEvolvedOnto`
- **BS09**: trigger `allyWonBattle` (ชนะและทำลายจากการเทียบ BP: ผู้โจมตีหรือผู้ป้องกันที่ชนะ) / `allyBouncedByOpponent` / `oppSoulToTrash` (การ์ดในมือ: ตรวจใน `checkSoulToTrash` ทุกรอบของ runQueue) · subject `byOpponentEffect`,
  trigger `zone: 'trash'` ทำงานกับ `allySummoned` / `endStep` ด้วย (เซ็นคิ / โกคิ) · ถาวร `familyAlso` (ใช้ `cardFamilies` แทน `def.family`), `ignoreSummonCondition` (`summonConditionOk(..., { paidWithSoul })`),
  `destroyCostBoost`, `maxLevelAllies`, `trashLock` (รวมใน `trashImmune`), `opponentNoTrashReturn`, `oneCoreNoBattle` / `attackTax` (`canAttackWith` / `blockersFor` / declareAttack), `staticBp.perAllies`, `drawStep.noStack`,
  เบรฟ `braveCondition.noEffectText` · step `opponentRandomDiscard` (สุ่มด้วย `s.rng`), `opponentExhaustsOwn`, `ownSoulToTrash`, `opponentNoBurstThisTurn` / `opponentNoMagicThisTurn` (`burstBans` / `magicBans`), `peekOpponentBurst`,
  `magicBurstTax` (จินเบร์: `magicBurstTax()` ใน rules.ts → useMagic `payCost.extra` / เปิดเบิร์ส = step `payBurstTax` · หน้าเว็บบวกใน PlayDialog + responseOptions), `magicBanned()`,
  `immuneChosenThisTurn` (`turnImmune` ใน effectBlocker), `pairBlock` (ใช้กลไก levelBlock: นับจำนวนตัว), `summonFromTrashThen`, `summonFreeHandOrTrash`, `noEndAttackStepThisTurn`, ตัวกรอง `inBattle` / `notFamilies` / `highestBp`, เงื่อนไข `any` / `trashAtLeast` / `ownGemColorsAtLeast` (`gemColorCount`)
- **BS10**: trigger `oppDepleted` / `allySoulDrive` · `allyMagicUsed` ทำงานจากในมือได้ (subject `paidWithSoul`) · `allySummoned` subject `fromHand` · เงื่อนไข `ownGemColor` / `subjectIs` / `trashCoreAtLeast` / `lifeLostByOpponentEffect` (item.lifeLostByEffect)
  ถาวร `burstProtect`, `oppBattleBp`, `familyAlso.allies`, `replaceDestroy.life` / `.toHand` · step `battleCompareLevel` (battle.compareLevel), `symbolsZeroChosen` (`symbolsZeroCard`), `opponentLevelOneThisTurn` (ใน cardLevel),
  `battleCoreTaxThisTurn` (`coreTaxed` + `payCoreTax` ใน game.ts), `noDestroyChosenThisTurn`, `scry`, `voidCoresSpread`, `exhaustAllChosenColor`, `flipDeckTop` (แค่แสดง), `returnBattleMagic` (`s.battleMagic`), `refreshOnBattlerGone` (ใน sendToTrash ของ ctx.ts)
  · trigger `allyBattleEnd` (ปลุกใน endBattle ครั้งเดียว: `battle.endTriggersDone`) · `removeOpponentCores.withReserve` / `.withTrash` (ถามจำนวนจากรีเสิร์ฟ/แทรชก่อน: step `opponentPileCores`) · ตัวกรอง `minCores` · staticBp `own` ที่ระบุ types ultimate = นับอัลติเมทด้วย
  · Bunshin: step `bunshin` = การ์ดบนสนามเปลี่ยน cardNo เป็น `SMP-BUNSHIN` (การ์ดเสมือนใน loadAllCards) และเก็บการ์ดจริงที่ `realCardNo` · `leaveField` คืนการ์ดจริงและส่งลงแทรชเสมอ (ยกเว้น `cloneToHand`) ผู้เรียกที่จะย้ายการ์ดต่อต้องเช็กค่าที่คืน · หน้าเว็บ CardFace วาดเป็นการ์ดคว่ำ
  · ร่างแยกวางคอร์ = choice `placeCores` ของ step `placeCores.clone` (รีเสิร์ฟเท่านั้น) · หงายร่างแยก = นำออกจากสนามแล้ว `placeCores` แบบอัญเชิญด้วยเอฟเฟกต์
  · `millCostReduce` (action summon `mill`, PlayDialog มีปุ่มเลือก) · `effectSummonTax` (placeCores / payForSummon ถามจ่ายเพิ่มด้วย `payBurstTax.label`) · `counterEndAttackStep` (ใน endAttackStepAfterBattle: `endStepCounter`)
  · trigger `oppVoidGain` (การ์ดในมือ: `s.voidGained` จดใน takeVoid / gainLifeFromVoid ตรวจใน runQueue) · catalyze `allTargets` (ask() แปลงเป็น applyPicks ทุกเป้า)
- **BS11**: ตัวแปลงรับบรรทัดกฎที่ขึ้นต้น `เมื่อโซลคอร์` / `เมื่อสปิริต...ถูกอัญเชิญ` / `ต่อจำนวน` (ใช้กับเมจิคได้ด้วย) ·
  trigger `allySoulTrashed` (โซลคอร์ของเราลงแทรชโดยเอฟเฟกต์สปิริตเรา: `soulTrashedByEffect` ใน effects.ts เรียกทุกจุดที่ส่งโซลลงแทรช) / `oppMainStepStart` ·
  `allySummoned` ทำงานจากในมือได้ + subject `byEffect` (ดอน) · `allyBurstActivated` subject `catalyzed` · `catalyze.then` มี subject = เบิร์สนั้น, `catalyze.lifeAs` (`item.lifeAs` ใน holds) ·
  ถาวร `handCostPer` (คอสต์ในมือ ± ต่อจำนวนสปิริต: `self` = การ์ดในมือเอง), `allColorAttackStep` (`allColorOverride` ใน cardColors / fieldSymbols / gem helpers), `indestructible` (ใน destroyCard),
  `showdownWeChoose`, `staticBp.perGemColors`, `coreFloor.min: 'lv1'` · ตัวกรอง `sameColorAlly` (กันวนซ้ำใน `maxLevelAllySource`) / `minReductionColors` · เงื่อนไข `onlyGemColor` ·
  CountPer `handIncrease` / `gemColors` / `bouncedByThis` · step `noLifeDamageChosen` (`state.noLifeDamageCards`), `negateChosenThisTurn` (`state.negatedCards` ใน effectsNegated), `trashCoresToSelf`,
  `ownLifeToSelf`, `coresOffEverySpirit`, `symbolAttackerBattle`, `millTopBranch` (สลากสืบทอด: drawStep.before + `addDrawStepDraw -1`), `symbolsZeroAllOpponent`, `battleLevelUnblock` (`battle.levelUnblock` ใน game.ts),
  `bounceAllOpponent.to: 'deckBottom'` + `withBurst`, `payToUseFlash.main`, `summonFromHandFree.distinctColors`, `revealTakeAll.distinctNames`, `trashCoreToReserve.withSoul`, `opponentLifeToReserve.to: 'trash'`
  · `bounceRedirect` (กู๊ดลัคฮิล: `bounceRedirect()` ใน effects.ts เรียกทุกจุดที่นำสปิริตคู่แข่งกลับขึ้นมือ → chooseOne + step `returnCardsTo`),
  `soulCostFreeThisTurn` (ลองฟิลด์: `state.soulCostFree` · chooseOne ที่ตัวเลือกขึ้นต้นด้วย `soulToTrash` ไม่ต้องมีโซลคอร์ และ soulToTrash ไม่ย้ายโซลจริง),
  `bpDestroyBoost` (โฮมุระแมนดริล: `bpDestroyBoostFor` ใน destroyChosenOpponent / destroyAllOpponent + ทะลุ Shield ใน `hits`), `copyStatsAllies` (ฮะจิริว: `statCopySource` ใน cardLevel / currentBp / extraSymbols)
  · `toDeckBottom` ใช้เด็คของเจ้าของการ์ด (เหมือน toDeckTop) · trigger `allyDepletedByOpponent` (ข้อความ "ถูกทำลาย/สูญสลาย" ใช้คู่กับ allyDestroyed) · ตัวกรอง `hasUltraShield` (รวมที่ได้รับ) ·
  `chooseBlockers.max` + `direct` = True-Consecutive Blade (เลือกระบุ 2 ตัว แบบ Infinite Blade) · `symbolsZeroAllOpponent` มีผลทั้งเทิร์น (`state.symbolsZeroTurn`, กติกา 13 ข้อ 6)
- **BS12**: Assault = trigger `attack` ("เมื่อสปิริตนี้โจมตี" **ไม่ใช่ Flash** เจ้าของโปรเจกต์กำหนด · เทิร์นละ N = เงื่อนไข `usedFewerThan` + step `markOnce` · ตัวช่วย `assault()` ใน bs12-scripts, BS03 มิซึมาตะโอโรจิแบบเดียวกัน) · กันดาละ-ไฮดรา `assaultTrashNexus` + เงื่อนไข `assaultAlt`,
  เบรฟรวมร่างกับอัลติเมทได้ = `braveCondition.ultimate` (ตัวแปลงอ่าน "สปิริต/อัลติเมท", ตรวจใน `braveFits`) · `braveCostAs` (คอสต์เบรฟที่รวมร่าง: `braveFieldCost`) ·
  `bounceImmuneAllies` (ฮาคุไร: ตรวจใน `hits()` ของ step ใน `BOUNCE_STEPS`) · `noSummonTriggers` (ห้ามงคล: เฉพาะการ์ดประเภทสปิริต) / `summonFromHandFree.noTriggers` (ทรูธ-อีเด็น) ตรวจใน queueTriggers ·
  `minSummonPay` (อัญเชิญไม่จ่ายคอสต์ไม่ได้: `payableCost` ขั้นต่ำ + กันใน placeCores / multiSummon / `freeSummonOk`) ·
  `burstMagicBan` (`cardBanSource`: บัวม่วง = คอสต์เท่าเน็กซัสเรา, อาบิส = ไม่มีสีตรงกับเจ็มบนฟิลด์ตัวเอง) → `magicBanned(state, player, db, def)` / `burstBlocked(..., burstDef)` ·
  `nexusExhaustPay` (คาเมะมิสึ: action summon `exhaustNexus` + ปุ่มใน PlayDialog, `nexusExhaustPayMax`) · `attackReserveTax` (แคพิทัลแคพิทัล: `attackReserveTaxFor` ใน canAttackWith / declareAttack) ·
  `millBoost` (Charge ทิ้งเด็ค: `millBoostFor` ใน step mill) · `bpDestroyBoost` ไม่ต้องมี nameIncludes ได้ + `if` / `fromTypes` / `granted` และมีผลกับ `opponentTotalBp` (BP รวม) ด้วย ·
  `opponentTotalBp.metric: 'cost'` / `.filter` · `maxLevelIf.granted` · ในเทิร์นนี้ Lv สูงสุด = step `maxLevelThisTurn` (`state.maxLevelTurn`) · `extraSymbol.perAllies` ·
  step `trashSoulToAlly` / `destroyAllOpponentBraves` / `peekHandDiscard` · `catalyze.countKills` + CountPer `burstKills` (มิสึรุกิ: นับเฉพาะสปิริตคู่แข่งที่เอฟเฟกต์ของเบิร์สนั้นทำลาย/ทำให้สูญสลาย = `state.burstKills` นับใน `destroy` ของ ctx.ts และ `depleteByOpponent`) · CountPer `milledByThis` · `destroyChosenOpponent.bpFrom: 'chosen'` (soulToAlly / refreshChosenAlly ตั้ง chosenId) ·
  `summonFreeHandOrTrash.zones` / `.per` · `opponentLifeToReserve.per` · SubjectFilter `cost` · เงื่อนไข `ownBurstSet`
- **BS13**: Rush = เงื่อนไข `rush: { color, count }` (นับ `fieldSymbols` ของเรา · หลายขั้น "(เจ็ม 1 เม็ด) / (2 เม็ด)" = `when` ซ้อนตามจำนวน สะสม) · เบรฟ `rushIgnore` (มิดไนท์-ซัน: Rush ของผู้รวมร่างเป็นจริงเสมอ) ·
  "สีและเจ็มถือว่าเป็นสี...ด้วย" หลายสีได้ (`colorAlso` + `symbolAlsoColor` ทุกสี: ตัวช่วย `alsoColor` ใน bs13-scripts) · ตัวกรอง `minColors` (สีตั้งแต่ N สี) · เงื่อนไข `ownMainStep` ·
  `handCostSet` (การ์ดในมือถือว่ามีคอสต์ N) · `millCap` (ต่อเทิร์นถูกทิ้งเด็คโดยเอฟเฟกต์ของคู่แข่งได้ไม่เกิน N: `millCapLeft` + `state.milledByOpponent`) ·
  `opponentNoRefresh.if` / `.anyRefresh` ("ฟื้นสภาพไม่ได้" ทุกทาง: `noRefreshSource` ตรวจในรีเฟรชสเต็ป, `refreshByEffect`, `unexhaustSelf`, `refreshOnBattlerGone`) ·
  magic `notMain` ("ทำงานในเมนสเต็ปไม่ได้": engine useMagic + `handMagicTimings` ในเว็บ) · step `refreshChosen` (ตัวที่ `voidCore to: 'ally'` เพิ่งเลือก) · `bounceOpponent.coresToTrashIf`
- **BS13 เพิ่มเติม**: เลออนแลนเซอร์ = trigger `oppDestroyed` + subject `victimSoul` (การ์ดคู่แข่งที่ถูกทำลายมีโซลคอร์) · ก็อด-เซคส์ -รูปแบบทำลายล้าง- = `allyBattleEnd` ทำงานจากการ์ดในมือ/แทรชได้ (`zone`) + subject `attacker` ("เมื่อจบการโจมตีของ…") · ตัวแปลงรับบรรทัดที่ขึ้นต้น `เมื่อจบการโจมตีของ` · ลดคอสต์ = เจ็มเม็ดละ 1 ช่อง (จับคู่เฉพาะเมื่อมีการ์ด symbolAlsoColor บนสนาม: `hasSymbolAlso`)
- **BS23** (X ยุค 12 ราศี + CP14): การ์ดชื่อเดียวคนละสี (รหัสท้ายตัวอักษร `CP14-X01A`, ต่างกันได้แค่ สี/ลดคอสต์/เจ็ม/เงื่อนไขอัญเชิญ/คำในเอฟเฟกต์ = `colorVariant` ใน build-cards · สีของใบนั้นในสคริปต์ = `color: 'own'`) · ระดับ P (โปรโมไม่มีระดับ) · กลไกใหม่ดู `docs/cards-import.md` หัวข้อ BS23
- **BS13 หกเทพพิสุทธิ์ / เทนคาฟุบุ (XX)**: เงื่อนไข `trashMatchAtLeast` / `opponentTrashAtLeast` / `totalCoresAtLeast` (ฟิลด์+รีเสิร์ฟ+แทรช) / `ownGemsAtLeast` ·
  `coreStepBonus` (afterStart ใน game.ts) · `noLoseAtZeroLife` (ไลฟ์ 0 ทุกจุดผ่าน `lifeZeroLose` ใน ctx.ts + `checkLifeZero` ท้าย applyAction: ผลหาย = แพ้) ·
  `opponentBpZero` (`opponentBpZeroSource` ใน currentBpRaw) · `symbolOverrideAllies` (ใช้ `symbolOverrideOf` แทน `battle.symbolOverride` ทุกจุดที่นับเจ็ม) — ตัวกันวนซ้ำ `checkingBpZero` / `checkingSymbolOverride` อยู่ในเงื่อนไข memo ·
  `gainLockExceptColor` (ชโตรม-ไฮด์: `gainLocked` ใน effects.ts = step draw / opponentDiscardHandDraw / discardHandDrawOpponentCount / gainLifeFromVoid / takeVoid / reveal...ขึ้นมือ: เพิ่มทางใหม่ที่การ์ดจากเด็คขึ้นมือหรือคอร์จากวอยด์ต้องเช็กด้วย) ·
  trigger `leftByOpponentEffect` (ถูกนำกลับมือ/เด็คโดยเอฟเฟกต์คู่แข่ง: ใน `returnCard` · ใช้คู่กับ destroyedByOpponentEffect / depletedByOpponent) · subject `byOwnEffect` (oppExhausted: `queueExhaustTriggers(..., byEffect)`) ·
  step `opponentAllCoresToTrash` / `destroySubject` / `soulDriveOthers` (Soul Drive ของการ์ด = ตัวเลือก chooseOne ที่ขึ้นต้นด้วย soulToVoid: `soulDriveOf`) · `handCostSet.cost: 'life'` + `if`
- **BS28 ขาว (ชุด BS22)**: `extraSteps` `'draw'` (ดรอว์สเต็ปเพิ่ม: resume `extraDraw`) · `shieldsFrom` (ได้รับ Ultra Shield ของการ์ดเราที่ตรงตัวกรอง: `shieldsFromHolds` ใน effectBlocker) · `opponentTotalBp.action: 'deckBottom'` (เรียงทีเดียว: `item.deckBottomPicked` → toDeckBottom) ·
  BS28 ม่วง: `braveBanUnder` (ใน braveFits) · `negateUnderOppAttackStep` (ใน effectsNegated) · step `allyPoisonBlade` (`poisonCountOf`) · `bounceImmuneAllies.if` ·
  `immuneAlliesThisTurn.targets: 'ultimate'` · `effectDestroyStay.fromTypes` / `.may` (การ์ดนี้เอง "สามารถคงอยู่" = ถาม) · เงื่อนไข `battleUTriggerHit` · 超装甲 = Ultra Shield, 重装甲 = Heavy Shield
- **Advent (煌臨 · BS39 = ชุด BS30 · กติกา 18 `docs/rules/18-advent.md`)**: ability `advent { target }` (การ์ดในมือ) → action `advent` (ไม่ใช่การอัญเชิญ · โซลคอร์ไปแทรช · สลับ cardNo กับใบบนสนาม: id เดิม = คอร์/สถานะ/การต่อสู้/ผลที่ได้รับติดไป · ใบเดิมอยู่ใน `card.advented`) · `leaveField` ส่งการ์ดต้นไปที่เดียวกัน · trigger `advent` · เงื่อนไข `selfAdvented` · step `discardAdventSource` · เป้า = `adventTargets` (สปิริตเท่านั้น · ไม่ใช่ตัวที่ไม่รับผลเอฟเฟกต์ · คอสต์รวมเบรฟ) · หน้าเว็บ (เจ้าของโปรเจกต์กำหนดแบบ 86.7.6): ลากการ์ดในมือลงสนามที่ไหนก็ได้ (`handFieldActions` kind `advent`) / เมนูการ์ด → `startAdvent` = โหมดเลือก `adventPick` (ร่างต้นที่ตรงเงื่อนไข = `AdventAura` ขอบทอง + แสงพุ่งขึ้นเป็นระยะ · คำแนะนำ + ปุ่มยกเลิก/Advent อยู่ในแถบกลาง PromptBar (เจ้าของโปรเจกต์กำหนด: ไม่ทำแถบแยก · `AdventPickBar` แค่ยกเลิกเองเมื่อจังหวะเปลี่ยน)) → แตะร่างต้น = `adventTarget` + ปุ่ม ADVENT บนการ์ด (`data-advent-confirm` · แตะซ้ำ = ยืนยัน) → `confirmAdvent` · ฉาก `AdventFx` (ตามวิดีโออ้างอิงของเจ้าของโปรเจกต์) 3 ช่วง: ร่างต้นเป็นแผ่นแสง + ลำแสงพุ่งขึ้นสุดขอบจอ (`ADVENT_CALL_MS`) → การ์ด Advent กลางจอ + ริบบิ้นแสง (`ADVENT_CENTER_MS`) หรือ Cut-in X-Rare ขึ้นไป (fx.mid) → ซูม/โฉบ/ลอยมีเงา แล้ววางบนร่างต้น (`ADVENT_LAND_MS`) · ทิ้งการ์ดต้นทาง = fx `advDetach` (`AdventDetachFx`: การ์ดเลื่อนออกจากใต้การ์ดแล้วบินลงแทรช · `ADVENT_DETACH_MS` · ไม่มีพัดเลือก) · keyframes `adv-*` (ไม่มีตัวแปร CSS) + ท่าบินของการ์ดที่ต้องใช้ตำแหน่งจริง = Web Animations API (`el.animate` ค่าเป็น px) ให้การ์ดจอทำแทน ไม่กระตุกตอน React อัปเดต · `AdventBadge` / การ์ดใต้ Advent (เจ้าของโปรเจกต์กำหนด: ไม่โผล่บนสนาม ไม่วางรายการในแผงรายละเอียด) = ป้าย "ใต้ ×n" บนการ์ด + ชิปท้ายแถวเลเวลในแผงรายละเอียด (`AdventUnderButton` · ห้ามดันกรอบเอฟเฟกต์ลง) → พัด `AdventFan` บนกระดาน (`store.adventFanHost`) (ชี้/แตะ = ดูใบนั้น · แผงรายละเอียดมีปุ่มกลับ `AdventHost`) / ป้าย ADVENT บนการ์ดในมือ · รายละเอียดการ์ด: บรรทัด Advent = แถบหัวแบบการ์ดจริง `AdventHeader` (`adventSplit`: Flash · ป้าย Advent · เงื่อนไขร่างต้น · [จังหวะ]) + ข้อความในกรอบ
- **อิมาจินเบรฟ (SD34 · กติกา 17 `docs/rules/17-imajin.md`)**: ไฟล์การ์ด "Brave ขวา:" / "Brave ซ้าย:" → `braveCondition.imagine` + `.left` · บรรทัด [รวมร่างขวา]/[รวมร่างซ้าย] = `effects[].side` → attachScripts ใส่ `granted` + `side` ให้เอง ·
  รวมร่าง = id เดียวกันอยู่ใน `braves` ของผู้รวมร่างทั้งสองตัว (ไม่อยู่ใน field) + `card.imagine = { right, left }` บนการ์ดอิมาจิน · `normalizeImagine` (ctx.ts) จัดฝั่งให้ตรงกับ braves หลังทุก step (เอฟเฟกต์เดิมที่ย้าย/นำเบรฟออกด้วย braveHostOf ไม่ต้องแก้) + บังคับฟื้นสภาพเสมอ ·
  ตัวช่วยใน rules.ts: `isImagine` / `imagineSide` / `imagineSideDef` (เงื่อนไข/BP+ ของฝั่ง) / `braveBpFor` / `imagineOptions` / `grantedForHost` (**ความสามารถ granted ใหม่ที่อ่านจาก braves ต้องกรองฝั่งด้วยตัวนี้** · ตอนนี้กรองแล้วเฉพาะ trigger ใน queueTriggers) ·
  action `summon.braveSide` (อัญเชิญแล้วรวมร่างโดยตรงทีละตัว · ไม่ระบุ = ฝั่งแรกที่ว่างและเข้าเงื่อนไข) / `brave.side` / `brave.from` (แยกร่างจากผู้รวมร่างตัวนั้น) · ร่างต้นออกจากสนาม (`leaveField`) = ยังมีอีกฝั่ง → อยู่ต่อ · ตัวสุดท้าย → braveFate (ไม่โจมตีต่อ) ·
  โจมตี/ป้องกัน/ถูกเลือกเสื่อมสภาพไม่ได้ = ตรวจ `isImagine` ใน canAttackWith / blockersFor / exhaustOpponent (ไม่ใช่เอฟเฟกต์ ลบไม่ได้) · สปิริตที่มีอิมาจินรวมร่างกับเบรฟอื่นไม่ได้ (`braveRoom`) · หน้าเว็บ (เจ้าของโปรเจกต์เลือกแบบ "อิมาจินอยู่กลาง"): แถวสนามรวมเป็นกลุ่ม `ImagineGroup` (`groupImagine` ใน Board.tsx: [ผู้รวมร่างซ้าย | ช่องว่าง] [อิมาจิน] [ผู้รวมร่างขวา | ช่องว่าง] · FieldCard ไม่วาดอิมาจินหลังการ์ด) · แตะช่องว่าง `ImagineSlot` = `store.imagineLink` → สปิริตที่รวมร่างได้เรืองแสง → แตะสปิริต · ป้ายฝั่งมีปุ่ม × แยกร่าง · ปุ่มเลือกฝั่งใน PlayDialog (`data-imagine-side`) · BraveMenu ยังใช้ได้ ·
  ฉากโจมตี (เจ้าของโปรเจกต์เลือกแบบ A "สายพลัง"): ผู้รวมร่างวิ่งชนตัวเดียว (`Charge` ไม่พาอิมาจินไป · เส้น Link ยืดตามการ์ดที่วิ่ง `imLink` + วงพลังตอนชน) · fx `imaginePower` (store `imaginePowerOf` ตอน attackDeclared หลังท่าพุ่ง) · ระหว่างการต่อสู้ = เส้น Link `ImagineLink` (วัดตำแหน่งด้วย offset ในกล่องกลุ่ม) + `FieldCard aura` + ป้ายฝั่งสว่าง (`useImaginePowered` ใน Board.tsx) ·
  SD34 อื่น: `deathEffectToHand` (เน็กซัส: trigger "สูญสลาย/ถูกทำลายโดยคู่แข่ง" ต่อท้าย step ภายใน `deathEffectReturn`) · `braveKillLife` (อเมทิสต์ Q16808: ctx.ts `braveKillLife` เรียกใน destroy / depleteByOpponent) · `summonFromTrashFree.destroyAtBattleEnd` · `summonFreeHandOrTrash.then` · `blockTax.spiritCoresToTrash` + `ownSpiritCoreToTrash.n`
- **SD35**: `quick.then` ([Quick Seal] ทำต่อหลังอัญเชิญด้วย Quick) · `seal.from: 'allies'` · step `ownReserveToTrash` (`soul`) + เงื่อนไข `reserveAtLeast` (`normalOnly`) · 「〜ことで」 = "สามารถ X, เพื่อ Y" (การ์ดไทยทางการ · เจ้าของโปรเจกต์กำหนด) · step `refreshOnWinChosenThisTurn` (`state.refreshOnWinCards`) · trigger `oppLifeLost` มี subject = ผู้โจมตีเมื่อไลฟ์ลดเพราะการโจมตี
- **SD36**: เงื่อนไขอัญเชิญ `lifeAtLeast` · `selfLevelAtLeast` · `summonBanThisTurn.untilOwnStart` · `soulDriveOthers.any` · `selfAsSpiritForSummon` · `exhaustIgnoreSummonCondition` (นับการอัญเชิญทุกรูปแบบ · summonConditionOk `exhaust: false` = ไม่นับการเสื่อมสภาพเน็กซัส · เสื่อมสภาพจริงที่ game.ts summon / `exhaustForSummonCondition` ใน effects.ts) · `summonTriggersOnAttack` (queueTriggers)
- **BS26 (การ์ดพิมพ์ BS35)**: Flash จากการ์ดในมือ = `activated.zone: 'hand'` (activatableOptions รับการ์ดในมือ · game.activate · store responseOptions.activate / playOptions) · 入れ替え "สลับกับสปิริตบนสนามในรูปแบบเดียวกัน" = step `swapFromHand` (สลับ cardNo ระหว่างใบในมือกับใบบนสนาม: ทุกอย่างที่อ้างด้วย id ติดไป · ไม่ใช่การอัญเชิญ · event `cardSwapped`) ·
  `oppLifeToVoid` (loseLife ใน ctx.ts: คอร์ไลฟ์ที่จะไปรีเสิร์ฟ → วอยด์) · `payBurstTax.soul` · `trashCoresSpread.upTo/.ifSelfGot` · `buffChosen.symbolIfMinCost` · `refreshSpiritBrave` + `braveFieldOntoUltimate.hostFilter/.hostOptional` (ตั้ง chosenId = ผู้รวมร่าง) · `trashCoresToSelf.toChosen` · `symbolOverrideAllies.colors` (หลายสี สีละ 1 · symbolOverrideOf คืน `colors`) · ตัวกรอง `attacking` ·
  เขียว: `summonExhausted.opponentOnly/.byEffectOnly/.anyStep` · `exhaustOpponent.lockGame` (`refreshLocksGame`) · `opponentNoBlock` · `trashLock.opponentOnly/.filter` · `separateOpponentBraves.one` · oppDrew subject.sourceTypes · `lifeOnBattlerGone.soulCost` · step `battleAllowExhaustedBlock` (Soar)
  ม่วง: `soulPaysTwo` (payCost รับโซลคอร์ = 2 · PlayDialog `soulTwo`) · `oppMagicCoreTax` (magicBanned + step `ownSpiritCoresToVoid` ใน useMagic) · step `triggerAllyDeathEffect` / `staySelfFromWaiting` / `opponentClearsOwnCores` · trigger `allyBraveDestroyedByOpponent` · CountPer `trashCards` · เงื่อนไข `selfBraveHas`
  ขาว: trigger `oppReturnedToHand` / `ownDeckMilled` (+ `summonFromTrashFree.fromMilled`) · `milledAny` subject = การ์ดเจ้าของเอฟเฟกต์ทิ้งเด็ค · `lifeLossMillGuard` (ทิ้งเด็คแทนเสียไลฟ์: resolveBattle พัก `battle.lifeGuard` + resume · opponentLifeToReserve แทรกคิวถาม · ทางอื่น (lifeOnBlocked / ultBlockedLife / lifeOnBlockerDestroyed(+Trash) / lifeOnBattlerGone / symbolCompareLife / braveKillLife) เรียก `guardedLifeLoss` ใน effects.ts = เลื่อนเป็น opponentLifeToReserve เข้าคิวเมื่อมีตัวกันไลฟ์ · **ทางเสียไลฟ์ใหม่ที่ "โดยคู่แข่ง" ต้องเรียก guardedLifeLoss ก่อน loseLife**) · `payToUseCounter.magicFlash` (ใช้เมจิคจากมือด้วย trigger zone 'hand' · `oppAttackStepStart` ปลุกการ์ดในมือแล้ว)
  ฟ้า: step `discardTo` · `burstMagicBan` mode `all`/`notColor` + `burstOnly`/`if` · `opponentNoMagicThisTurn.maxCost` · `handCostDelta.bothPlayers/.mainStepOnly/.if` · `handCapDiscard` (ดอส-ไดมอส: ตรวจใน runQueueInner + `handCapPending` ท้าย applyAction)
  เหลือง: Mealtiply (増食 · ชื่อจากเจ้าของโปรเจกต์) = `revealSummon.mealtiply` + `mealtiplyBoost` · step `battleSwapBp` (resolveBattle เทียบ BP ทีละคู่ `atk`) · `exhaustOppAtZero` (`exhaustAtZero` ใน effects.ts ข้าง destroyOppAtZero) · `debuffAllOpponent.per` · `extraSymbol.perDiv` · ตัวกรอง `atMaxLevel` / `sameColorAsSymbols` (`symbolColorsOf`) · **`staticSources` ไม่ตรวจ `if`**: ตัวช่วยที่อ่านจากมันต้องเรียก conditionHolds เอง
- **BS27 (การ์ดพิมพ์ BS36)**: 五賢龍帝 "อัญเชิญในฐานะคอสต์ 5" = ability `summonAsCost` + action summon `asCost` (PlayDialog `data-as-cost` · Board.tsx เช็กจ่ายไหวด้วยคอสต์ที่ถูกกว่า · bot · อัญเชิญจากมือด้วยเอฟเฟกต์ทุกทางตรวจตัวกรองคอสต์ด้วย N ได้ = `handSummonMatch` ใน effects.ts: step อัญเชิญจากมือใหม่ต้องใช้ตัวนี้) · "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม" = เงื่อนไข `paidOriginalCost` (item.summonPaidOriginal จาก queueSummonTriggers `paidOriginal`: game.ts summon ที่ไม่ใช่ asCost / payForSummon / `placeCores.paidOriginal` · ไม่จ่ายคอสต์ = เท็จ Q5864 · **ทางอัญเชิญใหม่ที่จ่ายคอสต์ต้องส่ง paidOriginal**) ·
  `opponentTotalBp.maxFrom: 'chosenBp'` · `trashCoreToLife.per/.maxLife` · ตัวกรอง `bravedNoSymbol` · step `battleNoBpDestroyChosen` (`battle.noBpDestroy`) · เบรฟ `braveCondition.maxCost` ("คอสต์ไม่เกิน N")
  ขาว: trigger `oppBurstUse` (ก่อนเอฟเฟกต์ของเบิร์สคู่แข่ง) + `negateSubjectBurst` · `forceAttackChosen.any` (`state.mustAttackTurn`) · เงื่อนไข `imagineBoth` · `lifeShieldThisTurn.all` · deployNexus `paidWithSoul`
  ม่วง: `exhaustImmuneAllies` (**step ใหม่ที่เสื่อมสภาพการ์ดคู่แข่งต้องเพิ่มใน `EXHAUST_STEPS`**) · `payWithOppReserve` (payCost `oppReserve` · PlayDialog `oppPool` จ่ายอย่างเดียว) · trigger `oppStepStart` (`queueOppStepStart` ทุกสเต็ป) · `effectDestroyStay.discard` · subject `cause` · `lifeShieldThisTurn.maxAttackerCores` · `coresOffEverySpirit.downTo`
  **เน็กซัสที่ถือว่าเป็นสปิริต** (แพนเจีย BS36-XX02 · ability `nexusAsSpirit`): `nexusSpiritOf` / `isSpiritCard` ใน rules.ts (ประเภท/Lv/BP/คอสต์/เผ่า/ไม่มีเอฟเฟกต์/โจมตี-ป้องกัน) · หน้าเว็บย้ายไปแถวสปิริตระหว่างนั้น · **เช็กว่าการ์ดบนสนามเป็นสปิริต/อัลติเมทให้ใช้ `isSpiritCard(state, db, id)` แทน `isSpiritLike(def)`**
  เขียว: step `exileTrashType` (ระบุประเภท → การ์ดในแทรชทุกคนออกจากเกม: ไม่อยู่ในโซนใด · event `cardsExiled`) · `summonFromTrashFree.fromSubject` (เฉพาะการ์ดต้นเหตุ) · `setBurstFromField.self/.then` (`setFieldBurst`) · `handCostSet.deckOnly` (การ์ดตัวเองในเด็ค) · เงื่อนไข `selfOnField` ("เมื่อจบการต่อสู้ นำสปิริตนี้…" ต้องยังอยู่บนสนาม: returnSelfToHand ของการ์ดที่รอ = ขึ้นมือ) · **"ไลฟ์ลดด้วยการโจมตี"** (「アタックによって相手のライフを減らしたとき」 · Q&A ทางการ Q189 · เจ้าของโปรเจกต์สั่งให้ตรงทางการ 86.7.7 แทนกติกาเดิมที่นับผลในจังหวะตัดสินผล/ชนะการเทียบ BP ด้วย) = **ไม่ถูกป้องกัน → ไลฟ์ลดตามจำนวนเจ็มในจังหวะตัดสินผล เท่านั้น** (`queueLifeLostTriggers(..., byAttack = true)` จุดเดียวใน resolveBattle → trigger attackHitLife / allyAttackHitLife / hitLifeTurn / hitLifeSteps + oppLifeLost subject = ผู้โจมตี) · ผลอื่นระหว่างการต่อสู้ (ทำลายผู้ป้องกัน → ไลฟ์ลด เช่น อุสึบะคาเงโร่ / ชนะการเทียบ BP → ไลฟ์ลด / ถูกป้องกัน → ไลฟ์ลด / ผู้โจมตีหาย → ไลฟ์ลด) = **ไลฟ์ลดด้วยเอฟเฟกต์** (lifeLostByEffect) · **ทางลดไลฟ์ใหม่ในการต่อสู้ห้ามส่ง byAttack**
  เหลือง: Mealtiply เพิ่ม = ability `mealtiplyCost` (เปิดแล้วถือว่าคอสต์ N) / `mealtiplyFree` (เปิดแล้วอัญเชิญได้เสมอ: `mealtiplyMatch`) · trigger `allyMealtiply` (item.mealtiplyTotal → `bounceOpponent.maxCostMealtiply`) / `mealtiplySummoned` (item.milled → step `milledToHand`) · step `activateMealtiply` (`mealtiplyStepOf` หา revealSummon.mealtiply ในสคริปต์การ์ด) · `useMagicFromHandFree.burstInstead` · `negateOpponentSpirits` (คอสต์ตรงรายการ: `costNegator` ใน effectsNegated/negatedBy) · `summonNegatesOpp` (แจ็คโอแลนเทิร์น "ขณะถูกอัญเชิญ" = `whileSummoning` ใน rules.ts ตั้ง `summonNegating` → effectsNegated ของสปิริตคู่แข่ง = จริง + ข้ามแคช · ครอบ payableCost / dispatch action summon และ choose ที่วางคอร์อัญเชิญ (`summoningDef` ใน game.ts) · runQueue หยุดไว้ด้วย `pauseSummoning` = เอฟเฟกต์ในคิวไม่ใช่ "ขณะถูกอัญเชิญ") · `effectDestroyStay.sameState` · `unblockableByCost.levelsSpiritsOnly`
  ฟ้า: Stampede (突進) = `chooseBlockers.charge` (บังคับระบุตัวคอสต์ต่ำสุดที่รับผลได้ + `battle.chargeChain` → resolveBattle ทำลายผู้ป้องกันได้ = แทรก step ภายใน `chargePick` หน้าคิว (เลือกก่อนเบิร์ส · ยกเว้น `chargeExclude`) → ต้น endBattle ป้องกันต่อด้วย applyChosenBlockers + ล้าง resume 'endBattle') · trigger `oppSelfMilled` (millSelf/millSelfN) · `burstCostRequired` (คู่แข่งต้องจ่ายคอสต์ของเบิร์สนั้น: `burstCostRequiredSources` + taxOf ใน openBurst) · `summonOnOwnDiscard` (`offerSummonOnDiscard` ใน resolve ของ discard / discardUpTo) · turnTrigger `allyBlocked` (queueBlockedTriggers) · CountPer `discardedByThis` · `revealPickEach.distinctNames` · ตัวกรอง `costs`
- **BS28 (การ์ดพิมพ์ BS37)**: **Accel** = ability `accel { timing, cost, reduction, steps }` (ไฟล์การ์ด `Flash Accel :` / `Main Accel :`) → action `accel` (`accelUsable`: ในมือเท่านั้น ไม่ใช่นอกมือ + จังหวะ · จ่ายด้วย `accelCostDef` · ไม่ใช่การใช้เมจิค · จบด้วย step ภายใน `accelDone` = การ์ดไปนอกมือ) · หน้าเว็บ PlayKind `accel` + `responseOptions.activate` · บอท · ฉาก = แบบเดียวกับใช้เมจิค (event `accelUsed` → fx `spell` ป้าย ACCEL · จบ = `cardShown` → exit `outside` บินไปโซนนอกมือ · การ์ดยังอยู่ในมือระหว่างฉาก = ซ่อนด้วย `useCasting`) · ลากลงสนาม = `handFieldActions` (หลายทาง = สนามแบ่งช่องซ้าย/ขวา `data-field-drop`: อัญเชิญ | ใช้ Accel · `dropHand('field', index)`) · รายละเอียดการ์ด (เจ้าของโปรเจกต์อนุมัติแบบ): บรรทัด Accel = แถบหัวแบบการ์ดจริง `AccelHeader` (`accelSplit` ตัดหัว "คอสต์ N (ลดคอสต์ …) (ใช้ได้จากในมือเท่านั้น):" · สัญลักษณ์ลดคอสต์ `ReduceGem` = รูปทรงเจ็มทาสีอ่อน + กรอบขาว) · คำว่า Accel ในข้อความ = ป้าย `AccelTag` · ป้าย "● อัตโนมัติ" ถูกเอาออก (เหลือ "● ทำเอง") ·
  `exhaustPaysCost` (action summon `exhaustForPay` · `exhaustPaySources`) · เขียว: `quick.outsideOnly/.attackStepOnly` · `lifeOnWinChosenThisTurn` · `accelFromHand` (Accel จากเอฟเฟกต์ของการ์ดในมือ) · `oppMagicUse` จากมือ · `opponentNoBurstThisTurn.whileBravedAttacking` ·
  ม่วง: trigger `allyAccelResolved` · SubjectFilter `byAccel` (QueuedEffect.accel) / `bravedFamily` · `millCostReduceAb` (outsideOnly) · `blockTax.spiritAllCores` ·
  ฟ้า (นอกมือ): CountPer `outsideCards` / `outsideCount` · `perOutside` (staticBp / handCostPer / handCostDelta / millBoost) · `outsideSymbol` · `blockUnblockable` · `burstMagicBan.outsideCost/.bothPlayers` · `endTurnIfOpponent` (`state.endTurnNow` → passTurn ท้าย applyAction) · `accelCostDownThisBattle` · `oppBraveCostZeroNow` ·
  ขาว: `effectImmune.burstOnly` (ไม่รับผลเอฟเฟกต์เบิร์ส: queue[0] เป็นเบิร์สของการ์ดต้นเหตุ) · SubjectFilter `textIncludes` · `allyReturnedByOpponent` จากการ์ดในมือ (zone 'hand') ·
  Bombardment (砲撃 · ชื่อจากเจ้าของโปรเจกต์) = step `bombard` + `bombardCount` + trigger `bombardMissed` · `oppBraveBpZero` / step `oppBraveBpZeroNow` (เฉพาะระหว่างเอฟเฟกต์นั้น: ต่อท้าย `oppBraveBpZeroClear` · `braveBpZeroFor`) · CountPer `alliesDistinctNames` ·
  เหลือง: `lifeLossOutsideGuard` (ทิ้งการ์ดนอกมือแทนเสียไลฟ์จากเอฟเฟกต์ของคู่แข่ง: `lifeOutsideGuardCards` → opponentLifeToReserve / guardedLifeLoss) · step `battleReverseBp` / `revealOppTopThen` · trigger `mealtiplyMissed` (+ `activateMealtiply.which: 'subject'`, `mealtiplyRetry`) · `staySelfFromWaiting.sameState` · `bpStayThisTurn.anyWay` / `.may` · `accelFreeSummon` (action accel `free` → step `accelSummonSelf` · `accelFreeSource`) · `allyAttackLowLevelUnblock` (blockersFor)
- **BS29 (การ์ดพิมพ์ BS38) ฟ้า**: `braveSpiritStats.imagineOnly/.loseBraveEffects/.attackOnce/.if` (สกอร์-สเปียร์ REVIVAL: อิมาจินเดี่ยวที่มีคอร์โจมตีได้ใน canAttackWith) · `uHand.color: 'all'` · เงื่อนไข `burstFromHand` (เบิร์สจาก U Hand / `useHandBursts`) · step `revealToOutside` / `useHandBursts` · `mill.count: 'attackerCost'` · `maxLevelThisTurn.filter` · `millBoost.if` · `blockWhileExhausted.vsAttacker` · `noSummonTriggers.braves` · `noDestroyedEffects` · trigger `ownHandDiscarded` (**ทางทิ้งการ์ดในมือใหม่ต้อง emit `discarded`** = นับให้เอง) ·
  เขียว: trigger `allyReturned` / `allyReturnedToHand` (ทุกทาง) · CountPer `exhaustedByThis` · เงื่อนไข `ownSoulGone` · `revealSummon.untilMatches` · turnTrigger `allyWonBattle` · `exhaustOpponent.lockEndSteps` · step `deckSideCores` (`players[p].sideCores` → รีเสิร์ฟในเอนด์สเต็ป · หน้าเว็บ `SideCores` ข้างเด็ค + `LockCountBadge` นับเอนด์สเต็ปที่เหลือบนการ์ดที่ถูกล็อก) ·
  เหลือง: trigger `ownSealed` (เมื่อเรา Seal · มือ/แทรชด้วย zone) · `allyCostSet.total` · ability `unblockedVsCost` · `showFromHandAny.max` + step `runShownAccels` · `outsideToHand.any` · step `arrangeTop` · `sameFamilyAs: 'subject'` · allySummoned subject `paid` ·
  ม่วง: `uTrigger.triple` · allyUTriggerHit ส่ง `uTriggerHits` · `depletedByThis.atLeast` · CountPer `coresRemovedByThis` / `destroyedLevelByThis` · `soulToVoid.fromReserve` · `summonFromTrashFree.maxPer` · `battleColorless.subject` · ตัวกรอง `mostCores` · oppDepleted ปลุกการ์ดในมือ
- **attachScripts อ่านข้อความการ์ดแล้วปรับสคริปต์ให้เอง (86.3.x · อย่าเขียนซ้ำในสคริปต์)**: `"Flash แอทแท็คสเต็ปของ…"` → activated `attackStep` (เมนสเต็ปใช้ไม่ได้) ·
  `"[รวมร่าง] เมื่ออัลติเมทนี้/สปิริตนี้…"` → `hostType` (ผู้รวมร่างต้องเป็นประเภทนั้น) · `"เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง"` = นับรวมการ์ดชื่อเดียวกัน (Q217/Q22627: trigger → `oncePerTurnByName`, key ของ markOnce/usedFewerThan/onceFree ขึ้นต้น `@` → `onceKey` ใน rules.ts, ที่เหลือ `onceByName`) ·
  trigger `allyExhausted`/`oppExhausted` → `oncePerBatch` (เสื่อมสภาพหลายตัวในเอฟเฟกต์เดียว = ครั้งเดียว Q22669 · batch เดียวกันต่อเอฟเฟกต์ `exhaustBatch` · ยกเว้นข้อความ "ต่อจำนวน/ทุกครั้ง") ·
  Catalyze `then` ("หลังจากเบิร์สนั้นถูกสั่งใช้"): ต้องยังอยู่บนสนามที่เลเวลของ Catalyze (step ภายใน `requireSelfLevel` · Q5720/Q9542) และเกิดพร้อม trigger `allyBurstActivated` ของเบิร์สนั้น = ผู้ควบคุมเลือกลำดับ (`catalyzeThenFor` · Q29930) ·
  `allyDestroyed` / `allyDepletedByOpponent` **นับการ์ดที่ถูกทำลาย/สูญสลายเองด้วย** (เจ้าของโปรเจกต์กำหนด · `selfSubject` เฉพาะความสามารถบนสนาม) ข้อความ "ที่ไม่ใช่สปิริตนี้/ตัวอื่น" → `subject.other`
- **เบรฟเกินจำนวน** (ความสามารถ "รวมร่างได้ N ใบ" หายไป เช่น ชายนิ่ง เพนตัน โอเวอร์เลย์ออกจากสนาม · Q17922): `checkExcessBraves` ใน runQueueInner เทียบกับ `braveSlotsNow` (rules.ts) → เจ้าของเลือกเบรฟที่จะแยก (`separateBraveId` → braveFate)
- **สูญสลายไม่ใช่การถูกทำลาย** (กติกา 10): สูญสลายโดยคู่แข่ง = trigger `depletedByOpponent` + เบิร์ส `afterAllyDepletedByOpponent` เท่านั้น
  ข้อความ "ถูกทำลาย/สูญสลาย" = trigger `on: ['destroyedByOpponent', 'depletedByOpponent']` / เบิร์ส `alsoDepleted: true` · "ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง" (ไม่นับแพ้เทียบ BP) = `destroyedByOpponentEffect`
  · เอฟเฟกต์ "เมื่อถูกทำลาย" ทำงานขณะยังอยู่บนสนาม (engine นำออกจากสนามก่อน แล้วพักไว้ใน `state.depleting` จนเอฟเฟกต์จบ: "วางคอร์บนสปิริตนี้" = คอร์กลับรีเสิร์ฟ)
- **เปลี่ยนระหว่างเอฟเฟกต์ตอนประกาศโจมตี** (เจ้าของโปรเจกต์ยืนยัน 86.3.1 · ตามทางการ): **เลเวลเปลี่ยน** (คาโนปุส / ย้ายคอร์) = "เมื่อโจมตี" ของการ์ดนั้นที่เพิ่งเข้าเงื่อนไขทำงาน (`recheckAttackLevel` · คำตอบบันได 2015) ·
  **เบรฟที่มารวมร่างหลังประกาศโจมตี/ป้องกัน** (Catalyze / Draw Blade / Flash Quick เช่น ชีรุ + มิคาซึกิ, อุสึบะคาเงโร่) = Q&A ทางการ **Q372** (อัปเดต 2024/10/31 · เจ้าของโปรเจกต์สั่งให้ตรงทางการ 86.7.2):
  "[รวมร่าง] เมื่อโจมตี/ป้องกัน" ที่**ผลเกิดทันที** (ทำลาย จั่ว ฯลฯ) ไม่ทำงาน · ส่วนที่**เกิดผลจังหวะอื่น/มีผลตลอดการต่อสู้** (atBattleEnd / atBattleResolve / battle* / lifeOnBlockerDestroyed / buffSelf / symbolThisTurn) ทำงาน ·
  `battle.bravesSeen` จดเบรฟตอนประกาศโจมตี/ป้องกัน → `checkLateBraves` (คิวว่าง) → queueTriggers `lateBraves` + `deferredSteps` ใน effects.ts · step ใหม่ที่มีผลตลอดการต่อสู้ ตั้งชื่อขึ้นต้นด้วย `battle` หรือเพิ่มใน `DEFERRED_STEPS` ·
  (เคยอ้าง "Q17016" = อ้างผิด ยืนยันไม่ได้ · อย่าใช้) ·
  อุสึบะคาเงโร่บรรทัด 2 "ทำลายผู้ป้องกันด้วยการเทียบ BP → ไลฟ์ลงแทรช" (`lifeOnBlockerDestroyed`) นับเป็นจังหวะตัดสินผล = ทำงานเมื่อรวมร่างกลางการโจมตี (ตีความจาก Q372 · Q&A เฉพาะการ์ด Q20247–20249 ไม่ได้ตอบเคสนี้ · วิกิ batspi หน้าการ์ดเขียนว่า "ライフ貫通効果も【神速】と相性が良い" = ใช้คู่กับการลงกลางการต่อสู้ได้ · รอเจ้าของโปรเจกต์ตัดสิน)
- **"เมื่อถูกทำลาย…กลับขึ้นมือ" ≠ "…กลับขึ้นมือแทน"** (86.3.1 · Q&A ทางการ Q3197 วิแอร์เจ): แบบแรก = ถูกทำลายจริง (event destroyed / trigger / เบิร์ส "ถูกทำลาย") แล้วนำจากแทรชขึ้นมือ = `replaceDestroy.toHand` + `afterDestroy: true` (`afterDestroyReturn` เข้า batch เดียวกับ trigger ถูกทำลาย) · แบบหลัง (ซิลบาร์ ยันมะ) = `toHand` เฉย ๆ (แทนที่ ไม่ถูกทำลาย) ·
  `replaceDestroy` หลายอันใช้กับการ์ดใบเดียวได้พร้อมกัน (แอสเคลปิโอซ + วิแอร์เจ) = เจ้าของเลือก (`findReplacements` → chooseOne → step `destroyCard.only` · การ์ดชื่อ/บรรทัดเดียวกันนับเป็นอันเดียว · 86.7.1)
- **BP0 ไม่ถูกทำลายเอง** (เจ้าของโปรเจกต์กำหนด): ทำลายเฉพาะการ์ดที่เขียน "ทำลาย…ที่กลายเป็น BP0" = `debuffChosenOpponent.destroyAtZero`
- **อัลติเมทที่อัญเชิญด้วยเอฟเฟกต์ต้องผ่านเงื่อนไขอัญเชิญด้วย** (เจ้าของโปรเจกต์กำหนด 70.0.0): ตรวจที่ `placeCores` / `multiSummon` + กรองตัวเลือก (`conditionOk` / `freeSummonOk` ใน execStep, `effectSummonConditionOk`) · ไม่ผ่าน = ไม่ลงสนาม (เบิร์สอัญเชิญตัวเอง = การ์ดไปแทรช) ·
  การ์ดที่เขียน "โดยไม่สนเงื่อนไขอัญเชิญ" ใส่ `ignoreCondition: true` ที่ step (summonFromTrashFree / revealTakeAll / revealSummon / placeCores)
- **อัลติเมทไม่ใช่สปิริต** (58.0.0): `attachScripts` ปรับสคริปต์ตามข้อความการ์ดเอง (`spiritWording` ใน abilities.ts) ·
  บรรทัดที่ไม่พูดถึงอัลติเมท หรือมีคำว่า "สปิริต" เดี่ยว ๆ (`hasBareSpirit`) = `spiritsOnly` → `spiritLike` ใน execStep ไม่รวมอัลติเมท (ยกเว้นการ์ดนี้เอง และ step ที่ `filter.types` มี 'ultimate') ·
  บรรทัดที่ไม่พูดถึงอัลติเมทเลย: ตัด 'ultimate' ออกจาก types สปิริต/อัลติเมท + เงื่อนไข allyHas/opponentHas/alliesAtLeast ที่ไม่ระบุประเภทนับแค่สปิริต (ยกเว้นอ้างชื่อการ์ด) ·
  ท่อน "เมื่อสปิริต…" ของ trigger = subject.types สปิริต · ท่อน "หลังจากสปิริต…" ของเบิร์ส = `subjectSpiritsOnly` (`pendBurst(..., ultimate)` จด `ultimateOnly`) ·
  **เขียนสคริปต์**: ส่วนที่ข้อความเป็น "สปิริต/อัลติเมท" ต้องใส่ `types` ที่มี 'ultimate' เอง · step ที่ไม่มีตัวกรองแต่หมายถึงสปิริต/อัลติเมท = ใส่ `spiritsOnly: false` ที่ความสามารถ
- **เบิร์ส "หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง"** (`afterAllyDestroyedByOpponent`): นับเฉพาะสปิริต/อัลติเมท (รวมเบรฟที่อยู่เดี่ยวเป็นสปิริต) ตรวจใน `destroy` ของ ctx.ts · เน็กซัส และเบรฟที่รวมร่างถูกทำลายออก (`destroyOpponentBrave`) ไม่เปิด (เจ้าของโปรเจกต์กำหนด)
- **กติกา 14 (ตรวจแล้ว 23.0.0)**: บังคับป้องกัน True-Rage / Consecutive Blade ตรวจที่ `blockForced` ใน rules.ts (engine + หน้าเว็บใช้ตัวเดียวกัน; ป้องกันต้องจ่ายก่อน/ต้องใช้ Lv รวม = ไม่บังคับ) ·
  Dispersion (`disperse` ใน effects.ts): เมจิคที่เล็งหลายเป้าพร้อมกัน ("อย่างละ 1 ตัว" / "นอกจากนั้น") ใส่ `noDispersion: true` ที่ ability magic, เล็งเน็กซัสกระจายไม่ได้,
  สปิริตที่ใช้เป็นเมจิค (`item.asMagic`) และ [Flash] ที่จ่ายต่อจากเบิร์สกระจายได้ (เจ้าของโปรเจกต์กำหนด) · Kagemusha: การ์ด Kagemusha ที่ไม่รับผลเอฟเฟกต์นั้น = ดูดมาแล้วลบทิ้ง,
  step ใหม่ที่เล็งสปิริตคู่แข่งต้องเพิ่มใน `KAGE_STEPS` · เอฟเฟกต์ "…ทั้งหมด" (destroyAllOpponent / bounceAllOpponent / exhaustAllOpponent) ที่สปิริตของคู่แข่ง (มีโซลคอร์) อยู่ในกลุ่มที่โดน = **ใช้ Kagemusha ได้** แล้วเกิดผลกับตัว Kagemusha ตัวเดียว (ไม่เข้าเงื่อนไข = ไม่เกิดผลกับใคร) ตาม Q&A ทางการ Q955–957 (`kageAllGate` ใน effects.ts · เจ้าของโปรเจกต์สั่งให้ตรงทางการ 86.7.7 · เดิมไม่ทำงาน) · เอฟเฟกต์ที่มีผลต่อเนื่องตลอดสเต็ปใช้ไม่ได้ (Q958) · My Unit ใช้คู่เดิมซ้ำในการต่อสู้เดียวได้ (เจ้าของโปรเจกต์กำหนด) · ตีระบุ (`chooseBlockers.direct`): ตัวที่ถูกระบุออกจากสนามหมดก่อนป้องกัน = ตีระบุไม่สำเร็จ กลายเป็นการโจมตีปกติ: แฟลชก่อนป้องกันเกิดตามปกติ (หายตอนประกาศโจมตี = จุดตรวจ skipFlash1 ท้าย applyAction) แล้วฝ่ายป้องกันเลือกป้องกันด้วยตัวอื่น/ไม่ป้องกัน = เข้าไลฟ์ (`applyChosenBlockers` ใน game.ts · Q&A ทางการ JP Q24506 + batspi ルールQ&A Q324 · เจ้าของโปรเจกต์ให้ตรงทางการ JP · เดิม = การโจมตีจบ) · Run The Distance: ผู้โจมตีหายก่อนจบการต่อสู้ = ไม่ส่งคอร์ไลฟ์ (`attackerOnField`) · ตัวที่ระบุหายหลังป้องกัน = ยังส่ง · ยังไม่มีการ์ด: Rage ธรรมดา (ไม่บังคับอัลติเมท) · Poison Blade = BS20 ม่วง (ดู docs/cards-import.md)
- **รหัสการ์ดเปลี่ยน (ย้ายชุด / แก้รหัส) ต้องเพิ่มรหัสเดิม → รหัสใหม่** ใน `packages/cards/src/legacy-card-no.ts` (มีตารางรหัสแบบเดิม `BS01-SP-R001` → รหัสที่พิมพ์บนการ์ดอยู่แล้วทุกใบ) และเปลี่ยนชื่อไฟล์ภาพตาม
  (เด็คที่ผู้เล่นจัดไว้ / รหัสเด็คออนไลน์แปลงตอนโหลดด้วย `migrateEntries` ใน decks.ts) ไม่งั้นเด็คเก่าหาการ์ดไม่เจอ

**อัญเชิญแบบ Quick ที่ข้อความไม่ได้บอกที่มาของคอร์ = ใช้คอร์จากสนามและรีเสิร์ฟได้** (เจ้าของโปรเจกต์กำหนด 86.9.1 · เช่น Thunder Quick ของเกล-ฟีนิกซ์ Z = `quick.anyCores`) · Quick ปกติ (ข้อความ "…จากรีเสิร์ฟเท่านั้น") = รีเสิร์ฟเท่านั้น

**คำว่า "รวมร่าง" (合体) ไม่ใช่ "ร่วมร่าง"** (คำทางการ · เจ้าของโปรเจกต์กำหนด 86.7.5 · ผู้เล่นรายงาน): เขียนการ์ด/UI/คอมเมนต์ด้วย "รวมร่าง" · `parseCardText` (text-format.ts) แปลงคำเก่าให้เองกันไฟล์เก่าพัง

ถ้าข้อความการ์ดกำกวม: ตีความให้สมเหตุสมผล แล้ว **บอกเจ้าของโปรเจกต์ว่าตีความอะไรไว้** (เขาจะแก้ถ้าไม่ตรง)

### รูปประโยคเอฟเฟกต์ → วิธีเขียนสคริปต์ (กติกาจากเจ้าของโปรเจกต์ ดูฉบับเต็มใน `docs/rules/13-รวมข้อควรทราบ.md`)

| รูปประโยค | ความหมาย | สคริปต์ |
|---|---|---|
| ทั่วไป "เสื่อมสภาพ…2 ตัว" | บังคับ ทำเท่าที่ทำได้ | step ตรง ๆ (ไม่มีเป้าหมาย = ข้าม) |
| "สามารถ…" | เลือกไม่ใช้ได้ แต่ถ้าใช้ต้องทำเต็มที่เท่าที่ทำได้ (มี 3 ตัว ใช้ "2 ตัว" จะทำแค่ 1 ไม่ได้) | `chooseOne` [ทำ, ไม่ใช้] |
| "สามารถ X เพื่อ Y" | ต้องทำได้ **ทั้งสองท่อน** ไม่งั้นไม่เกิดทั้งคู่ | `chooseOne` + `options[].if` ตรวจทั้ง X และ Y (`opponentHas`, `deckAtLeast`, `handAtLeast`, `alliesAtLeast`, `selfCoresAtLeast`…) ตัวเลือกที่ทำไม่ได้จะไม่แสดง ถ้าเหลือแต่ "ไม่ใช้" = ไม่ถาม |
| "…หลังจากเอฟเฟกต์นี้ทำงาน…" | ทำตามลำดับ ท่อนหน้าทำไม่ได้ ท่อนหลังก็ยังเกิด และมีจังหวะให้เอฟเฟกต์ที่รออยู่ทำงานก่อน | steps ต่อกัน (เช่น `summonThisFree`) |
| "…หลังจากนั้น…" | เหมือนข้างบน แต่ทำต่อเนื่องทันที | steps ต่อกัน |
| "ในเทิร์นนี้…" | ติดจนจบเทิร์นแม้ตัวที่ให้ผลออกจากสนามแล้ว ถ้าเป็น "ทั้งหมด" ตัวที่ลงมาใหม่ในเทิร์นก็โดนด้วย | `buffAllies` (เก็บใน `state.turnBuffs`), `opponentCannotAttack` (`attackBans`) |
| "ในเกมนี้…" | ติดจนจบเกม | ยังไม่มี step |
| ไม่บอกระยะเวลา เช่น "[เมื่อสปิริตนี้โจมตี]: สปิริตนี้ BP+3000" (เจ้าของโปรเจกต์กำหนด) | มีผลจนจบช่วงนั้น (จบการต่อสู้นั้น) | `buffSelf.untilBattleEnd` / `symbolThisTurn.untilBattleEnd` (`card.battleBp` / `battleSymbols` ล้างใน `endBattle` และ `leaveField`) |
| "...นำกลับไปไว้บนสุด/ใต้สุดเด็คโดยเรียงลำดับได้" | เรียงทีเดียว คลิก 1..N แล้วยืนยัน | step `toDeckTop` / `toDeckBottom` → choice `arrange` (pick `{ order }`) |
| "…หรือ…" | เลือกทำอย่างใดอย่างหนึ่ง | `chooseOne` (ใส่ `if` ให้ตัวเลือกที่ไม่มีเป้าหมาย) |
| "ไม่เกิน N" | รวม N | `maxBp` / `maxCost` / `lifeAtMost` |
| "…เมื่อเป็นเช่นนั้น…" | ท่อนหน้าต้องทำได้จริงก่อน ท่อนหลังถึงเกิด | `ifDestroyed` / ตรวจใน engine (เช่น `replaceDestroy.mill` ต้องทิ้งเด็คได้ครบ) |

## หลักของ engine

- `applyAction` ไม่แก้ state เดิม (clone ทุกครั้ง) และต้อง deterministic (สุ่มด้วย seed ใน state) — ออนไลน์พึ่งสิ่งนี้
- เอฟเฟกต์เข้าคิว `state.queue` ทำทีละ step · ต้องให้ผู้เล่นเลือก = ตั้ง `state.choice` แล้วหยุด รอ action `choose`
  · **db (สคริปต์การ์ด) ใช้ร่วมกันทั้งหน้าเว็บ ห้ามให้ state อ้าง array ของสคริปต์ตรง ๆ**: runQueue `shift()` กับ `item.steps` → `enqueue` คัดลอกให้แล้ว · ใส่ item ลงคิวทางอื่น (`queue.push` / `splice`) ต้อง `[...ab.steps]` เอง (86.8.7: มิสทรัล-บิท `steps: quick.then` ถูกกินจนหมด = Seal หายทั้งหน้าจนรีเฟรช · เทสต์แยกเกมเดียวไม่เจอ)
  · อิมาจินมีผู้รวมร่าง 2 ตัว: `braveHostOf(อิมาจิน)` คืนตัวเดียว · ความสามารถ granted ต้องใช้ผู้รวมร่างที่กำลังไล่ (`card.braves` ของตัวนั้น) แล้วกรองฝั่งด้วย `grantedForHost` (86.8.7: Shield ฝั่งซ้ายไม่ทำงานใน `effectBlocker`)
- trigger ที่เกิดจากเอฟเฟกต์ที่กำลังทำงานเข้าคิวต่อจากเอฟเฟกต์นั้นทันที · เอฟเฟกต์ที่เกิดพร้อมกันของผู้ควบคุมเดียวกัน = ถามลำดับ (choice kind `order`)
  · choice `order` ตอบได้ทั้ง index (อันนั้นก่อน) หรือ `{ order: [index…] }` เรียงทั้งหมด (หน้าเว็บ OrderPanel ใช้แบบนี้ → `preOrdered` ไม่ถามซ้ำ · มีเอฟเฟกต์ใหม่แทรกระหว่างนั้น = ถามใหม่รวมกับอันที่ยังไม่ทำ) · `effectKey`: การ์ดชื่อเดียวกันคนละใบ ผู้ควบคุม/ที่นั่งเดียวกัน ขั้นตอนไม่มีคำว่า self = ผลเหมือนกัน (รวม ×N / ไม่ถามถ้าเหมือนกันหมด)
- เอฟเฟกต์ที่ผู้เล่นกดใช้เอง: [Evolution] = action `evolve`, เอฟเฟกต์ Flash ของการ์ดบนสนาม (ability `activated`) = action `activate`,
  อัญเชิญจากแทรช (ability `trashSummon`) = action `summon` ที่ cardId อยู่ในแทรช · ของใหม่แบบนี้ต้องเพิ่มใน `responseOptions` (store) ด้วย ไม่งั้น AUTO จะ pass Flash ข้ามไป
- **เล็งหลายเป้า = เลือกทีเดียว** (เจ้าของโปรเจกต์กำหนด): `ask()` แปลง choice `card` ของ step ใน `MULTI_STEPS` ที่ count > 1 เป็น `multiCard` (pick `{ cards }`)
  → step ภายใน `applyPicks` (ถาม Kagemusha ทุกเป้าก่อน แล้วเรียก `applyCardPick` ทีละใบต่อกัน) · ส่งคอร์หลายเม็ด = choice `distribute` (pick `{ alloc }`) → `coresOffBatch`
  · Kagemusha ที่ใช้แล้ว = เป้าทั้งหมดย้ายไปที่การ์ด Kagemusha (กติกา 14) · step ใหม่ที่เล็งหลายตัวด้วย count: เพิ่มใน `MULTI_STEPS`
- **แคชผลคำนวณ (`freezeForCache` ใน rules.ts)**: store ประกาศทุก state ที่ถืออยู่ → `cardLevel` / `currentBp` / `cardColors` / `cardFamilies` / `extraSymbols` / `fieldSymbols` / `payableCost` / `effectsNegated` / `maxLevelAllySource` / `statCopySource` จำผลต่อ state
  (engine ระหว่างทำ action ไม่ใช้แคช · ข้ามแคชเมื่อตัวกันวนซ้ำทำงานอยู่) · หน้าเว็บ **ห้ามแก้ state ใน store ตรง ๆ** (clone ก่อนเสมอ) · ตัวกันวนซ้ำใหม่ใน rules.ts ต้องเพิ่มในเงื่อนไขของ `memo` · เทสต์ `memo.test.ts`
- **บอท (`src/bot.ts`, ระดับกลาง · พื้นฐานโหมด Story)**: `botDecide` / `botAction` = หาท่า (`legalActions` รวมตัวเลือกระหว่างเอฟเฟกต์ทุก kind) → ลองบน `botView` (ซ่อนมือ/เบิร์สคู่แข่งและเด็คทั้งสองฝ่ายด้วยการ์ดว่าง `CLONE_CARD_NO` = ไม่โกง, ตัด log) →
  `settle` (เล่นต่อด้วยนโยบายง่ายจนถึงจุดตัดสินใจอิสระ) → `evaluate` (ไลฟ์, สนาม, คอร์, มือ, เบิร์ส, ความเสี่ยงโดนตีตายเทิร์นหน้า) · จบสเต็ป = คะแนนกระดานตอนนี้ (ไม่จำลองข้ามเทิร์น)
  · `evaluate` ให้คะแนนบรรทัดเอฟเฟกต์ที่เลเวลตอนนี้ใช้ได้ (`abilityValue`: เงื่อนไข soulOnSelf ต้องมีโซลคอร์จริง) · เมนสเต็ปมีท่าจัดคอร์ `coreMoves` (เพิ่มเลเวลจากรีเสิร์ฟ, วาง/สลับโซลคอร์) · จ่ายคอสต์ด้วย `payAny` (รีเสิร์ฟก่อน แล้วคอร์ส่วนเกินเหนือ Lv1 บนสนาม)
  · เทสต์ `bot.test.ts` (ตัวช่วย `bot-helpers.ts`): บอทเล่นกันเองทุกคู่ Starter + เด็คจากการ์ดทุกชุด (จับเอฟเฟกต์ที่ทำให้ค้าง/พังได้: เพิ่มชุดใหม่แล้วรันด้วย) + ชนะการสุ่มท่า
  · หน้าเว็บ: `bot/vsBot.ts` (`startVsBot(decks, { level, botName, onEnd, exit })`): บอทที่นั่ง p2 (`store.botSeat` / `botName`: มือคว่ำ, `mine()` = false, กั้น action ด้วย `setTutorialHooks`) เดินหลังแอนิเมชันจบ · บอทชนะการเสี่ยง = เลือกเอง (ห้ามรอฉากเปิดจบ: ฉากค้างรอการเลือก)
  · `BotOptions.level` 1–6 (ดาวของด่าน): ต่ำ = คะแนนคลาดเคลื่อน + โอกาสพลาด (`BLUNDER`) แบบ deterministic · ★6 = ท่าที่ดีที่สุด `LOOKAHEAD_TOP` ท่าคิดต่ออีกหนึ่งท่าถ้ายังเป็นตาเรา (`bestOneStep`)
- **โหมด SOLO (`screens/Solo.tsx`, screen `'solo'`)**: หน้าแรก (แนะนำ / เล่นล่าสุด / STORIES / ฝึกฝน = TUTORIAL + VS BOT) → รายการด่าน → ฉากเปิดการ์ด → แผนที่ด่าน
  · ข้อมูลด่าน `solo/gates.ts` (โหนด scenario / practice / duel / goal / locked, `after` = ปลดล็อก + เส้นเชื่อม, `afterAny` = ทางแยกให้เลือก (ผ่านทางไหนก็ได้ · `nextNode` ข้ามทางที่ไม่ได้เลือก), `col`/`row` = ตำแหน่ง (row 0–2: ใช้แถว 2 = แผนที่ 3 แถว) · id โหนดที่ถูกลบ = ความคืบหน้านั้นถูกทิ้งตอนโหลด, `deck()` = เด็คของด่านเป็นรหัส `c:`, `avatar` รูปคู่แข่ง, `description` / `deckDescription` ข้อความในแผงด่าน / หน้าดูเด็คคู่แข่ง) ·
  **เนื้อเรื่อง: อ่าน `docs/story/sengoku.md` ก่อนเขียนบทใหม่** (โลก, 6 แคว้น, ตัวละคร, แม่แบบโหนด, สถานะ, ข้อตกลง) · บทเนื้อเรื่องยุคเซ็นโงคุ (`SENGOKU_GATES`): 6 แคว้นตามสี (`emblem` = ตราแคว้น ได้เมื่อถึงเป้าหมาย) + บทสุดท้าย `requires: SENGOKU_REALMS` · `soon` = ยังไม่เปิด · `gateUnlocked` / `emblemEarned` · ชนะโหนดครั้งแรก = EXP โบนัส (`firstClearBonus`) · โหนด practice ที่มี `lesson` = บทเรียนสอนเด็ค (`solo/lessons.ts` → `startTutorial(id, { onDone, exit })`) ·
  ความคืบหน้า `solo/progress.ts` (localStorage `bs-solo` ใน `SETTING_KEYS`) · ดวลจบ = `onEnd` บันทึกผ่าน, หน้าผลมีปุ่ม "กลับไปที่ด่าน" (`vsBotExit()` ใน MatchResult)
- **เลเวลผู้เล่น (`src/progression/level.ts`)**: EXP ใน localStorage `bs-exp` (ซิงก์บัญชี: รวม = ค่าที่มากกว่า `mergeExpJson`) · `matchExp` = สูตร EXP ต่อเกม · ให้ EXP ที่หน้าผลการดวล (`MatchResult` → `addExp` + `ExpGain`) และบทเรียนผ่านครั้งแรก · ห้องออนไลน์ส่งเลเวลที่ `rooms/<code>/levels` (`setLevel`, สมาชิกห้องดวล `DuelMember.level`) · แสดงด้วย `components/LevelBadge.tsx`
- **โหมด 2VS2 (`src/seats.ts`, กติกา `docs/rules/15-2vs2.md`)**: `createGame({ partnerDecks })` → `state.mode = '2v2'` · ฝั่ง p1/p2 = ทีม, สนาม `players[p].field` ใช้ร่วมกัน, การ์ด/คอร์มี `seat` (1 = คนที่สอง, ไม่มี = 0)
  · โซนส่วนตัวของที่นั่ง 1 อยู่ที่ `players[p].partner` · engine **สลับโซน** (`useSeat`) ให้ที่นั่งที่ทำ action (`action.seat`) / ผู้ควบคุมเอฟเฟกต์ (`itemSeat`) อยู่ที่ `players[p]` ระหว่างทำงาน แล้วคืนเป็นที่นั่ง 0 เมื่อจบ action (`restoreSeats`) → โค้ดเดิมที่ใช้ "ของเรา" ได้โซนของคนที่ทำอยู่เอง
  · ส่งของไป "เจ้าของ" ใช้ `ownerZones(s, cardId)` / `zonesOf(s, p, seat)` · `normalizeSeats` ย้ายการ์ด/คอร์ที่หลงไปโซนเพื่อนกลับหลังทุก step · คอร์ที่ใช้จ่าย/จัดได้ = `ownField` (ของตัวเอง)
  · ไลฟ์คู่แข่งลดทั้งสองคน (`loseLife`), step ที่ลงผลกับเด็ค/มือ/เบิร์สคู่แข่ง = `OPP_ZONE_STEPS` (ทำทีละคน: step ภายใน `oppSeat`) · trigger จากมือ/แทรช = `teamHand` / `teamTrash`
  · จบเมน/แอทแท็คสเต็ป = ทุกคนกดพร้อม (`seatsReady`), แฟลช = ทุกคนกดผ่าน (`flash.seatsPassed`) · บอท: `actorSeats` + `legalActions` ติดที่นั่งให้ · เทสต์ `2v2.test.ts`, `2v2-bot.test.ts`
  · `applyAction` รับ state ที่สลับที่นั่งไว้ได้ (คืนเป็นที่นั่ง 0 ก่อนเสมอ) · หน้าเว็บ (ตอนนี้มีแค่ดวลกับบอท: `startVsBot(..., { partners })`): ผู้เล่น = p1 ที่นั่ง 0, อีก 3 ที่นั่งเป็นบอท (`botTurn` ใน vsBot.ts, `BotOptions.seat`)
    `partnerTurn` (store) = ตาของเพื่อนร่วมทีม → `mine`/`controls` เป็น false + แถบ "รอเพื่อนร่วมทีม" · `TeamPlate` (Hud) ป้ายคนที่สองของแต่ละทีม + ดูมือเพื่อน · `OwnerTag` (Board) ป้ายเจ้าของการ์ดบนสนาม
  · **Team Battle ออนไลน์** (DUEL → Team Battle): ห้องดวล `meta.team` = โต๊ะละ 4 ที่นั่ง `TableSeat` p1/p1b/p2/p2b (`tableSeats`, `seatKey`/`keySide`/`keySeat` ใน online/transport.ts) · ห้องเกมมี `setup.partnerDecks` + ที่นั่ง p1b/p2b
    `OnlineState.seat` · state ในเครื่องเก็บ **ในมุมของที่นั่งตัวเอง** (`asMySeat` หลังทุก action) · `dispatch` ติด `seat` ให้ action · `autoAdvance` ต้องตัดสินตามที่นั่งด้วยสำเนาที่สลับที่นั่ง (ห้ามขึ้นกับมุมของเครื่อง ไม่งั้น 4 เครื่องเดินไม่ตรงกัน)
  · **1VS2** (กติกา 15 ข้อ 10): `partnerDecks` ระบุแค่ฝั่งเดียว → อีกฝั่งไม่มี partner = `state.solo` (ไลฟ์ `SOLO_LIFE` 10, คอร์สเต็ป +2, ดรอว์สเต็ปจั่ว 2 ใน game.ts) · โค้ด 2VS2 ตรวจ `players[p].partner` ต่อฝั่ง (ห้ามถือว่า mode 2v2 = มี partner ทั้งสองฝั่ง)
    หน้าเว็บ: VS BOT เลือก 1VS2 / 2VS1 (`startVsBot(..., { partners: { p2 } })`) · Team Battle โต๊ะ 3 คน = 1VS2 (`tablePlayers` ใน store, `gameSeats(setup)` ใน transport) · เทสต์ `1v2.test.ts`
    ทดสอบ: 4 แท็บ `?online=local` (สคริปต์ CDP: import store ด้วย URL เดียวกับที่แอปโหลด จาก `performance.getEntriesByType('resource')` ไม่งั้นได้ store ตัวใหม่)
- `config.manualDraw` (หน้าเว็บเปิดไว้): Draw Step หยุดรอ action `drawStep` · เทสต์ใช้ค่าเริ่มต้น (จั่วเอง) · ฝั่งที่มีเพื่อนร่วมทีม (2VS2) จั่วอัตโนมัติเสมอ (เจ้าของโปรเจกต์กำหนด · 1VS2 ฝั่งคนเดียวยังกดเอง)
- 2VS2 หน้าเว็บ: ช่อง Burst แต่ละที่นั่ง = `data-burst-seat="<p>:<seat>"` (แอนิเมชันเบิร์สใช้ `burstSeatSel` / `burstRect` ตาม `card.seat`) · ภาพร่างจัด Core (`truth`) ไม่หายเมื่อ action ของที่นั่งอื่นมาถึง (`restoreDraft` ใน receive)
- เปลี่ยนลำดับ action ที่ engine คาดหวัง = ห้องออนไลน์ที่เล่นค้างอยู่จะเล่นต่อไม่ได้ (บอกเจ้าของโปรเจกต์ด้วย)
- ความสามารถถาวร (ไม่ผ่านคิว) ไม่มี `effectResolving` → ตรงจุดที่มัน "ลงมือจริง" ให้เรียก `emitStatic(ctx, { cardId, source })` (event `staticApplied`)
  หน้าเว็บจะเรืองแสงการ์ดต้นเหตุ + ป้าย "เอฟเฟกต์ถาวร" · ตัวช่วยหาต้นเหตุ: `staticSources` / `effectBlocker` / `negatedBy` / `bounceBottomSource` ใน rules.ts
  · Shield กันใน `hits()` ของ execStep แล้ว (เรียก `hits` หลังกรองเป้าตามเอฟเฟกต์เสมอ ไม่งั้นเรืองแสงผิดใบ)
  · ผลที่ "เพิ่งเริ่มมีผล" (Lv คอสต์ +N ใน `checkDepletion`) เทียบกับ `ctx.start` (state ก่อน action) · เรืองแสงเฉพาะตอนตัวเลขเปลี่ยนจริง ไม่ใช่ทุกครั้งที่เช็ก

## หลักของหน้าเว็บ

- **สองภาษา TH/EN (`src/i18n/` · แผน `docs/plans/i18n-english/`)**: ข้อความ UI ใหม่ทุกจุดห่อ `t('ข้อความไทย', { vars })` + ใส่คำแปลใน `i18n/en/*.ts` (เทสต์ `i18n.test.ts` ล้มถ้าลืม) · ข้อความจาก engine/สคริปต์ (prompt, label) แสดงผ่าน `tr()` · label ใหม่ในสคริปต์การ์ด = เพิ่มใน `i18n/en/runtime.ts` (`runtime.test.ts` จับ) · ห้ามห่อข้อความที่ใช้เป็นข้อมูล/เทียบค่า/ส่ง engine-ออนไลน์ · engine ยังเป็นไทย (ภาษาไม่กระทบการเล่น/ออนไลน์) · เปลี่ยนภาษา = โหลดหน้าใหม่ (`bs-lang` ต่อเครื่อง)

- แอนิเมชันทั้งหมดมาจาก `eventsToFx` ใน store: event ของ engine → รายการ Fx ที่มี `delay` ตามไทม์ไลน์ `t`
  ค่าที่ต้องรอแอนิเมชัน (BP, เลเวล, Core ใหม่) ใช้ `holds` / `coreDelays` ไม่ให้โชว์ก่อนแอนิเมชันถึง
- ป้าย (banner) แสดงทีละอัน delay นับตอนขึ้นเป็นอันแรกของคิว · `isFxBlocking` = แอนิเมชันที่ต้องจบก่อนให้ผู้เล่นทำต่อ
- ฝั่งคู่แข่งหมุน 180° ทั้งแผ่น (Tailwind v4 `rotate-*` ใช้ CSS property `rotate` แยกจาก `transform`)
- จอสัมผัส: การลากของเบราว์เซอร์ (HTML5 drag) ใช้กับนิ้วไม่ได้ → `installTouchDrag` (DragGhost.tsx) แปลงการลากนิ้วบน element ที่ draggable เป็น dragstart/dragover/drop ให้ตัวรับเดิม (ปัดแนวนอนบนการ์ดในมือ = เลื่อนพัด ไม่ลาก) · ทุกอย่างที่ลากได้ยังควรมีทางแตะแทน (หน้าจัดเด็คใช้ pointer events ลากได้ทั้งเมาส์และนิ้ว)
- **การตัดสินใจระหว่างเกมทำบนกระดาน ไม่ใช้ Modal** (เจ้าของโปรเจกต์ต้องการเห็นสนามตลอด):
  เลือกการ์ดนอกสนาม (เด็ค/แทรช) = พัดการ์ด `RevealFan` · จ่ายคอสต์/วาง Core = คลิก Core บนกระดาน + แถบ `PromptBar`
  · อัญเชิญด้วยเอฟเฟกต์ทุกแบบ (เบิร์ส/มือ/เด็ค/แทรช) ใช้แผง `SummonPanel` ที่มุมสนาม (การ์ด, ปุ่ม Lv, ผล Lv/BP, คำเตือนสูญสลาย)
  · อัญเชิญหลายใบ (choice `multiSummon`) = `store.multi`: เลือกจากพัด → วาง Core / คลิกผู้รวมร่างทีละใบ → ส่งทีเดียว
  · เล่นการ์ดจากมือ/แทรชตามปกติ (`PlayDialog.tsx`) = แผงที่มุมสนามเหมือนกัน: Core ที่จะจ่าย/วางอยู่ใน `store.playCores` (Core บนกระดานแสดงวงสี คลิกเพื่อสลับ)
- แผงตัวเลือก (choice `option` ใน `PromptBar` → `OptionList` ใน Controls.tsx): ข้อความขึ้นต้น `ไม่/ข้าม/ยกเลิก` = ปุ่มเทาไว้ท้าย (`DECLINE`) · ข้อความซ้ำ = ปุ่มเดียว ×N · มีชื่อการ์ดในมือผู้เลือก = แผ่นมีภาพการ์ด (`cardInLabel`) · ตั้งชื่อ label ใหม่ให้เข้ากฎนี้ (ตัวเลือกไม่ทำอะไร ขึ้นต้นด้วย "ไม่…") ·
  Kagemusha = เลือกจากการ์ดในมือ (`kagemushaChoice` ใน store อ่าน step `kageSet` ของแต่ละตัวเลือก → การ์ดในมือเรืองแสง ป้าย KAGEMUSHA, ตัวที่ถูกเล็ง = `kageForce.orig` ป้าย "ถูกเล็ง", แถบมีแค่ปุ่ม "ไม่ใช้") · เปลี่ยน label/ลำดับ step ใน `kagemusha()` ของ effects.ts ต้องดูตัวนี้ด้วย
- ตั้งค่าการเล่นของผู้เล่น (ยืนยันโจมตี, เรียง/จับการ์ดในมือ, คลิกเดียวเล่น) อยู่ใน `src/prefs.ts` (localStorage, ไม่กระทบ engine)
- **ชุดที่ยังไม่เปิดให้เล่น = `src/hiddenSets.ts`** (`HIDDEN_SETS`: เว็บจริงไม่โหลดเข้า db ของหน้าเว็บ · dev server เห็นครบ · รายการซ้ำใน vite.config.ts ส่วน donateAvatars) · ตอนนี้ว่าง (86.8.0 เปิดครบทุกชุด)
- **การ์ดใหม่ของอัปเดตล่าสุด = `src/newCards.ts`** (`NEW_BOXES` = ชุดที่เพิ่งเปิดให้เล่น → แบนเนอร์ข่าวหน้าแรกมีสไลด์ละ Box (BS / SD · `useNewBoxes` ใน Home.tsx · แตะ = `CardListDialog` การ์ดทั้งชุด) · `NEW_CARDS` version / title / sets / cardNos = ตัวกรอง "การ์ดใหม่" หน้าจัดเด็ค (การ์ดในชุด `sets` + ใบใน `cardNos`)) · **ขึ้นเว็บการ์ดใหม่ต้องแทนที่ทั้งสองรายการ** · ตัวกรองหน้าจัดเด็ค (`DeckFilters.tsx`): แถบเลื่อน คอสต์/BP/คอร์ขั้นต่ำ, ชุดในเกม/ต้นรหัส, หมวดผลเอฟเฟกต์ (`EFFECTS` อ่านชื่อ step ในสคริปต์การ์ด: step ใหม่ที่เป็นผลหลักควรเพิ่มในหมวด) · ลำดับเด็คที่จัดเอง = `bs-deck-order` (`moveMyDeck` ใน decks.ts · ซิงก์ตามบัญชี · `loadMyDecks` คืนตามลำดับนี้)
- **มือมุมขวาล่าง (`prefs.handDock` ฟีเจอร์ทดลอง ค่าเริ่มต้นปิด · เจ้าของโปรเจกต์กำหนด · `BottomHand` / `HandDock` ใน Board.tsx)**: ป้ายแนะนำในเกมครั้งเดียว `HandDockTip` (ลองเลย / ไว้ทีหลัง → `prefs.handDockTipSeen`) · ป้าย "ใหม่ · ทดลอง" ในหน้าตั้งค่า · ปกติการ์ดในมือเป็นแผงย่อที่มุม (ใส่ `data-hand-card` ทุกใบ + `data-player-target`: แอนิเมชันจั่ว/ลง/กลับขึ้นมือ/โจมตีตรงใช้ตำแหน่งนี้) · แตะ = `useHandDock.centered` พัดกลางจอ + ปุ่มเก็บมือ (กลับมุมเมื่อเปลี่ยนสเต็ป/เทิร์น · แตะตรงไหนก็ได้นอกพัด = เก็บ แล้วคลิกนั้นยังทำงานตามปกติ: ตัวฟัง click แบบ capture ใน BottomHand ยกเว้นการ์ดในมือ / ปุ่ม / แผงเล่นการ์ด·เมนูการ์ด / ระหว่าง play·playCores·multi·ลาก·เลือกคอร์ / มี choice) ·
  ถูกถาม (Kagemusha / choice card·multiCard ที่ candidates อยู่ในมือ / choice option "ใช้ Trigger Counter: X" · "U Hand (จากมือ): X" (จับชื่อการ์ดในข้อความ) / Flash Timing ของเรา = ทุกใบที่มี Flash/Quick (`handMagicTimings` / `quickAbility`) ใบที่ `responseOptions` ไม่มี = `dimUnusable` ยกขึ้นเท่ากัน + ป้ายเทา "ใช้ไม่ได้" (ไม่ใช้ฟิลเตอร์มืด: เจ้าของโปรเจกต์บอกว่าดูไม่ออก) · เจ้าของโปรเจกต์กำหนด) = `HandFan only` เฉพาะใบนั้นกลางจอ · วางคอร์/จ่ายคอสต์/เลือกเป้าบนสนาม = `HandFan sink` · ปุ่ม ดูการ์ด/Chain/Log = `CornerButtons inline` ในแถวมุมซ้ายบน, AUTO = `AutoPill` ข้างปุ่ม PASS ·
  สลับมุม ⇄ กลางจอ = FLIP (`handCardRects` จำตำแหน่งตอน render ก่อนสลับ → `flyHandCards` เลื่อนด้วย translate/scale ซ้อนบน transform ของพัด) · 2VS2 / บทเรียน = พัดกลางจอแบบเดิมเสมอ · คำถามใหม่ที่ให้เลือกการ์ดจากมือด้วย choice kind อื่น ต้องเพิ่มใน `asked` ของ BottomHand ไม่งั้นการ์ดค้างอยู่ที่มุม
- **ปฏิเสธเร็ว (`components/QuickDecline.tsx`)**: คลิกขวา / Space = ตัวเลือกปฏิเสธของคำถามตอนนี้ (`quick` ใน PromptBar → `useQuickDecline`: ไม่เปิดเบิร์ส / PASS แฟลช / ตัวเลือก "ไม่…" อันแรก · ไม่ใช้กับการป้องกัน · ไม่นับคลิกขวาจากนิ้ว `lastInputWasTouch` · ปิดในบทเรียน `lessonRunning` (ไม่ใช่ `tutorialRunning`: ดวลกับบอทก็ตั้ง hooks นั้น)) ·
  จำการปฏิเสธ = `store.autoDecline` (`burst`: ใบเดิม เทิร์นเดิม · `flash`: แอทแท็คสเต็ปของเทิร์นเดิม) → `AutoDeclineBar` ส่ง action ปกติของเครื่องนี้ให้เอง (**ไม่อยู่ใน autoAdvance**: ออนไลน์ทุกเครื่องต้องเดินเหมือนกัน) + ป้ายเหนือมือ / `BurstMuteBadge` ที่ช่อง Burst · ปุ่มที่กดด้วยคลิกขวาได้มีป้าย `ShortcutTag`
- **Log แบบบัตร (`components/GameLog.tsx` · `buildRows`)**: อ่าน `state.log` จัดกลุ่ม = เอฟเฟกต์ (effectResolving / Magic / Burst / Flash) เป็นบัตร + ผลที่ตามมาจนกว่าจะมีเอฟเฟกต์ใหม่ / ผ่าน Flash / เปลี่ยนสเต็ป · การต่อสู้ = บัตรโจมตี (ป้องกัน / ชนะ-ทำลาย / เสียไลฟ์) · อัญเชิญ/วางเน็กซัส = บัตรเล็ก ·
  การ์ดในมือ/จั่วของคู่แข่ง = คว่ำ (`secretFor`: ออนไลน์/บอท/รีเพลย์ · หยิบขึ้นมือหลัง `cardsRevealed` ในกลุ่มเดียวกัน = เห็นหน้า) · แตะรูป = ปัก + `store.inspectLines` → CardInspector ไฮไลต์บรรทัด "ทำงานในเหตุการณ์นี้" · event ใหม่ที่ผู้เล่นควรเห็น: เพิ่ม case ใน `buildRows` (ไม่งั้นเป็นบรรทัดข้อความจาก formatEvent)
- **โซ่ผนึกช่อง Burst (`components/BurstSeal.tsx` · เจ้าของโปรเจกต์เลือกแบบ 86.7.4)**: ผู้เล่นถูกห้ามสั่งใช้เบิร์สทุกใบ = `burstSealOf` (rules.ts: blockOpponentBurst / burstBans / battle.noBurst · ห้ามตามคอสต์/สีของใบ = ไม่ผนึก) → ห่วงที่ขอบการ์ด + โซ่ 5 เส้นยืดตรงพาดข้าม (ไม่ส่ายแบบงู · ไม่มีกุญแจ) → การ์ดบีบ + "BURST SEALED" · ป้ายช่วงเวลาใต้ช่อง · ปลด = โซ่หดกลับเข้าขอบ + "ปลดผนึก" · อ่านจาก state ล้วน (ไม่มี event) เริ่ม/ปลดเมื่อ `isFxBlocking` ว่าง · CSS `.bs-link` / `.bs-eye` / `bs-*` ใน index.css · การห้ามเบิร์สแบบใหม่ที่ห้ามทุกใบ: เพิ่มใน `burstSealOf` ด้วย
- **ฉากไร้ผล (`components/NegateFx.tsx` · เจ้าของโปรเจกต์กำหนดแบบ: เหมือนฉากเอฟเฟกต์ทำงาน แต่แทนแสงวาบที่ขอบด้วยไฟช็อตภายในการ์ด + การ์ดเป็นสีเทา · ตำแหน่งเดียวกับตอนเอฟเฟกต์ทำงาน)**: การ์ดบนสนามสูญเสียเอฟเฟกต์ (`cardLocked.negated` / `effectsLostAll`) = fx `cardActivate` + `negated` (CardActivate ใน Fx.tsx ใช้ `ShockOverlay`) · เมจิค/เบิร์สไร้ผล (`magicNegated`) = fx `negate` ช็อตบนการ์ดที่เวทีแล้วการ์ดเป็นสีเทา · ความสามารถถาวรที่ปิดเอฟเฟกต์ (เมียวโอดาบแดง / เอลชา / No.38 ฯลฯ ไม่มี event) = ท้าย eventsToFx เทียบ `effectsNegated` ก่อน/หลัง → การ์ดต้นเหตุเรืองแสง (`negatedBy`) แล้วช็อตทุกใบพร้อมกัน (ทดลอง `?scenario=myouou`) · เวลา `NEGATE_MS` ใน store · ป้ายค้าง "ไร้เอฟเฟกต์" + สีเทาบนการ์ดที่ `effectsNegated` (`useNegated` / `NegatedTint` / `NegatedBadge` ใน FieldCard) · การทำให้ไร้ผลแบบใหม่: emit `magicNegated` / `cardLocked { negated }` ให้หน้าเว็บเล่นฉาก · ทดลอง `?online=local&scenario=negate`
- Chain นอกการต่อสู้: นับเอฟเฟกต์ตั้งแต่ action ล่าสุดของผู้เล่น (`chainFloor` ใน store, ไม่นับ choose/passFlash/moveCores)
- **ประสิทธิภาพกราฟิก**: แสงเรืองกระพริบ (inline style fx-choice-glow / fx-flash-glow / fx-tag-glow / phase-btn-pulse) ถูกแทนด้วย ::before/::after ที่สลับ opacity ใน index.css (ห้ามใช้ ::before/::after เองบน element ที่ใส่แสงเหล่านี้)
  · แอนิเมชันที่วนตลอดให้ขยับเฉพาะ transform/opacity และไม่ใช้ตัวแปร CSS ใน keyframes (การ์ดจอทำแทนไม่ได้)
- ไอคอนใช้ SVG ใน `components/Icon.tsx` (อีโมจิ/สัญลักษณ์พิเศษเป็นกล่องว่างบน Windows 7)
- สี Tailwind v4 เป็น `oklch()`: ถ้าอัปเดต Tailwind ให้รัน `npm run legacy-colors`
- โหมดออนไลน์: `?online=local` ใช้ transport ในเครื่อง (ทดสอบสองแท็บได้โดยไม่ต้องมี Firebase) · `&lag=<ms>` = จำลองเน็ตช้าของแท็บนั้น
- **ต่อ Realtime Database เฉพาะตอนใช้** (`holdDb` / `withDb` ใน online/firebase.ts · แผนฟรีรับพร้อมกัน 100): เมธอดของ `firebaseTransport` ถูกห่อให้อัตโนมัติ (ตัวฟัง `watch*` = ต่อค้างตลอดที่ฟัง, ที่เหลือ = ต่อระหว่างทำ) · บัญชี (`firebaseCloud`) ห่อด้วย `withDb` · ไม่มีใครใช้ 30 วิ (`DB_IDLE_MS`) = `goOffline` · ใช้ฐานข้อมูลทางใหม่ต้องผ่าน transport หรือ `withDb` · ตัดการเชื่อมต่อ = onDisconnect ทำงาน (สมาชิก/ปิง/รายการห้องหาย) ระหว่างอยู่ในห้องต้องมีตัวฟังค้างไว้
- **ปิง / การเชื่อมต่อ (`online/net.ts` + `components/NetStatus.tsx`)**: ทุกที่นั่งเขียน `rooms/<code>/pings/<ที่นั่ง>` = `{ ms, n }` ทุก 7 วิ (ms = เวลาที่เซิร์ฟเวอร์ตอบรับครั้งก่อน, ลบเองเมื่อหลุด) ·
  `SeatPing` ข้างชื่อบน PlayerPlate / TeamMiniPlate (+ `PlatformTag`: แพลตฟอร์มของที่นั่งนั้น = `pf` ในปิง จาก `detectPlatform()` ใน src/platform.ts · เวอร์ชันเก่าไม่ส่ง = ไม่แสดง) · `NetWarning` = หลุด (`.info/connected` ผ่าน `transport.watchConnected`) / action ที่ส่งแล้วยังไม่กลับ (`markSent` ใน sendActions → `markEchoed` ใน receive) / ที่นั่งอื่นเงียบเกิน `STALE_MS`
- **บัญชีผู้ใช้ (`src/account/`)**: Firebase Auth (Google / Email) ผูกกับ uid ไม่ระบุตัวเดิม (`linkWithPopup` / `linkWithCredential`) · ซิงก์ชื่อ รูปโปรไฟล์ (`bs-avatar`) เด็ค และการตั้งค่า
  - **ต้องล็อกอินก่อนเข้าเกม** (เจ้าของโปรเจกต์กำหนด): `App` แสดง `screens/Login.tsx` (หน้าไตเติล + แผงเข้าสู่ระบบ) จนกว่าจะล็อกอินและแตะเริ่ม · ออกจากระบบ = กลับหน้าไตเติล
    ทดสอบ UI ด้วย `?online=local` (บัญชีจำลอง) หรือเรียก `account.signUpEmail(...)` จาก `/src/account/account.ts` ก่อนเรียก `__game`
  - ข้อมูลอยู่ที่ `profiles/<uid>` (คนล็อกอินอ่านได้) และ `users/<uid>` (เจ้าของเท่านั้น) · เด็คเก็บเป็นรหัส `c:...` (RTDB ตัด null ใน array ทิ้ง ห้ามเก็บ `foils` ตรง ๆ)
  - เก็บในเครื่องก่อนเสมอ แล้ว `account.ts` เช็กการเปลี่ยนแปลงทุก 2.5 วิส่งขึ้น · ดึง+รวมตอนล็อกอิน/เปิดแอป · กลับมาที่แท็บ = อ่านแค่ `users/<uid>/rev` (ทุกครั้งที่เขียนข้อมูลบัญชีต้อง `bumpRev`) ดึงทั้งหมดเมื่อ rev เปลี่ยน/เกิน 30 นาที (`merge.ts` ฟังก์ชันล้วน มีเทสต์ `merge.test.ts`)
  - การตั้งค่าที่ซิงก์ = รายชื่อคีย์ localStorage `SETTING_KEYS` ใน account.ts: เพิ่มการตั้งค่าใหม่ที่อยากให้ตามบัญชี ให้ใส่คีย์ที่นี่ + วิธีใช้ค่าใหม่ใน `applySettings`
  - `?online=local` หรือไม่มีค่า Firebase = บัญชี/คลาวด์จำลองใน localStorage (`localCloud.ts`) ทดสอบซิงก์ได้โดยไม่ต้องมีเน็ต
  - หน้าต่างที่เปิดจาก element ที่มี `backdrop-blur` ต้อง `createPortal` ไป `portalRoot()` (portal.ts) ไม่งั้น `position: fixed` ถูกจำกัดอยู่ในกรอบนั้น
- **กระดานพอดีจอ (`BoardFit` ใน App.tsx)**: กระดานสูงเกินพื้นที่ (จอเตี้ย / Windows ขยาย 125%) = ย่อด้วย transform scale (ต่ำสุด 0.6) + หัก marginBottom · แถบล่าง 104px (มือมุมขวาล่าง = 56px: กระดานชนขอบบนป้ายชื่อพอดี · เจ้าของโปรเจกต์ต้องการ) ห้ามตัดทิ้ง: ป้ายชื่อเรา / แผงมือ / พัดกลางจออยู่ในแถบนี้ (ตัดแล้วป้ายชื่อทับ Reserve)
- **เว้นขอบจอ** (ตั้งค่า bs-edge เฉพาะเครื่อง, จอขอบโค้ง): `#app` ใน index.html หดเข้าจากขอบ + `transform` = กรอบอ้างอิงของ `position: fixed` · สคริปต์ viewport แปลงพิกัด (getBoundingClientRect / clientX / elementFromPoint / innerWidth) ให้นับจากมุม `#app` ·
  **ของลอยทุกชนิด (createPortal / element ที่ appendChild) ต้องวางใน `portalRoot()` ห้าม `document.body`** ไม่งั้นตำแหน่งเพี้ยนเท่าระยะเว้นขอบ
- หน้า DUEL (`screens/Lobby.tsx`, screen `'lobby'`): เมนูการดวล → Room Match → สร้างห้อง / รายการห้อง → หน้าห้อง
  ห้องดวล (`store.duel`, ฟังก์ชัน `duel*` ใน store) อยู่ที่ `rooms/<code>` = `DuelRoom`: สมาชิก ≤6 (`members`, ลบเองเมื่อหลุด), โต๊ะ (`tables/<n>`: seats / ready / game)
  ทั้งสองที่นั่งกดพร้อม → เครื่องที่นั่ง p1 สร้างห้องเกม `rooms/<code>-<id>` (โครงสร้างห้องเกม 2 คนเดิม: setup/actions) แล้วตั้ง `tables/<n>/game`
  ผู้เล่นทั้งสองเข้าด้วย `enterRoom` เดิม · ผู้ชม = `enterRoom(..., spectator)` (`online.spectator`: mine/controls เป็น false, มือคว่ำทั้งสองฝ่าย)
  ผู้เล่นออกจากเกม = โต๊ะกลับไปรอพร้อมใหม่ · รายการห้องอยู่ที่ `lobby/<code>` (count/max) · โหมด `?online=local` ใช้ path tree ใน localStorage
  **ห้องค้าง**: ทุกห้องจดเวลาล่าสุดที่ `rooms/~index/<code>` (`touchRoom` ตอนเข้า + ทุก 10 นาทีระหว่างอยู่) · เปิดรายการห้อง = `sweepRooms` ลบห้องที่เงียบเกิน 12 ชม. (`removeRoom`: ห้อง + `-chat` + lobby + ดัชนี, ชั่วโมงละครั้งต่อเครื่อง · ข้ามห้องที่ยังมี `members` / `pings` · ยังไม่รู้เวลาเซิร์ฟเวอร์ (`serverOffsetKnown` รอต่อติดก่อนอ่าน) = ไม่กวาด) ·
  เจ้าของปิดห้องดวล = ลบห้องเกมของโต๊ะที่ไม่มีคนนั่งด้วย · ผู้เล่นคนสุดท้ายออกจากเกมของโต๊ะ = ลบห้องเกม · ห้องใหม่ที่มีข้อมูลยาวต้องเข้าทาง `removeRoom` ไม่งั้นค้าง
  กฎ Realtime Database อยู่ที่ `database.rules.json` (+ `firebase.json`) ไม่ได้ deploy อัตโนมัติ: แก้ path ใหม่ใน DB ต้องแก้ไฟล์นี้
  แล้วให้เจ้าของโปรเจกต์วางใน Firebase Console → Realtime Database → Rules (หรือ `npx firebase-tools deploy --only database`)
  ไม่งั้น path ใหม่ถูกปฏิเสธ (เช่น `lobby` ใช้ไม่ได้ = รายการห้องว่าง แต่เข้าด้วยรหัสยังได้)
- **ไม่มีการกระทำ / หลุด (ออนไลน์ 1VS1, `components/AfkWatch.tsx` · เจ้าของโปรเจกต์กำหนด)**: เลือกเริ่มก่อน/หลัง 10 วิ (`PREGAME_CHOOSE_MS`, นับใน MatchIntro) หมดเวลา = สุ่มจาก seed (`pregameTimeout` → setFirst ที่นั่งไหนเขียนก่อนก็ได้ ค่าเดียวกัน) ·
  ระหว่างเกม รอคู่แข่ง (`actorOf`) แล้วไม่มี action ใหม่และไม่แตะหน้าจอ (ปิงส่ง `a` = นับการแตะ/คลิก → `peers.activeAt` ใน online/net.ts) 30 วิ = ป้าย "ถือว่าหลุด" · อีก 30 วิ = เครื่องเราส่ง `concede` + `timeout: true` แทนเขา (`forfeitOpponent`, EndReason `timeout`) ·
  คู่แข่งไม่เคยมี action ในรอบนี้เลย (`actedInRound`) = หลุดก่อนได้เล่น → แผง "ไม่นับผล" ออกได้โดยไม่บันทึก · Team Battle ยังไม่ใช้
- **Casual Match (จับคู่อัตโนมัติ 1VS1, `casualStart` / `casualCancel` ใน store, หน้าต่าง `CasualMatch` ใน Lobby.tsx)**: คิวที่ `match/queue/<เลขกติกา engine>/<uid>` (จับคู่เฉพาะเลขกติกาเดียวกัน, หลุด = เซิร์ฟเวอร์ลบเอง) ·
  ทุก 2.5 วิ (`casualTick`): อัปเดตสัญญาณชีพ `seen` → คนที่มาทีหลังล็อกตัวเอง (`claimedBy` = ตัวเอง) แล้วจองคนที่รอนานที่สุดด้วย transaction (เรียงด้วย `at` แล้ว uid: สองคนไม่จองกันเอง) → สร้างห้องเกม `cm-…` (ผู้จอง = p1) แล้วเขียนรหัสห้องที่ `match/found/<uid>` ให้อีกฝ่ายเข้าเป็น p2
  · คนในคิวที่ "ยังมีชีวิต" = เห็น `seen` เปลี่ยนภายใน 10 วิตามนาฬิกาเครื่องเรา (ไม่เทียบนาฬิกาข้ามเครื่อง · ค้างนานกว่านั้นถูกลบ) · ถูกจองแต่ไม่มีห้องภายใน 15 วิ = ปลดเองกลับเข้าคิว
  · ออกจากเกม `cm-…` ครบทุกคน = ลบห้อง (เหมือนห้องของโต๊ะดวล) · รอเกิน 60 วิ หน้าต่างเสนอดวลกับบอท · ทดสอบ 2 แท็บ `?online=local` (แท็บละ uid)
  · หน้า Casual = `CasualPage` (view `'casual'`) · ประวัติ `casualHistory.ts` (localStorage `bs-casual-history` 50 เกม, บันทึกใน MatchResult · id = รหัสห้อง-รอบ)
    · หน้าประวัติ = view `'casualHistory'` (`CasualHistoryPage`) · เด็คคู่แข่ง = view `'casualDeck'` → `DeckDetail foreign` (MyDeck.tsx: ไม่มีปุ่มลบ, บันทึกเป็นเด็คของฉัน) · รหัสเด็คคู่แข่ง `oppDeckCode` (ประวัติเก่า = จาก Replay: `oppDeckOf`)
  · **Replay** (เก็บในเครื่อง `bs-casual-replays` 30 เกม): `ReplayData` = seed + เด็ค + ผู้เริ่มก่อน + action ทั้งหมดของห้อง (จดใน `applyBuffered` → `replayLog`) · เล่นซ้ำด้วย applyAction + autoAdvance แบบเดียวกับออนไลน์
    · `store.replay` = โหมดดูอย่างเดียว (`dispatch` / `mine` / `controls` = ไม่ได้, มุมมอง/มือคว่ำตาม `replay.me` / `reveal`) · `ReplayBar` แทน PromptBar · `startReplay` / `replayStep` / `replaySeek` / `exitReplay`
    · ดูได้เฉพาะเลขกติกา (engine) เดียวกัน (`replayPlayable`) เพราะ engine เปลี่ยนแล้วเดินไม่ตรง · ทดสอบด้วยบอท 2 แท็บ: แท็บพื้นหลังไม่เล่นแอนิเมชัน (headless) ต้อง `Page.bringToFront` สลับแท็บ
- **เพื่อน + ชวนเข้าห้องดวล (`online/friends.ts` + `components/Friends.tsx` · ไม่ใช้กับ Casual Match)**: `installFriends` (main.tsx) เริ่มเมื่อล็อกอิน: เขียนดัชนี `ids/<Player ID>` = uid (ค้นด้วย ID แล้วตรวจ `playerId(uid)` ซ้ำในเครื่อง) ·
  ฟังค้างไว้ตลอด (เจ้าของโปรเจกต์เลือก: เห็นคำชวนทุกหน้านอกเกม) `friends/<uid>` (`{ at, name?, avatar? }` ชื่อสำรองเมื่ออ่าน profiles ไม่ได้ = `friendFace`) / `friendReq/<ผู้รับ>/<ผู้ขอ>` / `invites/<ผู้รับ>/<ผู้ชวน>` (หมดอายุ `INVITE_TTL` 10 นาที) ·
  รับคำขอ = เขียน `friends/<ผู้ขอ>/<เรา>` ก่อน (กฎยอมเมื่อยังมีคำขอค้าง) แล้วฝั่งเรา แล้วลบคำขอ · ชวนได้เฉพาะคนที่มีเราในรายชื่อ (กฎตรวจ `friends/<ผู้รับ>/<ผู้ชวน>`) ·
  สถานะ `presence/<uid>` = `{ state: online | room | game, at }` (onDisconnect ลบ · ลงใหม่ทุกครั้งที่ต่อติด · ไม่เก็บรหัสห้อง: ห้องที่ไม่แสดงในรายการเป็นความลับ) อ่านเฉพาะตอนเปิดรายชื่อ (`useFriendPresence`) ·
  UI: `FriendsButton` (Home มุมขวาบน) → `FriendsPanel` (อยู่ในห้องดวล = ปุ่ม "ชวน" · เมนูห้อง "ชวนเพื่อนเข้าห้อง") · `FriendToasts` (App, screen ≠ game) · `AddFriendButton` (สมาชิกห้องดวล / MatchResult ใช้ `online.uids` / ประวัติ Casual ใช้ `opponentUid`) ·
  รับคำชวน = `duelLeave` ห้องเดิม → `duelJoin` ด้วยเด็คล่าสุดของหน้า DUEL (`bs-lobby-deck`) · `?online=local`: uid = ต่อแท็บ (Player ID ในแผงเพื่อนไม่ตรงกับหน้าหลักที่ใช้ uid บัญชีจำลอง) และไม่มี profiles
- **แจ้งปัญหา (`components/ReportDialog.tsx`)**: ส่งเข้า Discord ผ่าน Webhook ห้องละตัว (Forum: แจ้งบั๊ก / การ์ดทำงานผิด / ข้อเสนอแนะ) จาก GitHub variables `VITE_REPORT_WEBHOOK_BUG` / `_CARD` / `_IDEA` (ไม่ตั้ง = ไม่มีประเภทนั้น, ไม่ตั้งเลย = ซ่อนปุ่ม) ·
  URL อยู่ในโค้ดหน้าเว็บ (ไม่มีเซิร์ฟเวอร์): ปิด @ ทุกแบบ + ส่งได้ 1 ครั้ง/นาที/เครื่อง · แจ้งจากในเกมแนบ `game-state.json` (สถานะเกมทั้งหมด) · ห้องข้อความธรรมดาไม่รับ `thread_name` = ส่งซ้ำแบบไม่มี · ติดแท็ก Forum อัตโนมัติ = รหัสแท็กใน `TAGS` (รหัสผิด = ส่งซ้ำแบบไม่ติดแท็ก)
- **หน้าสนับสนุน (ซ่อน: ไม่มีลิงก์จากในแอป · noindex)**: `/donate/` (apps/web/public/donate/) = ปุ่มไปหน้าชำระเงิน EasyDonate (`easydonateUrl` ใน `config.js` · ว่าง = ปุ่มปิด) + ภาพตัวอย่างใบขอบคุณ `preview.png` · `/donate/thanks/` = สร้างภาพใบขอบคุณเอง (canvas · ใช้ `qr.png` + ชื่อบัญชีใน config.js) ·
  **ใบขอบคุณอัตโนมัติ → Discord**: EasyDonate webhook (รูปแบบ "ปกติ") → Pages Function `functions/api/easydonate.ts` (ตรรกะ + เทสต์ที่ `server/easydonate.ts`: ตรวจ `?key=` = `EASYDONATE_WEBHOOK_KEY`, กันซ้ำด้วย `referenceNo` ใน Cache API) → สั่ง workflow `donate-card.yml` (workflow_dispatch บน main · `GITHUB_DISPATCH_TOKEN` สิทธิ์ Actions: Read and write) รัน `scripts/donate-card/render.mjs` (satori + resvg: สร้าง PNG แบบที่เจ้าของโปรเจกต์อนุมัติ · ธีมสีแอป) โพสต์ด้วย Secret `DISCORD_DONATE_WEBHOOK` (ปิด @ ทุกแบบ) ·
  สร้างภาพที่ GitHub Actions เพราะใช้ CPU ~100–200 ms เกินลิมิต Cloudflare แผนฟรี (10 ms) · workflow ต้องอยู่บน `main` ก่อนถึงสั่งได้ · ทดสอบ: แท็บ Actions → Run workflow (โพสต์จริง) / `node render.mjs --out x.png` (ไม่โพสต์) · แก้แบบภาพแล้วสร้าง `preview.png` ใหม่ (คำสั่งอยู่หัว render.mjs) ·
  หน้า /donate/ = ฟอร์มของเรา (ชื่อ / ข้อความ / จำนวนเงิน ขั้นต่ำ 10 / รูป) + **การ์ดตัวอย่างสด** (HTML วาดให้ตรงกับ render.mjs: แก้แบบภาพต้องแก้ทั้งสองที่) → ลิงก์ EasyDonate `?name=&message=&amount=` · จอกว้าง = ฟอร์มซ้าย การ์ดขวา, ≤860px = การ์ดบน ·
  รูปในใบขอบคุณ (ไม่ให้พิมพ์ Player ID · ไม่ต้องล็อกอิน): "เลือกจากการ์ดในเกม" (ตารางค้นหาชื่อ = ชุดเดียวกับ AvatarPicker: `donate/avatars.json` สร้างตอน build ด้วยปลั๊กอิน `donateAvatars` ใน vite.config.ts ชี้ภาพย่อที่มีแฮช · ค่าเริ่มต้น `bs-donate-card` → `bs-avatar` → `#<รหัสการ์ด>`) หรือ "อัปโหลดรูปเอง" (ครอป/ย่อ 256×256 JPEG ในเบราว์เซอร์ → `POST /api/donate-image` → R2 binding `DONATE_IMAGES` → `#U-<id>` · จำใน `bs-donate-image` / `bs-donate-pick`) → ลิงก์ EasyDonate เติม `?name=…&message=#…` (EasyDonate รับ name / message / amount ทางลิงก์) → `lookupAvatar` อ่าน `#…` จากข้อความ (การ์ด = raw.githubusercontent · U- = `/api/donate-image/<id>`) แปลงด้วย sharp เพราะ satori อ่าน webp ไม่ได้ · ไม่มีรหัส/ไม่พบภาพ = โลโก้เกม ·
  **รูปอัปโหลดใช้เฉพาะใบขอบคุณ ไม่ใช่รูปโปรไฟล์ในเกม** (เจ้าของโปรเจกต์เลือก · รูปไม่เหมาะสม = ลบทีหลัง: ลบโพสต์ Discord + ลบไฟล์ใน R2) · `server/donate-image.ts`: ไม่ต้องล็อกอิน, ตรวจ magic bytes JPEG/PNG/WebP, ≤ 300 KB, 1 รูป/นาที/IP (Cache API) · ทดสอบในเครื่อง: `npx wrangler@4 pages dev apps/web/dist --r2=DONATE_IMAGES` + `DONATE_SITE=http://127.0.0.1:8788 node render.mjs …` · Secret `DISCORD_DONATE_WEBHOOK` อยู่ใน Environment secrets ของ github-pages (เหมือน Secret อื่น · workflow ใส่ `environment: github-pages`) ·
  เคยทำระบบรับเงินผ่าน Omise (commit 80.0.0) แล้วเลิกใช้ (ยุ่งยากเกินไป) · SW ไม่แคช `/api/*` และเก็บหน้าแอปเฉพาะหน้าแรก
- **โพสต์อัปเดตเข้า Discord**: หลัง deploy สำเร็จ `scripts/post-update.mjs` ส่ง changelog ของเวอร์ชันที่ใหม่กว่า commit ก่อนหน้าเข้าห้อง "อัปเดตเกม" (Secret `DISCORD_UPDATE_WEBHOOK` · ไม่ตั้ง = ข้าม · ทดสอบ `node scripts/post-update.mjs --dry`) → ข้อความ changelog = ข้อความที่ผู้เล่นเห็นใน Discord ด้วย
- **บทเรียน (`src/tutorial/`)**: เมนู TUTORIAL หน้าหลัก + ชวนเล่นครั้งเดียวสำหรับ ID ใหม่ (บัญชีสร้างตั้งแต่ `TUTORIAL_SINCE`, กดข้ามได้): ค้างฉากวาร์ปของ Login.tsx (`WarpOut hold`) แล้วขึ้นแผง: ตั้งชื่อ (`WelcomeName`) → เลือกรูปโปรไฟล์ (`WelcomeAvatar`) → ชวนเล่นบทเรียน · ป้ายในหน้าหลักเป็นทางสำรอง · ใช้การ์ด SD01 · กล่องข้อความล้วน (เจ้าของโปรเจกต์กำหนด)
  - `lessons.ts` = ข้อมูลบทเรียน: `setup()` จัด state ด้วย engine (เด็คไม่สับ, `put` วางการ์ดลงสนาม) · ขั้น = `focus`/`allow` (selector ที่ส่องไฟ/กดได้), `expect` (action ที่รอ), `until` (รอ state), `draw` (โชว์หน้ากดจั่ว), `free` (เล่นอิสระ: action ฝั่งเราได้หมด กล่องข้อความย่อ) · `bot` = คู่แข่งตัดสินใจ (null = `smartBot`: จั่ว/อัญเชิญเทิร์นละ 1 ถ้า `botSummons`/โจมตี/ป้องกันเมื่อ BP สูงกว่า/ผ่าน Flash) · `passed` = ด่านที่ต้องชนะ (แพ้ = ลองใหม่)
  - `tutorial.ts` = ตัวรัน: `store.setTutorialHooks` กั้น action ใน `dispatch` (นอกขั้นตอน = ไม่ทำ) · `startScripted(state)` เริ่มเกมไม่มีฉากเปิด · มุมมองคงที่ฝั่ง p1 ระหว่างเรียน
  - `TutorialOverlay.tsx` = ไฟส่อง + กล่องข้อความ + บล็อกการกดทุกที่ (capture) ยกเว้นจุดใน focus/allow ของขั้นที่รอ action
  - จุดที่ส่องไฟใช้ `data-tutorial="..."` (turn-badge, step-<สเต็ป>, play-panel, hand-menu, phase-btn = PASS, prompt-<key> = ปุ่มในแถบคำสั่ง เช่น prompt-opt0 / prompt-pay · `data-tutorial-lock` = ปุ่มมุมซ้ายบนที่กดไม่ได้แม้เล่นอิสระ) และ data-* เดิม (`data-life`, `data-reserve`, `data-hand-card` ฯลฯ): เปลี่ยน UI ตรงนี้ต้องดูบทเรียนด้วย
  - ความคืบหน้า = localStorage `bs-tutorial` (อยู่ใน `SETTING_KEYS` ซิงก์ตามบัญชี)

## ทดสอบ UI

ไม่มี Playwright: ใช้ headless Edge ผ่าน Chrome DevTools Protocol ด้วยสคริปต์ node สั้น ๆ (เก็บใน scratchpad ไม่ใช่ในโปรเจกต์)
- เปิด `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe --headless=new --remote-debugging-port=<port>`
- `window.__game` = Zustand store (เช่น `__game.getState().startLocal({ p1: 'sd01', p2: 'sd03' })`)
- จำลองมือถือ: `Emulation.setDeviceMetricsOverride` (844×390, mobile, screenOrientation) + `Emulation.setTouchEmulationEnabled`
- ถ่ายภาพหน้าจอแล้วเปิดดูเอง อย่าเชื่อแค่ว่าโค้ดคอมไพล์ผ่าน · ปิด dev server/เบราว์เซอร์เมื่อเสร็จ

## กับดักที่เจอแล้ว (Windows + Git Bash)

- **อย่าแก้ไฟล์ด้วย `node -e "…"` หรือ heredoc ที่มี backtick / `${}` / `$`**: shell กินตัวอักษรทำให้โค้ดพัง
  ใช้ Edit tool หรือเขียนสคริปต์ `.cjs` ด้วย Write tool แล้วรัน · ในสคริปต์แทนข้อความด้วย `s.split(a).join(b)`
  **ห้าม** `s.replace(a, b)` ที่ b มี `$` (`` $` `` / `$&` ถูกตีความ → เคยทำให้ไฟล์ซ้ำทั้งก้อน)
- ไฟล์ปนกันระหว่าง CRLF/LF: สคริปต์แก้ไฟล์ควร normalize `\r\n` ก่อนค้นหา แล้วคืนแบบเดิม
- `scripts/build-cards.ts` รันด้วย node (type stripping): import ภายใน packages ต้องมีนามสกุล `.ts` และ import ค่าได้เฉพาะไฟล์ที่ไม่ import ต่อแบบไม่มีนามสกุล
- ไฟล์ข้อมูลใน `packages/cards/data/*.json` สร้างใหม่ทุกครั้งที่ `npm run cards` — แก้ที่ `.text` เสมอ

## เวอร์ชัน / Changelog

- เลขเวอร์ชันและ Changelog อยู่ที่ `apps/web/src/changelog.ts` ที่เดียว (เวอร์ชันของแอป = รายการบนสุดของ `CHANGELOG`)
- **ทุกครั้งที่จะ push ของที่ผู้เล่นเห็นได้ขึ้นเว็บ**: เพิ่มรายการใหม่บนสุด (ระบบเลขตั้งแต่ 86.0.0 · เจ้าของโปรเจกต์กำหนด: PATCH = แก้บั๊ก/แก้การ์ด, MINOR = การ์ดชุดใหม่/ฟีเจอร์ใหม่,
  MAJOR = เปลี่ยนใหญ่จริง ๆ นาน ๆ ครั้ง — **ไม่ขึ้น MAJOR เพราะแก้ engine แล้ว**) เขียนเป็นภาษาไทยแบบที่ผู้เล่นอ่านเข้าใจ
  · **เลขกติกา `engine`** (จำนวนเต็ม ในรายการ changelog): +1 ทุกครั้งที่ผลการเล่นของ engine เปลี่ยน (สคริปต์การ์ด / กติกา / ลำดับ action) · ใส่เฉพาะรายการที่เปลี่ยน (ไม่ใส่ = เท่าก่อนหน้า)
    → `ENGINE_VERSION` / `WIRE_VERSION` (`86.0.1+r87`) / `engineOf` / `showVersion` ใน changelog.ts
  แล้วให้เจ้าของโปรเจกต์ดูข้อความก่อน commit
- build เขียน `version.json` (vite.config.ts อ่านเลขจาก changelog.ts) แอปที่เปิดค้างไว้เช็กไฟล์นี้ทุก 10 นาที/ตอนกลับมาที่แท็บ
  ถ้าใหม่กว่า = ขึ้นป้ายให้อัปเดต · เปิดเวอร์ชันใหม่ครั้งแรก = เด้ง "มีอะไรใหม่" (`version.ts`, `components/Updates.tsx`)
- Service Worker (`public/sw.js`) ห้าม cache `version.json` / `asset-manifest.json` · ชื่อ CACHE `bs-dual-v2` ต้องตรงกับ `src/gameData.ts` (ห้ามเปลี่ยน = ข้อมูลที่ผู้เล่นดาวน์โหลดไว้หาย)
- **ดาวน์โหลดข้อมูลเกมทั้งหมด** (`src/gameData.ts` + `components/GameDataUi.tsx`, ตั้งค่า → ข้อมูลเกม): build เขียน `asset-manifest.json` (ทุกไฟล์ใน assets/ + ขนาด) → โหลดเก็บใน Cache ทีละ 6 ไฟล์ ·
  SW ตอบ assets/ จาก cache ก่อนเสมอ (ชื่อไฟล์มีแฮช) + ตัด Range (เพลง) จากไฟล์เต็มที่เก็บไว้ · เลือกโหลดไว้ (`bs-fulldata`) = เวอร์ชันใหม่แพตช์ส่วนที่ขาด + ลบไฟล์เก่าให้เอง · dev = unsupported (ทดสอบด้วย `vite preview` + build ที่ตั้ง `VITE_PERF_HOOKS=1` → `__gameData`)
- ห้องออนไลน์เก็บเวอร์ชันของแต่ละที่นั่ง (`rooms/<code>/versions` = `WIRE_VERSION`, เขียนแยกหลังสร้าง/เข้าห้อง): เลขกติกาไม่ตรง = เข้าห้องไม่ได้ / เจ้าของห้องเห็นคำเตือน (`compatibleVersion` / `sameMajor` เทียบ `engineOf`)
  ดังนั้นการแก้ engine ที่ทำให้ผลการเล่นเปลี่ยน **ต้องเพิ่มเลข `engine`** ไม่งั้นคนละเวอร์ชันจะเข้าห้องเดียวกันแล้วเดินไม่ตรงกัน (คิว Casual `match/queue/<engine>` และ `replayPlayable` ใช้เลขนี้ด้วย)

## Git / deploy

- commit และ push **เฉพาะเมื่อเจ้าของโปรเจกต์สั่ง** · **ทำงานบน branch `Dev`** (commit/push เข้า `Dev` ได้เมื่อสั่ง · push เข้า `Dev` ไม่รัน Actions ไม่ deploy)
- **ขึ้นเว็บ** = รวม `Dev` เข้า `main` แล้ว push `main` (เฉพาะเมื่อเจ้าของโปรเจกต์สั่งให้ขึ้นเว็บ) แล้วกลับมาทำงานต่อบน `Dev`
- หลัง push: GitHub Actions รันเทสต์ + build + deploy ขึ้น Cloudflare Pages (`wrangler pages deploy`, Secret `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`, ชื่อโปรเจกต์ `PAGES_PROJECT` ใน deploy.yml) · ส่วนหัว cache ของ Cloudflare = `apps/web/public/_headers` · รอผลจาก
  `https://api.github.com/repos/Fillybodyknow/Battle-Spirits-Dual-TH/actions/runs?head_sha=<sha>` แล้วรายงาน
- ค่า Firebase อยู่ใน environment variables ของ GitHub (`VITE_FIREBASE_*`) ไม่อยู่ใน repo
