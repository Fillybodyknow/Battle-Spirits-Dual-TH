# นำการ์ดใหม่เข้าเกม (งานต่อเนื่อง · อ่านก่อนทำต่อ)

## สถานะล่าสุด (ส่งต่องาน) — อัปเดต 2026-12-08

**งานปัจจุบัน: BS36 → ชุดในเกม BS27** (ชุดเดียว 87 ภาพ ต่อจาก BS35 → BS26 · `data/bs27-scripts.ts` + `loadBS27Cards` + เทสต์ `test/bs27.test.ts` · ซ่อนไว้ใน `HIDDEN_SETS` + vite.config.ts · ทำทีละสี ขั้นตอนเดียวกับ BS35)
- ภาพ: `cards-list/BS36/<สี>/` (แดง 15 · ขาว 15 · ม่วง 13 · เขียว 14 · เหลือง 15 · ฟ้า 14) · ครอปมุมดูไอคอนลดคอสต์: `crop36.cjs` ใน scratchpad (ตัด 300×130 มุมบนซ้ายต่อเป็นตาราง) · ฟ้า = หกเหลี่ยมฟ้า · ขาว = แปดเหลี่ยมเทา
- **แดง ✅ 15 ใบ** (`cards-list/BS36/แดง.text` · ชื่อไทยตั้งเอง **ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ**) · 五賢龍帝 2 สี 5 ใบ (C007 แดงฟ้า / M008 แดงขาว / C009 แดงเขียว / R010 แดงเหลือง / X01 แดงม่วง) อยู่กับแดง = ไม่ต้องใส่ในสีอื่น
  ชื่อ/คำ: 五賢龍帝 = **จักรพรรดิมังกรห้าปราชญ์** (ตัวกรองชื่อ `GOKEN`) · 龍帝 = จักรพรรดิมังกร · 古竜 = มังกรโบราณ · 壬 = ลำดับที่เก้า · 庚 = ลำดับที่เจ็ด · 溶岩獣 = สัตว์ลาวา · 火魔神 = เทพมารเพลิง · 機竜 = มังกรจักรกล · 天獣 = สัตว์สวรรค์ · 「本来のコストを支払って召喚したとき」 = "เมื่ออัญเชิญโดยจ่ายคอสต์เดิมของการ์ดนี้" · 「コスト5として召喚できる」 = "อัญเชิญในฐานะคอสต์ 5 ได้"
  กลไกใหม่: ability `summonAsCost` (action summon `asCost` · PlayDialog ปุ่ม "คอสต์เดิม / ในฐานะคอสต์ 5" `data-as-cost` · ไพ่ในมือเช็กจ่ายไหวด้วยคอสต์ที่ถูกกว่า (Board.tsx) · บอทลองทั้งสองแบบ) ·
  เงื่อนไข `paidOriginalCost` (item.summonPaidOriginal: อัญเชิญจากมือจ่ายคอสต์ / payForSummon = จริง · asCost / ไม่จ่ายคอสต์ = เท็จ · trigger อัญเชิญที่มีแค่ `when(paidOriginalCost)` = ไม่ทำงานเลย ไม่ขึ้นป้าย (queueTriggers) · `summonFromTrashFree.asPaidOriginal` → `placeCores.paidOriginal` = ออเรลิอุส) ·
  `opponentTotalBp.maxFrom: 'chosenBp'` (ปิอุส: BP ของตัวที่นำกลับ ตอนนำกลับ รวมเบรฟ Q5874) · `trashCoreToLife.per/.maxLife` · ตัวกรอง `bravedNoSymbol` · step `battleNoBpDestroyChosen` (`battle.noBpDestroy`: destroyCard ที่ไม่ใช่เอฟเฟกต์) · เบรฟ "คอสต์ไม่เกิน N" = `braveCondition.maxCost` (ตัวแปลง + ฝั่งซ้ายอิมาจิน)
  ตีความไว้: ออเรลิอุสอัญเชิญจากแทรช "ในฐานะที่จ่ายคอสต์เดิมแล้ว" = เอฟเฟกต์ "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม" ของตัวที่อัญเชิญทำงาน (ทางการยังไม่ตอบ) · "อัญเชิญในฐานะคอสต์ 5" ไม่จำกัดวิธี (เจ้าของโปรเจกต์ชี้) = อัญเชิญจากมือทุกทาง: เอฟเฟกต์ที่อัญเชิญคอสต์ ≤5 จากมือเลือกได้ (`handSummonMatch` ใน execStep: summonFromHandFree / summonFromHand / summonFreeHandOrTrash · จ่ายคอสต์ = จ่ายคอสต์ 5 `payForSummon.notOriginal` · ตาม Q308 ตรวจคอสต์ตอนเลือก) · ตัวกรองคอสต์ที่ไม่ใช่การอัญเชิญ (ทิ้ง ฯลฯ) ยังเป็นคอสต์เดิม · ยังไม่รวม: เงื่อนไข handHas ที่กั้นตัวเลือก · ฮาฟลิงกัม = เลือกก่อนว่าจะอัญเชิญเบรฟไม่มีเจ็ม (ทำลายเน็กซัส) หรือมีเจ็ม · No.31 มีโซลคอร์ = สปิริตทั้งหมด +5000 แทน (ไม่ซ้อน) · เรเดียนท์-เพกาซัส "ถูกป้องกันโดย BP ≤10000" ไม่ผูกกับการตีระบุ
- **ขาว ✅ 15 ใบ** (`cards-list/BS36/ขาว.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ) · 戦機 = จักรกลรบ · 乙 = ลำดับที่สอง · 丁 = ลำดับที่สี่ · 己 = ลำดับที่หก · 械合神 = เทพรวมร่างจักรกล · 狼魔神 = เทพมารหมาป่า · 霊銀魔神 = เทพมารเงินวิญญาณ · 白の起源龍 = มังกรต้นกำเนิดแห่งหิมะ (ตามแบบ "มังกรต้นกำเนิดแห่งพฤกษา")
  กลไกใหม่: trigger `oppBurstUse` (เบิร์สของคู่แข่งกำลังทำงาน: แทรกก่อนเอฟเฟกต์ของเบิร์สใน openBurst / openHandBurstNow) + step `negateSubjectBurst` · `forceAttackChosen.any` (`state.mustAttackTurn` ใน forcedAttackers: จบแอทแท็คสเต็ปไม่ได้จนกว่าจะโจมตี) · เงื่อนไข `imagineBoth` · `lifeShieldThisTurn.all` (loseLife ใน ctx.ts: ไลฟ์ไม่ลดทุกกรณี) · deployNexus ส่ง `paidWithSoul` ให้ trigger "เมื่อเน็กซัสนี้ถูกวาง"
  ตีความไว้: เมโทรโพลิสตา "เทิร์นละ 1 ครั้ง" นับรวมเมจิคและเบิร์ส · "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" = effectImmune ไม่ระบุสี/ประเภท · เทพมารเงินวิญญาณ "สปิริต Lv1/Lv2" อัลติเมทยังป้องกันได้ · ดรีมแบริเออร์ "ไลฟ์ไม่ลด" = ทุกกรณี (โจมตี + เอฟเฟกต์ · ไม่นับจ่ายไลฟ์เอง) · ดริลลาสมอส "ทำลายเฉพาะสปิริตคู่แข่ง" = ชนะการเทียบ BP ตอนป้องกันโดยตัวนี้ไม่ถูกทำลาย · No.28 ไม่ได้จ่ายด้วยโซลคอร์ = เบรฟอย่างเดียว
- **ม่วง ✅ 13 ใบ** (`cards-list/BS36/ม่วง.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ) · 戊の四騎龍 = มังกรสี่อัศวินลำดับที่ห้า · 死神壬龍 = มังกรยมทูตลำดับที่เก้า · 紫煙 = ควันม่วง · 丙 = ลำดับที่สาม · 妖魔神 = เทพมารภูต · 辰の十二神皇 = สิบสองจักรพรรดิเทพแห่งปีมะโรง · 呪縛 = **Curse Bind** (ตั้งเอง ยังไม่มีคำทางการ)
  กลไกใหม่: ability `exhaustImmuneAllies` (`EXHAUST_STEPS` ใน hits ของ execStep: ทางเสื่อมสภาพคู่แข่งใหม่ต้องเพิ่มในชุดนี้) · `payWithOppReserve` (ไวท์ไรเดอร์: `oppReservePaySource` · payCost `oppReserve` = คอร์คู่แข่งลงแทรชเจ้าของ · PlayDialog `oppPool` ใช้จ่ายอย่างเดียว ไม่วาง · Board นับจ่ายไหว) ·
  trigger `oppStepStart` (ทุกสเต็ปของคู่แข่ง: `queueOppStepStart` ใน game.ts ที่สตาร์ท/คอร์/ดรอว์/รีเฟรช/เมน/แอทแท็ค/เอนด์ · คอร์และรีเฟรชเข้าคิวแล้วทำพร้อมดรอว์/เมน) · `effectDestroyStay.discard` · SubjectFilter `cause` (oppDepleted: การ์ดต้นเหตุ) · `lifeShieldThisTurn.maxAttackerCores` · `coresOffEverySpirit.downTo` · เงื่อนไข `opponentReserveAtLeast`
  ตีความไว้: ริชเมาน์เทน "ทิ้ง 1 ใบ ให้สปิริตนั้นทั้งหมดคงอยู่" = ถามทีละตัว (ทิ้งตัวละ 1 ใบ · ทางการให้ใบเดียวครอบทุกตัวที่ถูกทำลายพร้อมกัน = ยังไม่ทำ) · เจ็ท Seal = ต่อครั้งที่สปิริตคู่แข่งถูกทำลาย/สูญสลายโดยเอฟเฟกต์ [มังกรมรณะ] ของเรา (ตัวเองก็นับ) · พอยซันเบรธ = นับคอร์ผู้โจมตีตอนตัดสินผล · ปลาควันม่วง / สกัลดราก้อน "คอร์ 2 เม็ดของสปิริต 1 ตัว" = ตัวเดียว · ไวท์ไรเดอร์ = ใช้คอร์คู่แข่งจ่ายได้อย่างเดียว วางบนการ์ดไม่ได้
- **ถัดไป**: เขียว → เหลือง → ฟ้า (ขั้นตอนเดียวกับ BS35: ถอด → `import-cards-list.cjs <ไฟล์> BS27 <โฟลเดอร์ภาพ>` → npm run cards (คืน json ที่เปลี่ยนแค่ line ending) → สคริปต์ → เทสต์ + fail-check → thumbs) · ครบแล้วให้เจ้าของโปรเจกต์ตรวจชื่อ

**งานก่อนหน้า: BS35 → ชุดในเกม BS26 ✅ ครบทุกสี** (รายละเอียดข้างล่าง)

**งานปัจจุบัน: BS35 → ชุดในเกม BS26** (ชุดเดียว 110 ภาพ แบบ BS30 → BS25 · `data/bs26-scripts.ts` + `loadBS26Cards` + เทสต์ `test/bs26.test.ts` · ภาพการ์ดญี่ปุ่น ถอด+แปลเอง · **เจ้าของโปรเจกต์สั่ง: อ่านทุกบรรทัดให้เข้าใจ ตรวจทุกช่องเทียบภาพ เทสต์ตามข้อความจริง**)
- ภาพ: `cards-list/BS35/<สี>/` (แดง 20 · ขาว 18 · ม่วง 17 · เขียว 18 · เหลือง 18 · ฟ้า 18) · ไอคอนลดคอสต์แต่ละสีรูปทรงต่างกัน (แดง = หกเหลี่ยม · ม่วง = วงกลม · เขียว = แปดเหลี่ยม · เหลือง = วงกลมส้ม) · ครอปมุมดูทีละสี: สคริปต์ sharp ตัด 50%×13% บนซ้ายแล้วต่อเป็นตาราง
- **แดง ✅ 20 ใบ** (`cards-list/BS35/แดง.text` · ชื่อไทยตั้งเอง **ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ**) · รวม XCP01 ไดเทย์โอ (6 สี) + XX02 ก็อด-เซคส์ -รูปแบบจุดจบ- (6 สี) ไว้กับแดง = ไม่ต้องใส่ในสีอื่น
  ชื่อ/คำ: 武竜 = มังกรยุทธ์ · 地竜 = มังกรดิน · 主君 = ผู้เป็นนาย · 玉帝龍 = มังกรจักรพรรดิหยก · 魂○竜 = มังกร○วิญญาณ (魂皆伝 = ปรมาจารย์วิญญาณ) · 十干 甲の/乙の/丁の/戊の/己の/辛の/癸の = "ลำดับที่หนึ่ง/สอง/สี่/ห้า/หก/แปด/สิบ" (ตามการ์ดไทยทางการ X 癸 = สาวกลำดับที่สิบ ยูริคาโมะ · ใช้ทั้ง BS35 และ SD35) · 終ノ型 = -รูปแบบจุดจบ- (เจ้าของโปรเจกต์กำหนด) · 武龍魔神 = เทพมารมังกรยุทธ์
  กลไกใหม่: `activated.zone: 'hand'` (Flash จากการ์ดในมือ: activatableOptions / game.activate / responseOptions / playOptions) + step `swapFromHand` (入れ替え = สลับ cardNo ระหว่างใบบนสนามกับใบในมือ: คอร์/เบรฟ/สถานะ/ผลที่ได้รับ/การโจมตีติดไป · ไม่ใช่การอัญเชิญ · event `cardSwapped` · อ้างบทความวิเคราะห์ ไม่มี Q&A ทางการ) ·
  `oppLifeToVoid` (ctx.ts loseLife) · `payBurstTax.soul` (จ่ายด้วยโซลคอร์) · `trashCoresSpread.upTo` / `.ifSelfGot` · `buffChosen.symbolIfMinCost` · `refreshSpiritBrave` + `braveFieldOntoUltimate.hostFilter/.hostOptional` + `trashCoresToSelf.toChosen` · `symbolOverrideAllies.colors` (หลายสี) + ตัวกรอง `attacking`
  ตีความไว้: โวลไฟร์ "นำโซลคอร์ลงแทรช เพื่อทำลาย ≤8000 แทน" = เลือกก่อน · ซามูไร-ดราก้อน-เฮเว่น "ขณะร่วมร่าง BP+5000" ไม่ขึ้นกับการเลือกระบุ · ดราโกเฟลม = ของผู้เล่นทุกคน (ข้อความญี่ปุ่นไม่มี 相手の) · ซาราเบลด L2 = ไลฟ์คู่แข่งลดระหว่างที่ตัวนี้โจมตีอยู่ · หอกเพลิงฯ เลือกเบรฟที่ฟื้นสภาพอยู่แล้วก็ได้
- **ขาว ✅ 18 ใบ** (`cards-list/BS35/ขาว.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ · 機巧魔神 = เทพมารเครื่องกล (ชื่อทางการ) · 機人 = มนุษย์จักรกล · 機獣 = สมิงจักรกล · 機巧 = เครื่องกล · 十干 = ลำดับที่… (ดูแดง) · 伍ノ型 = -รูปแบบที่ห้า-)
  กลไกใหม่: trigger `oppReturnedToHand` (returnCard: เอฟเฟกต์ละครั้ง `oppReturnedFired`) · trigger `ownDeckMilled` + `summonFromTrashFree.fromMilled` · `milledAny` มี subject = การ์ดเจ้าของเอฟเฟกต์ทิ้งเด็ค (queueMilledAny) ·
  `lifeLossMillGuard` (กลอเรียส-ชีพ: ถามตอนการโจมตีจะทำให้ไลฟ์ลด = game.ts resolveBattle พักด้วย `battle.lifeGuard` + resume 'resolveBattle' · เอฟเฟกต์ = opponentLifeToReserve แทรกคิวถามคู่แข่ง + `s.lifeGuardUsed` · step ภายใน `lifeGuardMill` · ทางอื่นทั้งหมด = `guardedLifeLoss` (เจ้าของโปรเจกต์สั่งให้ครบตามข้อความ · เทสต์ครบ 6 ทาง)) ·
  `payToUseCounter.magicFlash` + trigger zone 'hand' ของ `oppAttackStepStart` (มาจิกโรปใช้จากมือตอนเริ่มแอทแท็คสเต็ปของคู่แข่ง) · `forceAttackChosen` noHolder ใช้จากเมจิคได้ · `alliesUnblockableBy.notSelf`
  ตีความไว้: มาจิกโรป "ในเทิร์นนี้ต้องโจมตีถ้าทำได้" ใช้กลไกเดิม = ต้องโจมตีก่อนตัวอื่น · รูปแบบที่ห้า Six Heaven Rush "ในเทิร์นนี้" = มีผลขณะเจ็มครบ 5 สี · ไดกงเง็นเบิร์ส "สปิริตที่ถูกทำลายเป็นสีขาว" = การ์ดต้นเหตุของเบิร์ส
- **ม่วง ✅ 17 ใบ** (`cards-list/BS35/ม่วง.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ · 死竜 = มังกรมรณะ · 妖蛇 = ภูตอสรพิษ · 霊獣 = วิญญาณสมิง · 呪鬼 = มารต้องสาป · 冥主 = เจ้านรก · 起導者 = ผู้ชี้นำ · 夜族 = อสูรราตรี · 起導 = Catalyze · 式鬼魔神 = เทพมารภูตรับใช้)
  กลไกใหม่: `soulPaysTwo` (เทือกเขาซากมังกร: payCost ใน ctx.ts รับจ่ายน้อยกว่า 1 เม็ดเมื่อมีโซลคอร์ · PlayDialog `soulTwo`) · `oppMagicCoreTax` (ดีเอส-เรย์ส: magicBanned เมื่อคอร์บนสปิริตไม่พอ + useMagic แทรก step `ownSpiritCoresToVoid`) ·
  step `triggerAllyDeathEffect` (`deathEffectOf`) · `staySelfFromWaiting` (คงอยู่จากสถานะรอ + คอร์วอยด์ · คอร์เดิมบนการ์ดยังอยู่) · `opponentClearsOwnCores` · trigger `allyBraveDestroyedByOpponent` (destroyOpponentBrave / destroyAllOpponentBraves) · CountPer `trashCards` · เงื่อนไข `selfBraveHas`
  ตีความไว้: ซอน-ซาร์กคงอยู่ = คอร์ที่อยู่บนการ์ดตอนถูกทำลายยังอยู่ (สถานะรอ) + คอร์วอยด์ 1 เม็ด · เกรย์ซัสเลือกได้เฉพาะเอฟเฟกต์ "ถูกทำลาย/สูญสลายโดยคู่แข่ง" (ไม่รวม "ถูกทำลาย" ทั่วไป) · ซอน-ซาร์ก [ร่วมร่าง] คู่แข่งเป็นคนเลือกตัว
