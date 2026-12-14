import { useEffect, useRef, useState } from 'react';
import { burstSealOf, type PlayerId } from '@bs/engine';
import { db, isFxBlocking, useGame } from '../store';
import { sfx } from '../sfx';
import { t } from '../i18n';

/**
 * โซ่ผนึกช่อง Burst (เจ้าของโปรเจกต์เลือกแบบ 86.7.4): ผู้เล่นถูกห้ามสั่งใช้เบิร์สทุกใบ (`burstSealOf` ใน rules.ts)
 * ผนึก = ห่วงเหล็กโผล่ที่ขอบการ์ด → โซ่ยืดตรงพาดข้ามการ์ดทีละเส้น → การ์ดบีบตัว + ช่องสั่น + ป้าย "BURST SEALED"
 * ระหว่างผนึก = ป้ายช่วงเวลาใต้ช่อง · ปลด = โซ่หดกลับเข้าห่วงที่ขอบ → การ์ดสว่างวาบ + ป้าย "ปลดผนึก"
 * อ่านจาก state ล้วน (ไม่มี event ของ engine) · เริ่ม/ปลดเมื่อแอนิเมชันที่กั้นอยู่จบ (ไม่โผล่ก่อนเอฟเฟกต์ต้นเหตุเล่นถึง)
 */

/** ขนาดการ์ดในช่อง Burst (h-24 w-[4.2rem]) ครึ่งหนึ่ง */
const W2 = 33.6;
const H2 = 48;
const OVER = 5;
const LINK = 7;
/** โซ่ 5 เส้น: เริ่มที่ขอบ S → ขอบตรงข้าม E (พิกัดจากกลางการ์ด) */
const CHAINS: { S: [number, number]; E: [number, number] }[] = [
  { S: [-W2, -H2], E: [W2, H2] },
  { S: [W2, -H2], E: [-W2, H2] },
  { S: [-W2, -24], E: [W2, -13] },
  { S: [W2, 24], E: [-W2, 34] },
  { S: [0, -H2], E: [0, H2] },
];
/** เวลา (ms) */
const GAP = 110; // ระหว่างเส้น
const GROW = 520; // โซ่หนึ่งเส้นยืดจนสุด
const SEAL_MS = (CHAINS.length - 1) * GAP + GROW;
const OUT_MS = 650;

const SCOPE_TH = { always: t('ขณะต้นเหตุอยู่บนสนาม'), turn: t('ในเทิร์นนี้'), attackStep: t('แอทแท็คสเต็ปของคู่แข่ง'), battle: t('ในการต่อสู้นี้') } as const;

type Phase = 'in' | 'idle' | 'out';

const LINES = CHAINS.map((c) => {
  const dx = c.E[0] - c.S[0];
  const dy = c.E[1] - c.S[1];
  const len0 = Math.hypot(dx, dy);
  const ux = dx / len0;
  const uy = dy / len0;
  const len = len0 + OVER * 2;
  const n = Math.floor(len / LINK);
  const rot = (Math.atan2(uy, ux) * 180) / Math.PI;
  const links = Array.from({ length: n + 1 }, (_, i) => {
    const s = i * LINK;
    return { x: c.S[0] - ux * OVER + ux * s, y: c.S[1] - uy * OVER + uy * s, frac: s / len };
  });
  return { S: c.S, rot, links };
});

