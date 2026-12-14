# ใบสั่งงานผู้แปลการ์ด (agent) · Translator brief

You translate Battle Spirits card text Thai → English for this repo. Accuracy and consistency matter more than speed: a wrong word can change a game rule.

## Read first (fully)
1. `docs/plans/i18n-english/style-guide.md` — MANDATORY. Section 1 sentence patterns (rule-critical), **section 1b standard phrases** (use them verbatim), section 2 headers, section 3 terms. Official English card wording wins: opponent's cards = "opposing", "นอกมือ" = Removed Zone, "แอทแท็คสเต็ปของผู้เล่นทุกคน" = (Either Attack Step), "สามารถ X" (player choice) = "You can X", "สามารถ X, เพื่อ Y" = "You can X to Y." (never "and").
2. `docs/plans/i18n-english/samples.md` — reference translations; match their style.
3. `apps/web/src/i18n/en/families.ts` — glossary. Family/team names inside `[…]` and summon-condition texts MUST use these exact English names.
4. Existing translations `apps/web/src/i18n/cards/*.json` — when a Thai card name you need (your own card, or a card quoted inside effect text) already has an English name there (match the `th` field), REUSE it exactly. Search with grep.

## Worksheets → output
Worksheets are in `C:/Users/saracho/AppData/Local/Temp/claude/dacdad85dac8e834/fbe00fa1-3776-4bae-94f4-f155450f1c9f/scratchpad/i18ncards/<unit>.sheet.json` (array of {cardNo, type, th, family, summonCondition?, effects:[{levels?, keyword?, timing?, side?, braved?, text}]}).
For each worksheet `<unit>.sheet.json` write `apps/web/src/i18n/cards/<unit>.json` (e.g. `bs07.p1.sheet.json` → `bs07.p1.json`):
```json
{ "BS31-C073": { "th": "<exact Thai name>", "name": "<English name>", "effects": ["<English of effects[0].text>", "..."] } }
```
- `effects[i]` = translation of `effects[i].text` only — same count, same order (empty array if none). Do not add [LV] badges or the `keyword` field's keyword (the app draws them); headers that are inside the Thai text ("[รวมร่าง]", "เมื่อสปิริตนี้โจมตี:", "Flash …:", "Burst conditions") are translated in place per section 2.
- Copy `th` exactly from the worksheet (safest: build the JSON with a small .cjs merge script that reads the worksheet; never `node -e` with backticks or `$`).
- Names: restore the transliterated part to its likely original spelling (katakana-English / romaji), translate Thai-meaning epithets; keep hyphens/dots. Use "The SengokuPrincess X" for เซ็นโงคุฮิเมะ. Note every name you're unsure of.
- No Thai characters in `name`/`effects`. Plain ASCII punctuation. Identical Thai sentences → identical English.

## Verify
`cd /c/my_project/Battle-Spirits-Dual-TH && node scripts/i18n-cards.mjs check <set>` (set = the part before the first dot, e.g. bs07). Fix every ERROR in YOUR cards. Review each warn on your cards: fix real mistranslations (missing number / "You can" / "to" / [family]); a warn is OK only when the style guide explains it. Other agents may be writing other parts of the same set in parallel — ignore their cards. Edit only your output files. No commit, no dev server.

## Final report (short)
Counts per unit, remaining warns with one-line justification, uncertain names (Thai → English → alternatives), and any Thai pattern not covered by the style guide with how you translated it.