- **เขียว ✅ 19 ใบ** (`cards-list/BS35/เขียว.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ · 爪鳥 = กรงเล็บวิหค · 忍風 = วายุนินจา · 剣獣 = ศาสตราสมิง · 殻人 = มนุษย์แมลง · 剣使 = จอมดาบ · 起源龍 = มังกรต้นกำเนิด (ตั้งเอง) · 飛翔 = Soar (ตั้งเอง) · 癸の使徒 = "สาวกลำดับที่สิบ" (การ์ดไทยทางการ C026: ราศีลำต้น = ลำดับที่ N))
  กลไกใหม่: `summonExhausted.opponentOnly/.byEffectOnly/.anyStep` (summonExhaustedSource รับ byEffect) · `exhaustOpponent.lockGame` (`state.refreshLocksGame` · ล้างใน leaveField) · `opponentNoBlock` (blockersFor) · `trashLock.opponentOnly/.filter` (trashLockSource รับ cardId) ·
  `separateOpponentBraves.one` · trigger `oppDrew` ส่ง sourceType (subject.sourceTypes) · `lifeOnBattlerGone.soulCost` (battleGoneEffects เข้าคิวถามผู้โจมตี) · step `battleAllowExhaustedBlock` (Soar: ป้องกันด้วยตัวที่เสื่อมสภาพได้ "ด้วย" ≠ battleExhaustedBlock เดิม)
  ตีความไว้: ทาชิงิ แยกเบรฟ 1 ใบ (เจ้าของเบรฟจัดคอร์ตามกติกาแยกร่าง) · แมนทิสโรว์ "ถูกทำลาย" เท่านั้น (ไม่รวมสูญสลาย) · ชิกเก้นไนท์ ลดคอสต์ทุกสเต็ป (ข้อความไม่จำกัด)
- **เหลือง ✅ 18 ใบ** (`cards-list/BS35/เหลือง.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ · 漂精 = **แปรรูป** (ตามที่เจ้าของโปรเจกต์กำหนดไว้ ไม่ใช่ หมู่ภมร ของ 遊精) · 妖戒 = โยวไค · 楽族 = คนธรรพ์ · 想獣 = สัตว์มายา · 道化 = ตัวตลก · 果物人 (フルーツェル) = ฟรุตเซล · 果物王 = ฟรุตคิง · 魔神姫 = เทพมารเจ้าหญิง · **増食 = Mealtiply** (เจ้าของโปรเจกต์กำหนด 2026-12-08))
  กลไกใหม่: `revealSummon.mealtiply` + `mealtiplyBoost` (เมาท์เทนแพร์: `mealtiplyBoostFor` ใน rules.ts) · step `battleSwapBp` (ฟรุตเชนจ์: game.ts resolveBattle เทียบ BP ทีละคู่ด้วย `atk`) · `exhaustOppAtZero` (ดูเรียลบา: `exhaustAtZero` ใน effects.ts ที่ debuffAllOpponent + debuffChosenOpponent) · `debuffAllOpponent.per` · `extraSymbol.perDiv` ("ต่อ 3 ตัว") · ตัวกรอง `atMaxLevel` / `sameColorAsSymbols` (`symbolColorsOf` ใน rules.ts · แปลงใน withTeamOf)
  ตีความไว้: สฟิงซ์ "ใช้เมจิค 1 ใบในจังหวะ Flash ไม่จ่ายคอสต์" = เทิร์นละ 1 ใบ (แบบ เซ็นโงคุฮิเมะ นายูทะ BS31) · ดูเรียลบา Lv2 "กลายเป็น BP0" = จาก BP- ของเอฟเฟกต์เรา (จุดเดียวกับ destroyOppAtZero) · ฟลายอิ้งคาร์เพ็ต = ใช้ได้ผลเฉพาะการต่อสู้ที่สปิริต [แปรรูป]/[คนธรรพ์] ของเราโจมตี · ฟรุตเชนจ์ป้องกันหลายตัว = สลับทีละคู่ · เทพมารเจ้าหญิงขวา "คอร์ 2 เม็ดจากสปิริตคู่แข่ง" = แบ่งเอาจากหลายตัวได้
- **ฟ้า ✅ 18 ใบ = BS35 ครบทั้งชุด** (`cards-list/BS35/ฟ้า.text` · ชื่อไทยตั้งเอง ยังไม่ได้ตรวจ · 海傭師団 = กองทหารรับจ้างทะเล · 海将軍 = แม่ทัพทะเล · 獣頭 = สมิงหัว · 異合 = ร่างประกอบ · 闘神 = วิญญาณนักรบ · 風神/雷神明王 = ฟูจิน/ไรจินเมียวโอ · 風雷破 = ฟูไรฮะ · 千獣の王者 = ราชาแห่งพันสัตว์ร้าย · 鮫魔神 = เทพมารฉลาม)
  กลไกใหม่: step `discardTo` (เราทิ้งจนเหลือ N ใบ) · `burstMagicBan.mode` `'all'` / `'notColor'` + `color` / `burstOnly` / `if` (cardBanSource) · `opponentNoMagicThisTurn.maxCost` (`magicBans[].maxCost`) · `handCostDelta.bothPlayers/.mainStepOnly/.if` (ตัวช่วยร่วม `handCostDeltaList` ใน rules.ts) ·
  ability `handCapDiscard` (ดอส-ไดมอส: `checkHandCap` ใน runQueueInner + `handCapPending` ท้าย applyAction = ตรวจแม้คิวว่าง · item `handCapFor` กันซ้ำ)
  ตีความไว้: ดอส-ไดมอส "เมื่อมือถึง 4 ใบ" = ตรวจตลอด (มี 4+ ตอนอัญเชิญก็ทิ้งทันที) · ฟอกชิกะ "ทำลายคอสต์ ≤3 ทั้งหมด" = ของทุกคน (ไม่มี 相手の) · ชาร์กาบรรทัด 2 = ระหว่างที่ตัวนี้โจมตีอยู่ + มือ ≤2 · ฟูจิน/ไรจิน = ต้องร่วมร่างทั้งสองตัว · โอเชียนเอนเนอร์จี ทิ้ง 1 ใบเฉพาะเมื่อได้จั่ว · ชิมะคุมะ คู่แข่งทิ้งก่อน
- **ซ่อนไว้ก่อน**: ชุด BS26 อยู่ใน `HIDDEN_SETS` (+ vite.config.ts) จนกว่าเจ้าของโปรเจกต์สั่งเปิด · เปิด = ลบออก + newCards.ts + changelog (MINOR + engine +1)
- **ถัดไป**: เจ้าของโปรเจกต์ตรวจชื่อไทย BS35 ทั้งชุด → เปิดชุด / commit ตามที่สั่ง · changelog ของ BS35 ยังไม่เขียน

**ซ่อนไว้ก่อน (เจ้าของโปรเจกต์กำหนด 2026-12-08)**: ขึ้นเว็บ 86.7.3 โดย **SD33–36 ยังไม่เปิดให้เล่น** = `apps/web/src/hiddenSets.ts` (`HIDDEN_SETS`) เว็บจริงไม่โหลดเข้า db ของหน้าเว็บ (dev server เห็นครบ) + รายการซ้ำใน vite.config.ts (donateAvatars) · changelog / newCards.ts ยังไม่มี SD33–36 ·
  **เปิดให้เล่น** = ลบชุดออกจาก HIDDEN_SETS + vite.config.ts → ใส่ newCards.ts (รายการรหัส SD33–36 ดูใน git ก่อนรอบนี้) → changelog (MINOR · บรรทัดการ์ดใหม่/กติกา Seal/อิมาจิน/ฉากใหม่ ดูข้อความเดิมใน git ที่รายการ 86.8.0 ก่อนถูกตัด)

**งานปัจจุบัน: SD33–36 (ยุคสิบสองจักรพรรดิเทพ · ทีละชุด · เจ้าของโปรเจกต์ตรวจชื่อก่อนทำชุดถัดไป)** · คำทางการ/ข้อตกลงดูหัวข้อ "ข้อตกลงคำ/เผ่า" (SD33–36)
- **SD33 เสร็จ (15 ใบ · commit บน Dev แล้ว e3b06b6 · ยังไม่ขึ้นเว็บ · changelog 86.8.0 engine 102 · กติกา Seal ใน engine ขึ้นเว็บไปแล้วกับ 86.7.2 แต่ยังไม่มีการ์ดใช้)**: `cards-list/SD33/SD33.text` → ชุด SD33 (`data/sd33-scripts.ts` + `loadSD33Cards` · เทสต์ `test/sd33.test.ts`) · ชื่อไทยทุกใบยกเว้น X01 = ทับศัพท์เอง **ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ**
  กลไกใหม่: กติกา 16 Seal (`docs/rules/16-seal.md`) = step `seal` (โซลคอร์ไปหน้าสุดของไลฟ์ = ไลฟ์ลดเอาคอร์ปกติออกก่อน แล้วถามว่าจะปลด Seal (สลับเอาโซลคอร์ออกแทน) ไหม: `unsealOffer` / `checkUnsealOffer` / step `unsealSwap` · ไปวอยด์ไม่ได้ = รีเสิร์ฟ ใน loseLife) · เงื่อนไข `sealed` (`isSealed` ใน rules.ts) / `blockedByDesignated` (`battle.designated` จด chooseBlockers) · CountPer `subjectSymbols` · `staticBp.noStack` · event `sealed` (ป้าย SEAL! + ป้าย "ระหว่าง Seal" ที่ช่องไลฟ์)
  Run The Distance ที่ X01 ให้ = trigger `allyAttack` (subject เผ่า) + chooseBlockers.direct + atBattleEnd (blockedByDesignated → opponentLifeToReserve per subjectSymbols)
- **SD34 เสร็จ (15 ใบ · commit บน Dev แล้ว · อยู่ใน 86.8.0 เดียวกับ SD33)**: `cards-list/SD34/SD34.text` → ชุด SD34 (`data/sd34-scripts.ts` + `loadSD34Cards` · เทสต์ `test/sd34.test.ts`) · ชื่อไทยทับศัพท์เอง (X01 เทพมารมังกร ตามแบบทางการ "เทพมารเครื่องกล") **ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ**
  กลไกใหม่: กติกา 17 อิมาจินเบรฟ (`docs/rules/17-imajin.md` จากสไลด์ไทยที่เจ้าของโปรเจกต์ส่งมา · รายละเอียด engine ดู CLAUDE.md หัวข้ออิมาจินเบรฟ) · เผ่า 異魔神 = **อิมาจิน** (คำทางการ) · 死竜 = มังกรมรณะ (ตั้งเอง)
  ตีความไว้: X01 「〜することで」 = "สามารถ X, เพื่อ Y" (เปลี่ยนตอนทำ SD35 ให้เหมือนการ์ดไทยทางการ · เดิมบังคับทำ) · อเมทิสต์บรรทัด 2 = ต่อการ์ดที่เอฟเฟกต์ [ร่วมร่าง] ของเบรฟทำลาย/ทำให้สูญสลายระหว่างที่อเมทิสต์โจมตี (Q16808)
- **SD35 เสร็จ (16 ใบ · ยังไม่ commit · อยู่ใน changelog 86.8.0 เดียวกัน)**: `cards-list/SD35/SD35.text` → ชุด SD35 (`data/sd35-scripts.ts` + `loadSD35Cards` · เทสต์ `test/sd35.test.ts`) · ชื่อไทยทับศัพท์/แปลเอง **ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ**
  เผ่า: 遊精 = **หมู่ภมร** · 爪鳥 = กรงเล็บวิหค (การ์ดไทยทางการ X01 ที่เจ้าของโปรเจกต์ส่งมา) · 神速封印 = **Quick Seal** · 跳躍 = **Leap** (ทางการ) · X01 ใช้ข้อความไทยทางการ ("โซลคอร์บนสปิริตนี้" ต่างจากญี่ปุ่น 自分のスピリット = ตามไทย) · 兎魔神 = เทพมารกระต่าย (ตามเทพมารมังกร) · ชื่อ 十干 (乙/丁/己/癸) = "ลำดับที่สอง/สี่/หก/สิบ" (ตามการ์ดไทยทางการ BS35 癸)
  กลไกใหม่: `quick.then` (Quick Seal: ทำต่อหลังอัญเชิญด้วย Quick ก่อน "เมื่อถูกอัญเชิญ" · game.ts) · `seal.from: 'allies'` (โซลคอร์บนสปิริตเราตัวไหนก็ได้) · step `ownReserveToTrash` + เงื่อนไข `reserveAtLeast` · step `refreshOnWinChosenThisTurn` (ไวลด์ไรด์: `state.refreshOnWinCards` ตรวจคู่กับ battle.refreshOnWin ใน game.ts · เหยื่อต้องเป็นสปิริตเท่านั้น) · trigger `oppLifeLost` มี subject = ผู้โจมตี เมื่อไลฟ์ลดเพราะการโจมตี (เฟลมมิชเบส)
  ตีความไว้: ไลโอ-บิท "สปิริต 2 ตัว หรืออัลติเมท 2 ตัว" = pairBlock เดิม (ยังผสมสปิริต+อัลติเมทได้) · **「〜ことで」= "สามารถ X, เพื่อ Y" ทุกใบ** (ตามการ์ดไทยทางการ · เจ้าของโปรเจกต์ให้เหมือนกัน: แก้ SD34 เทพมารมังกรเป็นแบบนี้ด้วย) · ส่งคอร์รีเสิร์ฟลงแทรช = ผู้เล่นเลือกคอร์ปกติ/โซลคอร์ (เจ้าของโปรเจกต์กำหนด) · เทพมารกระต่ายฝั่งขวา "คู่แข่งสั่งใช้เบิร์สไม่ได้" = ในการต่อสู้นี้
- **SD36 เสร็จ (9 ใบ · ยังไม่ commit · อยู่ใน changelog 86.8.0)**: `cards-list/SD36/SD36.text` → ชุด SD36 (`data/sd36-scripts.ts` + `loadSD36Cards` · เทสต์ `test/sd36.test.ts`) · อัลติเมทสีแดง/เขียว · ชื่อไทยตั้งเอง **ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ**
  เผ่า: 邪神 = **เทพผู้ชั่วร้าย** (เจ้าของโปรเจกต์กำหนด) · 次代 = รุ่นใหม่ · 古竜 = มังกรโบราณ · 殻人 = มนุษย์แมลง · 竜人 = มนุษย์มังกร · 爪鳥 = กรงเล็บวิหค · ชื่อ: 龍魔皇 = จักรพรรดิมังกรมาร · 四魔卿 = สี่ขุนมาร · 甲殻伯 = เคานต์เปลือกแข็ง · 闇騎士 = อัศวินมืด · 邪神官 = นักบวชเทพผู้ชั่วร้าย · 邪神域 = อาณาเขตเทพผู้ชั่วร้าย
  กลไกใหม่: เงื่อนไขอัญเชิญ "ไลฟ์เราตั้งแต่ N ขึ้นไป" (`lifeAtLeast`) · เงื่อนไข `selfLevelAtLeast` · `summonBanThisTurn.untilOwnStart` (`summonBans.untilTurn`) · `soulDriveOthers.any` · ability `selfAsSpiritForSummon` (บีทเทิลกอน: `withUltimateAsSpirit` ใน summonConditionOk) · `exhaustIgnoreSummonCondition` (เน็กซัส: `exhaustIgnoreSource` · summonConditionOk `exhaust: false` = ไม่นับทางนี้ · อัญเชิญจากมือ = game.ts / อัญเชิญด้วยเอฟเฟกต์ = `exhaustForSummonCondition` ใน effects.ts เสื่อมสภาพเน็กซัสให้เมื่อเงื่อนไขไม่ครบ) · `summonTriggersOnAttack` (คริเก็ตส์: ใน queueTriggers)
  ตีความไว้: บรัม-ซันด์ Lv5 "ให้ Soul Drive 1 อย่างที่อัลติเมทของเรามีทำงาน" = เลือกได้ทุกตัวรวมตัวนี้ · ต้องยังเป็น Lv5 หลังเอาโซลคอร์ออก · "จนถึงสตาร์ทสเต็ปของเราครั้งถัดไป" = ถึงจบเทิร์นของคู่แข่งถัดไป · อาณาเขตเทพผู้ชั่วร้าย = นับการอัญเชิญทุกรูปแบบ (เจ้าของโปรเจกต์กำหนด · เสื่อมสภาพอัตโนมัติเมื่อเงื่อนไขไม่ครบ ไม่ถาม) · ดัสก์ดราก้อน "ระหว่างที่อัลติเมทแดง/เขียวโจมตี" = blockOpponentBurst + battleAttacker · อีวิลดรอว์ Flash = สปิริต/อัลติเมทฝ่ายไหนก็ได้
- หน้าเว็บอิมาจิน (เจ้าของโปรเจกต์ปรับร่วมกันแล้ว): กลุ่มบนสนาม = อิมาจินกลางต่ำลง ผู้ร่วมร่างซ้อนทับมุมบน · ถาดคอร์ตั้งข้างการ์ด ใต้การ์ด = ปุ่ม "✕ แยกร่าง" (h-8) · ช่องว่าง "+ ร่วมร่างซ้าย/ขวา" แตะแล้วแตะสปิริต · ลากผู้ร่วมร่างออก = แยก · แอนิเมชัน fly `jump` (เข้า) / `hop` (แยก) ใน Fx.tsx
- **ค้างถามเจ้าของโปรเจกต์**: (1) ชื่อไทย SD33–SD36 (3) ให้ดูข้อความ changelog 86.8.0 ก่อนขึ้นเว็บ (4) อุสึบะคาเงโร่บรรทัด 2 คงไว้ "ทำงาน" ตาม Q372 ไหม (ดู CLAUDE.md)
  · ตอบแล้ว (2): เอา "แยก ×" ในป้ายใต้อิมาจินออก เหลือปุ่มแดง "✕ แยกร่าง" ใต้การ์ดผู้ร่วมร่าง (ย่อให้เล็กลง h-6 ตามที่เจ้าของโปรเจกต์ขอ)
- **ถัดไป**: SD33–36 ครบแล้ว · เจ้าของโปรเจกต์ตรวจชื่อ SD33–36 → commit / ขึ้นเว็บ 86.8.0 ตามที่สั่ง · ขั้นตอนเดียวกับ SD33 (ถอด → import-cards-list → npm run cards (คืน json ที่เปลี่ยนแค่ line ending ด้วย git checkout) → สคริปต์ → เทสต์ → thumbs)
- ในรอบเดียวกัน: แก้กฎ Q372 (เบรฟที่ร่วมร่างระหว่างการต่อสู้: `checkLateBraves` · ดู CLAUDE.md) + ตัดบรรทัดคำแนะนำหน้าจัดเด็ค

## สถานะเดิม — อัปเดต 2026-12-04

**งาน: การ์ดตกหล่น (เสร็จแล้ว)** (เจ้าของโปรเจกต์เพิ่มภาพใน `cards-list/`: BS32-CP01 · BSC22 ม่วง 6 · P14 45 · P15 21) · เจ้าของโปรเจกต์ให้ **กระจายเข้าชุดเดิมตามยุค** · ทำรอบละ ~20 ใบ
- กติกาที่ใช้: ยุคเรคกะ (2015: BSC22 / P15 / BS32-CP) → BSC22 ม่วง = **BS10** (แบบ BSC22 ม่วงเดิม) · P15 + BS32-CP = **BS13** (ชุดรวมโปรโมยุคเรคกะ, P14-U29 ก็อยู่ BS13) · ยุคอัลติเมท (P14 2013–2014) → เสนอ **BS23** (ชุดรวม X/โปรโมยุคอัลติเมท) ยังไม่ได้ทำ
- รหัส: โปรโมไม่มีระดับ = `P15-P01` · CP ไม่มีระดับ = `BS32-PCP01` (import-cards-list.cjs หาภาพไม่เจอ: ก๊อปเป็น BS32-01.webp ชั่วคราว)
- **การ์ด REVIVAL (มีป้าย REVIVAL บนภาพ) ความสามารถถูกเปลี่ยนจากใบเดิม** (เจ้าของโปรเจกต์บอก): ห้ามนำเข้าเป็นต่างอาร์ตของใบเดิม · ถอดข้อความตามที่พิมพ์บนใบ REVIVAL เสมอ ·
  ที่เหลือมี 4 ใบ: BS33-CP01 氷の覇王ミブロック・バラガン · BS33-CP03 双光気弾 · PX15 獅龍王レオン・ハウル = ใบเดิมยังไม่มีในเกม นำเข้าเป็นการ์ดใหม่ (ชื่อปกติ) ·
  **BS33-CP02 砲天使カノン = ใบเดิมมีแล้ว (นางฟ้าปืนใหญ่ คาน่อน BS28-M044)** → เจ้าของโปรเจกต์กำหนด: ชื่อต่อท้าย **" (REVIVAL)"** = การ์ดแยก สคริปต์ของตัวเอง (ใบนี้ต่างจากเดิมแค่ Burst → Soul Burst) · **ลิมิตเด็ค/Banlist นับรวมกับใบเดิม** (กฎทางการ @bs_official: 同名カードとして扱う 新旧合わせて3枚まで → `deckName()` ใน banlist.ts ตัด " (REVIVAL)" ใช้ใน validateDeck / copyLimit / หน้าจัดเด็ค) · ใบ REVIVAL ที่ใบเดิมมีในเกมใช้แบบเดียวกัน · ยังไม่ทำ: เอฟเฟกต์ที่อ้างชื่อการ์ดถือว่าชื่อเดียวกัน (ทำเมื่อมีการ์ดที่ต้องใช้)
  · `cards-list/PX15/PX15.webp` (ฟง-นี้ด) = PX-X15 ที่มีในเกมแล้ว (ไม่ใช่ REVIVAL) ข้ามได้
