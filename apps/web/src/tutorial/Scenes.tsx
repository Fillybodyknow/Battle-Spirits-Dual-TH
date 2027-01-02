/**
 * ภาพเคลื่อนไหวสั้น ๆ แทนย่อหน้าอธิบายในบทเรียน (วนซ้ำจนผู้เล่นแตะไปต่อ) · การ์ด/คอร์/เจ็ม = ภาพจริงในเกม
 * แต่ละฉากเดินเป็นจังหวะ (useBeat) แล้วให้ CSS transition ขยับเฉพาะ transform / opacity · ขนาดเป็น em ตามกล่องบทเรียน
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { cardThumb, GEM_IMG, IMG, REDUCE_IMG } from '../assets';
import { STEPS } from '../components/StepSelect';
import { t } from '../i18n';
import { Rich } from './Rich';

export type Scene =
  | { kind: 'goal'; card: string }
  | { kind: 'turn' }
  | { kind: 'summon'; card: string }
  | { kind: 'level'; card: string }
  | { kind: 'reduce'; field: string; card: string }
  | { kind: 'clash'; card: string; mine: number; theirs: number; boost?: number }
  | { kind: 'magic'; card: string }
  | { kind: 'burst'; card: string };

/** จังหวะของฉาก: 0 → n−1 แล้ววน */
function useBeat(n: number, ms: number): number {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setBeat((b) => (b + 1) % n), ms);
    return () => clearInterval(timer);
  }, [n, ms]);
  return beat;
}

const MOVE: CSSProperties = { transition: 'transform 0.45s cubic-bezier(.3,1.2,.4,1), opacity 0.35s ease' };
const at = (x: number, y = 0, extra = ''): string => `translate(${x}em, ${y}em) ${extra}`;

function Card({ no, h = 7.6, children }: { no: string; h?: number; children?: ReactNode }) {
  return (
    <div className="relative shrink-0" style={{ height: `${h}em`, width: `${h * 0.715}em` }}>
      <img src={no === 'back' ? IMG.cardBack : cardThumb(no)} alt="" draggable={false} className="h-full w-full rounded-[0.35em] object-cover shadow-[0_0.4em_1em_rgba(0,0,0,0.6)]" />
      {children}
    </div>
  );
}
const CoreImg = ({ size = 1.9 }: { size?: number }) => <img src={IMG.core} alt="" draggable={false} style={{ width: `${size}em`, height: `${size}em` }} className="drop-shadow-[0_0_0.4em_rgba(56,189,248,0.9)]" />;
const Abs = ({ x, y, children, show = true, style }: { x: number; y: number; children: ReactNode; show?: boolean; style?: string }) => (
  <div className="absolute top-0 left-0" style={{ ...MOVE, transform: at(x, y, style), opacity: show ? 1 : 0 }}>
    {children}
  </div>
);
const Stage = ({ children, w = 22, h = 8.6 }: { children: ReactNode; w?: number; h?: number }) => (
  <div className="relative mx-auto" style={{ width: `${w}em`, height: `${h}em` }}>
    {children}
  </div>
);
const Bp = ({ n, tone = 'text-white' }: { n: number; tone?: string }) => <span className={`text-[1.3em] leading-none font-black tabular-nums [text-shadow:0_2px_6px_#000] ${tone}`}>{n.toLocaleString()}</span>;
/** ป้ายคำอธิบายสั้น ๆ ในฉาก */
const Tag = ({ children, on = true, tone = 'bg-amber-300 text-slate-950' }: { children: ReactNode; on?: boolean; tone?: string }) => (
  <span className={`inline-block rounded-full px-[0.7em] text-[0.85em] leading-[1.7] font-black whitespace-nowrap ${tone}`} style={{ ...MOVE, opacity: on ? 1 : 0.25 }}>
    {children}
  </span>
);

