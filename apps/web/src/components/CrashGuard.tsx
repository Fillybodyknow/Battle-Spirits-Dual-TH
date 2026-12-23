/**
 * ตัวกัน error ตอน render (error boundary) ครอบทุกหน้า: error จุดเดียวไม่ทำให้ทั้งแอปหายเป็นจอดำอีก
 * พัง = แผง "เกิดข้อผิดพลาด" · เล่นต่อ = วาดหน้าใหม่ (สถานะเกมอยู่ใน store / ห้องออนไลน์ ไม่หาย) ·
 * พังซ้ำทันทีหลังกดเล่นต่อ = แนะนำรีเฟรช / กลับหน้าหลัก · ข้อความ error จดไว้แนบกับรายงานปัญหา (crash.ts)
 * (ผู้เล่นรายงาน 86.14.0: จอดำทั้งหน้ากลางเกมบนมือถือ)
 */
import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';
import { noteCrash } from '../crash';
import { t } from '../i18n';
import { useGame } from '../store';
import { ReportButton } from './ReportDialog';
import { BTN } from './Modal';

/** กดเล่นต่อแล้วพังอีกภายในเวลานี้ = ถือว่าพังซ้ำ */
const REPEAT_MS = 5000;

type State = { error: Error | null; round: number; retriedAt: number; repeated: boolean };

export class CrashGuard extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, round: 0, retriedAt: 0, repeated: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    noteCrash(error, info.componentStack, useGame.getState().screen);
    if (this.state.retriedAt && Date.now() - this.state.retriedAt < REPEAT_MS) this.setState({ repeated: true });
    console.error('CrashGuard', error, info.componentStack);
  }

  private retry = () => {
    // key ใหม่ = ถอดคอมโพเนนต์ที่พังแล้ววาดใหม่ทั้งหมด
    this.setState((s) => ({ error: null, round: s.round + 1, retriedAt: Date.now(), repeated: false }));
  };

  private home = () => {
    const g = useGame.getState();
    // ออนไลน์: ออกจากห้องตามทางปกติ (ห้องดวล/คิวรู้ว่าเราออก) · ที่เหลือ = กลับหน้าหลัก
    try {
      if (g.online) g.onlineLeave();
      else g.setScreen('home');
    } catch {
      /* ออกไม่สำเร็จก็ยังวาดหน้าใหม่ */
    }
    this.retry();
  };

  render() {
    const { error, round, repeated } = this.state;
    if (!error) return <Fragment key={round}>{this.props.children}</Fragment>;
    const online = !!useGame.getState().online;
    return (
      <div className="fixed inset-0 z-[300] flex items-center justify-center bg-[#05040d]/95 p-6 text-white">
        <div data-touch-panel className="flex w-full max-w-xl flex-col gap-4 rounded-2xl border border-amber-300/40 bg-slate-950/95 p-6 shadow-2xl">
          <div className="text-2xl font-black text-amber-200">{t('เกิดข้อผิดพลาด')}</div>
          <p className="text-sm text-slate-300">
            {repeated
              ? t('ยังเกิดข้อผิดพลาดซ้ำ ลองรีเฟรชหน้า หรือกลับหน้าหลัก')
              : online
                ? t('หน้าจอมีปัญหาระหว่างแสดงผล เกมออนไลน์ยังอยู่ในห้อง กด "เล่นต่อ" เพื่อกลับไปที่กระดาน')
                : t('หน้าจอมีปัญหาระหว่างแสดงผล กด "เล่นต่อ" เพื่อกลับไปที่หน้าเดิม')}
          </p>
          <p className="text-xs text-slate-500">{t('ช่วยกด "แจ้งปัญหา" ด้วยครับ ระบบจะแนบรายละเอียดข้อผิดพลาดไปให้ทีมดูสาเหตุ')}</p>
          <code className="max-h-20 overflow-hidden rounded bg-black/40 px-2 py-1 text-[11px] break-all text-slate-500">{String(error.message).slice(0, 200)}</code>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ReportButton className={`${BTN.secondary} mr-auto flex items-center gap-2`} label={t('แจ้งปัญหา')} />
            <button type="button" className={BTN.ghost} onClick={this.home}>
              {online ? t('ออกจากห้อง') : t('กลับหน้าหลัก')}
            </button>
            <button type="button" className={BTN.ghost} onClick={() => location.reload()}>
              {t('รีเฟรชหน้า')}
            </button>
            <button type="button" className={BTN.primary} onClick={this.retry}>
              {t('เล่นต่อ')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