- ไอคอนลดคอสต์: ประกายแสงตรงกลางเป็นแค่ลวดลาย ไม่ใช่สัญลักษณ์ (นับเฉพาะวงกลม/หกเหลี่ยมที่เห็น)
- **รอบ 1 เสร็จ (8 ใบ)**: BSC22-U034/M046/M049/C123/C124/X02 (`cards-list/BSC22.text`) · P15-P01 (`cards-list/P15.text`) · BS32-PCP01 (`cards-list/BS32/CP.text`) · ชื่อไทยใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ
  เผ่า (เจ้าของโปรเจกต์กำหนด): 戦騎 = **นักรบ** · 呪鬼 = **มารต้องสาป**
  กลไกใหม่: ตัวกรอง `hasSoulBurst` · `opponentCoresDownToOne.ultimates/.to` · `unblockableByCost.blockerCores` · `coresOffEverySpirit.oppExtra/.voidPerEmptied` · turnTrigger `allySpiritToHand` · `ownAttackStepStart` จากแทรช
- **รอบ 2 เสร็จ (20 ใบ → BS13)**: BS32-PCP02 · BS33-PCP01–03 · BS34-XCP01–06 (ผู้ปลุกกระตุ้น 6 สี) · P15-P02–P07 / X08 / P09 / X10 / P11 (`cards-list/BS32/CP2.text`, `BS33/CP.text`, `BS34/CP.text`, `P15-b2.text`) · ชื่อไทยใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ
  เผ่า: 覇皇 = **ยอดวีรบุรุษ** (เจ้าของโปรเจกต์กำหนด) · 機人 = มนุษย์จักรกล · 機巧 = เครื่องกล · 殺人 = มนุษย์แมลง (ตามฟง-นี้ด) · 妖戒 = โยวไค · 道化 = ตัวตลก · 家臣 = ข้ารับใช้ · 獣頭 = สมิงหัว
  กลไกใหม่: `summonCardFree.filter/.noTriggers` · เงื่อนไข `summonedFromTrash` · `battleDestroyedCoresToVoid.bladeOnly` · `opponentTotalBp.maxFrom: 'chosenCost'` (resolve ของ returnOwnToHand ใส่ขอบเขต = คอสต์บนการ์ด + คอสต์เบรฟที่ร่วมร่าง · เจ้าของโปรเจกต์กำหนด) · SubjectFilter `spiritVictimsOnly` (โครพาร์ด: แพ้เป็นอัลติเมท = ไม่เกิด · เจ้าของโปรเจกต์กำหนด)
- **รอบ 3 เสร็จ (22 ใบ → BS13)**: P15-P12/P14/P16–P20/P22–P25 + ตามเก็บ P15-X13/X15/X21 (`cards-list/P15-b4.text`) = P15 ครบ 25 ใบ · PX15-P01–P08 (รหัสไม่มีระดับบนการ์ด = P แม้กรอบเป็น X) (`cards-list/P15-b3.text`, `PX15.text`) · ชื่อไทยใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ · ลีออน-ฮาวล์ = REVIVAL (ใบเดิมไม่มีในเกม)
  กลไกใหม่: `soulToTrash.from: 'subject'` · `ownSoulToTrash.fieldOnly` · `ownLifeToVoid.to/.noBurst` · step `swapOpponentCores` / `eachRevealSummon` / `chosenAllyCoresToTrash` · ability `magicSoulPay` (`magicSoulPaySource` → useMagic + ปุ่มใน PlayDialog) · SubjectFilter `nexusSoul` (allyAssaultNexus: exhaustOwn จด `exhaustedId`) · CountPer `destroyedByThisAll` (destroyAllBoth จดทั้งสองฝ่าย) · `hasUltraShield` ต้องกันเมจิคด้วย (คูเกล-ฮอร์น ไม่ใช่ Ultra Shield)
- **P14 รอบ A เสร็จ (19 ใบ → BS23)**: P14-P01–P07 / P10 / P13–P17 / P19–P24 (`cards-list/P14-a.text`, `P14-b.text` · รหัสไม่มีระดับบนการ์ด = P) · ชื่อไทยใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ · 招雷 = **Summon Bolt** (เจ้าของโปรเจกต์กำหนด = กลไก Summon Bolt ของ BS17) · กรีเฟีย-ดาร์ค = ตามการ์ดไทย (On Stage ปกติ กลับใต้เด็ค + จั่ว 1) · 抜刀 = Draw Blade
  กลไกใหม่: `coresOffEverySpirit.opponentOnly/.filter` · mill `count: subjectCost` · `replaceDestroy.summonFromHand` · เงื่อนไข `battleBlocker` · ability `magicColorless` (ใน effectBlocker) · `depletionSave.selfDiscardVoid` (เบทเรเยอร์-เดมอน: สูญสลายโดยคู่แข่ง = ถามทิ้งการ์ดในมือ คอร์วอยด์ อยู่ต่อเสื่อมสภาพ)
- **P14 รอบ B เสร็จ (17 ใบ → BS23)**: P14-P25–P28 / P30–P42 (`cards-list/P14-c.text`) · ไอคอนลดคอสต์รูปดาวสีทอง = **เจ็มอัลติเมท** (แก้ปาร์เมนิออน/ดับเบิลเบิร์นรอบ A ด้วย)
  กลไกใหม่: `unblockableByCost.blockerLevels` · ability `opponentSummonCap` (`state.summonCount` นับใน emit · `summonCapReached` ใน summonBanned + effectSummonConditionOk) · `activated.mainOnly` · เบิร์ส `subjectUltimatesOnly` (pendingBursts.ultimateSubjectId)
- **รอบ C เสร็จ = การ์ดตกหล่นครบแล้ว**: P14-X01–X07 + PX14-P01–P09 → BS23 (`cards-list/P14-d.text`, `PX14.text`) · `PX14.webp` = **PX-X14** จักรพรรดิศึก ก็อดสเลเยอร์-ดราก้อน (2011) → **BS02** คู่กับ PX-X15 ฟง-นี้ด (`cards-list/PX-X14.text`)
  PX14-03 = **[ไอดอลคุณหนู] กรีเฟีย ดาร์ค** (お嬢様アイドル · คนละชื่อกับ BS26-U035 [歌姫令嬢] = [คุณหนูนักร้อง] · ลิมิตเด็คแยกกัน · แก้ 2026-12-09: เดิมถอดผิดเป็นชื่อเดียวกัน + " (PX14)" นับรวม) · 先導者 = **ผู้ชี้นำ** (เจ้าของโปรเจกต์กำหนด)
  กลไกใหม่: ตัวกรอง `colorsAny` · เงื่อนไข `alliesCostAtLeast` · `revealTopToShown.elseHand` · `battleUnblockable.maxLevel` (`battle.unblockMaxLevel` ใน attackerUnblockable) · `replaceDestroy.returnTrashAll` · `opponentTotalBp.action: exhaust`
- **ถัดไป**: ให้เจ้าของโปรเจกต์ตรวจชื่อไทยใหม่ทั้งหมด (BSC22 / P15 / PX15 / BS32–34-CP / P14 / PX14) · ขึ้นเว็บเมื่อสั่ง (changelog ยังไม่ได้เขียน: การ์ดใหม่ = MINOR + เลข engine +1)

**เวอร์ชัน**: เว็บจริง = **86.2.0** (engine r89 · 2026-12-04: จัดลำดับเด็ค + ตัวกรองหน้าจัดเด็ค + สไลด์การ์ดใหม่ · การ์ดตกหล่น 103 ใบอยู่ใน 86.1.0) · ขึ้นเว็บเมื่อเจ้าของโปรเจกต์สั่ง "ขึ้นเว็บ" เท่านั้น (ให้ดูข้อความ changelog ก่อน)
- **ถ้าเจ้าของโปรเจกต์ขอขึ้นเว็บเฉพาะแก้บั๊ก ระหว่าง BS30 ยังไม่เสร็จ** (ทำแบบนี้ใน 84.0.0): `git stash push -u` ไฟล์ BS30 (assets/files/cards/BS30, assets/images/cards/BS30, card-thumbs/BS30, cards-list/BS30, data/bs25*, test/bs25.test.ts) + เอา loadBS25Cards ออกจาก packages/cards/src/index.ts + เอาบรรทัด BS30 ออกจาก changelog → typecheck/เทสต์/build → commit/merge main → stash pop แล้วคืน index.ts · เทสต์แก้บั๊กให้ใช้การ์ดเดิม (test/fixes-84.test.ts) ไม่ใช่การ์ด BS30

**งานที่ทำอยู่: BS30 → ชุดในเกม BS25** (ชุดเดียวทั้ง 91 ใบ แบบ BS29 → BS24 · `data/bs25-scripts.ts` + `loadBS25Cards` + เทสต์ `test/bs25.test.ts`)
- ภาพ: `cards-list/BS30/<สี>/` (แดง 18 · ขาว 18 · ม่วง 17 · เขียว 17 · เหลือง 18 · ฟ้า 18) · **การ์ด 6 สี BS30-040 / 054 / 071 อยู่ทุกโฟลเดอร์ นำเข้ากับแดงแล้ว: ไม่ต้องใส่ในสีอื่น** = เหลือ ขาว 15 · ม่วง 14 · เขียว 14 · เหลือง 15 · ฟ้า 15
- **ครบ 91 ใบแล้ว**: แดง 18 · ขาว 15 · ม่วง 14 · เขียว 14 · เหลือง 15 · ฟ้า 15 (`cards-list/BS30/<สี>.text` ถอดจากภาพเอง · ชื่อ/คำใหม่ส่วนใหญ่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ) · ถัดไป: ให้เจ้าของโปรเจกต์ดู changelog 85.0.0 → commit / ขึ้นเว็บตามที่สั่ง
- ขั้นตอนต่อสี: อ่านภาพทุกใบ (Read ไฟล์ .webp) → เขียน `cards-list/BS30/<สี>.text` ("ชุด: ?") →
  `node scripts/import-cards-list.cjs cards-list/BS30/<สี>.text BS25 cards-list/BS30/<สี>` → `npm run cards` → สคริปต์ต่อท้ายใน bs25-scripts.ts (ตัวช่วยบนสุดของไฟล์) →
  กลไกใหม่ใน abilities.ts / engine → เทสต์ใน bs25.test.ts → `npm run thumbs` → typecheck + เทสต์ทั้งหมด + build → เพิ่มสีในบรรทัด "การ์ดใหม่: Booster Set 30" ของ changelog (84.0.0 หรือเวอร์ชันถัดไป) → อัปเดตตารางแผนชุด + หัวข้อ "กลไกที่เพิ่มแล้ว (BS25)" + หัวข้อนี้
- ก่อนตั้งชื่อการ์ดที่ถูกอ้างในข้อความ ให้ค้นชื่อเดิมก่อน (`grep -rh "^ชื่อ:.*<คำ>" assets/files/cards`) เช่น 大剣聖イーグレン = ปรมาจารย์ดาบใหญ่ อีเกิลเลน (BS29), 調査員アーシア = นักวิจัย อาร์เชีย (BS25-R038) · 歌う調査員アーシア = นักวิจัยนักร้อง อาร์เชีย (BS30-C028: ทวีปพลิกผันอ้างใบนี้)
- สัญลักษณ์สี: วงกลมส้ม = เหลือง · หกเหลี่ยมฟ้า = ฟ้า · เขียวมรกต/เขียวอมฟ้า = เขียว · ดาว = เจ็มอัลติเมท · หกเหลี่ยมเทา = ขาว
- คำ/เผ่าใหม่ของ BS30 (ยังไม่ได้ตรวจ): 放浪者 = **นักเดินทาง** (เจ้าของโปรเจกต์กำหนด) · 極女王 = สุดยอดราชินี (ตาม 極竜 = สุดยอดมังกร) · 武竜 = มังกรยุทธ์ (ตามยุคเซ็นโงคุ) · 剣聖 = ปรมาจารย์ดาบ · 生還者 = ผู้รอดชีวิต · 甲獣 = **สัตว์ร้ายหุ้มเกราะ** (เจ้าของโปรเจกต์กำหนด)

**BS29 → BS24 ครบ 91 ใบแล้ว** (82.0.0) · ชื่อ/การตีความยังรอเจ้าของโปรเจกต์ตรวจ

**ที่เจ้าของโปรเจกต์กำหนดระหว่างงาน BS29** (ใช้ต่อ):
- 大抜刀 = **Giant Draw Blade** (บังคับร่วมร่างกับการ์ดนี้) · U抜刀 = **U Draw Blade** (เปลี่ยนจาก U Battou แล้วทั้งเกม)
- มาร์สบริงเกอร์ ผลแทนการฮิต = ตัวเลือก ("สามารถเปลี่ยน") · นักวิจัย ฟลิก นับตัวที่ถูกทำลายด้วย · เบรฟพิออซ นับเฉพาะที่สูญสลาย/ถูกทำลายด้วยเอฟเฟกต์ของเรา

**ค้างอยู่ (รอข้อมูลจากเจ้าของโปรเจกต์)**:
- ~~รายงานบั๊ก DreamS (ชิซุรุดับเบิลเบรฟโดนกำแพงผลึกขาว)~~ แก้แล้วใน 82.0.0 (เจ้าของโปรเจกต์คาดว่าเบรฟคือ ฮิเมะสึรุอิจิมอนจิ + มิคาซึกิ): [ร่วมร่าง] จด `grantedHost` ตอน trigger เกิด → "สปิริตนี้" ไม่ตกไปที่เบรฟที่เหลือเดี่ยว · "เมื่อจบการต่อสู้"/"ตัดสินผล" ของผู้ร่วมร่างที่ออกจากสนามแล้วไม่ทำงาน (เทสต์ `brave-granted-host.test.ts`)
- รายงานบั๊ก Seiryuubi Intense Quick (ยังทำซ้ำไม่ได้ · รอ game-state)

**ข้อควรระวังที่เจอระหว่างงาน**: แก้ไฟล์ด้วยสคริปต์ .cjs ที่เขียนด้วย Write tool (heredoc ยาว/มี backtick พังใน Git Bash · `cat > x` ที่ไม่มี heredoc จะค้างรอ stdin) ·
เทสต์ `bs02-bs03` "สุ่มการ์ดลงสนาม" ช้าผิดปกติ = มีการ์ดคำนวณเลเวล/คอสต์ซ้อนกัน (หาตัวการโดยถอดการ์ดออกทีละใบแล้ววัดเวลา) · ตอนนี้ ~15 วิ


งานนำการ์ดจากภาพญี่ปุ่น (BS24, BSC15, BSC16, BS25) เข้าเกม ทำทีละสี (~20 ใบ/แบตช์) ตามที่เจ้าของโปรเจกต์ตกลง
จบแต่ละแบตช์ = typecheck + เทสต์ + build ผ่าน แล้วให้เจ้าของโปรเจกต์ดู changelog ก่อน commit/push

## วัตถุดิบ: `cards-list/`

- `cards-list/<ต้นรหัส>/<สี>/*.webp` ภาพการ์ดต้นฉบับ (ชื่อไฟล์ = `<ต้นรหัส>-<เลข>.webp`, X = `-X01`)
- `cards-list/BS24/<สี>.text`, `cards-list/BSC15.text`, `cards-list/BSC16.text`, `cards-list/BSC17.text` = ถอดจากภาพตามแม่แบบแล้ว (ภาษาไทย) **"ชุด: ?" ยังไม่กำหนด**
  เจ้าของโปรเจกต์ตรวจชื่อ/เผ่า/คำแล้ว (แก้ตามที่เขาบอกไว้ในไฟล์แล้ว) — ถ้าจะแก้คำ ให้แก้ทั้งใน cards-list และ assets ที่นำเข้าไปแล้ว
- ภาพซ้ำข้ามโฟลเดอร์ (การ์ดหลายสี): BS24-X03 อยู่ทั้งแดง/ขาว (นำเข้าครั้งเดียวกับแดงแล้ว) · BS24-088 อยู่ทั้งขาว/ม่วง (นำเข้ากับขาวแล้ว: **ไม่มีในไฟล์ ม่วง.text** อยู่แล้ว)

## แผนชุดในเกม (เจ้าของโปรเจกต์เลือก)

