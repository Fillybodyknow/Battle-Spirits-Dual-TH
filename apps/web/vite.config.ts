import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** เลขเวอร์ชันล่าสุดใน src/changelog.ts (รายการแรกของ CHANGELOG) */
function readAppVersion(): string {
  const src = readFileSync(fileURLToPath(new URL('./src/changelog.ts', import.meta.url)), 'utf8');
  const m = /version:\s*'([^']+)'/.exec(src);
  if (!m) throw new Error('หาเลขเวอร์ชันใน src/changelog.ts ไม่เจอ');
  return m[1]!;
}

/**
 * version.json = เวอร์ชันที่ deploy อยู่บนเว็บ แอปที่เปิดค้างไว้ดึงไฟล์นี้เป็นระยะเพื่อรู้ว่ามีเวอร์ชันใหม่
 * build: เขียนลง dist · dev: เสิร์ฟสด ๆ จาก changelog.ts
 */
function versionFile(): Plugin {
  return {
    name: 'bs-version-file',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split('?')[0]?.endsWith('/version.json')) return next();
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ version: readAppVersion() }));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: readAppVersion() }) });
    },
  };
}

/**
 * asset-manifest.json = รายชื่อไฟล์ทั้งหมดใน assets/ (ภาพการ์ด เสียง ฟอนต์ JS/CSS) พร้อมขนาด
 * ใช้กับ "ดาวน์โหลดข้อมูลเกมทั้งหมด" (src/gameData.ts) · เขียนหลัง build เสร็จ (ไฟล์ครบทุกตัวแล้ว)
 */
function assetManifest(): Plugin {
  let outDir = 'dist';
  return {
    name: 'bs-asset-manifest',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    writeBundle() {
      const dir = join(outDir, 'assets');
      const files = readdirSync(dir)
        .filter((f) => statSync(join(dir, f)).isFile())
        .sort()
        .map((f) => ({ path: `assets/${f}`, size: statSync(join(dir, f)).size }));
      writeFileSync(join(outDir, 'asset-manifest.json'), JSON.stringify({ version: readAppVersion(), files }));
    },
  };
}

/**
 * donate/avatars.json = รูปที่เลือกได้ในหน้า /donate/ (หน้า HTML ล้วน อ่านข้อมูลการ์ดของแอปเองไม่ได้)
 * กติกาเดียวกับ AvatarPicker (components/AccountDialog.tsx): การ์ดที่มีภาพ ไม่ใช่เมจิค · X-Rare ขึ้นก่อน
 * [{ n: รหัสการ์ด, t: ชื่อ, u: ไฟล์ภาพย่อใน dist (มีแฮช), x?: 1 = X-Rare }]
 */
function donateAvatars(): Plugin {
  return {
    name: 'bs-donate-avatars',
    apply: 'build',
    generateBundle(_, bundle) {
      // ภาพการ์ดใน bundle: ชื่อไฟล์ต้นฉบับ = รหัสการ์ด · มีทั้งภาพเต็ม (cards/) และภาพย่อ (card-thumbs/) → เอาภาพย่อ (ไม่มี = ไฟล์ที่เล็กที่สุด)
      const pic = new Map<string, { file: string; thumb: boolean; size: number }>();
      for (const f of Object.values(bundle)) {
        if (f.type !== 'asset') continue;
        const orig = ((f as { originalFileNames?: string[] }).originalFileNames ?? []).join(' ').replace(/\\/g, '/');
        const base = (f.names?.[0] ?? f.name ?? '').replace(/\.[^.]+$/, '');
        if (!/\.(webp|png|jpe?g)$/i.test(f.fileName) || !/^[A-Za-z0-9]+(-[A-Za-z0-9]+)+$/.test(base)) continue;
        const thumb = orig.includes('card-thumbs/');
        const size = typeof f.source === 'string' ? f.source.length : f.source.byteLength;
        const prev = pic.get(base);
        if (!prev || (thumb && !prev.thumb) || (thumb === prev.thumb && size < prev.size)) pic.set(base, { file: f.fileName, thumb, size });
      }
      const dataDir = fileURLToPath(new URL('../../packages/cards/data/', import.meta.url));
      const cards: { n: string; t: string; u: string; x?: 1 }[] = [];
      const seen = new Set<string>();
      // ชุดที่ยังไม่เปิดให้เล่น (ต้องตรงกับ HIDDEN_SETS ใน src/hiddenSets.ts)
      const hidden: string[] = [];
      for (const file of readdirSync(dataDir).filter((f) => f.endsWith('.json') && !f.endsWith('-deck.json') && !hidden.includes(f.replace(/.json$/, '')))) {
        const list = JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as { cardNo: string; name: string; type: string; rarity?: string }[];
        if (!Array.isArray(list)) continue;
        for (const c of list) {
          const p = pic.get(c.cardNo);
          if (!p || c.type === 'magic' || seen.has(c.cardNo)) continue;
          seen.add(c.cardNo);
          cards.push({ n: c.cardNo, t: c.name, u: p.file, ...(/^X/.test(c.rarity ?? '') ? { x: 1 as const } : {}) });
        }
      }
      cards.sort((a, b) => (b.x ?? 0) - (a.x ?? 0));
      this.emitFile({ type: 'asset', fileName: 'donate/avatars.json', source: JSON.stringify(cards) });
    },
  };
}

