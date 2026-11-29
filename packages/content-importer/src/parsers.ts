import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { Difficulty, ResourceType } from '@abhyas/shared-types';
import {
  cleanDisplayTitle,
  normalizePlatformUrl,
  parseDifficultyAndTitle,
  resolveCanonicalSlug,
} from './normalizer.js';

export interface ParsedImportCandidate {
  rowIndex: number;
  raw: Record<string, unknown>;
  title: string;
  canonicalSlug: string;
  difficulty: Difficulty;
  url?: string;
  notes?: string;
  patternHint?: string;
  conceptHint?: string;
  resourceType?: ResourceType;
  warning?: string;
}

export function parseCsvRows(content: string): Record<string, string>[] {
  const records = parse(content, {
    columns: false,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as string[][];

  if (records.length === 0) return [];
  const headers = records[0].map((h, i) => (h ? h.trim() : `col_${i}`));
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < records.length; i++) {
    const row: Record<string, string> = {};
    records[i].forEach((val, idx) => {
      row[headers[idx] ?? `col_${idx}`] = val ?? '';
    });
    rows.push(row);
  }
  return rows;
}

export async function parseXlsxBuffer(buffer: Buffer | Uint8Array): Promise<Record<string, string>[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const rows: Record<string, string>[] = [];
  let headers: string[] = [];

  sheet.eachRow((row, rowNumber) => {
    const values = (row.values as Array<unknown>).slice(1).map((v) => String(v ?? '').trim());
    if (rowNumber === 1) {
      headers = values.map((h, idx) => h || `col_${idx}`);
    } else {
      const obj: Record<string, string> = {};
      values.forEach((val, idx) => {
        obj[headers[idx] ?? `col_${idx}`] = val;
      });
      if (Object.values(obj).some((v) => v.length > 0)) {
        rows.push(obj);
      }
    }
  });

  return rows;
}

export function extractYouTubeInfo(rawUrl: string): {
  isYouTube: boolean;
  videoId?: string;
  playlistId?: string;
  type: ResourceType;
} {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const videoId = u.pathname.replace(/^\//, '').split('/')[0];
      return { isYouTube: true, videoId, type: 'YOUTUBE_VIDEO' };
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const videoId = u.searchParams.get('v') ?? undefined;
      const playlistId = u.searchParams.get('list') ?? undefined;
      if (playlistId && !videoId) {
        return { isYouTube: true, playlistId, type: 'YOUTUBE_PLAYLIST' };
      }
      return {
        isYouTube: true,
        videoId,
        playlistId,
        type: playlistId && !videoId ? 'YOUTUBE_PLAYLIST' : 'YOUTUBE_VIDEO',
      };
    }
  } catch {
    // ignore invalid url
  }
  return { isYouTube: false, type: 'ARTICLE' };
}

export function normalizeGenericRows(
  rows: Record<string, unknown>[],
  columnMap?: { title?: string; url?: string; difficulty?: string; pattern?: string; concept?: string; notes?: string },
): ParsedImportCandidate[] {
  const candidates: ParsedImportCandidate[] = [];

  rows.forEach((raw, idx) => {
    const keys = Object.keys(raw);
    const titleKey =
      columnMap?.title ||
      keys.find((k) => /title|problem|name|topic|concept/i.test(k)) ||
      keys[0];
    const urlKey = columnMap?.url || keys.find((k) => /url|link|href/i.test(k));
    const diffKey = columnMap?.difficulty || keys.find((k) => /diff|level/i.test(k));
    const patternKey = columnMap?.pattern || keys.find((k) => /pattern|category/i.test(k));
    const conceptKey = columnMap?.concept || keys.find((k) => /concept|topic|tag/i.test(k));
    const notesKey = columnMap?.notes || keys.find((k) => /note|desc|summary/i.test(k));

    const rawTitle = String(raw[titleKey] ?? '').trim();
    if (!rawTitle) {
      candidates.push({
        rowIndex: idx + 1,
        raw,
        title: '',
        canonicalSlug: '',
        difficulty: 'UNKNOWN',
        warning: 'Missing title column value — row skipped unless mapped.',
      });
      return;
    }

    const parsedTitle = parseDifficultyAndTitle(rawTitle);
    const title = cleanDisplayTitle(parsedTitle.title);
    const rawUrl = urlKey ? String(raw[urlKey] ?? '').trim() : '';
    const url = rawUrl ? normalizePlatformUrl(rawUrl) ?? rawUrl : undefined;

    let difficulty = parsedTitle.difficulty;
    if (diffKey && raw[diffKey]) {
      const d = String(raw[diffKey]).trim().toUpperCase();
      if (d === 'EASY' || d === 'MEDIUM' || d === 'HARD') difficulty = d;
    }

    const yt = url ? extractYouTubeInfo(url) : { isYouTube: false, type: 'ARTICLE' as ResourceType };

    candidates.push({
      rowIndex: idx + 1,
      raw,
      title,
      canonicalSlug: resolveCanonicalSlug(title, url),
      difficulty,
      url,
      patternHint: patternKey ? String(raw[patternKey] ?? '').trim() || undefined : undefined,
      conceptHint: conceptKey ? String(raw[conceptKey] ?? '').trim() || undefined : undefined,
      notes: notesKey ? String(raw[notesKey] ?? '').trim() || undefined : undefined,
      resourceType: yt.isYouTube ? yt.type : undefined,
      warning: !url ? 'No URL provided in source row.' : undefined,
    });
  });

  return candidates;
}

export function parseMarkdownOrTextImport(text: string): ParsedImportCandidate[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('```'));

  const rows: Record<string, unknown>[] = [];
  for (const line of lines) {
    const cleaned = line.replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '').trim();
    if (!cleaned || cleaned.startsWith('#')) continue;
    const linkMatch = cleaned.match(/\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      rows.push({ title: linkMatch[1].trim(), url: linkMatch[2].trim() });
    } else {
      const urlMatch = cleaned.match(/(https?:\/\/\S+)/);
      if (urlMatch) {
        const title = cleaned.replace(urlMatch[1], '').replace(/[—–|-]+$/, '').trim() || urlMatch[1];
        rows.push({ title, url: urlMatch[1] });
      } else {
        rows.push({ title: cleaned });
      }
    }
  }
  return normalizeGenericRows(rows);
}

export function validateGoogleSheetExportUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname !== 'docs.google.com') return null;
    const match = u.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!match) return null;
    const gid = u.searchParams.get('gid') || '0';
    return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv&gid=${gid}`;
  } catch {
    return null;
  }
}