| ชุด | การ์ด | สถานะ |
|---|---|---|
| BS14 | BS24 แดง (21) + ขาว (20) + ม่วง (19) | แดง ✅ ขาว ✅ (50.0.0) · ม่วง ✅ (51.0.0) |
| BS15 | BS24 เขียว (20) + เหลือง (20) + ฟ้า (20) | เขียว ✅ (52.0.0 · สร้างชุด bs15 แล้ว) · เหลือง ✅ ฟ้า ✅ (53.0.0) |
| BSC01 | BSC15 (16) | ✅ (54.0.0 · ชุด bsc01: data/bsc01-scripts.ts + loadBSC01Cards) |
| BSC02 | BSC16 (42) | ✅ (54.0.0 · ชุด bsc02: data/bsc02-scripts.ts + loadBSC02Cards) |
| BS16 | BS25 แดง (14) + ขาว (17) + ม่วง (15) | แดง ✅ ขาว ✅ ม่วง ✅ (55.0.0 · ครบ 46 ใบ) |
| BS17 | BS25 เขียว (14) + เหลือง (14) + ฟ้า (17) | เขียว ✅ เหลือง ✅ ฟ้า ✅ (56.0.0 · ครบ 45 ใบ) |
| BSC03 | BSC17 (18 อัลติเมททุกสี) | ✅ (57.0.0 · ชุด bsc03: data/bsc03-scripts.ts + loadBSC03Cards · ถอดจากภาพเอง: `cards-list/BSC17.text`) |
| BSC04 | BSC18 (48 ดีว่าสีเหลือง) | ✅ (58.0.0 · ชุด bsc04: data/bsc04-scripts.ts + loadBSC04Cards · ถอดจากภาพเอง: `cards-list/BSC18.text` · ชื่อใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ) |
| BS18 | BS26 แดง (16) + ขาว (15) + ม่วง (15) | แดง ✅ (63.0.0 · ชุด bs18: data/bs18-scripts.ts + loadBS18Cards · ถอดจากภาพเอง: `cards-list/BS26/แดง.text` · ชื่อ/เผ่าใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ) · ขาว ✅ (63.0.0 · `cards-list/BS26/ขาว.text`) · ม่วง ✅ (63.0.0 · `cards-list/BS26/ม่วง.text` · ครบ 46 ใบ) |
| BS19 | BS26 เขียว (16) + เหลือง (15) + ฟ้า (14) | เขียว ✅ (64.0.0 · ชุด bs19: data/bs19-scripts.ts + loadBS19Cards · `cards-list/BS26/เขียว.text`) · เหลือง ✅ (64.0.0 · `cards-list/BS26/เหลือง.text`) · ฟ้า ✅ (64.0.0 · `cards-list/BS26/ฟ้า.text` · ครบ 45 ใบ) |
| BS20 | BS27 แดง (15) + ขาว (15) + ม่วง (15) | แดง ✅ (68.0.0 · ชุด bs20: data/bs20-scripts.ts + loadBS20Cards · ถอดจากภาพเอง: `cards-list/BS27/แดง.text` · BS27-008 / BS27-070 (แดง+เขียว) นำเข้ากับแดงแล้ว: **ไม่ต้องใส่ใน เขียว.text**) · ขาว ✅ (68.0.0 · `cards-list/BS27/ขาว.text`) · ม่วง ✅ (68.0.0 · `cards-list/BS27/ม่วง.text` · ครบ 45 ใบ) |
| BS21 | BS27 เขียว (17 − 2 ใบที่ซ้ำกับแดง) + เหลือง (15) + ฟ้า (16) | เขียว ✅ เหลือง ✅ ฟ้า ✅ (68.0.0 · ชุด bs21: data/bs21-scripts.ts + loadBS21Cards · `cards-list/BS27/<สี>.text` · ครบ 46 ใบ) |
| BS22 | BS28 แดง (15) + ขาว (15) + ม่วง (15) | แดง ✅ (73.0.0 · ชุด bs22: data/bs22-scripts.ts + loadBS22Cards · `cards-list/BS28/แดง.text`) · ขาว ✅ (75.0.0 · `cards-list/BS28/ขาว.text`) · ม่วง ✅ (75.0.0 · `cards-list/BS28/ม่วง.text` · ครบ 45 ใบ) |
| BS22 (ต่อ) | BS28 เขียว (16) + เหลือง (15) + ฟ้า (15) — เจ้าของโปรเจกต์ให้รวมในชุด BS22 (BS23 ใช้กับ X 12 ราศีแล้ว) | เขียว ✅ (77.0.0 · `cards-list/BS28/เขียว.text` ถอดจากภาพเอง) · เหลือง ✅ (77.0.0 · `cards-list/BS28/เหลือง.text`) · ฟ้า ✅ (77.0.0 · `cards-list/BS28/ฟ้า.text` · ครบ BS28 91 ใบ · เจ้าของโปรเจกต์ยืนยันชื่อ/การตีความแล้ว) |
| BS24 | BS29 แดง (15) + ขาว (15) + ม่วง (16) + เขียว (15) + เหลือง (15) + ฟ้า (15) — ชุดเดียว (ต่อจาก BS22 / BS23) | แดง ✅ (82.0.0 · ชุด bs24: data/bs24-scripts.ts + loadBS24Cards · `cards-list/BS29/แดง.text` ถอดจากภาพเอง · ชื่อ/คำใหม่ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ · ครบทุกบรรทัด) · ขาว ✅ (82.0.0 · `cards-list/BS29/ขาว.text` · ชื่อใหม่ยังไม่ได้ตรวจ) · ม่วง ✅ (82.0.0 · `cards-list/BS29/ม่วง.text`) · เขียว ✅ (82.0.0 · `cards-list/BS29/เขียว.text` · ชื่อใหม่ยังไม่ได้ตรวจ) · เหลือง ✅ (82.0.0 · `cards-list/BS29/เหลือง.text` · ชื่อใหม่ยังไม่ได้ตรวจ) · ฟ้า ✅ (82.0.0 · `cards-list/BS29/ฟ้า.text` · ครบ 91 ใบ · ชื่อใหม่ยังไม่ได้ตรวจ) |
| BS25 | BS30 แดง (18 รวมการ์ด 6 สี 3 ใบ) + ขาว (15) + ม่วง (14) + เขียว (14) + เหลือง (15) + ฟ้า (15) — ชุดเดียว | แดง ✅ (84.0.0 · ชุด bs25: data/bs25-scripts.ts + loadBS25Cards · `cards-list/BS30/แดง.text` ถอดจากภาพเอง · ชื่อใหม่ยังไม่ได้ตรวจ) · ขาว ✅ (84.0.0 · `cards-list/BS30/ขาว.text`) · ม่วง ✅ (84.0.0 · `cards-list/BS30/ม่วง.text`) · เขียว ✅ (85.0.0 · `cards-list/BS30/เขียว.text`) · เหลือง ✅ (85.0.0 · `cards-list/BS30/เหลือง.text`) · ฟ้า ✅ (85.0.0 · `cards-list/BS30/ฟ้า.text` · ครบ 91 ใบ) |
| SD19 | SD19 (17 · Starter อัลติเมท ซีคฟรีด) | ✅ (70.0.0 · ชุด sd19: data/sd19-scripts.ts + loadSD19Cards · `cards-list/SD19/SD19.text`) |
| SD20 | SD20 (17 · Starter อัลติเมท โอดิน) | ✅ (70.0.0 · ชุด sd20: data/sd20-scripts.ts + loadSD20Cards · `cards-list/SD20/SD20.text`) |
| SD22 | SD22 (17 · Starter อัลติเมท คิงทอรัส) | ✅ (70.0.0 · ชุด sd22: data/sd22-scripts.ts + loadSD22Cards · `cards-list/SD22/SD22.text`) |
| SD23 | SD23 (17 · Starter อัลติเมท วาริเอล) | ✅ (70.0.0 · ชุด sd23: data/sd23-scripts.ts + loadSD23Cards · `cards-list/SD23/SD23.text`) |
| SD24 | SD24 (17 · Starter อัลติเมท อเล็กซานเดอร์) | ✅ (70.0.0 · ชุด sd24: data/sd24-scripts.ts + loadSD24Cards · `cards-list/SD24/SD24.text`) |
| SD25 | SD25 (9 · Starter อัลติเมท ซาจิตโต้-อพอลโลดราก้อน) | ✅ (71.0.0 · ชุด sd25: data/sd25-scripts.ts + loadSD25Cards · `cards-list/SD25/SD25.text`) |
| SD26 | SD26 (17 · Starter อัลติเมท อาร์ค) | ✅ (71.0.0 · ชุด sd26: data/sd26-scripts.ts + loadSD26Cards · `cards-list/SD26/SD26.text`) |
| SD27 | SD27 (8 · Starter อัลติเมท โซดิแอค) | ✅ (71.0.0 · ชุด sd27: data/sd27-scripts.ts + loadSD27Cards · `cards-list/SD27/SD27.text`) |
| SD28 | SD28 (17 · Starter อัลติเมท อุชิวากะ) | ✅ (71.0.0 · ชุด sd28: data/sd28-scripts.ts + loadSD28Cards · `cards-list/SD28/SD28.text`) |
| SD02 | สตรองดรอว์ (SD02-U017) | ✅ (71.0.0 · ชุด sd02 เดิม (เด็ค SD2.text) · สคริปต์ต่อท้ายใน data/sd02-scripts.ts · `cards-list/SD02/SD02.text`) |
| BS23 | X ยุค 12 ราศี BS10–BS13 (ใบปกติบางใบด้วย) + CP14 (โปรโมอัลติเมท 2013) + P066 + SD06-013/014 = 67 ใบ / 52 ชื่อ | ✅ (73.0.0 · BS10-X02 พิสเคกาเลออน เพิ่มใน 75.0.0 · ชุด bs23: data/bs23-scripts.ts + loadBS23Cards · ถอดจากภาพเอง: `cards-list/BS23.text` · branch `cards/bs12-bs13-cp14` แยกจาก Dev (Dev ใช้ BS22)) |

**การ์ด BSC = ชุดในเกมแยกชื่อ "BSC01, BSC02, …"** (เจ้าของโปรเจกต์กำหนด ไม่ใช้ BS16) · BSC15 = BSC01, BSC16 = BSC02 (แยกสองชุด) ·
`BOOSTER_SETS` (bot-helpers.ts) และแบนเนอร์ชุดล่าสุด (`useLatestBoosters` ใน Home.tsx) รับ `/^BSC?\d+$/` แล้ว (แบนเนอร์เรียงตามลำดับใน `loadAllCards()` = ชุดที่เพิ่มทีหลังอยู่บน)

## ขั้นตอนต่อแบตช์

1. `node scripts/import-cards-list.cjs cards-list/BS24/ม่วง.text BS14 cards-list/BS24/ม่วง` (รันไฟล์ละครั้ง)
2. `npm run cards` — ถ้าตัวแปลงไม่รับบรรทัดไหน ปรับถ้อยคำในไฟล์ assets (และ cards-list ให้ตรงกัน) หรือขยายตัวแปลง (`packages/cards/src/text-format.ts`)
3. เขียนสคริปต์ใน `packages/cards/data/bs14-scripts.ts` (ชุดใหม่: สร้างไฟล์ + loader + ใส่ใน `loadAllCards()`)
4. กลไกที่ยังไม่มี: เพิ่มใน DSL/engine ตาม CLAUDE.md แล้วเขียนเทสต์ใน `packages/engine/test/bs14.test.ts` (เทสต์แรกตรวจว่าทุกบรรทัดมีสคริปต์ + จำนวนการ์ดในชุด)
5. `npm run thumbs`, typecheck, เทสต์ทั้งหมด (บอทเล่นเด็คทุกชุดอัตโนมัติ), build · changelog (ขึ้น MAJOR ถ้า engine เปลี่ยน)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS14)

- U Trigger = step `uTrigger.then` (+ CountPer `uTriggerCost`, ป้าย HIT/GUARD, 2VS2 เลือกเด็คคู่แข่ง) · ตัวช่วย `uTrigger()` ใน bs14-scripts
- Rage = `mustBlock.spiritsOnly` · เทิร์นพิเศษ = step `extraTurn` + เงื่อนไข `oncePerGameFree` · `levelPlus` · `destroyBurstBan` / step `noDestroyBurstThisEffect`
- `lifeImmuneLowCost`, `depletionSave`, `blockWhileExhausted.allies`, step `bounceOpponentBrave`, `turnTrigger.on: 'turnEnd'`, trigger `selfDrew`, `noStack` (ไม่แสดงผลซ้ำซ้อนต่อเหตุการณ์)
- ตัวกรอง `hasBraves` / `maxLevel` · เงื่อนไข `firstBattleOfTurn` / `chosenIs` · CountPer `selfSymbols` / `selfCores` / `refreshedByThis`
- ตัวแปลง: เงื่อนไขอัญเชิญ "สปิริตสีX ของเราตั้งแต่ N ตัว[ขึ้นไป]" (หลายสีคั่นด้วย "และ")
- ม่วง: Curse = trigger attack → `atBattleEnd` + step `curseResolve` (ผู้ป้องกันตอนตัดสินผล `battle.blockersAtResolve`, ตัวกรองภายใน `onlyIds`) · ตัวช่วย `curse()` ใน bs14-scripts ·
  Destructive Curse = `replaceDestroy.oppLife` (+ `subject.card` สำหรับ "ได้รับ Destructive Curse") · `lifeToVoidOnHit` (loseLife `to: 'void'`) · `stealOpponentVoid` (`stealVoid` ใน takeVoid / gainLifeFromVoid) ·
  step `discardOpponentShown` / `allyCoreToLife` (คอร์ธรรมดาเท่านั้น: **โซลคอร์ไม่ไปไลฟ์ เว้นแต่เอฟเฟกต์ระบุ** เจ้าของโปรเจกต์กำหนด · ตัวกรอง `minNormalCores`) · `summonFromTrashFree.noTriggers` (→ `placeCores.noTriggers`) · `staticBp.perOpponentPileCores` · `handCostDelta.ownMainStepOnly`

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS15)

- เขียว: `pairBlock.count` (ป้องกันด้วยสปิริต N ตัว ต่อสู้ตัวเดียว) + `.attacker: 'subject'` (บีฮีมอธ: allyAttack) · `cloneBp` (BP Lv1 ของร่างแยก: `cloneBpFor` ใน currentBpRaw) ·
  `cloneVoidCore` (ดังกาโร: placeCores.clone ถาม `fromVoid`) · `disableChosenOpponent.blockOnly` (`turnLocked(…, forBlock)`) · step `activateBunshin` (`bunshinOf`) ·
  `coreFloor.self` · `opponentLifeToReserve.to: 'void'` · โยโรอิฟุคุโร "เปิดแสดงการ์ดอัลติเมทในมือ" = มีผลเมื่อมีการ์ดอัลติเมทในมือ (ไม่ถาม)
- เหลือง: `replaceDestroy.exhaustOpp` (วอตชิโน) · SubjectFilter `maxCost` · `unblockableByCost.maxLevel` (maxCost ไม่บังคับแล้ว) · `summonSymbol.perAllies` · magic `useIf` (engine useMagic + `handMagicTimings` ในเว็บ) ·
  `noEffectRefresh` (ใน `noRefreshSource` เมื่อ byEffect) · `magicDrawDouble` (step draw ถาม `libAsked`) · step `revealTopIf` / `battleIndestructibleSelf` (`battle.noDestroy`) / `uTriggerCostUnblock` (`blockFilter`) /
  `magicBounceLifeThisTurn` (`state.magicBounceLife` ตรวจใน `returnCard`) / `battleNoCompare` (`battle.noCompare` → event `battleCancelled`) · `summonFromHandFree.per` (คูณ max) · `useMagicFromHandFree.filter.withShown` · `refreshOnBattleWin` ใช้กับผู้ป้องกันได้

- ฟ้า: `replaceDestroy.exhaustOwn` · `destroyChosenOpponent.costPlusPer` · trigger `oppSpiritDestroyed` · oppDeckMilled `milledMax` + subject `uTriggerMill` + item.milled จาก trigger (CountPer `milledByThis`) ·
  `attackOncePerTurn` (`state.attackedThisTurn` / `attackOnceLocked`) · `ignoreOppNoMill` (`millBlockSources`) · step `doubleBpSelf` / `forceBlockChosen` (`state.forcedBlockers` / `forcedBlocker` ใน blockForced + declareBlock) ·
  `burstMagicBan.magicOnly` · `noLifeFromVoid.opponentOnly` · `opponentDiscards/DiscardTo.withShown` · oppBurstActivated ทำงานกับการ์ดบนสนามด้วย

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BSC01)

- step `opponentCoresDownToOne` (ซาโตริดีมอน) / `bounceOpponentBurst` (event `burstToHand`, 2VS2 เลือกเบิร์สคู่แข่งแบบ OPP_ONE_BURST_STEPS) · `exhaustAllOpponent.bothSides` ·
  `opponentCannotAttack.filter` (`attackBans[].filter`) · `lifeShieldThisTurn.maxCost` / `.spiritsOnly` (ตรวจที่ `lifeShielded` ใน rules.ts) · `depletionSave.selfVoid` (ทัวร์มาลีน: ทำเองไม่ถาม) ·
  trigger `allyBurstActivated` ทำงานจากแทรช (`zone: 'trash'`) · เงื่อนไข `handHas.count`

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BSC02)

- step `winGame` (EndReason `effectWin`) · `revealTopToShown` (นอกมือ) · `showFromHandAny` (+ CountPer `shownByThis`) · `alliesToBottomReveal` (ฮาร์ดบีท: revealSummon `noTriggers`) · `trashCoreToVoid` · `battleUnblockableLevel` (`battle.unblockLevels`)
- คัทลียา: step `timingLockChosen` → `state.timingLocks` + `timingLocked()` ใน rules.ts (ดูข้อความบรรทัด "แอทแท็คสเต็ปของคู่แข่ง" / "เมื่อสปิริตนี้ป้องกัน" · ตรวจใน staticSources, staticBp, extraSymbol, ป้องกันขณะเสื่อมสภาพ, Flash, queueTriggers)
- ทีมจากเบรฟ = ability `teamAlso` (granted) + `cardTeams()` ใช้แทน `def.teams` · ตัวกรอง `braveNamed` / `minLevel` / `shownOnly` · เงื่อนไข `alliesMatchAtLeast.distinctNames` · CountPer `max`
- trigger `onStageSummoned` (allyOnStage: subject = ตัวที่ On Stage อัญเชิญ: `item.onStageSummonedId`) · `maxLevelThisTurn.target: subject` · `blockTax.fieldToTrash` · `unblockableByCost.bySpirits`
- `debuffChosenOpponent.untilBattleEnd` / `buffChosen.untilBattleEnd` + `amountFrom: exhaustedBp` (exhaustOwn จด `item.exhaustedBp`) · `replaceDestroy.ask` (toHand แบบถาม)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS18 แดง)

- **Trigger Counter** = ability `triggerCounter` (การ์ดในมือ) · ใน step uTrigger ตอนฮิต (ทั้งเดี่ยว/Double) ถ้าเจ้าของเด็คมีการ์ดนี้ → แทรก step ภายใน `triggerCounterAsk` ก่อน then (ถามเจ้าของเด็ค) →
  `triggerCounterUse` = `s.queue.unshift` เอฟเฟกต์ใหม่ของเจ้าของการ์ด (ทำก่อนผลฮิตที่เหลือ): เบรฟ/สปิริต = payForSummon + ifOnField(steps) · เมจิค = `payToUseCounter` (payCost → ออกจากมือ, magicUsed, ลงแทรชเมื่อจบ)
  · ตัวแปลงรับบรรทัดที่ขึ้นต้น `Trigger Counter` (ทุกประเภท)
- trigger `uTriggerGuarded` (การ์ดในมือ: U Trigger ของเราถูก Guard) · `oppSummoned` (การ์ดคู่แข่งบนสนาม: การ์ดของเราถูกอัญเชิญ, subject = ตัวที่อัญเชิญ)
- step `bpDestroyBoostBattle` (`card.battleBpDestroy` ใน bpDestroyBoostFor) / `bpDestroyUltimateBattle` (`card.battleBpDestroyUlt`: destroyChosenOpponent ที่มี maxBp เพิ่ม 'ultimate' ในเป้า) ล้างใน endBattle / leaveField
- `summonFromHandFree.then` (step ภายใน `ifSummoned`: ทำต่อเมื่ออัญเชิญสำเร็จ รวมเบรฟที่ร่วมร่าง · อิฟริต)
- step `handCostLifeThisTurn` (`state.turnHandCostLife` ใน baseCost) · ability `ultimatesAsSpiritsForSummon` (summonConditionOk เติม 'ultimate' ใน alliesMatchAtLeast) · `ignoreSummonCondition.always` (ไม่ต้องจ่ายโซลคอร์)
- ตัวกรอง `maxSymbols` / `hasBravedEffect` / `bpBelowAttacker` · `gainLifeFromVoid.maxLife` · `symbolChosenAllyThisTurn.filter` · `trashCoresSpread.filter` · `revealTakeAll.rest: 'top'`
- ตัวแปลง: เงื่อนไขอัญเชิญ "สปิริตคอสต์ตั้งแต่ N ขึ้นไปของเรา…"
- คำ/เผ่าใหม่: 星将 = ขุนพลดวงดาว · 光導 = ดาราจักร · 次代 = รุ่นใหม่ (เจ้าของโปรเจกต์กำหนด) · ยังไม่ได้ตรวจ: 星魂 = วิญญาณดวงดาว · 三龍神 = สามเทพมังกร · 空牙 = เขี้ยวเวหา · 爬獣 = สมิงเลื้อยคลาน (ตาม BS24)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS18 ขาว)

- ability `targetDodge` (ซิกเฟซุล: ตกเป็นเป้าของเอฟเฟกต์คู่แข่ง → ทิ้งการ์ดในมือ 1 ใบ = ไม่รับผล) · ตรวจที่จุดเดียวกับ Kagemusha (step ใน `KAGE_STEPS`): `dodgeOffer` แทรกเอฟเฟกต์ถามของเจ้าของไว้หน้าคิว
  แล้วลงผลต่อด้วย `applyPicks` (ตัดเป้าที่อยู่ใน `state.dodged`) · `item.dodgeAsked` กันถามซ้ำในเอฟเฟกต์เดียว
- trigger `uTriggerGuarded` ทำงานกับการ์ดบนสนามด้วย (subject = อัลติเมทที่ถูก Guard) · step `refreshBattlingUltimateNoAttack` (`turnLocks.attackOnly`)
- step `ownBraveToHand` (+ then) / `immuneAlliesThisTurn` (`state.turnImmuneAll` ใน effectBlocker) / `opponentBottomsOwn` · `onBattleHitLife.target: 'subject'` · `lifeShieldThisTurn.braved`
- ability `summonConditionMinCost` (ผู้เล่นทุกคน: summonConditionOk เติม minCost ใน alliesMatchAtLeast) · เงื่อนไข `mainStep` / `battleAttacker` / `lifeLostAtLeast` (holds) / `ownBraveHas` · ตัวกรอง `noTextIncludes`

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS18 ม่วง)

- replaceDestroy `oppUltCore` (สม็อกชีพ) / `millSelfIf` (โบนริตเตอร์: บังคับ ทิ้งใบบนสุด ตรง = อยู่ต่อ · step `ifMilled.else`) / `uTriggerStay` (เดวิด: บังคับ U Trigger ฮิต = then + อยู่ต่อ · U Trigger เดี่ยวจด `item.uTriggerHits` แล้ว)
- `removeOpponentCores.depletedToDeckTop` (คิลเมดีส: ถามก่อนส่งคอร์ → `coresOff.toDeckTop`) · `item.depletedIds` (depleteByOpponent) → เงื่อนไข / CountPer `depletedByThis` · step `coresOffEveryOpponent`
- `blockTax.discardFilter` / `.lifeToReserve` + `.ultimatesOnly` (payBlockTax รับ blockerId · loseLife `noBurst`) · trigger ถูกทำลายจด `destroyerId` (ผู้ทำลาย/คู่ต่อสู้) → เงื่อนไข `destroyedBy`
- subject `exhaustedByOpponentEffect` (allyExhausted) · CountPer `returnedByThis` (returnAllFromTrash) · ability `triggerCounterFree` (โทรเมอา) · Trigger Counter ของเบรฟใช้ `ifSummoned` (ร่วมร่างก็ทำงาน)
- เผ่า (ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ): 呪鬼 = มารต้องสาป (ตามอัลติเมทม่วง BS24/25) · 魔神 = เทพมาร

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS19 เขียว)

