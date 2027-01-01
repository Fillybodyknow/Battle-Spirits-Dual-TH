import { controls, db, isFxBlocking, useGame } from '../store';
import { sfx } from '../sfx';
import { t } from '../i18n';
import { CardFace } from './CardFace';
import { useCardSheet } from './CardInspector';

/**
 * รีมือก่อนเริ่มเกม (กติกาเอเทอร์นัล Ver.17.0 「初期手札の引き直しの導入」 · engine config.mulligan):
 * ผู้เริ่มก่อน → ผู้เริ่มหลัง ตัดสินใจคนละครั้ง · ตาเรา = มือ 4 ใบกลางจอ + ปุ่ม "ใช้มือนี้" / "รีมือ" (แตะการ์ด = อ่านรายละเอียด)
 * ตาคู่แข่ง = แถบกลาง (PromptBar) บอกว่ารอ · แสดงหลังฉากเปิดเกม/เลือกเริ่มก่อน-หลังจบ
 */
const NO_CARDS: string[] = [];

export function MulliganPrompt() {
  const player = useGame((s) => s.state.mulligan?.[0] ?? null);
  const online = useGame((s) => s.online);
  const replay = useGame((s) => s.replay);
  const choosing = useGame((s) => !!s.pregame && !s.pregame.chosen);
  const busy = useGame((s) => s.fx.some((f) => f.kind === 'banner' || f.kind === 'intro') || isFxBlocking(s.fx));
  const hand = useGame((s) => (player ? s.state.players[player].hand : NO_CARDS));
  const cards = useGame((s) => s.state.cards);
  const first = useGame((s) => s.state.firstPlayer);
  const mine = !!player && !replay && controls({ online }, player);
  if (!mine || choosing || busy) return null;
  const decide = (redraw: boolean) => {
    sfx(redraw ? 'whoosh' : 'click');
    useGame.getState().dispatch({ type: 'mulligan', player: player!, redraw });
  };
  return (
    <div data-mulligan className="fixed inset-0 z-[45] flex items-center justify-center bg-black/55" style={{ animation: 'fx-fade-in 0.25s ease-out both' }}>
      <div className="flex flex-col items-center gap-4">
        <div className="flex flex-col items-center" style={{ animation: 'fx-slide-up 0.35s ease-out both' }}>
          <span className="text-3xl font-black tracking-wider text-white italic [text-shadow:0_0_18px_rgba(56,189,248,0.9)]">MULLIGAN</span>
          <span className="text-sm font-semibold text-sky-200">
            {player === first ? t('คุณเริ่มก่อน') : t('คุณเริ่มหลัง')} · {t('รีมือได้ 1 ครั้ง: คืนมือทั้งหมดเข้าเด็ค สับ แล้วจั่วใหม่ {n} ใบ', { n: hand.length })}
          </span>
        </div>
        <div className="flex gap-3">
          {hand.map((id, i) => {
            const c = cards[id];
            if (!c) return null;
            return (
              <button
                key={id}
                type="button"
                data-mulligan-card={id}
                className="h-[224px] w-[160px] rounded-lg shadow-[0_0_0_2px_rgba(186,230,253,0.6),0_16px_32px_rgba(0,0,0,0.6)] transition hover:-translate-y-1.5 hover:scale-[1.03]"
                style={{ animation: `draw-rise 0.5s cubic-bezier(.2,.9,.3,1.15) ${i * 70}ms both` }}
                onClick={() => useCardSheet.setState({ id })}
                title={t('แตะเพื่อดู')}
              >
                <CardFace def={db.get(c.cardNo)} foil={c.foil} />
              </button>
            );
          })}
        </div>
        <div className="flex gap-3" style={{ animation: 'fx-slide-up 0.35s ease-out 0.3s both' }}>
          <button type="button" data-mulligan-keep className="rounded-full bg-sky-500 px-7 py-2.5 text-base font-black text-white shadow-[0_0_18px_rgba(56,189,248,0.7)] hover:bg-sky-400" onClick={() => decide(false)}>
            {t('ใช้มือนี้')}
          </button>
          <button type="button" data-mulligan-redraw className="rounded-full bg-slate-700 px-7 py-2.5 text-base font-black text-white ring-1 ring-white/30 hover:bg-slate-600" onClick={() => decide(true)}>
            {t('รีมือ')}
          </button>
        </div>
        <span className="text-xs text-slate-300">{t('แตะการ์ดเพื่ออ่านรายละเอียด')}</span>
      </div>
    </div>
  );
}
