/**
 * หน้าต่างตั้งค่าแบบเกม PC: แท็บ กราฟิก / เสียง / การเล่น
 * เปิดได้ทั้งจากหน้าหลักและในเกม · ของที่ใช้เฉพาะในเกม (เลือกเด็ค, seed, ออกจากห้อง) ส่งเข้ามาทาง playExtra
 */
import { useEffect, useRef, useState } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import { elementFx, resetGfx, resScale, setComfort, setEffect, setElementFx, setQuality, useGfx, type Quality } from '../gfx';
import { setSfx, sfx, sfxSettings } from '../sfx';
import { bgmSettings, hasBgm, setBgmSettings } from '../bgm';
import { useGame, type CutInMode } from '../store';
import { setPrefs, usePrefs, type BoardScale, type HandLayout, type HandSort, type PlayMode } from '../prefs';
import { BTN, Modal } from './Modal';
import { GameDataTab } from './GameDataUi';
import { askConfirm } from './ConfirmDialog';
import { isCoarsePointer } from '../touch';
import { LANG_SWITCH, isEn, lang, setLang, t, type Lang } from '../i18n';

type Tab = 'graphics' | 'sound' | 'play' | 'data';
const TABS: { id: Tab; label: string }[] = [
  { id: 'graphics', label: t('กราฟิก') },
  { id: 'sound', label: t('เสียง') },
  { id: 'play', label: t('การเล่น') },
  { id: 'data', label: t('ข้อมูลเกม') },
];
/** เปิด/ปิด แบบสวิตช์ (คำว่า "ปิด" ที่อื่น = ปุ่มปิดหน้าต่าง: แยกคำแปลไว้ตรงนี้) */
const ON_LABEL = isEn ? 'On' : 'เปิด';
const OFF_LABEL = isEn ? 'Off' : 'ปิด';