- ผลฮิตของ U Trigger ที่มี Trigger Counter รออยู่ = ห่อด้วย step ภายใน `uTriggerHitGate` · step `guardUTriggerIf` (ใน Trigger Counter) หาเอฟเฟกต์ที่รอ gate ในคิว แล้วตั้ง `guarded` = ไม่ทำผลฮิต + trigger `uTriggerGuarded`
- step `lockRefreshOpponent` (`state.refreshLocks`) / `exhaustUltimateBattle` (`card.battleExhaustUlt`: exhaustOpponent เติม 'ultimate') / `peekOpponentDeckTop` / `revealTopSummonBelowSubject` (payForSummon รับใบบนสุดเด็ค) / `deckCardToTrash`
- `refreshOnBattleWin.ultimatesOnly` (`battle.refreshOnWinUlt`) · `turnTrigger.on: 'allyUltExhausted'` (queueExhaustTriggers) · replaceDestroy `toHand` + `then`
- ability `opponentCostBoost` (fieldCost) / `unblockableByExhausted` (`exhaustedBlockBanned` ใน blockersFor) · เงื่อนไข `battleOpponentUltimate`
- เผ่า: 剣獣 = ศาสตราสมิง · 刃虫 = แมลงดาบ · 爪鳥 = กรงเล็บวิหค · 殻人 = มนุษย์แมลง (ตาม BS24/25) · 殻虫 = แมลงปีกแข็ง (เจ้าของโปรเจกต์กำหนด)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS19 เหลือง)

- อิลลูชันมิเรอร์ = step `mirrorUTriggerHit` (ตั้ง `mirrored` ที่ gate) → ระหว่างผลฮิต `item.mirrored` = `opp` ใน execStep เป็นผู้ควบคุมเอง (**execStep ใช้ `opp` แทน `opponentOf(me)` ทุกจุดแล้ว: step ใหม่ต้องใช้ `opp`**) · step ภายใน `mirrorEnd`
- step `treatAsUnblocked` / `battleBpSubstitute` (`battle.bpSub` ใน resolveBattle) / `ownSpiritCoreToTrash` · `negateChosenThisTurn.untilBattleEnd` (`negatedCards[].battle` ล้างใน endBattle) · `revealTakeAll.thenSummon` (→ revealSummon ที่เหลือ) · `ownBraveToHand.ofSelf`
- ability `triggerCounterMagicFree` (payToUseCounter ไม่ถามจ่าย) / `alliesUnblockableBy` (`alliesUnblockableBlocked` ใน blockersFor) / `opponentAttackBan` (`opponentAttackBanned` ใน canAttackWith · granted ได้) · `depletionSave.lifeCore` ("สามารถ" = ถามเจ้าของ: พักการสูญสลายด้วย `state.depletionHold` ที่ checkDepletion ข้าม → step ภายใน askDepletionSave / depletionLifeSave / depleteHeld · depletionSaveSource ข้ามแบบ lifeCore)
- ตัวกรอง `braveFamily` / `costIn` · เงื่อนไข `battleBlockedBy`
- `staticSources` ข้ามการ์ดที่ไม่มีความสามารถชนิดนั้นก่อนคำนวณเลเวล (เร็วขึ้น) · memo.test: กระดานสุ่มบางแบบ (BS32-X02 + คาราเวล โกเล็ม) คำนวณสด ~9 วิ (ปัญหาเดิม) ขยายเวลาเทสต์เป็น 180 วิ
- เผ่า (ยังไม่ได้ตรวจ): 楽族 = **คนธรรพ์** (เจ้าของโปรเจกต์แก้จาก "เผ่าดนตรี") · 小玩 = ของเล่น · 戯狩 = นักล่าสนุก · 想獣 = สัตว์มายา (ตามของเดิม) · 天霊 = **วิญญาณเทพ** (เจ้าของโปรเจกต์แก้จาก "คนธรรพ์") · 神聖命 = Holy Life

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS19 ฟ้า)

- Summon Bolt คอสต์สองค่า (a/b ไม่ใช่ช่วง) = ตัวช่วย `summonBolt()` ใน bs19-scripts (ตัวกรอง `costIn`) · step `summonBoltNoDestroy` (เบรฟอาร์โก: หา step อัญเชิญ summonBolt ในความสามารถของผู้ร่วมร่าง)
- เบรฟ `braveCondition.textIncludes` (ตัวแปลง: "ร่วมร่างกับสปิริตที่มี Summon Bolt" · ตรวจใน braveFits)
- `destroyedByThis[].id` + เงื่อนไข `destroyedByThisMatch` (destroyHighestCostOpponent จดแล้ว) · CountPer `bpSum` · `attackReserveTax.filter` (มีตัวกรอง = ไม่สนโซลคอร์)
- step `opponentHandColorBanMilled` (`state.handColorBans` ใน summonBanned / magicBanned) / `destroyBattlingUltByHitCost` (คอสต์จาก U Trigger ที่รอ gate) / `opponentDestroysOwnLowest`
- เผ่า: 闘神 = วิญญาณนักรบ · 獣頭 = สมิงหัว · 剣使 = จอมดาบ · 造兵 = ทหารสังเคราะห์ · 異合 = ร่างประกอบ (ตามของเดิม ยังไม่ได้ตรวจคู่ญี่ปุ่น)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS20 แดง)

- step `uTriggerHitToHand` (บุลเล็ตไฟร์ Trigger Counter: การ์ดที่ฮิตจากแทรชเราขึ้นมือ · หา gate แบบ guardUTriggerIf) · ตัวกรอง `nameNotOnField` (เรย์แลนเซอร์: ยังไม่มีชื่อเดียวกันบนสนามเจ้าของ)
- `braveSlots.granted` + `.braves` (เบรฟซาจิทาเรียส: เบรฟให้ผู้ร่วมร่างรวมร่างได้ N ใบเมื่อเบรฟทุกใบตรงตัวกรอง · `grantedBraveSlots` ใน braveRoom) · เงื่อนไข `battleDestroyedOnly` (บาลิสต้า: การ์ดคู่แข่งที่ถูกทำลายจากการเทียบ BP ทุกใบตรงตัวกรอง · `battle.bpDestroyed`)
- เผ่า (เจ้าของโปรเจกต์กำหนด): 神将 = แม่ทัพเทพ · 虚神 = เทพสมิง · ชื่อใหม่ (ยังไม่ได้ตรวจ): 獅神将 = แม่ทัพเทพสิงห์ · 猛星鎧 = เกราะดาวดุร้าย · 射手星鎧 = เกราะดาวพลธนู · 暴皇 = จักรพรรดิคลั่ง · 賢龍 = มังกรปราชญ์ · 聖龍皇 = จักรพรรดิมังกรศักดิ์สิทธิ์

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS20 ขาว)

- Brave Condition `families` ("เผ่า [A]/[B]/[C]" = เผ่าใดเผ่าหนึ่ง) / `orMinCost` ("เผ่า [A] หรือสปิริตคอสต์ตั้งแต่ N") · `braveFits(brave, host, { state, db, hostId })` = ตรวจคอสต์บนสนาม + ไม่สนเงื่อนไขร่วมร่าง (ability `braveIgnoreCondition` / `braveNoIgnore` · `braveIgnoreSource`) **ผู้เรียกที่มี state ต้องส่ง ctx**
- ability `bravedAttackOnBlock` (M6: [เมื่อโจมตีขณะร่วมร่าง] ทำงานตอนป้องกัน ใน queueTriggers: ability ที่มี selfBraved หรือ granted) · step `unblockableBySpiritsThisTurn` (`state.spiritUnblockTurns` ใน blockersFor) / `costSetChosenThisTurn` (`state.turnCostSets` ใน fieldCost) · ตัวกรอง `lowestCost`
- ชื่อใหม่ (ยังไม่ได้ตรวจ): 鋼神将 = แม่ทัพเทพเหล็ก · 戦機皇 = จักรพรรดิเครื่องรบ · 運命姫神ウルズ = เทพธิดาโชคชะตา อูร์ด · 戦乙女 = สาวศึก · 勇星鎧 = เกราะดาวผู้กล้า · 獅子星鎧 = เกราะดาวสิงห์ · 常冬の街 = เมืองเหมันต์นิรันดร์ · タンク・モービル = แทงก์โมบิล (ตามของเดิม)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS20 ม่วง · Poison Blade)

- **Poison Blade** (กติกา 14) = step `poisonBlade.count` (ตัวช่วย `poisonBlade()` ใน bs20-scripts: on attack/block) · การ์ดที่อยู่ใต้ = `card.under` (ที่เดียวกับใต้เน็กซัส: leaveField ส่งลงแทรชเจ้าของ) · เลือกเป้าทีละใบ (ต่างเป้าได้) · ชีลด์กันได้ (hits) · event `deckToUnder` · หน้าเว็บ `UnderStack big` บนสปิริต
  · ตัวกรอง `minUnder` · CountPer `underCount` (trigger oppSelfDepleted) / `opponentUnder` · `underTotal()` ใน rules.ts · [ร่วมร่าง] วางเพิ่ม = ability `poisonBladeBoost` (granted)
- อาริอค `underCoreTax` (`coreTaxedCard` / `underTaxSource`: ใช้แทน coreTaxed ทุกจุดที่ตรวจโจมตี/ป้องกัน · payCoreTax ส่งคอร์ไปแทรชเจ้าของ) · แซนด์ดีมอน `opponentCostBoost.perUnder` · พรีสเนค `negateOpponentNexus.fewerCoresThanUnder` · เนเมซิส `battleLifeIfBlocked.perOpponentUnder` (นับตอนถูกป้องกัน)
- จูเดคก้า `battleColorlessAllies` / `bpStayExhausted` (`battleAllySource`) · trigger `oppSelfDepleted` + `oppDepleted` จาก checkDepletion (สูญสลายเอง) · ไลท์นิ่งพอยซัน step `destroyMoveUnder` → `placeUnderOpponent` · บาอารัล step `levelCostBoostThisTurn` (`state.turnLevelBoosts` ใน levelCostBoostOf) · เดธคิงสเนค `handCostSet.self`
- กติกา 14 ข้อ 3: เบรฟที่อยู่เดี่ยวและมีการ์ดใต้ไปร่วมร่าง = การ์ดใต้รวมเข้ากับผู้ร่วมร่าง (`mergeUnderInto` ทุกจุดที่ push เข้า braves) · poisonBlade อยู่ใน KAGE_STEPS (ถามเป้าเสมอแม้มีตัวเดียว: Kagemusha / ซิกเฟซุลดักได้)
- ชื่อ/เผ่า (ยังไม่ได้ตรวจ): 堕天騎士 = อัศวินตกสวรรค์ · 蛇神官 = นักบวชเทพอสรพิษ · 冥神将 = แม่ทัพเทพนรก · 悪魔姫 = เจ้าหญิงปีศาจ · 護星鎧 = เกราะดาวผู้พิทักษ์ · 磨羯星鎧 = เกราะดาวมกร · 魂の古都 = เมืองโบราณแห่งวิญญาณ · 闇騎神 = เทพอัศวินทมิฬ · 妖蛇 = ภูตอสรพิษ · 魔影 = เงามาร · 護将 = ผู้พิทักษ์ · 冥主 = เจ้านรก (ตามของเดิม)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS21)

- เขียว: `opponentNoRefresh.bothSides` (มุกุริ) · ability `coreStepDraw` (ป่าแห่งสายลม: คอร์สเต็ป enqueue chooseOne → step `returnCoresToVoid` + จั่ว) · `summonExhausted.granted` (เบรฟแอรีส: เบรฟให้ผู้ร่วมร่าง · เฉพาะการ์ดคู่แข่ง · ทุกสเต็ป) · `handCostSet.self` + if
- เหลือง: `grantTriggerCounterMagic` (โรเมด้า: `triggerCounterOf()` ใน effects.ts ใช้แทนการหา ability triggerCounter ตรง ๆ ทุกจุด) · `levelLifeShield` (โอริวโต: ใน lifeShielded) · `summonConditionPseudo` (หอดูดาว: `withPseudoSpirits` ใน summonConditionOk) · `bpStayExhausted.vsUltimate` (ดอลลี่) · step `bpStayThisTurn` (ลีน: `state.turnBpStay`) / `levelOneChosenThisTurn` (`state.levelOneCards` ใน cardLevel)
- ฟ้า: trigger `allyAssaultNexus` + step `assaultFired` (ใส่ในตัวช่วย Assault ทุกชุดแล้ว: bs03/12/15/19/21) · `summonBoltFromTrash` (บาร์บารอส: summonFromHandFree.summonBolt เติมการ์ดในแทรช เทิร์นละ 1) · `effectDestroyStay` · `noSummonTriggers.all` (ออสเทีย: รวมเบรฟ/เน็กซัส) · step `nextAttackerCostBoost` (ชีดัส: beginAttack → `state.cardCostBoosts`) / `levelPlusThisTurn` (`state.turnLevelPlus` ใน levelPlusFor) / `opponentMagicBanThisBattle` (`battle.magicBan` ใน magicBanned) · `markOnce.subject` + เงื่อนไข `subjectUsedFewerThan` (ภูเขาสัตว์ร้าย: Assault ที่ได้รับ นับแยกต่อสปิริต) · เงื่อนไข `destroyedBravedByThis` (`destroyedByThis[].braved`) / `milledByThisMatch`
- มุกุริ `bounceImmuneAllies.fromTypes` (เฉพาะเอฟเฟกต์ของสปิริต/เมจิคของคู่แข่ง) · ลูริ-โอสะ `voidCore.notChosen` (สปิริตแดง 2 ตัวคนละตัว · Lv2 ตัวเองนับเป็นสีแดงด้วย) · เจ้าของโปรเจกต์ยืนยันแล้ว: แอมโมดรา "ในการต่อสู้นี้ Lv สูงสุด" = ในเทิร์นนี้ (maxLevelThisTurn) · เลโอเบรฟ เงื่อนไขร่วมร่าง "ขุนพลดวงดาว／คอสต์ 8+" = อย่างใดอย่างหนึ่ง (orMinCost) · Assault แบบ "ถือว่าเสื่อมสภาพเน็กซัสแล้ว" (กันดาละ-ไฮดรา) ไม่นับเป็นเน็กซัสเสื่อมสภาพให้เคเฟอุส
- เผ่า (เจ้าของโปรเจกต์กำหนด): 四道 = ไพ่ · ชื่อการ์ดใหม่ (ยังไม่ได้ตรวจ) ใน cards-list/BS27/เขียว|เหลือง|ฟ้า.text

## ข้อตกลงคำ/เผ่าที่เจ้าของโปรเจกต์ยืนยันแล้ว (ใช้ต่อ)

