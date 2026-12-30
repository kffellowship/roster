#!/usr/bin/env node
/**
 * Encrypt the private Google Sheet CSV URL (+ small-group message template +
 * pre-fetched RCUV Bible verses) into data/hidden.enc.json.
 * Zero plaintext URL or verses are ever committed to Git.
 * Zero external dependencies — uses built-in Node.js modules only.
 *
 * Usage:
 *   node scripts/sync_hidden.mjs
 *   node scripts/sync_hidden.mjs --no-bible
 *   node scripts/sync_hidden.mjs --out data/hidden.enc.json
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const DEFAULT_OUT = path.resolve('data/hidden.enc.json');
const PBKDF2_ITER = 150000;

const DEFAULT_TEMPLATE = {
  yangguangTitle: '揚光（總數=導師助導+團友）',
  yangguangGroups: [
    'Ah-Me Go（TK鈴 )：',
    'All in（祥安俊）：',
    'Sunsaid（碩靖晴）：'
  ],
  missionTitle: '使命（總數=導師助導+團友）',
  missionGroups: [
    'GU（VerHC）：',
    'River（航糕）：',
    '凡星（輝立）：'
  ],
  divider: '----------------------------------------------------------',
  announcements: ['宣傳/報告：', '1. ', '2. ', '3. ', '4. '],
  morningGroups: ['早上小組（組名 時間）', '101（使命）：', '102（揚光）：']
};

const BIBLE_BOOK_MAP = {
  創世記: 'GEN', 創: 'GEN', 出埃及記: 'EXO', 出: 'EXO', 利未記: 'LEV', 利: 'LEV',
  民數記: 'NUM', 民: 'NUM', 申命記: 'DEU', 申: 'DEU', 約書亞記: 'JOS', 書: 'JOS',
  士師記: 'JDG', 士: 'JDG', 路得記: 'RUT', 得: 'RUT', 撒母耳記上: '1SA', 撒上: '1SA',
  撒母耳記下: '2SA', 撒下: '2SA', 列王紀上: '1KI', 王上: '1KI', 列王紀下: '2KI', 王下: '2KI',
  歷代志上: '1CH', 代上: '1CH', 歷代志下: '2CH', 代下: '2CH', 以斯拉記: 'EZR', 拉: 'EZR',
  尼希米記: 'NEH', 尼: 'NEH', 以斯帖記: 'EST', 斯: 'EST', 約伯記: 'JOB', 伯: 'JOB',
  詩篇: 'PSA', 詩: 'PSA', 箴言: 'PRO', 箴: 'PRO', 傳道書: 'ECC', 傳: 'ECC',
  雅歌: 'SNG', 歌: 'SNG', 以賽亞書: 'ISA', 賽: 'ISA', 耶利米書: 'JER', 耶: 'JER',
  耶利米哀歌: 'LAM', 哀: 'LAM', 以西結書: 'EZK', 結: 'EZK', 但以理書: 'DAN', 但: 'DAN',
  何西阿書: 'HOS', 何: 'HOS', 約珥書: 'JOL', 珥: 'JOL', 阿摩司書: 'AMO', 摩: 'AMO',
  俄巴底亞書: 'OBA', 俄: 'OBA', 約拿書: 'JON', 拿: 'JON', 彌迦書: 'MIC', 彌: 'MIC',
  那鴻書: 'NAM', 鴻: 'NAM', 哈巴谷書: 'HAB', 哈: 'HAB', 西番雅書: 'ZEP', 番: 'ZEP',
  哈該書: 'HAG', 該: 'HAG', 撒迦利亞書: 'ZEC', 亞: 'ZEC', 瑪拉基書: 'MAL', 瑪: 'MAL',
  馬太福音: 'MAT', 太: 'MAT', 馬可福音: 'MRK', 可: 'MRK', 路加福音: 'LUK', 路: 'LUK',
  約翰福音: 'JHN', 約: 'JHN', 使徒行傳: 'ACT', 徒: 'ACT', 羅馬書: 'ROM', 羅: 'ROM',
  哥林多前書: '1CO', 林前: '1CO', 哥林多後書: '2CO', 林後: '2CO', 加拉太書: 'GAL', 加: 'GAL',
  以弗所書: 'EPH', 弗: 'EPH', 腓立比書: 'PHP', 腓: 'PHP', 歌羅西書: 'COL', 西: 'COL',
  帖撒羅尼迦前書: '1TH', 帖前: '1TH', 帖撒羅尼迦後書: '2TH', 帖後: '2TH',
  提摩太前書: '1TI', 提前: '1TI', 提摩太後書: '2TI', 提後: '2TI', 提多書: 'TIT', 多: 'TIT',
  腓利門書: 'PHM', 門: 'PHM', 希伯來書: 'HEB', 來: 'HEB', 雅各書: 'JAS', 雅: 'JAS',
  彼得前書: '1PE', 彼前: '1PE', 彼得後書: '2PE', 彼後: '2PE',
  約翰一書: '1JN', 約一: '1JN', 約翰二書: '2JN', 約二: '2JN', 約翰三書: '3JN', 約三: '3JN',
  猶大書: 'JUD', 猶: 'JUD', 啟示錄: 'REV', 啟: 'REV'
};

function parseArgs(argv) {
  const args = {
    outPath: DEFAULT_OUT,
    sheetUrl: null,
    fetchBible: true,
    jsonStdin: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' && argv[i + 1]) args.outPath = path.resolve(argv[++i]);
    else if (a === '--sheet-url' && argv[i + 1]) args.sheetUrl = argv[++i];
    else if (a === '--no-bible') args.fetchBible = false;
    else if (a === '--json-stdin') args.jsonStdin = true;
  }
  return args;
}

function normalizeSheetCsvUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) throw new Error('網址不可為空。');
  if (!/^https:\/\//i.test(trimmed)) {
    throw new Error('請輸入有效的 https:// Google Sheet 網址。');
  }
  if (trimmed.includes('/export?') || trimmed.includes('output=csv')) {
    return trimmed;
  }
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) {
    throw new Error('無法辨識 Google Sheet ID，請確認網址格式。');
  }
  const sheetId = idMatch[1];
  const gidMatch = trimmed.match(/[#?&]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : '0';
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

function parseCsvText(text) {
  const cleaned = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function extractBibleRefs(csvText) {
  const csvRows = parseCsvText(csvText);
  const refs = new Set();
  for (const r of csvRows) {
    const code = String(r[0] ?? '').replace(/^\uFEFF/, '').trim();
    if (!code || !/^\d{4}[-_\/]?\d{1,2}[A-Za-z0-9-]*$/.test(code)) continue;
    const ref = String(r[3] ?? '').trim(); // Column D: 主題經文
    if (ref && ref !== '-') refs.add(ref);
  }
  return Array.from(refs);
}

function normalizeRefKey(refStr) {
  return String(refStr || '').replace(/[\s　]+/g, '').trim();
}

function parseBibleRef(refStr) {
  const cleaned = String(refStr || '').replace(/\s+/g, ' ').trim();
  const m = cleaned.match(/^([\u4e00-\u9fff]+)\s*(\d+)\s*[:：]\s*(\d+)(?:\s*[-–—~～]\s*(\d+))?/);
  if (!m) return null;
  const bookName = m[1].trim();
  const code = BIBLE_BOOK_MAP[bookName];
  if (!code) return null;
  const chapter = Number(m[2]);
  const startVerse = Number(m[3]);
  const endVerse = m[4] ? Number(m[4]) : startVerse;
  return { code, chapter, startVerse, endVerse, bookName };
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const chapterCache = new Map();

async function fetchChapterHtml(url) {
  if (chapterCache.has(url)) return chapterCache.get(url);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; kffellowship-roster-sync/1.0)' }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  chapterCache.set(url, html);
  return html;
}

function extractVersesFromHtml(html, code, chapter, startVerse, endVerse) {
  // Exact RCUV HTML format: <b>6</b><span>...</span> (inline <i>...</i> allowed)
  const lines = [];
  for (let v = startVerse; v <= endVerse; v++) {
    const re = new RegExp(`<b>\\s*${v}\\s*<\\/b>\\s*<span>([\\s\\S]*?)<\\/span>`, 'i');
    const m = html.match(re);
    if (m && m[1]) {
      const cleaned = stripTags(m[1]).trim();
      if (cleaned) lines.push(`${v} ${cleaned}`);
    }
  }
  return lines.join('\n');
}

async function fetchRcuvVerses(refs) {
  const verses = {};
  let okCount = 0;
  for (const ref of refs) {
    const parsed = parseBibleRef(ref);
    if (!parsed) {
      console.log(`  ⚠️ 略過無法解析的經文格式：${ref}`);
      continue;
    }
    const url = `https://rcuv.hkbs.org.hk/RCUV2/${parsed.code}/${parsed.chapter}/`;
    try {
      const html = await fetchChapterHtml(url);
      const text = extractVersesFromHtml(
        html,
        parsed.code,
        parsed.chapter,
        parsed.startVerse,
        parsed.endVerse
      );
      if (text) {
        verses[normalizeRefKey(ref)] = { ref, text, url };
        okCount += 1;
        console.log(`  ✅ 已抓取：${ref}`);
      } else {
        verses[normalizeRefKey(ref)] = { ref, text: '', url };
        console.log(`  ⚠️ 未能抽出經文內文（保留連結）：${ref}`);
      }
    } catch (err) {
      verses[normalizeRefKey(ref)] = { ref, text: '', url };
      console.log(`  ⚠️ 抓取失敗（${err.message}）：${ref}`);
    }
  }
  console.log(`經文預抓完成：成功抽出全文 ${okCount} / ${refs.length} 段。`);
  return verses;
}

function promptLine(rl, promptText) {
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      resolve(answer);
    });
  });
}

function promptPasswordHidden(promptText) {
  return new Promise((resolve) => {
    process.stdout.write(promptText);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
      stdin.setRawMode(true);
    }
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.removeListener('data', onData);
          if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
            stdin.setRawMode(Boolean(wasRaw));
          }
          stdin.pause();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
            stdin.setRawMode(Boolean(wasRaw));
          }
          process.stdout.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

function encryptPayload(payloadObj, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(
    Buffer.from(passphrase, 'utf8'),
    salt,
    PBKDF2_ITER,
    32,
    'sha256'
  );
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    alg: 'PBKDF2-SHA256-AES-256-GCM',
    iter: PBKDF2_ITER,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    ct: Buffer.concat([encrypted, tag]).toString('base64')
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let rawUrl = args.sheetUrl || '';
  let passphrase = '';

  if (args.jsonStdin) {
    const input = JSON.parse(fs.readFileSync(0, 'utf8'));
    rawUrl = input.sheetUrl || '';
    passphrase = input.passphrase || '';
  } else {
    if (!rawUrl) {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: Boolean(process.stdin.isTTY)
      });
      rawUrl = await promptLine(rl, '請貼上「團契及週策輪值」分頁完整網址（含 #gid=...）：');
      rl.close();
    }
    passphrase = await promptPasswordHidden('請輸入同工共用密碼（輸入時不會顯示）：');
    const confirm = await promptPasswordHidden('請再次輸入密碼確認：');
    if (passphrase !== confirm) {
      throw new Error('兩次密碼不一致，已取消。');
    }
  }

  const csvUrl = normalizeSheetCsvUrl(rawUrl);
  if (!passphrase || passphrase.length < 4) {
    throw new Error('密碼長度至少需要 4 個字元。');
  }

  let verses = {};
  if (args.fetchBible) {
    console.log('正在讀取試算表以預抓主題經文...');
    try {
      const res = await fetch(csvUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const csvText = await res.text();
      if (/^\s*<!DOCTYPE html/i.test(csvText)) {
        throw new Error('試算表回傳登入頁面，請先設為「知道連結的任何人可檢視」。');
      }
      const refs = extractBibleRefs(csvText);
      console.log(`找到 ${refs.length} 段經文引用，開始從 rcuv.hkbs.org.hk 預抓...`);
      verses = await fetchRcuvVerses(refs);
    } catch (err) {
      console.log(`⚠️ 預抓經文時略過（${err.message}），仍會正常加密網址。`);
    }
  }

  const now = new Date();
  const updated = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
  const envelope = encryptPayload(
    { updated, sheetUrl: csvUrl, template: DEFAULT_TEMPLATE, verses },
    passphrase
  );

  fs.mkdirSync(path.dirname(args.outPath), { recursive: true });
  fs.writeFileSync(args.outPath, JSON.stringify(envelope, null, 2) + '\n', 'utf8');
  console.log(`✅ 已加密並寫入：${args.outPath}`);
}

main().catch((err) => {
  console.error('❌ 執行失敗：', err.message);
  process.exit(1);
});