/**
 * หน่วย vw / vh / vmin / vmax ใน CSS → calc(N * var(--vw, 1vw)) …
 * เครื่องปกติไม่ได้ตั้งตัวแปร = ค่าเดิมทุกอย่าง · เครื่องที่เบราว์เซอร์ไม่สน meta viewport (index.html ย่อหน้าด้วย CSS zoom)
 * ตั้ง --vw ฯลฯ เป็นขนาดของหน้าเว็บ ไม่งั้นหน่วยเหล่านี้คิดจากจอจริงแล้วถูกย่อซ้ำ (หน้าไตเติล/แผงต่าง ๆ เล็กผิดสัดส่วน)
 * ข้าม @keyframes (แอนิเมชันที่วนห้ามใช้ตัวแปร CSS: การ์ดจอทำแทนไม่ได้)
 */
function viewportUnitVars() {
  const re = /(-?(?:\d+\.?\d*|\.\d+))(vw|vh|vmin|vmax)\b/g;
  type Node = { type?: string; name?: string; parent?: Node };
  // PostCSS เรียก Declaration ซ้ำกับค่าที่เพิ่งแก้ (ค่าใหม่มี 1vw ใน fallback) → จำไว้ ไม่งั้นวนไม่จบ
  const done = new WeakSet<object>();
  return {
    postcssPlugin: 'bs-viewport-unit-vars',
    Declaration(decl: Node & { value: string }) {
      if (done.has(decl) || !/\d(vw|vh|vmin|vmax)\b/.test(decl.value)) return;
      done.add(decl);
      for (let p = decl.parent; p; p = p.parent) if (p.type === 'atrule' && /keyframes$/i.test(p.name ?? '')) return;
      decl.value = decl.value.replace(re, (_, n: string, u: string) => `calc(${n} * var(--${u}, 1${u}))`);
    },
  };
}

/**
 * ย้าย CSS ของเกมไปท้าย <body>: CSS ใน <head> กั้นการวาดทั้งหน้า = ไฟล์ CSS ค้างแล้วจอดำ หน้ารอโหลด (#boot ใน index.html) ไม่ขึ้น
 * (main.tsx รอ CSS เสร็จก่อนวาด = ไม่มีจังหวะหน้าไร้สไตล์)
 */
function cssAfterBoot(): Plugin {
  return {
    name: 'bs-css-after-boot',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const links = html.match(/[ \t]*<link rel="stylesheet"[^>]*>\r?\n?/g) ?? [];
        return links.reduce((h, l) => h.split(l).join(''), html).replace('</body>', () => `${links.join('')}  </body>`);
      },
    },
  };
}

export default defineConfig({
  // GitHub Pages เสิร์ฟที่ /<repo>/ (ตั้งผ่าน VITE_BASE ใน workflow) ในเครื่องใช้ '/'
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss(), versionFile(), assetManifest(), donateAvatars(), cssAfterBoot()],
  css: { postcss: { plugins: [viewportUnitVars()] } },
  // เซิร์ฟเวอร์เกมในเครื่อง (npm run dev -w @bs/server) · ใช้เมื่อเปิด ?online=cf (src/online/server.ts)
  server: { proxy: { '/srv': { target: 'http://127.0.0.1:8790', ws: true, rewrite: (p) => p.replace(/^\/srv/, '') } } },
});