**SD33–36 (ยุค 十二神皇 2016 · เจ้าของโปรเจกต์ส่งการ์ดไทยทางการ SD33-X01 มาเทียบ)**: 十二神皇 = **สิบสองจักรพรรดิเทพ** (X01 = สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด) · 封印 = **Seal** · 封印中/封印時 = **ระหว่าง Seal** · 走破 = **Run The Distance** · เผ่า 神皇 = **จักรพรรดิเทพ** · 十冠 = **สิบมงกุฎ** · 皇獣 = **เจ้าสมิง** (เจ้าของโปรเจกต์ยืนยัน) ·
X01 ใช้ข้อความหลัง errata (ฉบับไทยตรงกับฉบับแก้) · **ยังไม่ได้ทำ: กติกา Seal ยังไม่มีใน engine / docs/rules** (คำถามค้าง: ไลฟ์ลดเลือกคอร์เองไหม · โซลคอร์ในไลฟ์นับเป็นไลฟ์ไหม · ออกจากไลฟ์แล้วไปไหน/ Seal ซ้ำได้ไหม · การ์ดที่ใช้โซลคอร์ระหว่าง Seal) ·
SD13–16 ใน cards-list: เจ้าของโปรเจกต์ให้ข้ามไว้ก่อน ·
**ชุด Starter Deck (SD19…)**: ชุดในเกม = รหัส SD ที่พิมพ์บนการ์ด (SD19 → "ชุด: SD19") ชุดละไฟล์สคริปต์ `data/sd<nn>-scripts.ts` · การ์ดที่มีอยู่แล้ว = ต่างอาร์ต (ชื่อเดียวกัน ชุดเดิม) · ยังไม่ทำเด็ค Starter สำเร็จรูป (รอรายการเด็คจากเจ้าของโปรเจกต์) ·
BS28 แดง (BS22): 極竜 = สุดยอดมังกร · 超覚醒 = Ultimate-Evolution · Uハンド = U Hand (กติกา 05 ข้อ 2: ability `uHand` · flushBursts เสนอเบิร์สของการ์ดในมือ step `openHandBurst` → `openHandBurstNow` · เทิร์นละครั้ง `${player}:uhand` · ข้าม burstBlocked) · Uエナジー = Ultimate Energy (extraSymbol allies) ·
BS28 ขาว (BS22): 機獣 = สมิงจักรกล (เผ่าเดิมในเกม) · 超装甲 = Ultra Shield (重装甲 = Heavy Shield) · 可変 = เปลี่ยนแปลง · 運命合神 = เทพรวมร่างโชคชะตา · 運命姫神 = เทพธิดาโชคชะตา ·
`extraSteps` `'draw'` (รีดดิ้ง โอริกซ์: ดรอว์สเต็ปเพิ่มหลังแอทแท็คสเต็ป จั่วทันที · resume `extraDraw`) · ability `shieldsFrom` (นอร์น: ได้รับ Ultra Shield ของสปิริตเราที่ตรงตัวกรอง · `shieldsFromHolds` ใน effectBlocker) ·
`opponentTotalBp.action: 'deckBottom'` (โลกิ: ย้ายแล้วเรียงทีเดียวด้วย toDeckBottom · `item.deckBottomPicked`) · `immuneAlliesThisTurn.targets: 'ultimate'` (เจโรนิมอนด์) · `effectDestroyStay.fromTypes` / `.may` (แทงค์ โมบิล เมาส์: ถามเจ้าของ) · เงื่อนไข `battleUTriggerHit` (บลิซซา-ไลก้า) ·
BS28 เขียว (BS22): 四甲天 = สี่เกราะสวรรค์ (ชื่อ "X แห่งสี่เกราะสวรรค์" ตาม BS27 อาโอกามิ) · 雷極天 = สวรรค์อัสนี · 華兵 = ทหารเลื่องชื่อ · 烈神速 = Intense Quick (เจ้าของโปรเจกต์กำหนด) · 始甲帝 = จักรพรรดิเกราะปฐมกาล ·
ability `unlimitedCopies` (คาเมจูจิ: `unlimitedNames` ใน deck.ts + หน้าจัดเด็ค ∞) · `quick.intense` (เซย์ริวบิ: คอร์ในแทรช ≥ N = action summon ไม่จ่าย → step `trashCoresSpread.anywhere` (แบ่งวางบนการ์ดในสนาม/รีเสิร์ฟเรา = กอง pile:reserve:<เรา>) + `summonCardFree` · เจ้าของโปรเจกต์ให้เลือกวางได้ทุกที่) · `replaceDestroy.ownCore` (ไดโกกุ) · `revealSummon.rest: 'top'` (ปราสาทสวรรค์เกราะ) · destroyImmune scope self ใช้กับเน็กซัสได้ ·
BS28 เหลือง (BS22): 水極天 = สวรรค์วารี · 歌姫提督 = ผู้บัญชาการนักร้อง · 砲天使 = นางฟ้าปืนใหญ่ · 妖精学者 = นักวิชาการภูต · 聖獣 = สัตว์ศักดิ์สิทธิ์ · 訓練生 = ฝึกหัด ·
ability `burstOnDiscardAllies` (ฮาจิคาซึกิ) · `burstOnDiscard.steps` (มิเรฟา: ถูกทิ้ง = ทำ steps) · `reductionAlsoColors.allies` + `attackStepOnly` (ซาเคีย) · `destroyOppAtZero` (คาน่อน Lv2: ใน debuffChosenOpponent / debuffAllOpponent) · `effectDestroyStay.auto` (ช็อคโกดรา: allies แบบบังคับ ไม่ถาม) · `unblockableByCost.byUltimates` (เคปเพนตันฝึกหัด) ·
step `debuffAllOpponent` (คาน่อน เบิร์ส) / `battleAsUnblocked` (โลกจันทราฯ: `battle.asUnblocked` ใน resolveBattle) / `battleLifeShield` / `rearrangeOpponentCores` (บับบลี่คอนฟิวส์: ระบุ 2 ตัว → choice distribute to place จัดคอร์ใหม่ ตัวละ ≥1) ·
BS28 ฟ้า (BS22): 獣士 = นักรบสมิง · 獣極天 = สวรรค์สมิง · 海首 = เจ้าทะเล (ตามชาร์กไฮดรา) · 海賊隊長/参謀 = หัวหน้า/เสนาธิการโจรสลัด · ดรายแอน Lv+1 ต่อการฮิต = ถึงจบเทิร์น (ยืนยันแล้ว) ·
ability `discardReduce` (สมบัติลับฯ: ใน step discard → `reduced`) · step `ifUTriggerCard` (สวอลโลว์เทล: ดูการ์ดของ uTriggerHitGate) / `markOncePerGame` (ซีซาร์) · `negateChosenThisTurn.chosen` (โกลด์เดียสเวฟ: destroyOpponentBrave ตั้ง chosenId = ผู้ร่วมร่าง) · ตัวช่วย summonBolt / assault คัดลอกมาไว้ใน bs22-scripts ·
เจ็ม "กลายเป็นเจ็ม X N เม็ด" (โอคิดาคุ / ดรากุ-แม็กนา: symbolOverride) ทับเจ็มที่ได้รับเพิ่มจากเอฟเฟกต์อื่นทั้งหมด (เช่น มาคินะ +1) = นับ N ตามที่กลายเป็น (เจ้าของโปรเจกต์ยืนยัน) ·
BS28 ม่วง (BS22): 霊獣 = วิญญาณสมิง · 夜族 = อสูรราตรี · 冥腐獣 = ซอมบีสต์ · 堕天姫 = เจ้าหญิงตกสวรรค์ · 黒骸竜 = มังกรกระดูกดำ · 暗極天 = สวรรค์มืด ·
ability `braveBanUnder` (การ์กอยล์: `braveBanUnderSource` ใน braveFits) · `negateUnderOppAttackStep` (เอลชา: `underOppAttackNegator` ใน effectsNegated / negatedBy) · step `allyPoisonBlade` (ออร์คัส / เบิร์สเวน่อม: `poisonCountOf`) · `bounceImmuneAllies.if` ·
trigger `allyBurstSet` (`queueBurstSetTriggers` ทุกจุดที่ emit burstSet) · `burstSummonIgnoreCondition` (effectSummonConditionOk byBurst) · `destroyAllOpponentBraves.oneHost` · `destroyAllOpponent.bothSides` ·
SD28: XU Trigger = step uTrigger ซ้ำหลัง U Trigger แรก (ลาสต์เอ็มเพอเรอร์) · อัลติเมทเกน = step `refreshBravedUltimatesNoUTrigger` (`state.uTriggerOff`) · trigger `allyUTriggeredByOpponent` (อะคะกะเนะ) ·
`ultimateSymbolsAlso.filter` (โคงาเนะฮิเมะ: ultimateAlsoColors รับ cardId) · `braveCostAs.unlessHostText` (ไกอาโนะโฮโกะ: braveFieldCost รับการ์ดผู้ร่วมร่าง) · `oppUltimatesTargetable.selfOnly/steps/if/anyTurn` (ดอร์ซาริส) · CountPer `opponentHand` · เบิร์ส afterOpponentHandIncreased มี handIncrease (pendingBursts.count) ·
SD27: 手元に置く = วางแสดงนอกมือ · ยังไม่มีการ์ด**สปิริต**เผ่าดาราจักร (เทสต์ยืมสปิริตอื่นมาติดเผ่า) · เอริดานัส = ability `exhaustFullReduction` + action summon `exhaustForReduction` (`fullReductionExhaustSources` · ปุ่มใน PlayDialog) ·
ไบเออร์ = `oppUltimatesTargetable` (execStep เติม 'ultimate' ใน filter ของ step ใน KAGE_STEPS เมื่อต้นเหตุเป็นสปิริตที่ตรงตัวกรองในเทิร์นเรา) · โซดิแอคซอร์ด `braveCondition.orUltimateMinCost` · เงื่อนไขอัญเชิญ "สปิริต/อัลติเมทสี…" · อัลติเมท โซดิแอค "เปิดไม่เกิน 12" = chooseOne จำนวน → revealSummon ·
SD26: 剣刃 = ดาบกระบี่ · リューマン = ริวแมน · เบรฟ "ร่วมร่างกับอัลติเมท" = `braveCondition.ultimateOnly` (ตัวแปลง + braveFits) · "[ร่วมร่าง] เมื่ออัลติเมทนี้โจมตีขณะร่วมร่าง: เมื่อ U Trigger ฮิต" = trigger `allyUTriggerHit` granted + subject self + selfAttacking (queueTriggers ส่ง `uTriggerCardId` ให้เงื่อนไข uTriggerCard) ·
`effectDestroyStay.allies` / `.if` (ดินแดนศักดิ์สิทธิ์ฯ: "สามารถ" = ถาม chooseOne แบบ replaceDestroy.ask) · turnTrigger `allyBravedWonBattle` (ซันเบรกเกอร์: ใน resolveBattle) ·
SD25: ซาจิตโต้-อพอลโลดราก้อน (ชื่อจากเจ้าของโปรเจกต์) Lv4 = chooseBlockers direct + `lifeOnBattlerGone.ifUTriggerHit` (`battle.uTriggerHit` ตั้งใน step uTrigger) · เบลซซิ่ง-ดราก้อน ไม่ใช่เผ่ามังกรดวงดาว (ไม่ฟื้นสภาพตอนตัวเองโจมตี) ·
SD24: ability `reductionAlsoColors` (โนวา: สัญลักษณ์ลดคอสต์ของการ์ดนี้ถือว่าเป็นหลายสี · payableCostInner ช่องละหลายสี) · Spirit Soul ∞ = `summonSymbol.filter.color` ทีละสี ·
`bravesCostZero` (แอนติโกนอส: ใน fieldCost · `opponentTotalBp` รับ `filter.ignoreBraveCost`) · `lifePerAttackCapAll` (การ์กันด์: ใน perAttackLifeCapped) · lifeShieldThisTurn `refreshedOnly` ·
step `opponentDeckDiscardOne` (ปโตเลไมออส) / `discardOpponentBurst.ifMagic` · "ได้รับ Assault ในเทิร์นนี้" = step `markChosenAlly` + SubjectFilter `marked` (อเล็กซานโดรา: Assault ถามจากเน็กซัสตอนอัลติเมทนั้นโจมตี) ·
SD23: 妖精 = "ภูต" ในชื่อการ์ด · 光芒 = Brilliance (เจ้าของโปรเจกต์กำหนด) · trigger `battleResolve` (ตอนตัดสินผล ทุกการต่อสู้ subject = การ์ดของคู่แข่งที่ต่อสู้อยู่) / `oppBattlerBpZero` / `allyReturnedByOpponent` (SubjectFilter `sourceTypes` = ประเภทการ์ดต้นเหตุ: ไอลีนนับเฉพาะสปิริต/เมจิค เจ้าของโปรเจกต์กำหนด) · debuff `zeroFirstThen` (`state.bpZeroCards`) · step `reverseAllStates` · lifeShieldThisTurn `costs` · returnFromTrash `all` · negateChosenThisTurn `opponentOnly` / `lock` · handCostDelta `selfInBattle` ·
SD22: step `discardAllHand` (นีโอ แฮนด์รีเวิร์ส) · U Trigger อัลติเมทเขียว = `opponentExhaustsOwn` 2 ตัว (greenExhaustTrigger) · มุเก็นดราก้อน = colorAlso แยกตาม Lv · ไทรแองเกิลเบิร์ส 「召喚する」 = อัญเชิญไม่จ่ายคอสต์ ·
SD20: ムゲンドラ สีขาว = "มุเก็นดรา (ขาว)" คนละใบกับมุเก็นดราสีแดงของ SD19 (นับลิมิตแยกกัน เจ้าของโปรเจกต์กำหนด) · โลการ์ด Lv2 = ability `ultEffectLifeCap` (loseLife `bySource`: ไลฟ์ลดจากเอฟเฟกต์ของอัลติเมทคู่แข่ง รวมไม่เกิน 1 ต่อเทิร์น ไม่นับการโจมตี) · 武装 = อาวุธ · 甲竜 = มังกรติดเกราะ ·
SD19 (2013): 新生 = ร่างคืนจุติ · 竜人 = มนุษย์มังกร · 真・覚醒 = True-Evolution (activated attackFlash + step `allyCoreToSelf`) · เบลซซิ่งเบิร์ส = step `lifePerAttackCapThisTurn` · trigger `oppSpiritDestroyed` subject `byBattle` · SubjectFilter `firstAttackOfTurn`

覚醒 = Evolution · 激突 = Rage · 重装甲 = Heavy Shield · 呪滅撃 = Destructive Curse · 新生 (BS24) = ร่างคืนจุติ (BS33/34 ใช้ "รุ่นใหม่" ตามเดิม) ·
滅龍 = มังกรล้างสังหาร · 武装 = อาวุธ · 動器 = จักรกลมีชีวิต · 空魚 = ปลาบิน · 怪虫 = ปรสิต · 無魔 = ผีอมตะ · 冥主 = เจ้านรก · 遊精 = หมู่ภมร ·
翼竜 = มังกรบิน · 戦竜 = มังกรศึก (คนละเผ่ากับ มังกรยุทธ์ ของยุคเซ็นโงคุ BS31–34) · 「バトルした時」 = "เมื่อ…โจมตี/ป้องกัน" (ไม่ใช้ "เมื่อ…ต่อสู้" เจ้าของโปรเจกต์กำหนด) · 星竜 = มังกรดวงดาว (เดิม มังกรดารา) · 護将 = ผู้พิทักษ์ · 神星 = เทพดวงดาว · 戦騎 = นักรบ · 調査員 = นักวิจัย · 戦獣 = สมิงสงคราม · 闘神 = วิญญาณนักรบ · 天霊 = **วิญญาณเทพ** · 楽族 = **คนธรรพ์** (เจ้าของโปรเจกต์กำหนด: ตรงกับการ์ดไทยทางการ เซ็นโงคุฮิเมะ = คนธรรพ์, มุชาเอล/ชาร์ล = วิญญาณเทพ) · 皇獣 = เจ้าสมิง · 古竜 = มังกรโบราณ · 地竜 = มังกรดิน · 歌鳥 = วิหคสังคีต · 漂精 = **แปรรูป** (เจ้าของโปรเจกต์แก้ 2026-12-07 · เดิม ภูตพเนจร) · ペンタン = เพนตัน · ฟงนีน่า · โอเซโร เผ่า เจ้านรก/เงามาร

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS24 = BS29 แดง)

- 覚醒 = Evolution (ability evolution เดิม) · 大抜刀 = **Giant Draw Blade** (เจ้าของโปรเจกต์กำหนด · บังคับร่วมร่างกับการ์ดนี้: step `braveFromHandOnto.ontoSelf` ×2) · 連鎖 = Rush (เงื่อนไข `rush.color` รับ `'ultimate'` แล้ว)
- ตัวกรอง `braveColors` (ร่วมร่างกับเบรฟสีใดสีหนึ่ง) · `braveIgnoreCondition.brave` (เฉพาะเบรฟที่ตรงตัวกรอง · ไม่สนเงื่อนไข = ไม่สนว่าต้องเป็นอัลติเมทด้วย) · `extraSymbol.perBraves` (`countBraves`: เบรฟของเราบนสนาม รวมที่ร่วมร่าง)
- step `skipUTriggerThisBattle` (`battle.uTriggerSkip`) + เงื่อนไข `uTriggerPending` (`battle.uTriggerFired` จดใน step uTrigger) · `battleLifeShield.opponent` (แบร์ดอีเกิล: จั่วแทนการลดไลฟ์) · `trashCoresToSelf.per` (คูณ max)
- `oppUltimatesTargetable.sourceUltimates` / `.uTriggerOnly` (ริวแมน ลุคซ์: ผลฮิตของ U Trigger ของอัลติเมทร่วมร่าง "โอเวอร์เลย์"/"ริวแมน" เล็งอัลติเมทได้ = ทุก step ใน KAGE_STEPS ของเอฟเฟกต์ที่เปิด U Trigger แล้ว)
- มาร์สบริงเกอร์ = ability `uTriggerHitReplace` (granted · `hitReplaced` ใน step uTrigger ทั้งเดี่ยว/Double: ผลฮิตกลายเป็นตัวเลือก) → step `turnEndExtraAttack` (`state.turnEndExtra`) · finishTurn: ฟื้นสภาพอัลติเมท 3 ตัว + ถามทำแอทแท็คสเต็ปเพิ่ม (`extraAttackPending` → enterAttackStep → จบแล้วเอนด์สเต็ปตามปกติ · resume `turnEndExtra`)
- ตีความไว้: โมโนนิคัส "ได้รับ True-Rage" = trigger allyAttack ของโมโนนิคัส (mustBlock subject) · ดาร์ก-ไทรันโนซอรัส: สปิริต [มังกรดิน] โจมตี = ถามใช้ U Trigger (เทียบคอสต์ / BP ของอัลติเมทนี้)
- ขาว: ability `symbolLifeShield` (ซิลลิมาไนต์: ไลฟ์ไม่ลดจากการโจมตี/เอฟเฟกต์ของสปิริตคู่แข่งที่มีเจ็ม N เม็ดพอดี · `symbolLifeShieldSource` ใน lifeShielded + loseLife) · `reductionOnlyColors` (เด็คเมาน์เทน: ใน payableCostInner เมนสเต็ป) ·
  `lifeDamageCap.if` / `.attacker` · `blockTriggersOnAttack.filter` · `replaceDestroy.granted` / `.destroyer` / `.oncePerTurn` (เรกูลัส: findReplacement ดูเบรฟของการ์ดที่ถูกทำลาย + ผู้ทำลาย = bySource) ·
  step `braveOntoSelfFromField` (ซิกูร์ด: เบรฟยืนเดี่ยว = คอร์ไปรีเสิร์ฟ) / `battleDestroyOnLifeHit` (ไดเมนชันชิลด์: `battle.destroyOnLifeHit` ตรวจหลัง loseLife ใน resolveBattle · เบิร์สหลังไลฟ์ลด = ทำลาย `battle.lifeHitBy` ทันที) · `uTrigger.per` = ทำซ้ำ (กริฟฟอน: เจ็มม่วง)
  · ตีความไว้: ซีฮอร์ส แทงเกอร์ Spirit Soul ม่วง/ขาว = เจ็มขาวที่ถือว่าเป็นม่วงด้วย · เรกูลัส "สามารถ" = ถาม แต่ใช้สิทธิ์เทิร์นละครั้งไปตั้งแต่ตอนถาม
- ม่วง: trigger `oppRefreshed` (ใน refreshByEffect) / `oppUnderPlaced` (ใน poisonOne) · step `attackerCoresDownToOne` (คอร์ลอสต์ Trigger Counter) / `ownLifeToTrashAny` (เบรฟพิออซ: chooseOne จำนวน → loseLife selfOnly ไปแทรช + then ×N) / `battleLossRevenge` (อัลฟาร์ด: `battle.lossRevenge` ใน resolveBattle) ·
  `destroyOpponentBrave.hostFilter` · `coresOffEveryOpponent.filter` · `removeOpponentCores.distinct` (ตัวละ 1 เม็ด) · `replaceDestroy.discardCount` · `opponentDiscards.per` · เงื่อนไข `braveOnUltimate`
  · ฟลิก นับนักวิจัยที่ถูกทำลายด้วย (เจ้าของโปรเจกต์กำหนด: CountPer `withSubject`) · oppDepleted จาก depleteByOpponent ส่ง `subjectByEffect` (สูญสลายโดยเอฟเฟกต์ของเรา ≠ สูญสลายเอง) · เบรฟพิออซ [ร่วมร่าง] ถูกทำลาย/สูญสลาย = ต้นเหตุเป็นเอฟเฟกต์ของเราเท่านั้น
  · ตีความไว้: เบรฟพิออซ นำคอร์ไลฟ์ไปแทรช = ไลฟ์ลด (เบิร์สหลังเสียไลฟ์ของเราเปิดได้ · ไลฟ์ 0 = แพ้)
- คำ: 翼竜 = มังกรบิน · 地竜 = มังกรดิน · 甲竜 = มังกรติดเกราะ · 妖蛇 = ภูตอสรพิษ · 魔影 = เงามาร · 冥主 = เจ้านรก · 呪鬼 = มารต้องสาป · 無魔 = ผีอมตะ · 調査員 = นักวิจัย · 氷姫 = เจ้าหญิงหิมะ · 巨獣 = สัตว์ยักษ์ · 武装 = อาวุธ · 古竜 = มังกรโบราณ · 皇獣 = เจ้าสมิง · 星竜 = มังกรดวงดาว · 剣使 = จอมดาบ · 竜人 = มนุษย์มังกร · 次代 = รุ่นใหม่ · 新生 = ร่างคืนจุติ · 星将 = ขุนพลดวงดาว (ตามที่ตกลงไว้)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS16 แดง)

- Critical Hit = เงื่อนไข `uTriggerCard` (การ์ดที่ U Trigger ของเอฟเฟกต์นี้วาง: `item.uTriggerCardId`) ใช้ใน when ต่อจาก then ของ uTrigger · `coreFloor.anyPlayer` (ไม่เป็น 0 แม้เอฟเฟกต์ของเรา: `coreFloorOf(..., ownEffect)`) · `destroyImmune.scope.self` (เซอร์ไวเวอร์)
- trigger `destroyedBySpiritEffect` (ถูกทำลาย/สูญสลายโดยเอฟเฟกต์ของสปิริต/อัลติเมทของใครก็ได้) · step `activateHandBurst` (เบิร์สในมือ ไม่สนเงื่อนไข) · `noOpponentDestroyTriggers` (`battle.noDestroyTriggers` / `.thisTurn`) · `rageChosenThisTurn` (`state.turnRage`) · `allCoresToSelf` · `battleDestroyedCoresToVoid` (destroy ใน ctx.ts)
- ability `allyCostSet` (ใน fieldCost) · `reductionAlso` (payableCostInner ลองทั้งสองแบบ) · `battleLifeIfBlocked.blocker` / `.soulAttacker` (เดิมบังคับโซลคอร์ทุกใบ) · `buffSubject.untilBattleEnd`

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS16 ขาว)

- `uTriggerCostBoost` (การ์ดของเราที่ U Trigger คู่แข่งเปิด ถือว่าคอสต์ +N · ใช้ต่อกับราเควล/ออร์แกนปีกทองคำของ BS17) · `refreshWithOpponent` (refreshStep ใน game.ts) · `blockTriggersOnAttack` · `opponentNoSummonTriggers` · `handReductionBonus`
- step `exhaustSelf` (จด exhaustedBp) · `onBattleWin` (`battle.winSteps`) · `keepBounceRest` (ฟิลด์ `keep`: ห้ามตั้งชื่อ `per` เพราะ engine ใช้ `per` เป็นตัวคูณของทุก step) · `forceAttackChosen.noHolder` · SubjectFilter `byBattle`
- ตัวกันวนซ้ำ `checkingMaxLevelIf` (maxLevelIf ที่เงื่อนไขนับเจ็ม เช่น Rush) อยู่ในเงื่อนไขของ memo

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS16 ม่วง)

- step `costBoostThisTurn` (`state.turnCostBoosts` ใน fieldCost) · `fireAllyDestroyedTriggers` (ไอนี่) · `drawIfBravesStay` → step ภายใน `drawIfAnyOnField` ท้ายคิว (หลัง braveFate · `item.destroyedBraves` จด ใน destroyChosenOpponent) · `destroyAllOpponentBraves.bothSides` · `uTrigger.fromTrash` (เบลิท: เทียบคอสต์บนการ์ด)
- ability `noBraving` (ใน braveRoom) · `handDrawBoost` (การ์ดในมือ: ตอนเริ่มดรอว์สเต็ปเข้าคิวถาม → discard + addDrawStepDraw) · `textOnly` (บรรทัดที่ผลอยู่ในการ์ดอื่น: โฟคาลอร์ → เบลเซบีท) · trigger `allyDeckMilled` (ตัวกรอง `milled`)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS17 เขียว)

- ability `uTriggerGuard` (เซเบอร์เซเซริ: การ์ดที่ U Trigger ของอัลติเมทคอสต์ไม่เกิน N วางที่แทรช = ไม่ฮิต · ตรวจใน step uTrigger) · trigger `allyUTriggerHit` (subject = อัลติเมทที่ U Trigger ฮิต)
- step `cloneStack` (ไนท์ไอบิส: ร่างแยกซ้อน = เสื่อมสภาพตัวที่ซ้อน + `card.battleStack` คอสต์/BP ใน fieldCost / currentBpRaw ล้างใน endBattle/leaveField) · `activateBunshinAll` · step `atBattleResolve` ("เมื่อตัดสินผลการต่อสู้" バトル解決時 ≠ "เมื่อจบการต่อสู้" バトル終了時: `battle.resolveEffects` ทำตอนเริ่ม resolveBattle ก่อนเทียบ BP · ผู้ป้องกันหายหมด = จบการต่อสู้ไม่ลดไลฟ์) · ตัวกรอง "มี Quick" = `textIncludes: ['Quick']`

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS17 เหลือง)