export function BurstSeal({ player, empty }: { player: PlayerId; empty: boolean }) {
  // ข้อความเดียว (selector ที่คืน object ใหม่ทุกครั้ง = render วนไม่จบ)
  const want = useGame((s) => burstSealOf(s.state, db, player)?.scope ?? '');
  const fxBlocking = useGame((s) => isFxBlocking(s.fx));
  const [shown, setShown] = useState<{ scope: keyof typeof SCOPE_TH; phase: Phase; key: number } | null>(null);
  const [flash, setFlash] = useState<'sealed' | 'unsealed' | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (fxBlocking) return;
    if (want && (!shown || shown.phase === 'out')) {
      setShown({ scope: want as keyof typeof SCOPE_TH, phase: 'in', key: Date.now() });
      return;
    }
    if (want && shown && shown.scope !== want) setShown({ ...shown, scope: want as keyof typeof SCOPE_TH });
    if (!want && shown && shown.phase !== 'out') setShown({ ...shown, phase: 'out' });
  }, [want, fxBlocking, shown]);

  // จบช่วงผนึก: การ์ดบีบตัว + ช่องสั่น + ป้าย · จบช่วงปลด: การ์ดสว่างวาบ แล้วเอาออก
  useEffect(() => {
    if (!shown) return;
    const card = root.current?.parentElement;
    if (shown.phase === 'in') {
      const t = setTimeout(() => {
        card?.animate([{ transform: 'scale(1)' }, { transform: 'scale(.92,.95)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
        card?.animate([{ translate: '0 0' }, { translate: '-3px 0' }, { translate: '3px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 260, delay: 60 });
        sfx('brave');
        setFlash('sealed');
        setShown((v) => (v && v.phase === 'in' ? { ...v, phase: 'idle' } : v));
      }, SEAL_MS);
      return () => clearTimeout(t);
    }
    if (shown.phase === 'out') {
      const t = setTimeout(() => {
        card?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)', offset: 0.4 }, { filter: 'brightness(1)' }], { duration: 450 });
        setFlash('unsealed');
        setShown((v) => (v && v.phase === 'out' ? null : v));
      }, (CHAINS.length - 1) * 70 + OUT_MS);
      return () => clearTimeout(t);
    }
  }, [shown?.phase, shown?.key]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), flash === 'sealed' ? 1300 : 1000);
    return () => clearTimeout(t);
  }, [flash]);

  if (!shown && !flash) return null;
  const phase = shown?.phase;
  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-[6]" data-burst-seal={player}>
      {shown && (
        <div className={`absolute top-1/2 left-1/2 h-0 w-0 ${empty ? 'opacity-50' : ''}`} key={shown.key}>
          {LINES.map((l, ci) => {
            const start = ci * GAP;
            return (
              <div key={ci}>
                {/* ห่วงยึดที่ขอบการ์ดตรงจุดที่โซ่โผล่ */}
                <span
                  className="bs-eye"
                  style={{
                    transform: `translate(${l.S[0]}px, ${l.S[1]}px)`,
                    animation: phase === 'out' ? `bs-link-out 160ms ${ci * 70 + OUT_MS - 120}ms both` : `bs-link-in 140ms ${phase === 'in' ? start : 0}ms both`,
                  }}
                />
                {l.links.map((k, i) => (
                  <span
                    key={i}
                    className={i % 2 ? 'bs-link bs-side' : 'bs-link'}
                    style={{
                      transform: `translate(${k.x}px, ${k.y}px) rotate(${l.rot}deg)`,
                      // ยืดออกจากโคน (ขอบ) ไปปลาย · ปลด = หดจากปลายกลับเข้าโคน
                      animation:
                        phase === 'out'
                          ? `bs-link-out 90ms ${ci * 70 + Math.round((1 - k.frac) * OUT_MS)}ms both`
                          : `bs-link-in 90ms ${phase === 'in' ? start + Math.round(k.frac * GROW) : 0}ms both`,
                    }}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
      {shown && phase === 'idle' && (
        <span className="upright absolute -bottom-3 left-1/2 z-[2] -translate-x-1/2 rounded-full bg-violet-700 px-1.5 py-px text-[8px] font-bold whitespace-nowrap text-white shadow-[0_0_8px_rgba(167,139,250,0.8)]">
          {t('ผนึก · {scope}', { scope: SCOPE_TH[shown.scope] })}
        </span>
      )}
      {flash && (
        <span
          className={`upright absolute top-1/2 left-1/2 z-[3] -translate-x-1/2 -translate-y-1/2 text-[13px] font-black whitespace-nowrap ${flash === 'sealed' ? 'text-violet-100 [text-shadow:0_0_10px_#7c3aed,0_2px_0_#1e1b4b]' : 'text-emerald-100 [text-shadow:0_0_10px_#059669,0_2px_0_#022c22]'}`}
          style={{ animation: `bs-pop ${flash === 'sealed' ? 1300 : 1000}ms ease-out both` }}
        >
          {flash === 'sealed' ? 'BURST SEALED' : t('ปลดผนึก')}
        </span>
      )}
    </div>
  );
}
