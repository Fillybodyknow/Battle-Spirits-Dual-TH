/**
 * ไอคอนวาดด้วย SVG (แทนตัวอักษรพิเศษ/อีโมจิ ที่ฟอนต์ของบางเครื่องไม่มี เช่น Windows 7 แสดงเป็นกล่องว่าง)
 * ใช้สีตามตัวอักษร (currentColor) ขนาดตาม font-size (1em)
 */
const PATHS: Record<IconName, React.ReactNode> = {
  mail: <path d="M4.5 5.5h15A1.5 1.5 0 0 1 21 7v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7a1.5 1.5 0 0 1 1.5-1.5ZM3.5 7l8.5 6 8.5-6" />,
  gift: <path d="M4 12v8h16v-8M3 8h18v4H3V8ZM12 8v12M12 8C10 3.500 5.500 4 6.500 6.500 7 7.800 9.500 8 12 8ZM12 8c2-4.500 6.500-4 5.500-1.500C17 7.800 14.500 8 12 8Z" />,
  home: <path d="M3 11.5 12 4l9 7.5M5.5 9.5V20h5v-5.5h3V20h5V9.5" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  filter: <path d="M4 7h9m5 0h2M4 12h2m5 0h9M4 17h7m5 0h4M15.5 5a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM8.5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM13.5 15a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z" />,
  'card-one': (
    <>
      <rect x="5.5" y="3" width="13" height="18" rx="2" />
      <rect x="8.5" y="6" width="7" height="6" rx="0.5" fill="currentColor" stroke="none" />
      <path d="M8.5 15h7M8.5 18h4.5" />
    </>
  ),
  'card-all': (
    <>
      <rect x="2" y="3" width="13" height="18" rx="2" />
      <rect x="5" y="6" width="7" height="6" rx="0.5" fill="currentColor" stroke="none" />
      <path d="M5 15h7M5 18h4.5" />
      <path d="M17.5 3.5h2a2 2 0 0 1 2 2v2M21.5 10.5v3M21.5 16.5v2a2 2 0 0 1-2 2h-2" />
    </>
  ),
  sort: <path d="M4 6h4M4 11h7M4 16h10M18 5v14m-3-3.5 3 3.5 3-3.5" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 10.5v5.5M14 10.5v5.5" />,
  undo: <path d="M9 7 4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H11" />,
  restart: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.5H15" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5Z" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.8" r="0.6" fill="currentColor" />
    </>
  ),
  chain: (
    <>
      <path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l3-3a3.6 3.6 0 0 0-5.1-5.1l-1.3 1.3" />
      <path d="M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-3 3a3.6 3.6 0 0 0 5.1 5.1l1.3-1.3" />
    </>
  ),
  log: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2" />
      <path d="M9 3.5h6v2.5H9zM8.5 10.5h7M8.5 14h7M8.5 17.5h4.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  // ---------------- โหมด Solo
  back: <path d="M15 5l-7 7 7 7" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  book: (
    <>
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
      <path d="M12 6.5v13" />
    </>
  ),
  cap: (
    <>
      <path d="M2.5 9.5L12 5l9.5 4.5L12 14z" />
      <path d="M6.5 11.5v4c1.5 1.5 3.5 2.2 5.5 2.2s4-.7 5.5-2.2v-4M21.5 9.5v5" />
    </>
  ),
  swords: (
    <>
      <path d="M4 4l9.5 9.5M4 4h3.5L15 11.5M4 4v3.5L11.5 15" />
      <path d="M20 4l-9.5 9.5M20 4h-3.5M20 4v3.5" />
      <path d="M8 16l-3 3M16 16l3 3M7 14l3 3M17 14l-3 3" />
    </>
  ),
  /** อิมาจินบนสนาม: ความสามารถ "เมื่อโจมตี" */
  sword: (
    <>
      <path d="M20 4l-1.5 4.5-8 8-3-3 8-8L20 4Z" />
      <path d="M5.5 13.5l5 5M8 16l-4 4" />
    </>
  ),
  /** อิมาจินบนสนาม: ความสามารถ "เมื่อป้องกัน" */
  shield: <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-2.5Z" />,
  /** อิมาจินบนสนาม: ไม่รับผลเอฟเฟกต์ (Shield) */
  armor: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-2.5Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  /** ป้ายประกาศ */
  megaphone: <path d="M4 10v4h3l9 4.5v-13L7 10H4ZM7.5 14l1.5 5.5h2.5L10 15.2M19 9.5a3.5 3.5 0 0 1 0 5" />,
  flag: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4.5c3-1.5 5 1.5 8 0s4-1 4-1v8s-1-.5-4 1-5-1.5-8 0" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  download: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
  // กล่องแชต (ช่องทางคอมมูนิตี้)
  chat: (
    <>
      <path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5h0a2 2 0 0 1-2-2z" />
      <path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" />
    </>
  ),
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z" />,
  // เต็มจอ: มุมสี่ด้านชี้ออก · ออกจากเต็มจอ: มุมชี้เข้า
  fullscreen: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  'fullscreen-exit': <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />,
  // เพื่อน: คนสองคน
  friends: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 19.5a6 6 0 0 1 12 0" />
      <path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.2a6 6 0 0 1 3.5 5.3" />
    </>
  ),
  // ห้องดวล: คัดลอกรหัส / ชวนเพื่อน (คน + บวก) / ออกจากห้อง (ประตู + ลูกศร)
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11.5" rx="2" />
      <path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v.5" />
    </>
  ),
  invite: (
    <>
      <circle cx="9.5" cy="8.5" r="3.5" />
      <path d="M3 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" />
    </>
  ),
  exit: <path d="M13.5 4H6a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 6 20h7.5M10 12h10.5M16.5 8l4 4-4 4" />,
  // เสียง: ลำโพง + คลื่น · ปิดเสียง: ลำโพง + กากบาท (แทนอีโมจิ 🔊 ที่เป็นกล่องว่างบน Windows 7)
  volume: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  // แจ้งปัญหา: สามเหลี่ยมเตือน (ธง = ยอมแพ้)
  alert: (
    <>
      <path d="M12 4 3 19.5h18z" />
      <path d="M12 10v4.5M12 17h.01" />
    </>
  ),
};

export type IconName = 'copy' | 'invite' | 'exit' | 'home' | 'settings' | 'card-one' | 'card-all' | 'filter' | 'sort' | 'trash' | 'undo' | 'restart' | 'globe' | 'info' | 'chain' | 'log' | 'eye' | 'back' | 'book' | 'cap' | 'swords' | 'sword' | 'shield' | 'armor' | 'megaphone'
  | 'mail' | 'gift' | 'flag' | 'lock' | 'check' | 'star' | 'chevron' | 'close' | 'download' | 'chat' | 'alert' | 'fullscreen' | 'fullscreen-exit' | 'friends' | 'volume' | 'mute';

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}