- การ์ดใต้เน็กซัส (ออร์แกนปีกทองคำ) = `card.under` (ไม่อยู่ในโซนใด · leaveField ส่งลงแทรช) · step `deckToUnder` · ability `uTriggerUnderBoost` (ใน step uTrigger: วางที่แทรชแล้วถามเจ้าของเด็คก่อนตัดสินฮิต = `uTrigger.milledId` + step ภายใน `underBoost` → `s.uTriggerExtraCost`)
- trigger `uTriggeredByOpponent` (การ์ดที่ U Trigger ของคู่แข่งวางที่แทรช · ใช้คู่กับ `milledByOpponent` zone trash) · step `noMillThisTurn` (`state.noMillTurns` ใน millBlockSources) · `noMill.ownOnly`
- ability `lowBpLifeShield` (อาซาเอล: ใน lifeShielded) · `destroyImmune.fromTypes` (destroyImmuneSource รับประเภทการ์ดต้นเหตุ) · `coreStepBonus.noStack`
- step `onBattleHitLife` (`battle.hitLifeSteps`) · `battleUnblockableLowerLevel` (`battle.unblockLowerLevel` ใน blockersFor) · `symbolsZeroChosen.chosen` (debuffChosenOpponent ตั้ง chosenId · "BP0 ครั้งแรกในเทิร์นนี้" = `zeroThen`)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS17 ฟ้า)

- Summon Bolt = ตัวช่วย `summonBolt()` ใน bs17-scripts (atBattleEnd → chooseOne: ทำลายตัวเอง + `summonFromHandFree.summonBolt`) · "ถูกอัญเชิญโดย Summon Bolt" = `item.summonBolt` → queueSummonTriggers `bySummonBolt` → เงื่อนไข `summonedBySummonBolt` / SubjectFilter `bySummonBolt`
- ธงโจรสลัด: `battle.bpDestroyed` (จดใน resolveBattle) + ability `summonBoltOnBattleLoss` + เงื่อนไข `summonBoltAfterBattleLoss` (เงื่อนไขที่ดูจากเอฟเฟกต์ในคิวซ้อนใน `all` ได้เฉพาะที่ระบุใน holds)
- `replaceDestroy.destroySource` / `.ownToo` (อาร์ชิบอลด์: แทนการถูกทำลายที่เราทำเอง · ถูกทำลายแต่อยู่ต่อ = trigger ถูกทำลายยังทำงาน) · ability `grantText` (คีย์เวิร์ดที่ได้รับ: ตัวกรอง textIncludes เห็นด้วย) · mill `count: subjectLevel`
- step `bigMillLifeThisTurn` (`state.bigMillLife` ตรวจใน step mill) · `peekOneHandDestroy` (เลือกการ์ดในมือคู่แข่งแบบคว่ำ → destroyChosenOpponent maxCost) · trigger `oppLifeLost` (ใน queueLifeLostTriggers)
- **ระวัง: `staticSources` ไม่ตรวจ `if` ของ ability** ความสามารถถาวรใหม่ที่มี `if` ต้องเรียก `conditionHolds` เอง

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BSC03)

- Double U Trigger = `uTrigger.double` (2 ใบ แต่ละใบฮิตได้: `item.uTriggerHits`) · "ต่อ U Trigger ที่ฮิต 1 ครั้ง" = CountPer `uTriggerHits` · Double Hit = เงื่อนไข `uTriggerHitsAtLeast` (ออร์แกนปีกทองคำไม่ถามกับ Double)
- `ultimateSymbolsAlso` (เจ็มอัลติเมทถือเป็นสีอื่น: `ultimateAlsoColors` ใน cardGems / fieldSymbolsRaw / payableCost / ownGemColors / gemColorCount · ตัวกันวนซ้ำ `checkingUltAlso`) · `lv1CostZero` (`lv1CostZeroSource` ใน cardLevelRaw / summonMinCores / checkDepletion · `checkingLv1Zero`)
- `noVoidGainBySpirits` (takeVoid: ต้นเหตุเป็นสปิริต/เบรฟ) · step `unblockableByUltimatesThisTurn` (`state.ultUnblockTurns` ใน blockersFor) · `catalyze.anyBurst` (เบิร์สที่ไม่ใช่โซลเบิร์ส) · `battleLifeIfBlocked.per` · `symbolThisTurn.color: ultimate`
- ตัวแปลง: เงื่อนไขอัญเชิญ "สปิริตสีA/Bของเรา…" (สีใดสีหนึ่ง = anyOf) / "อัลติเมทของเรา…" / "สปิริตเผ่า [X] ของเรา…"

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BSC04)

- My Unit: trigger `unitFormed` (สปิริตที่ใช้ My Unit · subject = ตัวที่นำมาวางชิด · ตัวช่วย `unitWith()` ใช้ `oncePerBatch`) / `placedInUnit` (ตัวที่ถูกนำไปวางชิด · subject = ตัวที่ใช้ My Unit) / `allyUnitFormed` (การ์ดของเราทุกใบ) ทำงานต่อจากเอฟเฟกต์ My Unit · step `myUnit` ใช้ตอนป้องกันได้ (`myUnit(..., { on: 'block' })`)
- `opponentTotalBp.action: 'noBlock'` (`battle.noBlockIds` ใน blockersFor) · `summonFromTrashFree.belowSubjectCost` / `.max` · `summonFreeHandOrTrash.zones: 'shown'` · `symbolThisTurn.target: 'subject'` · `blockExhaustedThisTurn.all` · ตัวกรอง `battlingTypes` / `maxBpSelf` (แปลงเป็น maxBp ตอนเริ่ม step) · CountPer `ownSymbols` · `revealPickRestTrash.per`
- ability `summonExhausted` (เซฟี่-แอริส: `summonExhaustedSource` ใน summon / placeCores / multiSummon) · `coreLock` (กาแล็กซี่เอ็กซ์โป: deployNexus + moveCores) · `oppNoBraveSpirit` ("ให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้": action summon / placeCores → braveOrSpirit.noSpirit ร่วมร่างอย่างเดียว / multiSummon / แยกร่างใน action brave / braveFate = ลงแทรช · เบรฟที่ยืนเดี่ยวอยู่ก่อนลงแทรช `trashBannedBraves` ใน checkDepletion + ท้าย applyAction, event depleted.braveBan) · `onStageReplace.exhaustSelf` (แบ็คสเตจ) · `lifeDamageCap.minSymbols` · `maxLevelAllies.if` (นับการ์ดต้นเหตุเองด้วยถ้าตรงตัวกรอง: โอโอจิโระไทเกอร์ / เวนดี้-เคท) · `familyAlso.granted` + เงื่อนไข `selfFamily` (ชุดซานต้า)
- step `separateOwnBrave` / `separateOpponentBraves` (`separateBrave` → braveFate ของเจ้าของเบรฟ: อยู่ต่อด้วยคอร์จากรีเสิร์ฟ หรือลงแทรช) · `braveFromHandOnto` · `trashCoresSpread` · `selfToDeckBottom` · เบิร์ส afterAllyDestroyedByOpponent มี subject = สปิริตที่ถูกทำลาย (subjectToHand ของวินด์เซอร์เคิล / คอสตูมเชนจ์)
- ชื่อ/คำที่ใช้: ทีม ไชนี่ฮาร์ท / แอปโซลูท / พริตตี้เอนิมอลส์ / ทไวไลท์โกธิค / ลีเจนด์ดอล (ตามของเดิม) · 歌姫X = "นักร้อง X" · ชื่อใหม่: โลล่า-เบียคุรัน, โปรอน-ซาจิต้า, การ์เน็ต-รูตี้, เลโอน่า-ไลค์บูม, เวนดี้-เคท, ชูว, แคธี่-เรม, ไม-อาสึกะ, นักร้อง โรเมด้า, นักร้อง คาน่อน

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS23)

- **การ์ดชื่อเดียวคนละสี** (CP14-X01 / X02 / X14 อย่างละ 6 สี A/D/E/R/S/T): รหัสมีตัวอักษรท้ายเลข (`PRINTED_CODE`) · build-cards ยอมชื่อซ้ำเมื่อต่างกันแค่ สี/ลดคอสต์/เจ็ม/เงื่อนไขอัญเชิญ/คำในเอฟเฟกต์ (`colorVariant`) · สคริปต์ใช้ร่วมกัน: สีของใบนั้น = `symbolThisTurn.color: 'own'` · ลิมิตในเด็คนับรวมทุกสี
- **ระดับ P** (โปรโมที่ไม่มีระดับพิมพ์บนการ์ด): CP14-01 → `CP14-P01`, P 066 → `P-P066` (โฟลเดอร์ cards/P/) · ตัวกรองหน้าจัดเด็คมี P
- เบรฟ [ดาบกระบี่]: `ultimateSymbolsAlso.granted` · เจมิไนซ์: SubjectFilter `paid` (allyMagicUsed จ่ายคอสต์ใช้) + step `revealTopSummonOrHand` (= revealSummon `rest: 'hand'`) ·
  ไชนิ่ง-ริวแมน: `summonFromHandFree.maxTotalCost` (multiSummon ตรวจคอสต์รวม + `then` ครั้งเดียว) · เพอร์ซิอุส: `chooseOne.per` (ถามซ้ำ k ครั้ง) · CountPer `selfBraves`
- ในการต่อสู้: `noLifeDamageWhileRefreshed` (ลิบรา: `battle.noLifeIfRefreshed`) · `symbolCompareLife` (ทอรัส: เทียบเจ็มกับผู้ป้องกัน, `bonus`/`bonusLevels`) · `battleOpponentCoresToVoid` · `buffSelfByChosenBp` · `ultBlockedLifeThisTurn` (ยามาโตะ: `state.ultBlockedLife` ใน lifeOnBlocked) · `buffChosen.symbol` · `bounceOpponent.bpFrom: 'self'`
- ถาวร: `braveSpiritStats` (สกอร์-สเปียร์: `braveSpiritStatsOf` ใน fieldCost / cardFamiliesRaw / currentBpRaw) · `refreshStepLimit` (อควา: รีเฟรชสเต็ปสปิริตไม่ร่วมร่างฟื้นได้ 1 ตัว **เจ้าของเทิร์นเลือกเอง** = step ภายใน `refreshStepPick` เข้าคิวก่อนเมนสเต็ป · เน็กซัสฟื้นไม่ได้) ·
  `oppReserveToTrash` (ชไตน์-บอร์ก: coresOff byOpponent → แทรช + opponentLifeToReserve) · `noEffectTextAllies` (เลเวียดัน: ใน filter noEffectText) · ตัวกรอง `costMatchesAlly` ·
  `familiesFromAllies` (รีน) · `countsAsTwo` (ไลรา: ใน countWeight) · `effectImmune.ownColors` (Heavy Shield : เปลี่ยนแปลง) · `coreFloor.bothSides` / `.attackStepOnly` · `coreRemovalImmune.bothSides` · `replaceDestroy.battleOnly`
- ใช้ของเดิม: เซฟิโร-แอรีส = `summonExhausted` (anyOf) · ลิบรา Crush ฟื้นสภาพ = trigger `oppDeckMilled` subject self · สกายร็อด "ไม่ถูกป้องกันโดย Lv3/Lv5" = `restrictBlockers` + anyOf ช่วงเลเวล
- เซฟิโร-แอรีส Lv3 (เจ้าของโปรเจกต์กำหนด): คอร์บนสปิริตของผู้เล่นทุกคนนำออกไม่ได้**ทุกกรณี** ยกเว้น **Tribute** (ยังไม่มีการ์ด) = `coreTakeLock` ใน rules.ts ตรวจที่ coresOff + `assertUsableCore` (จ่ายคอสต์ / ย้ายคอร์) · 転召 = **Tribute**
- เผ่าที่เจ้าของโปรเจกต์แก้: 遊精 (เซฟิโร-แอรีส) = **หมู่ภมร** · เผ่าของรีน = **นักล่า** (ไม่ใช่นักล่าสนุก)
- ตีความไว้ (ยังไม่ได้ยืนยันกับเจ้าของโปรเจกต์): แอสเคลปิโอซ "นำกลับมาที่ฟิลด์ในรูปแบบฟื้นสภาพ" = ไม่ถูกทำลาย อยู่ต่อแบบฟื้นสภาพ (replaceDestroy battleOnly) · รีน "เผ่าเดียวกันกับสปิริตนี้" = 3 เผ่าที่พิมพ์บนการ์ด

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS24 = BS29 เขียว)

- step `braveFieldOntoUltimate` (เทนากะโคกาเนะ: เลือกเบรฟของเราบนฟิลด์ (อยู่เดี่ยว/ร่วมร่างอยู่) → อัลติเมทของเราที่ไม่ได้ร่วมร่าง · เงื่อนไขร่วมร่างตามปกติ · ไม่ใช่การอัญเชิญ: อยู่เดี่ยว = คอร์บนเบรฟกลับรีเสิร์ฟ)
- step `opponentMagicGemColorThisTurn` (เอเตะ Rush ฟ้า: `state.magicGemColorBans` ตรวจใน `magicBanned` · เฉพาะการ์ดเมจิค)
- ability `opponentDrawCap` (ต้นไม้เฒ่าสีหยก: คู่แข่งจั่วด้วยเอฟเฟกต์ได้ไม่เกิน cap ใบต่อ 1 เอฟเฟกต์ · ตรวจใน `drawCard(…, byEffect)` ของ ctx.ts = ทุกทางที่เอฟเฟกต์จั่ว · นับรวมทั้งเอฟเฟกต์ด้วย `item.capDraws` (เบิร์ส + เอฟเฟกต์ที่จ่ายต่อ) · ดรอว์สเต็ปไม่จำกัด · Q&A ทางการ Q22646 / Q22647 / Q22648 / Q22650)
- ability `nameAliasAllies` (ต้นไม้เฒ่าสีหยก Lv2: สปิริต/การ์ดสปิริตของเราที่ตรงตัวกรอง (ฟิลด์/มือ) ถือว่ามีคำในชื่อ · ตรวจในตัวกรอง `nameIncludes` ของ `matchesFilter` · กันวนซ้ำ `checkingNameAliasAllies`)
- turnTrigger `allyAttackHitLife` + `filter` (แมนทิส: ในเทิร์นนี้ การโจมตีของสปิริต/อัลติเมทของเราที่ตรงตัวกรองทำให้ไลฟ์คู่แข่งลดลง · ปลุกใน game.ts ตรงเดียวกับ trigger `attackHitLife`)
- ตีความไว้: โฮโซอากะคุวากา Guard U Trigger ของคู่แข่งทุกคอสต์ (`uTriggerGuard.maxCost: 99`) · ราเท็น "ระหว่างที่ [นักวิจัย] โจมตีอยู่" = trigger allyAttack → `battleNoBurst` (ทั้งการต่อสู้นั้น) · บลูไมสเตอร์ ผลฮิต "คู่แข่งสั่งใช้เบิร์สไม่ได้" ไม่บอกระยะเวลา = ในการต่อสู้นั้น (`battleNoBurst`) · เนโกะจาลัน Lv1 = ฟ้าด้วย / Lv2 = แดงด้วย (คนละเลเวล ไม่สะสม) · ชื่อใหม่ (โฮโซอากะคุวากา, เนโกะจาลัน, ทาเทกามิ วูล์ฟ, ราเท็น, เทนากะโคกาเนะ, เอเตะ, กิกัส-แอนต์แมน, บลูไมสเตอร์, ฮาชิบิโร, อะดาร่า, ซิเรียส, ต้นไม้เฒ่าสีหยก, ไบน์ดิ้งทรี, อัลติเมททอร์นาโด, แมนทิส) ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS24 = BS29 เหลือง)

- `destroyRefreshedByEffect` `colors` ไม่บังคับ + `types` / `attackStepOnly` / `anySource` (เคปเพนตัน: แอทแท็คสเต็ปของคู่แข่ง อัลติเมทของคู่แข่งที่ฟื้นสภาพ (ด้วยเอฟเฟกต์ใดก็ได้ รวมเน็กซัส) = ทำลาย)
- ability `alsoSpiritInHand` (บีฮีมอธ: ในมือถือว่าเป็นการ์ดสปิริตด้วย · ตรวจใน `matchesFilter` ตัวกรอง types) · `spiritSoulNull` (หอดนตรีริธมิค: Spirit Soul (summonSymbol ที่ filter อัลติเมท) ของสปิริตคอสต์ ≤ N ทุกฝ่ายไม่มีผล · `spiritSoulNullSource` ใน rules.ts · ตัวกรอง textIncludes "Spirit Soul" ก็ไม่นับ = ไม่มี Spirit Soul เลย)
- ability `uTriggerCritical` (วีนัสเซเบอร์ granted: เงื่อนไข `uTriggerCard` ของเอฟเฟกต์ที่ผู้ร่วมร่างเป็นเจ้าของ = จริงเสมอเมื่อฮิต) · `lifeImmuneLowCost.filter` + `maxCost` ไม่บังคับ (โมโมเอล: สปิริตที่มี Rush ไลฟ์ไม่ลด)
- step `braveSummonEffect` (โอลิเวียล: เลือกเบรฟของเราบนฟิลด์ อยู่เดี่ยว/ร่วมร่าง → `queueTriggers(..., 'summon')` เลเวลร่วมร่าง = Lv ต่ำสุด · เบิร์ส "หลังจาก [เมื่อเบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน" เปิดได้ด้วย) · `showFromHand.fromTrash` (สปิก้า: จากแทรช = เข้ามือแล้ววางแสดงนอกมือ) · `shownMagicEffect` (สปิก้า: เอฟเฟกต์ [Flash] ของเมจิคนอกมือทำงานเป็นเอฟเฟกต์ของเบรฟ ไม่ใช่การใช้งานเมจิค การ์ดอยู่นอกมือต่อ ไม่จ่ายคอสต์ · Dispersion/ทริกเกอร์ใช้เมจิคไม่ทำงาน) · `revealCompareCost` (เฮฟเวนส์พันนิช: เปิดไม่ได้ฝ่ายใดฝ่ายหนึ่ง = ไม่เกิดผล) · `opponentLevelOneThisTurn.ultimates` (บีฮีมอธ: อัลติเมทถือว่าอยู่ที่ Lv ต่ำสุด) · `subjectToHand.batch` + `QueuedEffect.batchSubjects` (oncePerBatch จดต้นเหตุอื่นในครั้งเดียวกัน)
- ตีความไว้: เคปเพนตัน "ทิ้งการ์ดสีเหลือง…เพื่อคงอยู่" = ถาม (replaceDestroy ทั้งต่อสู้และเอฟเฟกต์) · มิสเอล "เทิร์นละ 1 ครั้ง" นับต่อใบ · โอลิเวียลใช้กับเบรฟ [ดาบกระบี่] ทุกใบบนฟิลด์ (รวมที่ร่วมร่างกับตัวอื่น) · โมโมเอล Critical Hit "ทำลายสปิริตที่กลายเป็น BP0 จากผลฮิตนี้" = ตัวที่ถูก BP-10000 นั้นเอง (destroyAtZero) · บีฮีมอธ Critical = ในเทิร์นนี้ ไม่ถูกป้องกันโดยสปิริตและอัลติเมท (รวมตัวที่ลงทีหลัง) · แอบโซลูทซีโร่ "อัลติเมทที่ทำให้ U Trigger ฮิต" = อัลติเมทของคู่แข่งที่อยู่ในการต่อสู้ · เฮฟเวนส์พันนิช คอสต์ของการ์ดที่เปิด = คอสต์ที่พิมพ์บนการ์ด · หอดนตรีริธมิค Lv2 ทำลายพร้อมกันหลายตัว = จั่ว 1 ครั้ง แล้วเลือกนำทั้งหมดขึ้นมือ · ซัน-ดาร์ก ผลที่มอบให้ = trigger ของซัน-ดาร์ก (allyAttack/allyBlock ของสปิริตที่มี Dispersion รวมตัวเอง · นับเทิร์นละ 1 ครั้งต่อตัว) · ชื่อใหม่ (บูแบล็ค, เคปเพนตันฝึกหัดเวทมนตร์, นางฟ้ามิสเอล, ปรมาจารย์ดาบนักดนตรี โอลิเวียล, นางฟ้ามาร์เชล, หกจักรพรรดิยักษ์ ซีซ, ปรมาจารย์ดาบนางฟ้า โมโมเอล, อัลติเมท อีซึนะ, อัลติเมท บีฮีมอธ, คทาวิญญาณดารา สปิก้า, ดาบเทพดาวศุกร์ วีนัสเซเบอร์, หอดนตรีริธมิค, แอบโซลูทซีโร่, เฮฟเวนส์พันนิช, อัครเทวดา ซัน-ดาร์ก) ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS24 = BS29 ฟ้า)