/** ปุ่มเลือกแบบแบ่งช่อง */
function Segmented<T extends string>({ value, options, onChange, disabled }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className={`flex shrink-0 overflow-hidden rounded-lg ring-1 ring-white/15 ${disabled ? 'opacity-40' : ''}`}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o.v)}
          className={`px-3 py-1 text-xs font-bold transition ${o.v === value ? 'bg-sky-400 text-slate-950' : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** แถวตัวเลือก: ชื่อ + คำอธิบาย + ผลต่อความลื่น ทางซ้าย ตัวเลือกทางขวา */
function Row({ title, hint, cost, badge, children }: { title: string; hint?: string; cost?: 'สูง' | 'กลาง' | 'ต่ำ'; /** ป้ายข้างชื่อ เช่น "ใหม่" */ badge?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-white/5 py-2 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 text-sm text-slate-100">
          {title}
          {badge && <span className="rounded bg-emerald-400 px-1.5 text-[10px] font-black text-slate-900">{badge}</span>}
          {cost && (
            <span
              title={t('ผลต่อความลื่นของเครื่อง (ปิด/ลดตัวที่ผลสูงก่อน ถ้าเครื่องกระตุก)')}
              className={`rounded px-1.5 text-[10px] font-bold ${cost === 'สูง' ? 'bg-rose-500/25 text-rose-200' : cost === 'กลาง' ? 'bg-amber-500/20 text-amber-200' : 'bg-slate-600/40 text-slate-300'}`}
            >
              {t('กินเครื่อง: {cost}', { cost: t(cost) })}
            </span>
          )}
        </span>
        {hint && <span className="text-xs text-slate-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className="mb-1 text-xs font-black tracking-widest text-sky-300/90">{title}</h3>
      <div className="rounded-lg bg-black/25 px-3">{children}</div>
    </section>
  );
}

const QUALITY: { v: Quality; label: string }[] = [
  { v: 'auto', label: t('อัตโนมัติ') },
  { v: 'low', label: t('ต่ำ') },
  { v: 'medium', label: t('กลาง') },
  { v: 'high', label: t('สูง') },
  { v: 'custom', label: t('กำหนดเอง') },
];

function GraphicsTab() {
  const { settings, effects, autoPreset, newgen, newgenUnavailable, renderer } = useGfx();
  const animations = useGame((s) => s.animations);
  const cutIn = useGame((s) => s.cutIn);
  const { toggleAnimations, setCutIn } = useGame.getState();
  const tiltOn = usePrefs((p) => p.boardTilt);
  const [edge, setEdgeState] = useState(() => {
    try {
      return Number(localStorage.getItem('bs-edge')) || 0;
    } catch {
      return 0;
    }
  });
  const setEdge = (n: number) => {
    setEdgeState(n);
    (window as unknown as { __setEdge?: (n: number) => void }).__setEdge?.(n);
  };
  const qualityHint =
    settings.quality === 'auto'
      ? t('เลือกให้ตามความแรงเครื่อง · ตอนนี้ใช้ชุด "{preset}"', { preset: autoPreset === 'low' ? t('ต่ำ') : autoPreset === 'medium' ? t('กลาง') : t('สูง') })
      : settings.quality === 'custom'
        ? t('ตั้งแต่ละตัวเลือกเอง')
        : t('ชุดสำเร็จ · แก้ตัวเลือกด้านล่างเมื่อไหร่ = กำหนดเอง');
  return (
    <div className="flex flex-col gap-4">
      <Section title={t('คุณภาพกราฟิก')}>
        <Row title={t('ชุดคุณภาพ')} hint={qualityHint}>
          <Segmented value={settings.quality} options={QUALITY} onChange={setQuality} />
        </Row>
      </Section>

      <Section title={t('เอฟเฟกต์ตกแต่ง')}>
        <Row title={t('ฉากหลังเคลื่อนไหว')} hint={t('แสงออโรร่าและอนุภาคลอยด้านหลังกระดาน')} cost="สูง">
          <Segmented value={effects.bgMotion ? 'on' : 'off'} options={[{ v: 'on', label: ON_LABEL }, { v: 'off', label: t('นิ่ง') }]} onChange={(v) => setEffect('bgMotion', v === 'on')} />
        </Row>
        <Row title={t('กรอบสนามตาผู้เล่น')} hint={t('แสงวิ่งรอบสนามฝั่งที่ถือเทิร์น และแสงกวาดบนสนาม')} cost="กลาง">
          <Segmented value={effects.matMotion ? 'on' : 'off'} options={[{ v: 'on', label: t('เคลื่อนไหว') }, { v: 'off', label: t('นิ่ง') }]} onChange={(v) => setEffect('matMotion', v === 'on')} />
        </Row>
        <Row title={t('แสงเรืองและปุ่มกระพริบ')} hint={t('การ์ดที่ใช้ได้/เป้าหมาย/ปุ่มหลัก · นิ่ง = แสงยังอยู่แต่ไม่กระพริบ')} cost="สูง">
          <Segmented value={effects.glowPulse ? 'on' : 'off'} options={[{ v: 'on', label: t('กระพริบ') }, { v: 'off', label: t('นิ่ง') }]} onChange={(v) => setEffect('glowPulse', v === 'on')} />
        </Row>
        <Row title={t('ฟอยการ์ด')} hint={t('ประกายบนการ์ดฟอยในหน้าดูเด็ค/จัดเด็ค')} cost="กลาง">
          <Segmented
            value={effects.foil}
            options={[
              { v: 'anim', label: t('เคลื่อนไหว') },
              { v: 'static', label: t('นิ่ง') },
              { v: 'off', label: OFF_LABEL },
            ]}
            onChange={(v) => setEffect('foil', v)}
          />
        </Row>
        <Row title={t('เบลอพื้นหลังหน้าต่าง')} hint={t('หน้าต่าง/แผงที่ลอยอยู่เบลอสิ่งที่อยู่ข้างหลัง')} cost="สูง">
          <Segmented value={effects.blur ? 'on' : 'off'} options={[{ v: 'on', label: ON_LABEL }, { v: 'off', label: OFF_LABEL }]} onChange={(v) => setEffect('blur', v === 'on')} />
        </Row>
      </Section>

      <Section title={t('แอนิเมชันเกม')}>
        <Row title={t('แอนิเมชันเกม')} hint={t('ป้ายสเต็ป, cut-in อัญเชิญ, ป๊อปอัปเอฟเฟกต์, ฉากต่อสู้')}>
          <Segmented value={animations ? 'on' : 'off'} options={[{ v: 'on', label: ON_LABEL }, { v: 'off', label: OFF_LABEL }]} onChange={(v) => v === 'on' !== animations && toggleAnimations()} />
        </Row>
        <Row title={t('Cut-in การ์ด X')} hint={t('ฉากเต็มจอตอนอัญเชิญการ์ดระดับ X')}>
          <Segmented
            value={cutIn}
            disabled={!animations}
            options={[
              { v: 'always' as CutInMode, label: t('ทุกครั้ง') },
              { v: 'first' as CutInMode, label: t('ครั้งแรก') },
              { v: 'off' as CutInMode, label: OFF_LABEL },
            ]}
            onChange={setCutIn}
          />
        </Row>
        <Row title={t('จอสั่น')} hint={t('ตอนการ์ดลงสนาม การ์ดปะทะ และ Final Blow')}>
          <Segmented
            value={settings.shake}
            options={[
              { v: 'on', label: t('ปกติ') },
              { v: 'light', label: t('เบา') },
              { v: 'off', label: OFF_LABEL },
            ]}
            onChange={(v) => setComfort({ shake: v })}
          />
        </Row>
        <Row title={t('แสงวาบเต็มจอ')} hint={t('ลดความจ้าของแสงวาบ (สบายตา / ไวต่อแสง)')}>
          <Segmented value={settings.flash} options={[{ v: 'on', label: t('ปกติ') }, { v: 'low', label: t('ลด') }]} onChange={(v) => setComfort({ flash: v })} />
        </Row>
        <Row
          title={t('โหมดแสดงผล')}
          badge={t('ใหม่ · ทดลอง')}
          hint={
            newgenUnavailable
              ? t('เครื่องนี้ใช้ NewGen ไม่ได้ (WebGL ไม่รองรับ) จึงใช้ Legacy อยู่ · จะลองใหม่เมื่อเปิดเกมครั้งหน้า')
              : t('Legacy = แบบเดิม · NewGen = พื้นสนาม การ์ด 3D และระเบิดวาดด้วยการ์ดจอ (ลื่นกว่าและไม่กระพริบบนมือถือ · กำลังทยอยย้ายส่วนอื่นตามมา) · เครื่องที่ไม่รองรับใช้ Legacy เอง · ตั้งแยกแต่ละเครื่อง (ค่าเริ่มต้น: คอม = NewGen · มือถือ/แท็บเล็ต = Legacy)')
          }
        >
          <Segmented
            value={renderer}
            options={[
              { v: 'legacy', label: 'Legacy' },
              { v: 'newgen', label: 'NewGen' },
            ]}
            onChange={(v) => setComfort({ renderer: v })}
          />
        </Row>
        {newgen && (
          <Row title={t('เอฟเฟกต์ธาตุ')} hint={t('FX ตอนโจมตีและตอนการ์ดถูกทำลาย · WebGL = แสงเรืองและอนุภาคเต็ม · Canvas = เบากว่า (ไม่มีแสงเรือง อนุภาคน้อยลง) · ตั้งแยกแต่ละเครื่อง (ค่าเริ่มต้น: คอม = WebGL · มือถือ/แท็บเล็ต = Canvas)')}>
            <Segmented
              value={elementFx()}
              options={[
                { v: 'webgl', label: 'WebGL' },
                { v: 'canvas', label: 'Canvas' },
              ]}
              onChange={(v) => setElementFx(v)}
            />
          </Row>
        )}
      </Section>

      <Section title={t('หน้าจอ')}>
        <Row title={t('เอียงกระดาน')} hint={t('มองสนามแบบนั่งอยู่หน้าโต๊ะ: ฝั่งไกลเล็กลง ฝั่งใกล้ใหญ่ขึ้น · ปิด = มองจากด้านบนตรง ๆ · มือถือ/iPad ตัวหนังสือบนกระดานอาจไม่คม (ค่าเริ่มต้นปิด)')} cost="ต่ำ">
          <Segmented value={tiltOn ? 'on' : 'off'} options={[{ v: 'on', label: ON_LABEL }, { v: 'off', label: OFF_LABEL }]} onChange={(v) => setPrefs({ boardTilt: v === 'on' })} />
        </Row>
        <Row title={t('เว้นขอบจอ')} hint={t('ย่อหน้าเกมให้ห่างจากขอบจอ สำหรับมือถือจอขอบโค้ง/ขอบจอที่แตะไม่ค่อยติด (ตั้งแยกแต่ละเครื่อง)')}>
          <Segmented
            value={String(edge)}
            options={[
              { v: '0', label: t('ไม่เว้น') },
              { v: '1', label: t('น้อย') },
              { v: '2', label: t('กลาง') },
              { v: '3', label: t('มาก') },
            ]}
            onChange={(v) => setEdge(Number(v))}
          />
        </Row>
        <Row title={t('แสดง FPS')} hint={t('ตัวเลขเฟรมต่อวินาทีที่ขอบขวาของจอ (ใช้บอกอาการกระตุก)')}>
          <Segmented value={settings.showFps ? 'on' : 'off'} options={[{ v: 'off', label: OFF_LABEL }, { v: 'on', label: ON_LABEL }]} onChange={(v) => setComfort({ showFps: v === 'on' })} />
        </Row>
      </Section>

      <div className="flex justify-end">
        <button type="button" className={BTN.ghost} onClick={() => void askConfirm(t('คืนค่ากราฟิกทั้งหมดเป็นค่าเริ่มต้น?'), { confirm: t('คืนค่า') }).then((ok) => ok && resetGfx())}>
          {t('คืนค่าเริ่มต้น')}
        </button>
      </div>
    </div>
  );
}

function SoundTab() {
  const [sound, setSound] = useState(sfxSettings());
  const update = (next: Partial<typeof sound>) => {
    setSfx(next);
    setSound(sfxSettings());
  };
  const [music, setMusic] = useState(bgmSettings());
  const updateMusic = (next: Partial<typeof music>) => {
    setBgmSettings(next);
    setMusic(bgmSettings());
  };
  return (
    <Section title={t('เสียง')}>
      <Row title={t('เสียงประกอบ (SFX)')}>
        <Segmented value={sound.on ? 'on' : 'off'} options={[{ v: 'on', label: ON_LABEL }, { v: 'off', label: OFF_LABEL }]} onChange={(v) => update({ on: v === 'on' })} />
      </Row>
      <Row title={t('ความดัง')} hint={`${Math.round(sound.volume * 100)}%`}>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={sound.volume}
          disabled={!sound.on}
          onChange={(e) => update({ volume: Number(e.target.value) })}
          onPointerUp={() => sfx('activate')}
          className="w-44 accent-sky-400 disabled:opacity-40"
          aria-label={t('ความดังเสียง')}
        />
      </Row>
      <Row title={t('เพลงประกอบ (BGM)')} hint={hasBgm() ? t('หน้าเมนู และระหว่างดวล · เปลี่ยนเพลงเมื่อการ์ด X-Rare ลงสนาม / Life คู่แข่งเหลือไม่เกิน 2') : t('ยังไม่มีไฟล์เพลง')}>
        <Segmented value={music.on ? 'on' : 'off'} options={[{ v: 'on', label: ON_LABEL }, { v: 'off', label: OFF_LABEL }]} onChange={(v) => updateMusic({ on: v === 'on' })} />
      </Row>
      <Row title={t('ความดังเพลง')} hint={`${Math.round(music.volume * 100)}%`}>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={music.volume}
          disabled={!music.on}
          onChange={(e) => updateMusic({ volume: Number(e.target.value) })}
          className="w-44 accent-sky-400 disabled:opacity-40"
          aria-label={t('ความดังเพลง')}
        />
      </Row>
    </Section>
  );
}

function PlayTab({ extra }: { extra?: React.ReactNode }) {
  const online = useGame((s) => s.online);
  const autoPass = useGame((s) => s.autoPass);
  const hideIdleHand = useGame((s) => s.hideIdleHand);
  const fixedView = useGame((s) => s.fixedView);
  const { toggleAutoPass, toggleHideIdleHand, toggleFixedView } = useGame.getState();
  const p = usePrefs();
  const onOff = [
    { v: 'on', label: ON_LABEL },
    { v: 'off', label: OFF_LABEL },
  ] as const;
  const inGame = useGame((s) => s.screen === 'game');
  return (
    <div className="flex flex-col gap-4">
      {LANG_SWITCH && (
        <Section title={isEn ? 'Language' : 'ภาษา / Language'}>
          <Row title={t('ภาษา')} hint={inGame ? t('เปลี่ยนภาษาได้จากหน้าหลัก (ต้องโหลดหน้าใหม่)') : isEn ? t('ภาษาอังกฤษยังแปลไม่ครบ: ข้อความการ์ดยังเป็นภาษาไทย') : undefined}>
            <Segmented<Lang> value={lang} disabled={inGame} options={[{ v: 'th', label: 'ไทย' }, { v: 'en', label: 'English' }]} onChange={setLang} />
          </Row>
        </Section>
      )}
      {!online && (
        <Section title={t('เล่นเครื่องเดียว')}>
          <Row title="Auto Pass" hint={t('Pass/ไม่ป้องกันให้เองเมื่อไม่มีการ์ดหรือสปิริตที่ใช้ได้')}>
            <Segmented value={autoPass ? 'on' : 'off'} options={[...onOff]} onChange={(v) => v === 'on' !== autoPass && toggleAutoPass()} />
          </Row>
          <Row title={t('ซ่อนมือฝ่ายที่ไม่ได้ตัดสินใจ')} hint={t('คว่ำมือของคนที่ไม่ได้ถึงตา (เล่นสองคนเครื่องเดียว)')}>
            <Segmented value={hideIdleHand ? 'on' : 'off'} options={[...onOff]} onChange={(v) => v === 'on' !== hideIdleHand && toggleHideIdleHand()} />
          </Row>
          <Row title={t('มุมมองคงที่')} hint={t('ผู้เล่น 1 อยู่ด้านล่างเสมอ (ปิด = ฝั่งที่ถือเทิร์นอยู่ล่าง)')}>
            <Segmented value={fixedView ? 'on' : 'off'} options={[...onOff]} onChange={(v) => v === 'on' !== fixedView && toggleFixedView()} />
          </Row>
        </Section>
      )}
      <Section title={t('แอนิเมชัน')}>
        <Row title={t('ความเร็วแอนิเมชัน')} hint={t('เร็ว = เล่นเอฟเฟกต์ Chain อัญเชิญ และโจมตีเร็วขึ้น 1.6 เท่า · ท่าปิดเกมเล่นความเร็วปกติเสมอ · ตั้งต่างจากคู่แข่งได้')}>
          <Segmented value={p.animSpeed} options={[{ v: 'normal', label: t('ปกติ') }, { v: 'fast', label: t('เร็ว') }]} onChange={(v) => setPrefs({ animSpeed: v })} />
        </Row>
        <Row title={t('ปุ่มข้ามแอนิเมชัน')} hint={t('แสดงปุ่ม "ข้าม ▸▸" ระหว่างแอนิเมชัน (คลิกที่อื่นบนกระดานไม่ข้าม) · ปิด = ดูแอนิเมชันจนจบเสมอ')}>
          <Segmented value={p.skipAnim ? 'on' : 'off'} options={[...onOff]} onChange={(v) => setPrefs({ skipAnim: v === 'on' })} />
        </Row>
      </Section>
      <Section title={t('การโจมตี')}>
        <Row title={t('ยืนยันก่อนโจมตี/ป้องกัน')} hint={t('กดสปิริตแล้วขึ้นปุ่มให้ยืนยัน · กดปุ่ม "โจมตี" / "ป้องกัน" เพื่อยืนยัน · คลิกสปิริตตัวเดิมอีกครั้งเพื่อยกเลิก')}>
          <Segmented value={p.confirmAttack ? 'on' : 'off'} options={[...onOff]} onChange={(v) => setPrefs({ confirmAttack: v === 'on' })} />
        </Row>
      </Section>
      <Section title={t('การ์ดในมือ')}>
        <Row title={t('เรียงการ์ด')} hint={t('จัดเอง = ลากการ์ดไปวางบนใบอื่นในมือ')}>
          <Segmented
            value={p.handSort}
            options={[
              { v: 'draw' as HandSort, label: t('ตามที่ได้มา') },
              { v: 'cost' as HandSort, label: t('คอสต์') },
              { v: 'color' as HandSort, label: t('สี') },
              { v: 'type' as HandSort, label: t('ประเภท') },
              { v: 'manual' as HandSort, label: t('จัดเอง') },
            ]}
            onChange={(v) => setPrefs({ handSort: v })}
          />
        </Row>
        <Row title={t('ขนาดกระดาน')} hint={t('จอเตี้ย (เช่น โน้ตบุ๊ก) · อัตโนมัติ = ย่อได้ถึง 80% เกินนั้นเลื่อนดู · ใหญ่ = ไม่ย่อ เลื่อนดูแทน · พอดี = ย่อให้เห็นทั้งกระดานเสมอ · กดปุ่มเต็มจอ (มุมซ้ายบน) จะได้กระดานใหญ่ขึ้น')}>
          <Segmented
            value={p.boardScale}
            options={[
              { v: 'auto' as BoardScale, label: t('อัตโนมัติ') },
              { v: 'large' as BoardScale, label: t('ใหญ่') },
              { v: 'fit' as BoardScale, label: t('พอดี') },
            ]}
            onChange={(v) => setPrefs({ boardScale: v })}
          />
        </Row>
        <Row title={t('สนามแบบใหม่ (ธีมของเด็ค)')} badge={t('ใหม่')} hint={t('สนามแบบใหม่ = แยกโซนตามธีมที่ตั้งให้เด็ค (เด็คของฉัน → เปลี่ยนของตกแต่ง → สนาม) · เห็นเมื่อใช้กราฟิก NewGen')}>
          <Segmented
            value={p.zonedField ? 'on' : 'off'}
            options={[
              { v: 'on', label: t('สนามแบบใหม่') },
              { v: 'off', label: t('สนามแบบเดิม') },
            ]}
            onChange={(v) => setPrefs({ zonedField: v === 'on' })}
          />
        </Row>
        <Row title={t('ตำแหน่ง Core')} badge={t('ใหม่')} hint={t('บนการ์ด = การ์ดบนสนามใหญ่ขึ้น แถบ Core คาดอยู่บนการ์ด · ใต้การ์ด = แบบเดิม')}>
          <Segmented
            value={p.coreOnCard ? 'on' : 'under'}
            options={[
              { v: 'under', label: t('ใต้การ์ด') },
              { v: 'on', label: t('บนการ์ด') },
            ]}
            onChange={(v) => setPrefs({ coreOnCard: v === 'on' })}
          />
        </Row>
        {/* คอมเท่านั้น: จอสัมผัสใช้ผังเดิมเสมอ */}
        {!isCoarsePointer() && (
          <>
            <Row title={t('ความกว้างสนาม')} badge={t('ใหม่')} hint={t('กว้าง = สนามเกือบเต็มจอ ลงสปิริตได้หลายตัวขึ้นก่อนการ์ดจะย่อ · ช่องซ้ายจะชิดขอบจอ แนะนำใช้คู่กับแผงรายละเอียดการ์ดแนวนอน')}>
              <Segmented
                value={p.wideBoard ? 'wide' : 'normal'}
                options={[
                  { v: 'normal', label: t('ปกติ') },
                  { v: 'wide', label: t('กว้าง') },
                ]}
                onChange={(v) => setPrefs({ wideBoard: v === 'wide' })}
              />
            </Row>
            <Row title={t('แผงรายละเอียดการ์ด')} badge={t('ใหม่')} hint={t('แนวตั้ง = มุมซ้ายบน · แนวนอน = บนครึ่งสนามฝั่งตรงข้ามกับการ์ดที่ชี้ ไม่บังช่องข้างสนาม (หมุนล้อเมาส์เพื่อเลื่อนอ่าน)')}>
              <Segmented
                value={p.wideInspector ? 'wide' : 'side'}
                options={[
                  { v: 'side', label: t('แนวตั้ง') },
                  { v: 'wide', label: t('แนวนอน') },
                ]}
                onChange={(v) => setPrefs({ wideInspector: v === 'wide' })}
              />
            </Row>
          </>
        )}
        <Row title={t('ตำแหน่งการ์ดในมือ')} badge={t('ใหม่ · ทดลอง')} hint={t('มุมขวาล่าง = ไม่บังสนาม แตะแผงมุมเพื่อเปิดกลางจอ (ถูกถาม เช่น Flash = ใบที่ใช้ได้เด้งมากลางจอเอง) · กลางจอ = พัดกลางขอบล่างตลอด')}>
          <Segmented
            value={p.handDock ? 'dock' : 'center'}
            options={[
              { v: 'dock', label: t('มุมขวาล่าง') },
              { v: 'center', label: t('กลางจอ') },
            ]}
            onChange={(v) => setPrefs({ handDock: v === 'dock' })}
          />
        </Row>
        <Row title={t('การจับการ์ด')} hint={t('พัด = เอียงโค้ง · แถวตรง = เรียงซ้อนกัน · กาง = ไม่ซ้อน เห็นทั้งใบ (มือยาวเลื่อนซ้าย/ขวาได้)')}>
          <Segmented
            value={p.handLayout}
            options={[
              { v: 'fan' as HandLayout, label: t('พัด') },
              { v: 'row' as HandLayout, label: t('แถวตรง') },
              { v: 'spread' as HandLayout, label: t('กาง') },
            ]}
            onChange={(v) => setPrefs({ handLayout: v })}
          />
        </Row>
        <Row title={t('หยิบการ์ดไปเล่น')} hint={t('คลิกเดียว = เปิดแผงเล่นการ์ดทันทีถ้ามีทางเล่นทางเดียว · ลากไปที่สนามได้ทุกแบบ')}>
          <Segmented
            value={p.playMode}
            options={[
              { v: 'menu' as PlayMode, label: t('คลิกเปิดเมนู') },
              { v: 'direct' as PlayMode, label: t('คลิกเดียว') },
            ]}
            onChange={(v) => setPrefs({ playMode: v })}
          />
        </Row>
      </Section>
      {extra}
      {online && !extra && <p className="text-sm text-slate-400">{t('ตั้งค่าห้องออนไลน์อยู่ในห้อง')}</p>}
    </div>
  );
}

export function SettingsDialog({ onClose, playExtra }: { onClose: () => void; playExtra?: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>('graphics');
  const body = useRef<HTMLDivElement>(null);
  // ห้ามคืนค่าจาก effect: scrollTo ในเบราว์เซอร์ใหม่คืน Promise ซึ่ง React จะเอาไปเรียกเป็นฟังก์ชันเก็บกวาดแล้วพัง
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab]);
  // วาดที่ body ชั้นบนสุด: ปุ่มที่เปิดอยู่ในแถบเครื่องมือ (z ต่ำกว่าการ์ดจั่ว/แอนิเมชัน) ไม่ให้ถูกทับ
  return createPortal(
    <div className="relative z-[95]">
    <Modal title={t('ตั้งค่า')} onClose={onClose}>
      <div className="-mt-2 flex gap-1 border-b border-white/10">
        {TABS.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-bold transition ${tb.id === tab ? 'border-sky-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
          >
            {tb.label}
          </button>
        ))}
      </div>
      <div ref={body} className="flex flex-col">
        {tab === 'graphics' && <GraphicsTab />}
        {tab === 'sound' && <SoundTab />}
        {tab === 'play' && <PlayTab extra={playExtra} />}
        {tab === 'data' && <GameDataTab />}
      </div>
      <div className="flex justify-end">
        <button type="button" className={BTN.primary} onClick={onClose}>
          {t('เสร็จ')}
        </button>
      </div>
    </Modal>
    </div>,
    portalRoot(),
  );
}

/** ตัวนับ FPS (ตั้งค่า → กราฟิก → แสดง FPS) */
export function FpsMeter() {
  const { settings, newgen } = useGfx();
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!settings.showFps) return;
    let raf = 0;
    let frames = 0;
    let start = performance.now();
    const tick = (t: number) => {
      frames++;
      if (t - start >= 500) {
        setFps(Math.round((frames * 1000) / (t - start)));
        frames = 0;
        start = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [settings.showFps]);
  if (!settings.showFps || fps === null) return null;
  return (
    <div
      className={`pointer-events-none fixed top-1/2 right-1 z-[80] -translate-y-1/2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-xs font-bold ${
        fps >= 50 ? 'text-emerald-300' : fps >= 30 ? 'text-amber-300' : 'text-rose-300'
      }`}
    >
      {fps} FPS
      {newgen && resScale() < 1 ? ` · ${Math.round(resScale() * 100)}%` : ''}
    </div>
  );
}