/** เป้าหมายของเกม: โจมตี → ไลฟ์คู่แข่งแตกทีละดวงจนหมด */
function Goal({ card }: { card: string }) {
  const b = useBeat(8, 620);
  const left = Math.max(0, 5 - b);
  return (
    <Stage>
      <Abs x={b > 0 && b <= 5 ? 2.6 : 1} y={0.5}>
        <Card no={card} />
      </Abs>
      {Array.from({ length: 5 }, (_, i) => (
        <Abs key={i} x={9.6 + i * 2.3} y={3.2} show={i >= 5 - left} style={i >= 5 - left ? 'scale(1)' : 'scale(2.1)'}>
          <CoreImg size={2} />
        </Abs>
      ))}
      <Abs x={11.6} y={2.5} show={left === 0} style={left === 0 ? 'scale(1)' : 'scale(0.4)'}>
        <span className="text-[2.6em] leading-none font-black tracking-wider text-amber-300 italic [text-shadow:0_0_0.5em_rgba(251,191,36,0.8)]">WIN!</span>
      </Abs>
    </Stage>
  );
}

/** ลำดับสเต็ป: สว่างไล่ไปทีละช่อง · 3 ช่องที่ผู้เล่นต้องทำอะไรมีคำกำกับ */
function Turn() {
  const b = useBeat(STEPS.length, 750);
  const doing: Record<string, string> = { draw: t('จั่ว'), main: t('ลงการ์ด'), attack: t('โจมตี') };
  return (
    <div className="flex items-start justify-center gap-[0.45em]">
      {STEPS.map((s, i) => {
        const on = i === b;
        const key = !!doing[s.id];
        return (
          <div key={s.id} className="flex w-[3.5em] flex-col items-center gap-[0.35em]" style={{ ...MOVE, transform: on ? 'translateY(-0.3em) scale(1.12)' : 'none', opacity: on ? 1 : key ? 0.85 : 0.45 }}>
            <span className={`flex h-[2.9em] w-[2.9em] items-center justify-center rounded-full ${on ? 'bg-amber-300 text-slate-950' : key ? 'bg-sky-600 text-white' : 'bg-slate-700 text-slate-300'}`}>
              <svg viewBox="0 0 24 24" className="h-[1.5em] w-[1.5em]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {s.icon}
              </svg>
            </span>
            <span className="text-[0.8em] leading-none font-black text-white">{s.label}</span>
            {key && <span className="text-[0.85em] leading-none font-black whitespace-nowrap text-amber-300">{doing[s.id]}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** อัญเชิญ: คอร์ 1 = จ่ายคอสต์ · คอร์ 1 = วางบนการ์ด */
function Summon({ card }: { card: string }) {
  const b = useBeat(6, 850);
  return (
    <Stage>
      <Abs x={8.2} y={0.5}>
        <Card no={card}>
          <span className="absolute -top-[0.35em] -left-[0.35em] h-[2.1em] w-[2.1em] rounded-full border-[0.22em] border-amber-300 shadow-[0_0_0.8em_rgba(251,191,36,0.9)]" style={{ ...MOVE, opacity: b <= 2 ? 1 : 0, transform: b % 2 ? 'scale(1.18)' : 'scale(1)' }} />
        </Card>
      </Abs>
      {/* คอร์ที่จ่าย */}
      <Abs x={b >= 2 ? 7.6 : 1.4} y={b >= 2 ? 0.2 : 2} show={b >= 1 && b <= 2}>
        <CoreImg />
      </Abs>
      {/* คอร์ที่วาง */}
      <Abs x={b >= 4 ? 10 : 1.4} y={b >= 4 ? 6 : 4.6} show={b >= 3}>
        <CoreImg />
      </Abs>
      <Abs x={14.6} y={1}>
        <Tag on={b >= 1 && b <= 2}>{t('1 จ่ายคอสต์')}</Tag>
      </Abs>
      <Abs x={14.6} y={4.8}>
        <Tag on={b >= 3} tone="bg-sky-400 text-slate-950">
          {t('2 วางบนการ์ด')}
        </Tag>
      </Abs>
    </Stage>
  );
}

/** เลเวล: คอร์ 1 → 3 ดวง BP เพิ่ม */
function Level({ card }: { card: string }) {
  const b = useBeat(6, 750);
  const n = b < 2 ? 1 : b === 2 ? 2 : 3;
  const lv2 = n >= 3;
  return (
    <Stage>
      <Abs x={4} y={0} style={lv2 ? 'scale(1.06)' : 'scale(1)'}>
        <Card no={card} />
      </Abs>
      {[0, 1, 2].map((i) => (
        <Abs key={i} x={3.6 + i * 2.1} y={n > i ? 6.6 : 3.6} show={n > i}>
          <CoreImg />
        </Abs>
      ))}
      <Abs x={12.4} y={1.2}>
        <div className="flex flex-col items-start gap-[0.5em]">
          <span className={`rounded-[0.3em] px-[0.5em] text-[1.5em] leading-tight font-black ${lv2 ? 'bg-amber-300 text-slate-950' : 'bg-slate-600 text-white'}`}>Lv{lv2 ? 2 : 1}</span>
          <span className="flex items-baseline gap-[0.4em]">
            <span className="text-[0.9em] font-black text-slate-300">BP</span>
            <Bp n={lv2 ? 6000 : 3000} tone={lv2 ? 'text-amber-300' : 'text-white'} />
          </span>
        </div>
      </Abs>
    </Stage>
  );
}

/** ลดคอสต์: เจ็มบนสนามบินไปทับสัญลักษณ์ลดคอสต์ คอสต์ 3 → 2 */
function Reduce({ field, card }: { field: string; card: string }) {
  const b = useBeat(6, 800);
  const hit = b >= 3;
  return (
    <Stage>
      <Abs x={1} y={0.5}>
        <Card no={field} />
      </Abs>
      <Abs x={11} y={0.5}>
        <Card no={card} />
      </Abs>
      <Abs x={b >= 2 ? 12 : 4.6} y={b >= 2 ? 0.1 : 5.6} show={b >= 1 && !hit} style="scale(1.2)">
        <img src={GEM_IMG.red} alt="" className="h-[1.9em] w-[1.9em] drop-shadow-[0_0_0.4em_rgba(248,113,113,0.9)]" />
      </Abs>
      <Abs x={17.2} y={1}>
        <div className="flex flex-col items-center gap-[0.5em]">
          <span className="text-[0.85em] font-black text-slate-300">{t('คอสต์')}</span>
          <span className={`text-[3em] leading-none font-black ${hit ? 'text-emerald-300' : 'text-white'}`}>{hit ? 2 : 3}</span>
          <span className="flex gap-[0.2em]">
            {[0, 1].map((i) => (
              <img key={i} src={REDUCE_IMG.red} alt="" className="h-[1.5em] w-auto" style={{ ...MOVE, opacity: hit && i === 0 ? 1 : 0.4, transform: hit && i === 0 ? 'scale(1.25)' : 'none' }} />
            ))}
          </span>
        </div>
      </Abs>
    </Stage>
  );
}

/** เทียบ BP: พุ่งชนกัน ฝ่ายที่น้อยกว่าแตก · boost = [Flash] เพิ่มให้ฝั่งเราก่อนชน */
function Clash({ card, mine, theirs, boost = 0 }: { card: string; mine: number; theirs: number; boost?: number }) {
  const b = useBeat(7, 700);
  const boosted = boost > 0 && b >= 1;
  const hit = b >= 3;
  const close = b === 2 || b === 3;
  return (
    <Stage h={9.6}>
      <Abs x={close ? 4.6 : 2} y={0}>
        <div className="flex flex-col items-center gap-[0.4em]">
          <Card no={card} />
          <Bp n={mine + (boosted ? boost : 0)} tone={boosted ? 'text-amber-300' : 'text-white'} />
        </div>
      </Abs>
      <Abs x={close ? 11.8 : 14.4} y={hit ? 0.8 : 0} show={!hit} style={hit ? 'rotate(14deg) scale(1.15)' : 'none'}>
        <div className="flex flex-col items-center gap-[0.4em]">
          <Card no={card} />
          <Bp n={theirs} />
        </div>
      </Abs>
      <Abs x={9.9} y={3} show={b < 2}>
        <span className="text-[1.3em] font-black text-slate-400 italic">VS</span>
      </Abs>
      {boost > 0 && (
        <Abs x={7.9} y={0.4} show={b === 1 || b === 2} style={b === 1 ? 'scale(1.1)' : 'scale(1)'}>
          <Tag>+{boost.toLocaleString()}</Tag>
        </Abs>
      )}
      <Abs x={12.6} y={2.8} show={b >= 4} style={b >= 4 ? 'scale(1)' : 'scale(0.4)'}>
        <span className="text-[2.2em] leading-none font-black text-amber-300 italic [text-shadow:0_0_0.5em_rgba(251,191,36,0.8)]">WIN!</span>
      </Abs>
    </Stage>
  );
}

/** เมจิค: ใบเดียวใช้ได้สองจังหวะ */
function Magic({ card }: { card: string }) {
  const b = useBeat(2, 1700);
  const row = (on: boolean, token: string, text: string) => (
    <div className="flex items-center gap-[0.5em] rounded-[0.5em] bg-white/10 px-[0.7em] py-[0.45em] font-bold whitespace-nowrap text-white" style={{ ...MOVE, opacity: on ? 1 : 0.35, transform: on ? 'translateX(0.5em) scale(1.05)' : 'none' }}>
      <Rich text={token} />
      {text}
    </div>
  );
  return (
    <div className="flex items-center justify-center gap-[1.6em]">
      <Card no={card} />
      <div className="flex flex-col gap-[0.7em]">
        {row(b === 0, '[[main]]', t('ใช้ใน Main Step'))}
        {row(b === 1, '[[flash]]', t('ใช้ระหว่างต่อสู้'))}
      </div>
    </div>
  );
}

/** เบิร์ส: คว่ำรอ → เงื่อนไขเกิด (เสียไลฟ์) → หงาย → ได้ไลฟ์คืน */
function BurstScene({ card }: { card: string }) {
  const b = useBeat(7, 800);
  const lost = b >= 1 && b < 5;
  const open = b >= 3;
  return (
    <Stage>
      <div className="absolute top-[0.5em] left-[3em]" style={{ ...MOVE, transform: b === 2 ? 'scaleX(0)' : b === 3 ? 'scale(1.1)' : 'scaleX(1)', transition: 'transform 0.3s ease' }}>
        <Card no={open ? card : 'back'} />
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <Abs key={i} x={10.6 + i * 2.1} y={1.6} show={i < 4 || !lost} style={i === 4 && lost ? 'scale(2)' : 'scale(1)'}>
          <CoreImg />
        </Abs>
      ))}
      <Abs x={11} y={5}>
        <Tag tone={open ? 'bg-emerald-400 text-slate-950' : lost ? 'bg-rose-500 text-white' : 'bg-slate-600 text-white'}>{open ? t('เปิดใช้ฟรี!') : lost ? t('เงื่อนไขเกิด') : t('คว่ำรอไว้')}</Tag>
      </Abs>
    </Stage>
  );
}

export function SceneView({ scene }: { scene: Scene }) {
  switch (scene.kind) {
    case 'goal':
      return <Goal card={scene.card} />;
    case 'turn':
      return <Turn />;
    case 'summon':
      return <Summon card={scene.card} />;
    case 'level':
      return <Level card={scene.card} />;
    case 'reduce':
      return <Reduce field={scene.field} card={scene.card} />;
    case 'clash':
      return <Clash card={scene.card} mine={scene.mine} theirs={scene.theirs} boost={scene.boost} />;
    case 'magic':
      return <Magic card={scene.card} />;
    case 'burst':
      return <BurstScene card={scene.card} />;
  }
}