- 創手 = ผู้ประดิษฐ์ (เจ้าของโปรเจกต์กำหนด) · 巨神 = ยักษ์เทพ · ตัวช่วย summonBolt / assault คัดลอกมาไว้ใน bs24-scripts (assault มี `granted` สำหรับเบรฟ)
- เงื่อนไข `braveOnHost` (ริเจลเอดจ์: อัญเชิญโดยร่วมร่างกับสปิริต/อัลติเมทโดยตรง) · trigger `refreshedByEffect` (การ์ดนี้ฟื้นสภาพด้วยเอฟเฟกต์: ปลุกใน `refreshByEffect`)
- `braveFieldOntoUltimate.ontoSelf` / `.then` / `.thenIf` (ซอร์ดไฮดรา: นำเบรฟบนฟิลด์มาร่วมร่างกับการ์ดนี้ "เพื่อ" ทำลาย · ไม่มีเป้าให้ทำลาย = ไม่ถาม)
- step `hammerImpact` (เปิดดูเบิร์สคู่แข่ง → destroyChosenOpponent สปิริต + เน็กซัส `notColors` · `QueuedEffect.destroyNoEffects` = trigger ถูกทำลายของการ์ดที่เอฟเฟกต์นี้ทำลายไม่ทำงาน · ไม่มีเบิร์ส = ไม่เกิดผล)
- ability `burstDrawBan` (สุสานฯ: ตรวจใน `drawCard` ของ ctx.ts เมื่อ item.isBurst · แฟลชที่จ่ายต่อจากเบิร์สไม่ใช่เอฟเฟกต์เบิร์ส (isBurst ถูกล้าง) = จั่วได้) · `alsoSpiritInHand.summonBoltOnly` (ไบรเวอร์: `boltAsSpirit` ใน effects.ts ตอน summonFromHandFree summonBolt + เงื่อนไข summonBoltCandidate · ยังต้องผ่านเงื่อนไขอัญเชิญของอัลติเมท)
- สุสานฯ Q&A ทางการ Q226522: เปิดเบิร์สของการ์ดที่ไม่ใช่สีฟ้า แล้วจ่ายคอสต์ใช้เอฟเฟกต์เมน = จั่วด้วยเอฟเฟกต์เมนได้ (เทสต์ใน bs24.test.ts)
- ตีความไว้: แฮมเมอร์อิมแพ็ค "เอฟเฟกต์ทั้งหมดไม่ทำงาน" = เอฟเฟกต์ "เมื่อถูกทำลาย" ของการ์ดนั้น · แฟลช BP+2000 เลือกสปิริต/อัลติเมทฝ่ายไหนก็ได้ · ซอร์ดไฮดรา Flash ใช้ได้ระหว่างการโจมตีของตัวเอง เทิร์นละ 1 ครั้ง · อิมพีเรียลไฮดรา "เบรฟถือว่ามีคอสต์ 0" = ตอนเลือกเป้าของเอฟเฟกต์นี้ (แบบฟริเกต โกเล็ม) · ริเจลเอดจ์ [ร่วมร่าง] = ระหว่างการโจมตีของอัลติเมทนี้ ฟื้นสภาพด้วยเอฟเฟกต์ → ทำลาย · ฮาร์วีย์ "แอทแท็คสเต็ปของคู่แข่ง" = เทิร์นคู่แข่ง · อีเกิลเลน Rush (เจ็มอัลติเมท 2 เม็ด) · ชื่อใหม่ (นักรบสมิง สกายลาร์ค, ช่างมนุษย์มังกร กากะ, นักวิจัย นอร์ด, พลปืนใหญ่โจรสลัด ฮาร์วีย์, ปรมาจารย์ดาบสัตว์ทะเล ซอร์ดไฮดรา, หกจักรพรรดิยักษ์ อัลเบียน, ปรมาจารย์ดาบสมิงวิหค เพเรกริน, อัลติเมท อิมพีเรียลไฮดรา, ยักษ์เทพรุ่นใหม่ ไบรเวอร์, ดาบคู่ ริเจลเอดจ์, ดาบเทพดาวพุธ เมอร์คิวรีเบลด, สุสานที่จักรพรรดิดาบหลับใหล, แฮมเมอร์อิมแพ็ค, อิมพีเรียลเบิร์ส, ปรมาจารย์ดาบใหญ่ อีเกิลเลน) ยังไม่ได้ให้เจ้าของโปรเจกต์ตรวจ

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS25 = BS30 แดง)

- `destroyChosenOpponent.bpFrom: 'subject'` (ฟัลชิออน: BP ไม่เกินอัลติเมทที่โจมตี) · `bounceImmuneAllies.granted` (อาร์คทูรัส: [ร่วมร่าง] ใน `bounceImmuneSource`)
- trigger `coreStep` (ทวีปพลิกผัน: คอร์สเต็ปของเรา หลังได้รับคอร์ · ใน afterStart ของ game.ts)
- `braveFromHandOnto.pay` / `.then` / ผู้ร่วมร่างอัลติเมท (host.types มี 'ultimate') · `payForSummon.braveOnto` (จ่ายคอสต์แล้วร่วมร่างโดยตรง: ตัวช่วย `braveOntoDirect` ใน effects.ts) = เบิร์นนิ่งซอร์ด
- **"เมื่อ U Trigger ถูก Guard" (`uTriggerGuarded`) ทำงานทุกครั้งที่ไม่ฮิต** (กติกา 05: คอสต์ไม่ต่ำกว่าอัลติเมท = Guard) เดิมทำงานเฉพาะการ์ดที่มี `uTriggerGuard`
- XU Trigger = แบบ SD28 ลาสต์เอ็มเพอเรอร์ (`when lifeAtMost 3` + uTrigger ซ้ำ) · ก็อดซอร์ด: ตีระบุ (`chooseBlockers.direct`) + trigger `blocked` เงื่อนไข `directAttack` + `battleBlockedBy` อัลติเมท
- ฟัลชิออน "ในมือ/เด็ค ถือว่ามีคอสต์ 4" = `handCostSet.deck` (การ์ดในเด็ค: `baseCost` zone deck + `matchesFilter` ใช้ baseCost) · 《เงื่อนไขอัญเชิญ : ไม่มี》 = `{ text }` เปล่า (summonConditionOk ผ่านเสมอ · ตัวกรองเด็ค "เงื่อนไขอัญเชิญ" ไม่นับ) · ตีความไว้: ซอร์ดวิง "เจ็มอัลติเมทของอัลติเมทสีแดง ถือว่าเป็นเจ็มสีแดง" = `ultimateSymbolsAlso` ตัวกรองอัลติเมทสีแดง (นับรวมทั้งผู้เล่นตอนไม่ระบุการ์ด)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS25 = BS30 ขาว)

- `ultimateBpSet` (ยอร์มุนกันด์: อัลติเมทของผู้เล่นทุกคน BP ของ Lv ใน `ultLevels` เป็น amount · ใน `currentBpRaw` ผ่าน `ultimateBpSetFor` · BP+ อื่นยังบวกเพิ่ม)
- step `handCostSetBattle` (เดลลิง: `battle.handCostSet` → `baseCostInner` ในมือ · หมดเมื่อจบการต่อสู้)
- ตัวแปลง: เงื่อนไขอัญเชิญ "สปิริตสีX คอสต์ตั้งแต่ N ขึ้นไปของเรา…" (สี + คอสต์)
- **เอฟเฟกต์ของเบรฟเอง vs [ร่วมร่าง]** (เจ้าของโปรเจกต์กำหนด): "เมื่อเบรฟนี้ถูกอัญเชิญ" ฯลฯ = เอฟเฟกต์ของเบรฟ (ประเภท/สีของเบรฟ) แม้ร่วมร่างอยู่ · ความสามารถ granted = ของผู้ร่วมร่าง · `effectBlocker(..., { asBrave })` + `ownBraveEffect` ใน effects.ts · ยอร์มุนกันด์ Lv3 กัน spirit/magic เท่านั้น
- อัลจีบา (เบรฟ 2 บรรทัด "สปิริตนี้"/"อัลติเมทนี้") = ความสามารถ granted + เงื่อนไข `selfIs` ตามประเภทผู้ร่วมร่าง
- ตีความไว้: ไวท์ฟ็อกซ์/ฟาฟเนอร์ "ทำ X เพื่อ Y" = ไม่มีคำว่า สามารถ → ทำ X ทันที ทำไม่ได้ = Y ไม่เกิด · เครื่องตรวจจับดาบกระบี่แห่งผลึก "เจ็มเป็นขาว 3" = summonSymbol ขาว +2 (เน็กซัสมีขาว 1 อยู่แล้ว) เฉพาะเมนสเต็ปของเรา

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS25 = BS30 ม่วง)

- `summonConditionWeight` (โบน-สเกาท์: นับเป็น N ตัวในเงื่อนไขอัญเชิญของอัลติเมท · `withWeightedAlly` ใน summonConditionOk)
- step `copyUTrigger` (ซาเทิร์นสเลฟ: ใช้ steps ของ trigger "เมื่ออัลติเมทนี้โจมตี" ที่มี uTrigger ของอัลติเมทตัวอื่น (ทั้งสองฝั่ง เลเวลตอนนี้) ในเอฟเฟกต์นี้ = "อัลติเมทนี้" คือผู้ร่วมร่าง · `copyableUTrigger`)
- `blockTax.destroyBraved` (ซันเด-มิลเลียน: ป้องกันได้ต่อเมื่อทำลายสปิริต/อัลติเมทร่วมร่างของตัวเอง 1 ตัว · blockersFor + payBlockTax)
  · 86.3.0 (เจ้าของโปรเจกต์กำหนด): ซันเดหลายใบทำงาน = **นับซ้อน** (`blockTax.destroyBraved` = จำนวน · Q&A ทางการไม่ได้ระบุ) · ร่วมร่างที่ทำลายต้องไม่ใช่ตัวที่ป้องกัน (Q194072) และไม่ใช่ตัวที่ Ultra Shield กันเอฟเฟกต์นี้ (Q194092) = `bravedTaxPool` ใน rules.ts
- step `trashToDeckChosen` (ดาร์คแมทเทอร์: เลือกไม่เกิน N ใบจากแทรช (multiCard แบบ budget) → บนสุด/ใต้สุดเด็ค เรียงได้) · หน้าเว็บ `MultiTrashFan` (เลือกหลายใบจากแทรช)
- `noMill.if` (เอ็กโซสคัล [ร่วมร่าง] · `noMillSources` ใน rules.ts) · trigger `oppSpiritDestroyed` / `oppDepleted` ส่ง `underCount` ของตัวที่ออกจากสนาม (เบเลียลด์: CountPer underCount)
- ตีความไว้: โบน-สเกาท์ Lv2 อัญเชิญจากแทรช = จ่ายคอสต์ (ไม่มีคำว่าไม่จ่ายคอสต์) · ชูโทริ "ต่อ [เจ้านรก] 1 ตัว ส่งคอร์ของสปิริต 1 ตัว" = เป้าเดียว (oneTarget · Q28699 แบบเทพยักษ์บาซาระ · เจ้าของโปรเจกต์ยืนยัน) · ซาเทิร์นสเลฟ ใช้ U Trigger ของอัลติเมทที่เลเวลตอนนี้ทำงานได้เท่านั้น

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS25 = BS30 เขียว)

- `noSummonTriggers.triggerOnly` + `.if` (อุบาตะแมน: แค่ [เมื่อสปิริตนี้ถูกอัญเชิญ] ของผู้เล่นทุกคนไม่ทำงาน ไม่ลบล้างทั้งใบแบบโดจิ · เมนสเต็ป + Rush เจ็มฟ้า ตรวจใน queueTriggers)
- เงื่อนไข `oppBurstSet` (โกมาดาระ) · `summonFromHand.thisCard` / `.asCost` (แอคทีออน: trigger จากในมือ allySummoned ของเบรฟ [ดาบกระบี่] = อัญเชิญตัวเองในฐานะคอสต์ 3 → payableCost(…, base))
- `exhaustOpponent.lockRefreshTypes` (ลีฟไบนด์: ล็อกการฟื้นสภาพเฉพาะอัลติเมท) · `buffChosen.vsUltimateBonus` (นีดเดิลไรด์: ตัวที่เลือกต่อสู้กับอัลติเมทของคู่แข่งตอนเอฟเฟกต์ทำงาน = BP+ เพิ่ม)
- จูปิเตอร์เซเบอร์ [ร่วมร่าง]: `costBoost.granted` (fieldCost รวม costBoost ของเบรฟที่ร่วมร่างอยู่) + staticBp granted scope own `noBraves` + ability `ultimatesAsBraved` (`asBravedUltimate` ใน rules.ts: เงื่อนไข selfBraved ของอัลติเมทที่ไม่ได้ร่วมร่างเป็นจริง · ตัวกันวนซ้ำ `checkingAsBraved` อยู่ในเงื่อนไข memo)
- ตีความไว้: อุบาตะแมน Rush นับเจ็มฟ้าที่ได้จากตัวเองด้วย (เมนสเต็ปจึงทำงานเสมอ) · นีดเดิลไรด์ ดูคู่ต่อสู้ตอนเอฟเฟกต์ทำงาน (ไม่ตามเปลี่ยนภายหลัง) · แม็กซิมัส "ถือว่ามีคอสต์ 3" ใช้กับการ์ดในมือตลอด (ไม่ใช่เฉพาะจังหวะอัญเชิญ) · จูปิเตอร์เซเบอร์ "ใช้เอฟเฟกต์ [ร่วมร่าง] ได้" = เอฟเฟกต์ [ร่วมร่าง] ของตัวอัลติเมทเอง (ไม่ใช่ของเบรฟใบอื่น)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS25 = BS30 เหลือง)

- `opponentCostBoost.perAllies` (โยนากุนิ: อัลติเมทคู่แข่งคอสต์ -1 ต่อสปิริตสีเหลืองของเรา) · `costBoost.selfOnly` / `.perAllies` (มาอิเอล: คอสต์ +1 ต่อ [วิญญาณเทพ] ของเรา รวมตัวเอง)
- `braveSlots.distinctColors` (อาวริเอล: เบรฟสีละ 1 ใบ · `distinctColorSlots` ใน braveRoom · braveLimit ไม่นับ) · `replaceDestroy.braveToHand` (เวก้า [ร่วมร่าง]: จ่ายด้วยนำเบรฟนี้ขึ้นมือ = step ภายใน `braveIdToHand` · ชื่อ ownBraveToHand มีอยู่แล้ว = ให้เลือกเบรฟ)
- step `lockFilterThisTurn` (เฟเธอร์ล็อค: `state.filterLocks` ตรวจด้วย `filterLocked` ใน canAttackWith / blockersFor · ตัวที่ลงทีหลังในเทิร์นก็โดน · ไม่รับผลเอฟเฟกต์ของต้นเหตุ = ไม่โดน) · `ownLifeToVoid` (ไฟเอล) · `debuffAllOpponent.untilBattleEnd` · `debuffChosenOpponent.destroyAtZeroTypes` (เอเลเมนทัลเบิร์น: ทำลายเฉพาะอัลติเมท)
- step `debuffBattleFoes` (เชดาร์: `battle.foeDebuff` ใน currentBpRaw · ตัวที่มาป้องกันหลังประกาศโจมตีก็โดน)
- 歌う調査員アーシア (BS30-C028) = **นักวิจัยนักร้อง อาร์เชีย** คนละใบกับ 調査員アーシア (BS25-R038 นักวิจัย อาร์เชีย) · ทวีปพลิกผัน (BS30-C071) อ้าง 歌う調査員アーシア = ใบ BS30 (เดิมสคริปต์ชี้ผิดไปที่ BS25 · เจ้าของโปรเจกต์ตรวจข้อความทางการแล้ว ถูกต้อง)
- ตีความไว้: มาเอสเทล "ได้รับ Brilliance" = trigger allyBattleEnd ของมาเอสเทลเอง (ผู้โจมตีที่มีคำว่า Dispersion ในข้อความ · มาเอสเทลต้องอยู่บนสนามตอนจบการต่อสู้) · เชดาร์ "สปิริตที่ต่อสู้อยู่" ตอนโจมตียังไม่มีผู้ป้องกัน = มีผลกับตัวที่มาป้องกันในการต่อสู้นั้น · เคปเพนตัน ชื่อ "เพนตัน"/"อองเปอเรอร์" (アンプルール = อองเปอเรอร์ ตามอัลติเมท อองเปอเรอร์) · เลเวียร์ด นับเฉพาะ "เอฟเฟกต์ทิ้งเด็ค" (U Trigger ไม่นับ) · 導魔 = ขุนนางมาร (เจ้าของโปรเจกต์กำหนด)

## กลไกที่เพิ่มแล้วระหว่างงานนี้ (BS25 = BS30 ฟ้า)

- ตัวแปลง: เงื่อนไขอัญเชิญ "เน็กซัสของเราตั้งแต่ N ใบ" (types nexus) และ "… หรือ …" (= `any`) ใน `parseSummonCondition`
- `replaceDestroy.oppRandomDiscard` (อัทไลอา-ไฮดรา: สุ่มทิ้งมือคู่แข่ง 1 ใบ = อยู่ต่อ · เฉพาะเอฟเฟกต์ของคู่แข่ง) · `destroyChosenOpponent.costExact` (บิยาคี: คอสต์เท่ากับ subject พอดี)
- `symbolOverrideAllies.sameColor` (ลูลุยเอะ-โกเล็ม: เจ็มสีเดิม 2 เม็ด) · ตัวกรอง `sameFamilyAs: 'uTriggerCard'` (มูนแบร์: withTeamOf รับ item.uTriggerCardId) · ตัวกรอง `highestCost` (คิด: คอสต์สูงสุดในบรรดาการ์ดประเภทเดียวกันของเจ้าของ)
- `maxLevelThisTurn.target 'self'` + `untilBattleEnd` (คาโนปุส: `maxLevelTurn.battleOf` = เฉพาะระหว่างการต่อสู้ของผู้โจมตีนั้น)
- ตัวช่วย summonBolt / assault คัดลอกมาไว้ใน bs25-scripts (แบบ bs24) · noSummonTriggers `triggerOnly` (อัทไลอา-ไฮดรา / แอนทาเรส) · `all` (เครื่องตรวจจับฯ แห่งทะเลกว้าง: รวมเบรฟ/เน็กซัส)
- ตีความไว้: ลีฟ-ซีดรา Lv5 "คู่แข่งใช้เมจิคไม่ได้" ไม่บอกระยะเวลา = ในการต่อสู้นี้ (opponentMagicBanThisBattle) · อบิสชาร์ค [Flash] = ช่วงแฟลชตามกติกา 02 (ระหว่างการโจมตีของผู้เล่นทุกคน · ต้องฟื้นสภาพอยู่) · Banlist: อัทไลอา-ไฮดรา จำกัด 1 (เจ้าของโปรเจกต์กำหนด) · บิยาคี **ไม่**นับตัวเองตอนถูกอัญเชิญ (Q&A ทางการ Q5238 "このスピリット自身を召喚したときにも発揮されるの？ → いいえ" · 86.0.0 แก้ตามรายงานผู้เล่น · เดิมตีความว่านับ) · 86.3.0 ใช้หลักเดียวกันกับ allySummoned ทุกใบ (ซาชิกิ เกิร์ล, เทริโนะสุเกะ, เจมิไนซ์, เคปเพนตัน, เดริส-เพลทิโอ, ดูแรน-คิด) · คาโนปุส "ถือว่าเป็นเลเวลสูงสุด" = จนจบการต่อสู้นั้น
