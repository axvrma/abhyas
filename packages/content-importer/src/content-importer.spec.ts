import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildMasterSeedDataset,
  parseCsvRows,
  resolveCanonicalSlug,
} from './index.js';

describe('Content Importer & Normalizer', () => {
  it('deduplicates cross-source problems without false-merging numbered variants', () => {
    expect(resolveCanonicalSlug('Number Of Islands Easy')).toBe('number-of-islands');
    expect(resolveCanonicalSlug('Number of Islands')).toBe('number-of-islands');
    expect(resolveCanonicalSlug('Word Search')).toBe('word-search');
    expect(resolveCanonicalSlug('Word Search II')).toBe('word-search-ii');
    expect(resolveCanonicalSlug('Meeting Rooms I')).toBe('meeting-rooms-i');
    expect(resolveCanonicalSlug('Meeting Rooms I I')).toBe('meeting-rooms-ii');
  });

  it('imports supplied source-material cleanly with Day 79 gap, 28 patterns, 14 weeks, and Google 20', () => {
    const root = resolve(import.meta.dirname, '../../..');
    const dayWiseCsv = readFileSync(resolve(root, 'source-material/curriculum-sheet.csv'), 'utf8');
    const grokkingReadmeMd = readFileSync(
      resolve(root, 'source-material/grokking-patterns-readme.md'),
      'utf8',
    );
    const grokkingRevisionMd = readFileSync(
      resolve(root, 'source-material/grokking-revision.md'),
      'utf8',
    );

    const dataset = buildMasterSeedDataset({
      dayWiseCsv,
      grokkingReadmeMd,
      grokkingRevisionMd,
    });

    expect(dataset.days.length).toBe(89);
    const day79 = dataset.days.find((d) => d.dayNumber === 79);
    expect(day79?.isGap).toBe(true);
    expect(dataset.patterns.length).toBe(28);
    expect(dataset.patterns.find((p) => p.number === 27)?.isConventionalPattern).toBe(false);
    expect(dataset.patterns.find((p) => p.number === 28)?.isConventionalPattern).toBe(false);
    expect(dataset.weeklyRoadmap.length).toBe(14);
    expect(dataset.weeklyRoadmap.find((w) => w.weekNumber === 14)?.isSupplemental).toBe(true);
    expect(dataset.googleCollection.length).toBe(20);
    expect(dataset.concepts.length).toBe(19);
    expect(dataset.audit.mergedDuplicates).toBeGreaterThan(15);

    const islands = dataset.problems.find((p) => p.slug === 'number-of-islands');
    expect(islands).toBeDefined();
    expect(islands?.platformLinks.some((l) => l.url.includes('number-of-islands'))).toBe(true);
  });

  it('parses generic CSV rows for user imports', () => {
    const rows = parseCsvRows('Title,URL,Difficulty\nTwo Sum,https://leetcode.com/problems/two-sum/,Easy');
    expect(rows).toHaveLength(1);
    expect(rows[0].Title).toBe('Two Sum');
  });
});
