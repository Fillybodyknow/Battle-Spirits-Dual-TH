/**
 * หน้ารายการบทเรียน (เมนู TUTORIAL ในหน้าหลัก) + ป้ายชวนเล่นสำหรับ ID ใหม่ (กดข้ามได้)
 */
import { useAccount } from '../account/account';
import { BTN, Modal } from '../components/Modal';
import { sfx } from '../sfx';
import { cardArt } from '../assets';
import { card, LESSONS } from './lessons';
import { markPrompted, startTutorial, useTutorial } from './tutorial';
import { t } from '../i18n';

/** บัญชีที่สร้างตั้งแต่วันที่มีบทเรียน = ID ใหม่ (ชวนเล่นครั้งเดียว) · บัญชีเก่าเข้าเล่นเองได้จากเมนู */
const TUTORIAL_SINCE = Date.parse('2026-11-19T00:00:00+07:00');

export function TutorialMenu({ onClose }: { onClose: () => void }) {
  const done = useTutorial((s) => s.progress.done);
  const next = LESSONS.findIndex((l) => !done.includes(l.id));
  const passed = LESSONS.filter((l) => done.includes(l.id)).length;
  const start = (id: string) => {
    sfx('click');
    if (!startTutorial(id)) return;
    markPrompted();
    onClose();
  };
  return (
    <Modal wide title={t('บทเรียนพื้นฐาน')} subtitle="TUTORIAL" onClose={onClose}>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full origin-left rounded-full bg-amber-300" style={{ width: `${(passed / LESSONS.length) * 100}%` }} />
        </div>
        <span className="text-sm font-black text-amber-200 tabular-nums">
          {passed}/{LESSONS.length}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {LESSONS.map((l, i) => {
          const ok = done.includes(l.id);
          const isNext = i === next;
          const art = l.art ? cardArt(card(l.art)) : undefined;
          return (
            <button
              key={l.id}
              type="button"
              data-lesson={l.id}
              onClick={() => start(l.id)}
              className={`group relative h-36 overflow-hidden rounded-xl bg-slate-800 text-left transition hover:-translate-y-0.5 ${isNext ? 'ring-2 ring-amber-300' : 'ring-1 ring-white/15 hover:ring-white/50'}`}
            >
              {/* ภาพการ์ดเฉพาะส่วนตัวละคร (ครึ่งบน) */}
              {art && <img src={art} alt="" draggable={false} className={`absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105 ${ok ? 'opacity-45' : ''}`} style={{ objectPosition: '50% 20%' }} />}
              <span className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent" />
              <span className={`absolute top-2 left-2 flex h-8 w-8 items-center justify-center rounded-full text-base font-black shadow ${ok ? 'bg-emerald-400 text-slate-950' : isNext ? 'bg-amber-300 text-slate-950' : 'bg-slate-900/90 text-white'}`}>{ok ? '✓' : i + 1}</span>
              {isNext && <span className="absolute top-2 right-2 rounded-full bg-amber-300 px-3 py-0.5 text-sm font-black text-slate-950">{passed ? t('เรียนต่อ') : t('เริ่ม')}</span>}
              <span className="absolute inset-x-3 bottom-2.5">
                <span className="block text-lg leading-tight font-black text-white">{l.title}</span>
                <span className="block text-[13px] leading-snug font-semibold text-slate-300">{l.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/** ID ใหม่ที่ยังไม่เคยถูกชวนเล่นบทเรียน (ชวนที่ฉากวาร์ปตอนเข้าเกม · หน้าหลักเป็นทางสำรอง) */
export function useNeedsWelcome(): boolean {
  const user = useAccount((s) => s.user);
  const prompted = useTutorial((s) => s.progress.prompted);
  const anyDone = useTutorial((s) => s.progress.done.length > 0);
  const isNew = !!user && (user.createdAt === undefined || user.createdAt >= TUTORIAL_SINCE);
  return isNew && !prompted && !anyDone;
}

/** ป้ายต้อนรับ ID ใหม่ในหน้าหลัก (ทางสำรอง: ปกติชวนที่ฉากวาร์ปแล้ว) */
export function TutorialWelcome() {
  if (!useNeedsWelcome()) return null;
  return (
    <Modal title={t('ยินดีต้อนรับนักดวลหน้าใหม่!')} subtitle="WELCOME">
      <p className="text-sm leading-relaxed text-slate-200">
        {t('เล่นบทเรียนพื้นฐานไหม? พาดูสนาม อัญเชิญสปิริต และโจมตีจนชนะ บนกระดานจริงทีละขั้น ใช้เวลาไม่กี่นาที')}
        <br />
        <span className="text-slate-400">{t('กลับมาเล่นได้ทุกเมื่อจากเมนู TUTORIAL ในหน้าหลัก')}</span>
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className={BTN.secondary} onClick={() => (sfx('click'), markPrompted())}>
          {t('ข้าม')}
        </button>
        <button
          type="button"
          className={`${BTN.primary} px-8`}
          onClick={() => {
            sfx('click');
            markPrompted();
            startTutorial(LESSONS[0]!.id);
          }}
        >
          {t('เริ่มบทเรียน')}
        </button>
      </div>
    </Modal>
  );
}
