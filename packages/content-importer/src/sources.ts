import { parse } from 'csv-parse/sync';
import { Difficulty, IngestionAuditReport, PlatformLink } from '@abhyas/shared-types';
import {
  cleanDisplayTitle,
  detectPlatformName,
  extractMarkdownLinks,
  normalizePlatformUrl,
  parseDifficultyAndTitle,
  resolveCanonicalSlug,
  slugify,
} from './normalizer.js';

export interface SeedDayItem {
  title: string;
  canonicalSlug?: string;
  difficulty: Difficulty;
  sourceDifficultyRaw?: string;
  itemType: 'PROBLEM' | 'THEORY';
  orderIndex: number;
  sourceStatus?: string;
  originalUrl?: string;
}

export interface SeedDayUnit {
  dayNumber: number;
  title: string;
  phaseLabel: string;
  isGap: boolean;
  items: SeedDayItem[];
}

export interface SeedPatternEntry {
  number: number;
  slug: string;
  title: string;
  originalTitle: string;
  isConventionalPattern: boolean;
  description: string;
  usage: string;
  items: Array<{
    orderIndex: number;
    rawLine: string;
    title: string;
    canonicalSlug?: string;
    itemType: 'PROBLEM' | 'INTRO' | 'THEORY';
    difficulty: Difficulty;
    sourceDifficultyRaw?: string;
    links: PlatformLink[];
    needsReview: boolean;
  }>;
}

export interface SeedConceptModule {
  slug: string;
  title: string;
  category: 'FOUNDATION' | 'DATA_STRUCTURE' | 'ALGORITHM' | 'SUPPLEMENTARY';
  orderIndex: number;
  summary: string;
  whatItIs: string;
  whyItMatters: string;
  whenToUse: string;
  recognitionSignals: string;
  whenNotToUse: string;
  walkthrough: string;
  pseudocode: string;
  jsTemplate: string;
  tsTemplate: string;
  timeComplexity: string;
  spaceComplexity: string;
  commonMistakes: string;
  edgeCases: string;
  prerequisites: string[];
  relatedProblemSlugs: string[];
}

export interface CanonicalProblemSeed {
  slug: string;
  canonicalTitle: string;
  aliases: Array<{ alias: string; source: string }>;
  difficulty: Difficulty;
  sourceDifficultyRaw?: string;
  primaryPatternNumber?: number;
  patternNumbers: number[];
  conceptSlugs: string[];
  primaryUrl?: string;
  platformLinks: PlatformLink[];
  sourceOrigin: string;
  needsReview: boolean;
  notes?: string;
}

export function getPhaseForDay(day: number): string {
  if (day <= 6) return 'Days 1–6: Programming fundamentals, arrays, matrices and strings';
  if (day <= 12) return 'Days 7–12: Recursion and backtracking';
  if (day <= 15) return 'Days 13–15: Searching and sorting';
  if (day <= 23) return 'Days 15–23: Stacks, queues and linked lists';
  if (day <= 36) return 'Days 24–36: Generic trees, binary trees and binary search trees';
  if (day <= 46) return 'Days 37–46: Hash maps, heaps and sliding windows';
  if (day <= 49) return 'Days 47–49: Graph fundamentals';
  if (day <= 59) return 'Days 50–59: Dynamic programming and advanced backtracking';
  if (day <= 64) return 'Days 60–64: Bit manipulation';
  if (day <= 74) return 'Days 65–74: Advanced dynamic programming';
  if (day <= 81) return 'Days 75–81: Advanced graph algorithms';
  return 'Days 82–89: Interview problem patterns and advanced array algorithms';
}

const THEORY_TITLES = new Set([
  'string theory',
  'time and space theory',
  'hashmap introduction',
  'introduction to heap',
  'iterable and iterator',
]);

export function parseDayWiseCurriculumCsv(csvContent: string): {
  days: SeedDayUnit[];
  inconsistencies: string[];
  rawCount: number;
} {
  const rows = parse(csvContent, {
    columns: false,
    skip_empty_lines: false,
    relax_column_count: true,
    trim: false,
  }) as string[][];

  const daysMap = new Map<number, SeedDayUnit>();
  const inconsistencies: string[] = [];
  let currentDay: number | null = null;
  let rawCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const colDay = (row[0] ?? '').trim();
    const colProblem = (row[1] ?? '').trim();
    const colStatus = (row[2] ?? '').trim();
    const colUrl = (row[5] ?? '').trim();

    if (colDay) {
      const m = colDay.match(/^Day\s+(\d+)$/i);
      if (m) {
        currentDay = Number(m[1]);
        if (!daysMap.has(currentDay)) {
          daysMap.set(currentDay, {
            dayNumber: currentDay,
            title: `Day ${currentDay}`,
            phaseLabel: getPhaseForDay(currentDay),
            isGap: false,
            items: [],
          });
        }
        if (colProblem) {
          inconsistencies.push(
            `Source A row ${i + 1}: Day ${currentDay} header shares row with problem "${colProblem}" — normalized cleanly.`,
          );
        }
      }
    }

    if (!colProblem || currentDay === null) continue;
    rawCount += 1;
    const unit = daysMap.get(currentDay)!;
    const parsed = parseDifficultyAndTitle(colProblem);
    const cleaned = cleanDisplayTitle(parsed.title);
    const normalizedUrl = colUrl ? normalizePlatformUrl(colUrl) ?? undefined : undefined;
    const isTheory = THEORY_TITLES.has(cleaned.toLowerCase());

    // Note Day 15 overlap explicitly
    if (currentDay === 15 && unit.items.length === 0) {
      unit.phaseLabel = 'Days 13–15: Searching and sorting (transitions into Stacks on Day 15)';
    }

    unit.items.push({
      title: cleaned,
      canonicalSlug: isTheory ? undefined : resolveCanonicalSlug(cleaned, normalizedUrl),
      difficulty: parsed.difficulty,
      sourceDifficultyRaw: parsed.sourceDifficultyRaw,
      itemType: isTheory ? 'THEORY' : 'PROBLEM',
      orderIndex: unit.items.length + 1,
      sourceStatus: colStatus || undefined,
      originalUrl: normalizedUrl,
    });
  }

  // Insert explicit documented gap for Day 79
  if (!daysMap.has(79)) {
    daysMap.set(79, {
      dayNumber: 79,
      title: 'Day 79 — Documented Source Gap',
      phaseLabel: getPhaseForDay(79),
      isGap: true,
      items: [],
    });
    inconsistencies.push('Source A: Day 79 is missing from the supplied spreadsheet export — preserved as an editable gap.');
  }

  const days = Array.from(daysMap.values()).sort((a, b) => a.dayNumber - b.dayNumber);
  return { days, inconsistencies, rawCount };
}

const EXACT_28_PATTERN_NAMES: Record<number, string> = {
  1: 'Two Pointers',
  2: 'Fast and Slow Pointers',
  3: 'Sliding Window',
  4: 'Merge Intervals',
  5: 'Cyclic Sort',
  6: 'In-place Reversal of a Linked List',
  7: 'Stack',
  8: 'Monotonic Stack',
  9: 'Hash Maps',
  10: 'Tree Breadth First Search',
  11: 'Tree Depth First Search',
  12: 'Graphs',
  13: 'Island / Matrix Traversal',
  14: 'Two Heaps',
  15: 'Subsets',
  16: 'Modified Binary Search',
  17: 'Bitwise XOR',
  18: 'Top K Elements',
  19: 'K-way Merge',
  20: 'Greedy Algorithms',
  21: '0/1 Knapsack',
  22: 'Backtracking',
  23: 'Trie',
  24: 'Topological Sort',
  25: 'Union Find',
  26: 'Ordered Set',
  27: 'Multi-thread',
  28: 'Miscellaneous',
};

export function parseGrokkingPatternsMarkdown(
  readmeContent: string,
  revisionContent = '',
): {
  patterns: SeedPatternEntry[];
  inconsistencies: string[];
  rawCount: number;
} {
  const revSummaries = new Map<string, { description: string; usage: string }>();
  if (revisionContent) {
    const sections = revisionContent.split(/^##\s+Pattern:\s*/m).slice(1);
    for (const sec of sections) {
      const lines = sec.split(/\r?\n/);
      const name = (lines[0] ?? '').trim().toLowerCase();
      const desc = lines.find((l) => l.includes('**Description:**'))?.replace(/\*\*Description:\*\*/, '').trim() ?? '';
      const usage = lines.find((l) => l.includes('**Usage:**'))?.replace(/\*\*Usage:\*\*/, '').trim() ?? '';
      if (name) revSummaries.set(name, { description: desc, usage });
    }
  }

  const lines = readmeContent.split(/\r?\n/);
  const patterns: SeedPatternEntry[] = [];
  const inconsistencies: string[] = [];
  let current: SeedPatternEntry | null = null;
  let rawCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headerMatch = line.match(/^###\s+(?:\[(\d+)\.\s*([^\]]+)\]\([^)]+\)|(\d+)\.\s*(.+))$/);
    if (headerMatch) {
      const num = Number(headerMatch[1] || headerMatch[3]);
      const originalTitle = (headerMatch[2] || headerMatch[4]).trim();
      const canonicalTitle = EXACT_28_PATTERN_NAMES[num] ?? originalTitle;
      const revLookup =
        revSummaries.get(canonicalTitle.toLowerCase()) ||
        revSummaries.get(originalTitle.replace(/^Pattern\s*:\s*/i, '').toLowerCase());

      current = {
        number: num,
        slug: slugify(canonicalTitle),
        title: canonicalTitle,
        originalTitle,
        isConventionalPattern: num <= 26,
        description:
          revLookup?.description ||
          `${canonicalTitle} algorithmic category from the 28-category pattern library.`,
        usage:
          revLookup?.usage ||
          (num > 26
            ? 'Supplementary non-conventional category preserved from source curriculum.'
            : `Apply ${canonicalTitle} when problem constraints match its recognition signals.`),
        items: [],
      };
      patterns.push(current);
      continue;
    }

    if (line.startsWith('### Revision') || line.startsWith('### Test Your Knowledge')) {
      current = null;
      continue;
    }

    if (!current) continue;
    const itemMatch = line.match(/^(\d+)\.\s+(.+)$/);
    if (!itemMatch) continue;

    rawCount += 1;
    const itemOrder = Number(itemMatch[1]);
    const rest = itemMatch[2];
    const { cleanText, links } = extractMarkdownLinks(rest);
    const parsed = parseDifficultyAndTitle(cleanText);
    const cleanedTitle = cleanDisplayTitle(parsed.title);

    const lower = cleanedTitle.toLowerCase();
    const isIntro =
      lower.startsWith('introduction') ||
      lower.includes('heap implementation') ||
      lower.startsWith('graph traversal:');

    const isGenericChallenge = /^problem challenge \d+$/i.test(cleanedTitle);
    const lcLinks = links.filter((l) => l.platform === 'LeetCode');

    if (isGenericChallenge) {
      inconsistencies.push(
        `Source B Pattern ${current.number} (${current.title}): "${cleanedTitle}" has no descriptive title in source.`,
      );
    }
    if (lcLinks.length > 1) {
      inconsistencies.push(
        `Source B Pattern ${current.number} (${current.title}): "${cleanedTitle}" lists ${lcLinks.length} distinct LeetCode links on one row.`,
      );
    }

    const firstLcUrl = lcLinks.length === 1 ? lcLinks[0].url : undefined;
    const canonicalSlug = isIntro
      ? undefined
      : isGenericChallenge
        ? `${current.slug}-challenge-${itemOrder}`
        : resolveCanonicalSlug(cleanedTitle, firstLcUrl);

    current.items.push({
      orderIndex: itemOrder,
      rawLine: line,
      title: isGenericChallenge ? `${current.title}: ${cleanedTitle}` : cleanedTitle,
      canonicalSlug,
      itemType: isIntro ? 'INTRO' : 'PROBLEM',
      difficulty: parsed.difficulty,
      sourceDifficultyRaw: parsed.sourceDifficultyRaw,
      links,
      needsReview: isGenericChallenge || lcLinks.length > 1,
    });
  }

  inconsistencies.push(
    'Source B introduction references "16 patterns" historically, whereas 28 numbered categories exist; all 28 are imported and 27–28 are flagged as supplementary.',
  );

  return { patterns, inconsistencies, rawCount };
}

export interface WeeklyRoadmapSeed {
  weekNumber: number;
  title: string;
  description: string;
  patternNumbers: number[];
  isSupplemental: boolean;
}

export const WEEKLY_ROADMAP_DEFINITIONS: WeeklyRoadmapSeed[] = [
  { weekNumber: 1, title: 'Week 1: Two Pointers & Fast/Slow Pointers', description: 'Linear pointer convergence, cycle detection, and linked list middle/palindrome patterns.', patternNumbers: [1, 2], isSupplemental: false },
  { weekNumber: 2, title: 'Week 2: Sliding Window & Merge Intervals', description: 'Dynamic/fixed contiguous windows and overlapping interval merging.', patternNumbers: [3, 4], isSupplemental: false },
  { weekNumber: 3, title: 'Week 3: Cyclic Sort & Linked List Reversal', description: 'In-place index placement for 1..N ranges and pointer reversal without extra memory.', patternNumbers: [5, 6], isSupplemental: false },
  { weekNumber: 4, title: 'Week 4: Stack & Monotonic Stack', description: 'LIFO state tracking and next-greater/smaller monotonic invariants.', patternNumbers: [7, 8], isSupplemental: false },
  { weekNumber: 5, title: 'Week 5: Hash Maps & Tree BFS', description: 'O(1) frequency/index indexing and level-order breadth-first tree traversals.', patternNumbers: [9, 10], isSupplemental: false },
  { weekNumber: 6, title: 'Week 6: Tree DFS & Graphs', description: 'Recursive path decompositions and foundational graph DFS/BFS connectivity.', patternNumbers: [11, 12], isSupplemental: false },
  { weekNumber: 7, title: 'Week 7: Island Pattern & Two Heaps', description: '2D grid flood fill/traversal and dual-heap streaming median balance.', patternNumbers: [13, 14], isSupplemental: false },
  { weekNumber: 8, title: 'Week 8: Subsets & Modified Binary Search', description: 'Decision-tree subset/permutation branching and monotonic binary search variants.', patternNumbers: [15, 16], isSupplemental: false },
  { weekNumber: 9, title: 'Week 9: Bitwise XOR & Top K Elements', description: 'Bitwise cancellation invariants and size-K heap selection.', patternNumbers: [17, 18], isSupplemental: false },
  { weekNumber: 10, title: 'Week 10: K-way Merge & Greedy', description: 'Multi-stream heap merging and provably optimal local greedy choices.', patternNumbers: [19, 20], isSupplemental: false },
  { weekNumber: 11, title: 'Week 11: 0/1 Knapsack & Backtracking', description: 'Subset-choice dynamic programming and constrained combinatorial search.', patternNumbers: [21, 22], isSupplemental: false },
  { weekNumber: 12, title: 'Week 12: Trie & Topological Sort', description: 'Prefix tree indexing and DAG dependency ordering via Kahn BFS/DFS.', patternNumbers: [23, 24], isSupplemental: false },
  { weekNumber: 13, title: 'Week 13: Union Find, Ordered Set & Multi-thread', description: 'Disjoint-set connectivity, balanced ordered sets, and concurrency supplementary drills.', patternNumbers: [25, 26, 27, 28], isSupplemental: false },
  { weekNumber: 14, title: 'Week 14: Consolidation, Revision & Mock Interviews (Abhyas Recommended)', description: 'Supplementary Abhyas-created consolidation week for blind pattern recognition, spaced retention, and timed mock interviews.', patternNumbers: [], isSupplemental: true },
];

export const GOOGLE_MUST_SOLVE_20: Array<{
  order: number;
  title: string;
  canonicalSlug: string;
  difficulty: Difficulty;
  url: string;
  patternNumber: number;
}> = [
  { order: 1, title: 'LRU Cache', canonicalSlug: 'lru-cache', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/lru-cache/', patternNumber: 9 },
  { order: 2, title: 'Word Ladder', canonicalSlug: 'word-ladder', difficulty: 'HARD', url: 'https://leetcode.com/problems/word-ladder/', patternNumber: 12 },
  { order: 3, title: 'Median from Data Stream', canonicalSlug: 'median-from-data-stream', difficulty: 'HARD', url: 'https://leetcode.com/problems/find-median-from-data-stream/', patternNumber: 14 },
  { order: 4, title: 'Course Schedule II', canonicalSlug: 'course-schedule-ii', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/course-schedule-ii/', patternNumber: 24 },
  { order: 5, title: 'Trapping Rain Water', canonicalSlug: 'trapping-rain-water', difficulty: 'HARD', url: 'https://leetcode.com/problems/trapping-rain-water/', patternNumber: 1 },
  { order: 6, title: 'Longest Directory Path', canonicalSlug: 'longest-directory-path', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/longest-absolute-file-path/', patternNumber: 7 },
  { order: 7, title: 'Number of Islands', canonicalSlug: 'number-of-islands', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/number-of-islands/', patternNumber: 13 },
  { order: 8, title: 'Alien Dictionary', canonicalSlug: 'alien-dictionary', difficulty: 'HARD', url: 'https://leetcode.com/problems/alien-dictionary/', patternNumber: 24 },
  { order: 9, title: 'Merge K Sorted Lists', canonicalSlug: 'merge-k-sorted-lists', difficulty: 'HARD', url: 'https://leetcode.com/problems/merge-k-sorted-lists/', patternNumber: 19 },
  { order: 10, title: 'Sliding Window Maximum', canonicalSlug: 'sliding-window-maximum', difficulty: 'HARD', url: 'https://leetcode.com/problems/sliding-window-maximum/', patternNumber: 3 },
  { order: 11, title: 'Binary Tree Maximum Path Sum', canonicalSlug: 'binary-tree-maximum-path-sum', difficulty: 'HARD', url: 'https://leetcode.com/problems/binary-tree-maximum-path-sum/', patternNumber: 11 },
  { order: 12, title: 'Wildcard Matching', canonicalSlug: 'wildcard-matching', difficulty: 'HARD', url: 'https://leetcode.com/problems/wildcard-matching/', patternNumber: 21 },
  { order: 13, title: 'K Closest Points to Origin', canonicalSlug: 'k-closest-points-to-origin', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/k-closest-points-to-origin/', patternNumber: 18 },
  { order: 14, title: 'Redundant Connection', canonicalSlug: 'redundant-connection', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/redundant-connection/', patternNumber: 25 },
  { order: 15, title: 'Meeting Rooms II', canonicalSlug: 'meeting-rooms-ii', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/meeting-rooms-ii/', patternNumber: 4 },
  { order: 16, title: 'Longest Increasing Subsequence', canonicalSlug: 'longest-increasing-subsequence', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/longest-increasing-subsequence/', patternNumber: 21 },
  { order: 17, title: 'Word Search II', canonicalSlug: 'word-search-ii', difficulty: 'HARD', url: 'https://leetcode.com/problems/word-search-ii/', patternNumber: 23 },
  { order: 18, title: 'Robot Room Cleaner', canonicalSlug: 'robot-room-cleaner', difficulty: 'HARD', url: 'https://leetcode.com/problems/robot-room-cleaner/', patternNumber: 22 },
  { order: 19, title: 'Smallest Range Covering K Lists', canonicalSlug: 'smallest-range-covering-k-lists', difficulty: 'HARD', url: 'https://leetcode.com/problems/smallest-range-covering-elements-from-k-lists/', patternNumber: 19 },
  { order: 20, title: 'Random Pick with Weight', canonicalSlug: 'random-pick-with-weight', difficulty: 'MEDIUM', url: 'https://leetcode.com/problems/random-pick-with-weight/', patternNumber: 16 },
];

export const SUPPLEMENTARY_MODULES: SeedConceptModule[] = [
  {
    slug: 'big-o-analysis',
    title: 'Big-O Analysis',
    category: 'FOUNDATION',
    orderIndex: 1,
    summary: 'Asymptotic time and space complexity bounds used to evaluate scalability before coding.',
    whatItIs: 'Mathematical notation describing upper bounds (worst/amortized) on operations and memory relative to input size n.',
    whyItMatters: 'Interviewers expect complexity justification before you write a single line of code to prove your algorithm fits constraints (typically ~10^7 ops/sec).',
    whenToUse: 'Every problem — translate n <= 20 (backtracking/bitmask), n <= 10^3 (O(n^2)), n <= 10^5 (O(n log n) or O(n)), n >= 10^8 (O(log n) or O(1)).',
    recognitionSignals: 'Input constraints N, Q, M in problem statement; TLE risk evaluation.',
    whenNotToUse: 'Do not confuse worst-case Big-O with hidden constant factors when comparing equal asymptotic classes.',
    walkthrough: '1. Identify dominant loops and recursive branching factor.\n2. Express work per node * total nodes.\n3. Separate auxiliary space from output space.',
    pseudocode: 'T(n) = branches * T(subproblem) + combineWork(n)',
    jsTemplate: '// Check constraint budget: 1e5 -> O(n log n) max, 1e3 -> O(n^2), 20 -> O(2^n)',
    tsTemplate: '// Always annotate time & space complexity alongside invariants.',
    timeComplexity: 'O(1) to O(2^n) analysis',
    spaceComplexity: 'Auxiliary vs Call-stack',
    commonMistakes: 'Forgetting recursion call stack height O(h) or string concatenation O(n^2) inside loops.',
    edgeCases: 'Empty input (n=0), single element, skewed trees (h=n).',
    prerequisites: [],
    relatedProblemSlugs: ['time-and-space-theory'],
  },
  {
    slug: 'prefix-sum',
    title: 'Prefix Sum',
    category: 'SUPPLEMENTARY',
    orderIndex: 2,
    summary: 'Precomputes cumulative sums so arbitrary subarray sums answer in O(1).',
    whatItIs: 'An auxiliary array P where P[i] = sum(nums[0..i-1]), enabling rangeSum(l, r) = P[r+1] - P[l].',
    whyItMatters: 'Essential whenever negative numbers break Sliding Window monotonicity on subarray-sum targets.',
    whenToUse: 'Static range sum queries, subarray sum equals K (with HashMap), 2D matrix subrectangle sums.',
    recognitionSignals: 'Subarray sum = K, divisible by K, equal 0s and 1s, immutable range queries.',
    whenNotToUse: 'Frequent point updates (use Fenwick Tree or Segment Tree instead).',
    walkthrough: '1. Initialize map {0: 1} and runningSum = 0.\n2. For each x, runningSum += x.\n3. Add map[runningSum - k] to count, then increment map[runningSum].',
    pseudocode: 'prefix[i+1] = prefix[i] + nums[i]; sum(l, r) = prefix[r+1] - prefix[l]',
    jsTemplate: 'function subarraySum(nums, k) { const seen = new Map([[0, 1]]); let sum = 0, ans = 0; for (const x of nums) { sum += x; ans += seen.get(sum - k) || 0; seen.set(sum, (seen.get(sum) || 0) + 1); } return ans; }',
    tsTemplate: 'export function subarraySum(nums: number[], k: number): number { const seen = new Map<number, number>([[0, 1]]); let sum = 0, ans = 0; for (const x of nums) { sum += x; ans += seen.get(sum - k) ?? 0; seen.set(sum, (seen.get(sum) ?? 0) + 1); } return ans; }',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    commonMistakes: 'Omitting seen.set(0, 1) before the loop, missing subarrays starting at index 0.',
    edgeCases: 'Negative values, k = 0, negative k, modulo negative remainders ((sum % k + k) % k).',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['count-of-subarrays-having-sum-equals-to-k', 'random-pick-with-weight'],
  },
  {
    slug: 'difference-array',
    title: 'Difference Array',
    category: 'SUPPLEMENTARY',
    orderIndex: 3,
    summary: 'Applies batch range increments [L, R] += val in O(1) per update, materialized via prefix sum.',
    whatItIs: 'Stores adjacent deltas diff[L] += val and diff[R+1] -= val, then sweeps left-to-right.',
    whyItMatters: 'Turns O(Q * N) offline interval additions into O(Q + N).',
    whenToUse: 'Multiple range additions followed by final array reconstruction or capacity checks (Car Pooling, Range Addition).',
    recognitionSignals: 'Add val to range [start, end] multiple times; check max passengers/bookings.',
    whenNotToUse: 'Interleaved online updates and point queries (use Fenwick/Segment Tree).',
    walkthrough: '1. Allocate diff of size n + 1.\n2. For each [l, r, v]: diff[l] += v; diff[r+1] -= v.\n3. Accumulate running prefix sum.',
    pseudocode: 'diff[l] += v; if (r+1 < n) diff[r+1] -= v; res[i] = res[i-1] + diff[i]',
    jsTemplate: 'function rangeAddition(n, updates) { const diff = Array(n + 1).fill(0); for (const [l, r, v] of updates) { diff[l] += v; diff[r + 1] -= v; } for (let i = 1; i < n; i++) diff[i] += diff[i - 1]; return diff.slice(0, n); }',
    tsTemplate: 'export function rangeAddition(n: number, updates: [number, number, number][]): number[] { const diff = new Array<number>(n + 1).fill(0); for (const [l, r, v] of updates) { diff[l] += v; diff[r + 1] -= v; } for (let i = 1; i < n; i++) diff[i] += diff[i - 1]; return diff.slice(0, n); }',
    timeComplexity: 'O(N + Q)',
    spaceComplexity: 'O(N)',
    commonMistakes: 'Off-by-one at r + 1 vs half-open intervals [start, end) where drop happens at end.',
    edgeCases: 'r == n - 1 boundary, negative deltas, empty updates.',
    prerequisites: ['prefix-sum'],
    relatedProblemSlugs: ['range-addition', 'car-pooling'],
  },
  {
    slug: 'binary-search-on-answer',
    title: 'Binary Search on Answer',
    category: 'SUPPLEMENTARY',
    orderIndex: 4,
    summary: 'Searches a monotonic answer space [low, high] using a greedy feasibility predicate.',
    whatItIs: 'Instead of searching an index, binary search the numeric answer value where feasible(x) transitions F..F..T..T.',
    whyItMatters: 'Solves minimax/maximin optimization problems (Koko Eating Bananas, Capacity to Ship Packages) in O(N log Range).',
    whenToUse: 'Minimize the maximum or maximize the minimum under a monotonic check(mid) function.',
    recognitionSignals: 'Minimum speed/capacity/days to satisfy K constraint.',
    whenNotToUse: 'When feasibility is non-monotonic.',
    walkthrough: '1. Define exact tight bounds [lo, hi].\n2. Write greedy feasible(mid).\n3. Shrink [lo, hi] preserving invariant.',
    pseudocode: 'while (lo < hi) { mid = lo + (hi - lo) // 2; if (feasible(mid)) hi = mid; else lo = mid + 1; }',
    jsTemplate: 'function binarySearchMin(lo, hi, ok) { while (lo < hi) { const mid = lo + ((hi - lo) >> 1); if (ok(mid)) hi = mid; else lo = mid + 1; } return lo; }',
    tsTemplate: 'export function binarySearchMin(lo: number, hi: number, ok: (x: number) => boolean): number { while (lo < hi) { const mid = lo + Math.floor((hi - lo) / 2); if (ok(mid)) hi = mid; else lo = mid + 1; } return lo; }',
    timeComplexity: 'O(N log(hi - lo))',
    spaceComplexity: 'O(1)',
    commonMistakes: 'Wrong initial bounds (e.g., lo=0 when speed>=1, or hi < maxElement).',
    edgeCases: 'Single element, overflow in lo + hi (use Math.floor((hi - lo)/2)).',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['koko-eating-bananas', 'capacity-to-ship-packages-within-d-days', 'minimum-number-of-days-to-make-m-bouquets'],
  },
  {
    slug: 'quickselect',
    title: 'Quickselect',
    category: 'SUPPLEMENTARY',
    orderIndex: 5,
    summary: 'Finds the Kth smallest or largest element in average O(N) time via Hoare/Lomuto partitioning.',
    whatItIs: 'Randomized quicksort partitioning that recurses into only the single half containing target index k.',
    whyItMatters: 'Beats O(N log K) heap when static array Kth order statistics are requested.',
    whenToUse: 'Kth largest/smallest element, K closest points to origin (static input).',
    recognitionSignals: 'Find Kth order statistic without full sort.',
    whenNotToUse: 'Streaming data (use Heap) or when worst-case O(N^2) without randomization is unacceptable.',
    walkthrough: '1. Pick random pivot, swap to end.\n2. Partition elements <= pivot to left.\n3. Compare pivotIdx with target k.',
    pseudocode: 'p = partition(l, r); if p == k return nums[p]; else recurse left or right',
    jsTemplate: 'function quickselect(a, k) { let l = 0, r = a.length - 1; while (l <= r) { const p = partition(a, l, r); if (p === k) return a[p]; if (p < k) l = p + 1; else r = p - 1; } }',
    tsTemplate: 'export function quickselect(a: number[], k: number): number { let l = 0, r = a.length - 1; while (l <= r) { const pivotIdx = l + Math.floor(Math.random() * (r - l + 1)); [a[pivotIdx], a[r]] = [a[r], a[pivotIdx]]; let store = l; for (let i = l; i < r; i++) { if (a[i] < a[r]) { [a[i], a[store]] = [a[store], a[i]]; store++; } } [a[store], a[r]] = [a[r], a[store]]; if (store === k) return a[store]; if (store < k) l = store + 1; else r = store - 1; } return a[k]; }',
    timeComplexity: 'O(N) average, O(N^2) worst',
    spaceComplexity: 'O(1) iterative',
    commonMistakes: 'Deterministic last-element pivot on sorted input causing O(N^2); confusing Kth largest with index n-k.',
    edgeCases: 'Duplicates (3-way Dutch National Flag partition prevents O(N^2) on all-equal arrays).',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['quickselect', 'k-closest-points-to-origin'],
  },
  {
    slug: 'monotonic-queue',
    title: 'Monotonic Queue',
    category: 'SUPPLEMENTARY',
    orderIndex: 6,
    summary: 'Double-ended queue maintaining monotonic values to query sliding window extrema in O(1).',
    whatItIs: 'Deque storing indices in decreasing (for max) or increasing (for min) value order, evicting out-of-window fronts.',
    whyItMatters: 'Optimal O(N) solution for Sliding Window Maximum (beats O(N log K) heap).',
    whenToUse: 'Sliding window max/min, bounded-difference subarrays, DP optimization over sliding windows.',
    recognitionSignals: 'Maximum/minimum in every window of size K; Jump Game VI.',
    whenNotToUse: 'When arbitrary element removal or median is required (use Two Heaps / Balanced BST).',
    walkthrough: '1. Pop front if index <= i - k.\n2. Pop back while nums[back] <= nums[i].\n3. Push i; front is window max.',
    pseudocode: 'while deque && deque[0] <= i - k: shift(); while deque && nums[back] <= nums[i]: pop(); push(i)',
    jsTemplate: 'function maxSlidingWindow(nums, k) { const dq = [], res = []; for (let i = 0; i < nums.length; i++) { if (dq.length && dq[0] <= i - k) dq.shift(); while (dq.length && nums[dq[dq.length - 1]] <= nums[i]) dq.pop(); dq.push(i); if (i >= k - 1) res.push(nums[dq[0]]); } return res; }',
    tsTemplate: 'export function maxSlidingWindow(nums: number[], k: number): number[] { const dq: number[] = [], res: number[] = []; let head = 0; for (let i = 0; i < nums.length; i++) { if (head < dq.length && dq[head] <= i - k) head++; while (dq.length > head && nums[dq[dq.length - 1]] <= nums[i]) dq.pop(); dq.push(i); if (i >= k - 1) res.push(nums[dq[head]]); } return res; }',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(K)',
    commonMistakes: 'Storing values instead of indices (breaks window expiration check); using Array.shift() in JS without head pointer.',
    edgeCases: 'k = 1, strictly decreasing array, negative numbers.',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['sliding-window-maximum'],
  },
  {
    slug: 'sweep-line',
    title: 'Sweep Line',
    category: 'SUPPLEMENTARY',
    orderIndex: 7,
    summary: 'Processes sorted interval start/end events to compute active overlaps, skyline heights, or free gaps.',
    whatItIs: 'Converts intervals [start, end] into discrete events (+1 at start, -1 at end) sorted by coordinate.',
    whyItMatters: 'Unifies Meeting Rooms II, Employee Free Time, Skyline, and interval union problems cleanly.',
    whenToUse: 'Maximum concurrent intervals, calendar booking overlaps, skyline silhouettes.',
    recognitionSignals: 'Intervals with simultaneous active count or boundary transitions.',
    whenNotToUse: 'Simple pairwise merging (sorting by start alone suffices).',
    walkthrough: '1. Emit [start, +1] and [end, -1].\n2. Sort by x; break ties with -1 before +1 for half-open [start, end).\n3. Track running active sum.',
    pseudocode: 'events.sort((a,b) => a.x - b.x || a.delta - b.delta); active += e.delta; maxActive = max(maxActive, active)',
    jsTemplate: 'function minMeetingRooms(intervals) { const ev = []; for (const [s, e] of intervals) { ev.push([s, 1], [e, -1]); } ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let cur = 0, best = 0; for (const [, d] of ev) { cur += d; best = Math.max(best, cur); } return best; }',
    tsTemplate: 'export function minMeetingRooms(intervals: [number, number][]): number { const ev: Array<[number, number]> = []; for (const [s, e] of intervals) ev.push([s, 1], [e, -1]); ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let cur = 0, best = 0; for (const [, d] of ev) { cur += d; if (cur > best) best = cur; } return best; }',
    timeComplexity: 'O(N log N)',
    spaceComplexity: 'O(N)',
    commonMistakes: 'Wrong tie-breaker order when one meeting ends at t and another starts at t.',
    edgeCases: 'Zero-length intervals, identical timestamps.',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['meeting-rooms-ii', 'the-skyline-problem', 'merge-intervals'],
  },
  {
    slug: '1d-dynamic-programming',
    title: '1D Dynamic Programming',
    category: 'SUPPLEMENTARY',
    orderIndex: 8,
    summary: 'Linear state recurrence dp[i] computed from a bounded window of prior states.',
    whatItIs: 'Tabulation or memoization over a single index i (e.g. step, day, array index).',
    whyItMatters: 'Foundation for all DP: identifying state definition, base case, and transition before space compression.',
    whenToUse: 'Climbing stairs, house robber, decode ways, word break, jump games.',
    recognitionSignals: 'Number of ways or min/max cost along a linear sequence.',
    whenNotToUse: 'Greedy works with provable local choice.',
    walkthrough: '1. Define dp[i] in words.\n2. Write recurrence from smaller i.\n3. Compress to O(1) variables if only constant lookback is needed.',
    pseudocode: 'dp[i] = combine(dp[i-1], dp[i-2], ...)',
    jsTemplate: 'function rob(nums) { let prev2 = 0, prev1 = 0; for (const x of nums) { const cur = Math.max(prev1, prev2 + x); prev2 = prev1; prev1 = cur; } return prev1; }',
    tsTemplate: 'export function rob(nums: number[]): number { let prev2 = 0, prev1 = 0; for (const x of nums) { const cur = Math.max(prev1, prev2 + x); prev2 = prev1; prev1 = cur; } return prev1; }',
    timeComplexity: 'O(N) to O(N^2)',
    spaceComplexity: 'O(1) to O(N)',
    commonMistakes: 'Unclear whether dp[i] means "ending at i" vs "prefix up to i".',
    edgeCases: 'n = 0, n = 1, all negative values.',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['climbing-stairs', 'word-break', 'maximum-sum-non-adjacent-elements'],
  },
  {
    slug: '2d-dynamic-programming',
    title: '2D Dynamic Programming',
    category: 'SUPPLEMENTARY',
    orderIndex: 9,
    summary: 'Grid and two-parameter DP tables dp[i][j] capturing position, capacity, or dual indices.',
    whatItIs: 'Tabulation over two independent dimensions (row/col, index/capacity, string1/string2).',
    whyItMatters: 'Covers grid path optimization, knapsack, and two-string alignment.',
    whenToUse: 'Grid min-path, unique paths, subset sum, edit distance.',
    recognitionSignals: 'Two changing state variables in recursive brute-force.',
    whenNotToUse: 'When BFS/Dijkstra handles arbitrary weighted cyclic grids.',
    walkthrough: '1. Identify both parameters of memo(i, j).\n2. Establish row 0 and col 0 base cases.\n3. Iterate in topological dependency order.',
    pseudocode: 'dp[r][c] = grid[r][c] + min(dp[r-1][c], dp[r][c-1])',
    jsTemplate: 'function uniquePaths(m, n) { const dp = Array(n).fill(1); for (let r = 1; r < m; r++) for (let c = 1; c < n; c++) dp[c] += dp[c - 1]; return dp[n - 1]; }',
    tsTemplate: 'export function uniquePaths(m: number, n: number): number { const dp = new Array<number>(n).fill(1); for (let r = 1; r < m; r++) for (let c = 1; c < n; c++) dp[c] += dp[c - 1]; return dp[n - 1]; }',
    timeComplexity: 'O(M * N)',
    spaceComplexity: 'O(N) rolling row',
    commonMistakes: 'Iterating in wrong loop order when rolling 2D down to 1D.',
    edgeCases: '1xN grid, obstacles at start/end.',
    prerequisites: ['1d-dynamic-programming'],
    relatedProblemSlugs: ['unique-paths', 'min-cost-in-maze-traversal'],
  },
  {
    slug: 'unbounded-knapsack',
    title: 'Unbounded Knapsack',
    category: 'SUPPLEMENTARY',
    orderIndex: 10,
    summary: 'Knapsack DP where each item may be chosen an unlimited number of times.',
    whatItIs: 'Forward capacity iteration dp[w] uses updated smaller capacities within the same item pass.',
    whyItMatters: 'Directly distinguishes Coin Change combinations (outer loop items) vs permutations (outer loop target).',
    whenToUse: 'Coin Change I/II, Rod Cutting, Perfect Squares.',
    recognitionSignals: 'Unlimited supply of items/coins to hit sum or maximize value.',
    whenNotToUse: 'Each item usable at most once (must iterate capacity backwards in 0/1 Knapsack).',
    walkthrough: '1. For combinations: loop coin outside, amount inside from coin..target.\n2. For permutations: loop amount outside, coin inside.',
    pseudocode: 'for coin of coins: for a = coin..target: dp[a] += dp[a - coin]',
    jsTemplate: 'function coinChangeWays(coins, amount) { const dp = Array(amount + 1).fill(0); dp[0] = 1; for (const c of coins) for (let a = c; a <= amount; a++) dp[a] += dp[a - c]; return dp[amount]; }',
    tsTemplate: 'export function coinChangeWays(coins: number[], amount: number): number { const dp = new Array<number>(amount + 1).fill(0); dp[0] = 1; for (const c of coins) for (let a = c; a <= amount; a++) dp[a] += dp[a - c]; return dp[amount]; }',
    timeComplexity: 'O(N * Target)',
    spaceComplexity: 'O(Target)',
    commonMistakes: 'Swapping outer/inner loops and accidentally counting permutations instead of combinations.',
    edgeCases: 'amount = 0 (answer 1 way), impossible amount (return -1 / 0).',
    prerequisites: ['2d-dynamic-programming'],
    relatedProblemSlugs: ['coin-change-combination', 'rod-cutting'],
  },
  {
    slug: 'state-machine-dp',
    title: 'State Machine DP',
    category: 'SUPPLEMENTARY',
    orderIndex: 11,
    summary: 'Models discrete modes/states (e.g., holding stock, cooldown, transaction count) with explicit transitions.',
    whatItIs: 'Small finite-state automaton rolled forward across time steps i = 0..n-1.',
    whyItMatters: 'Makes Stock Buy & Sell I–VI, Paint House, and regex-like transitions effortless.',
    whenToUse: 'Cooldown constraints, transaction fees, max K transactions, alternating states.',
    recognitionSignals: 'Best time to buy/sell stock with cooldown/fee/K; house painting with K colors.',
    whenNotToUse: 'Unbounded continuous states.',
    walkthrough: '1. Enumerate valid states at day i (hold, sold, rest).\n2. Write transitions from day i-1.\n3. Initialize impossible states to -Infinity.',
    pseudocode: 'hold = max(hold, rest - price); sold = hold + price; rest = max(rest, prevSold)',
    jsTemplate: 'function maxProfitCooldown(prices) { let hold = -Infinity, sold = 0, rest = 0; for (const p of prices) { const prevSold = sold; sold = hold + p; hold = Math.max(hold, rest - p); rest = Math.max(rest, prevSold); } return Math.max(sold, rest); }',
    tsTemplate: 'export function maxProfitCooldown(prices: number[]): number { let hold = -Infinity, sold = 0, rest = 0; for (const p of prices) { const prevSold = sold; sold = hold + p; hold = Math.max(hold, rest - p); rest = Math.max(rest, prevSold); } return Math.max(sold, rest); }',
    timeComplexity: 'O(N * States)',
    spaceComplexity: 'O(States)',
    commonMistakes: 'Overwriting sold before computing rest on the same day.',
    edgeCases: 'Single day prices, monotonically decreasing prices.',
    prerequisites: ['1d-dynamic-programming'],
    relatedProblemSlugs: ['stock-buy-sell-1', 'stock-buy-sell-5', 'paint-house'],
  },
  {
    slug: 'interval-dp',
    title: 'Interval DP',
    category: 'SUPPLEMENTARY',
    orderIndex: 12,
    summary: 'Computes dp[l][r] over contiguous subranges by splitting at every pivot k in [l..r].',
    whatItIs: 'Gap-by-gap bottom-up DP where length grows from 1 to N.',
    whyItMatters: 'Classic senior interview pattern for Burst Balloons, Matrix Chain Multiplication, Palindrome Partitioning.',
    whenToUse: 'Merging/bursting adjacent items where order of operations changes neighbor interactions.',
    recognitionSignals: 'Optimal cost over subsegment [i..j] split at k; Matrix Chain; Triangulation.',
    whenNotToUse: 'When greedy interval scheduling applies.',
    walkthrough: '1. Outer loop len = 2..n.\n2. Inner loop l = 0..n-len, r = l + len - 1.\n3. Try split k between l and r.',
    pseudocode: 'for len = 2..n: for l = 0..n-len: r = l+len-1; dp[l][r] = best over k of combine(dp[l][k], dp[k][r])',
    jsTemplate: '// Think about the LAST balloon burst in (l, r) so left and right subproblems decouple cleanly.',
    tsTemplate: 'export function matrixChainMin(dims: number[]): number { const n = dims.length - 1; const dp = Array.from({ length: n }, () => new Array<number>(n).fill(0)); for (let len = 2; len <= n; len++) { for (let l = 0; l <= n - len; l++) { const r = l + len - 1; dp[l][r] = Infinity; for (let k = l; k < r; k++) { dp[l][r] = Math.min(dp[l][r], dp[l][k] + dp[k + 1][r] + dims[l] * dims[k + 1] * dims[r + 1]); } } } return dp[0][n - 1]; }',
    timeComplexity: 'O(N^3)',
    spaceComplexity: 'O(N^2)',
    commonMistakes: 'Splitting by FIRST operation instead of LAST operation (which leaves coupled neighbors).',
    edgeCases: 'Single matrix / empty range.',
    prerequisites: ['2d-dynamic-programming'],
    relatedProblemSlugs: ['matrix-chain-multiplication', 'burst-balloons', 'minimum-score-of-triangulation'],
  },
  {
    slug: 'string-dp',
    title: 'String DP',
    category: 'SUPPLEMENTARY',
    orderIndex: 13,
    summary: 'Prefix alignment DP dp[i][j] comparing prefixes s1[0..i) and s2[0..j).',
    whatItIs: '2D DP over two string lengths handling match, insert, delete, wildcard, and regex transitions.',
    whyItMatters: 'Powers Edit Distance, Wildcard Matching, Regex Matching, Distinct Subsequences.',
    whenToUse: 'Transforming, matching, or counting subsequences between two strings or palindromic substrings.',
    recognitionSignals: 'Two strings s and t; *, ?, .; minimum edits; interleaving.',
    whenNotToUse: 'Exact substring search (use KMP or Rabin-Karp in O(N+M)).',
    walkthrough: '1. Use 1-indexed DP table (m+1) x (n+1) for empty-string base cases.\n2. Handle empty vs pattern "*" in row 0.\n3. Match chars or branch operations.',
    pseudocode: 'if s[i-1] == p[j-1]: dp[i][j] = dp[i-1][j-1] else min/or transitions',
    jsTemplate: 'function editDistance(a, b) { const m = a.length, n = b.length; const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0))); for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]); return dp[m][n]; }',
    tsTemplate: 'export function editDistance(a: string, b: string): number { const m = a.length, n = b.length; const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0))); for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]); return dp[m][n]; }',
    timeComplexity: 'O(M * N)',
    spaceComplexity: 'O(min(M, N)) compressed',
    commonMistakes: 'Forgetting empty string vs "***" in Wildcard Matching.',
    edgeCases: 'Empty strings, consecutive wildcards.',
    prerequisites: ['2d-dynamic-programming'],
    relatedProblemSlugs: ['edit-distance', 'wildcard-matching', 'regular-expression-matching'],
  },
  {
    slug: 'lis-and-lcs',
    title: 'LIS and LCS',
    category: 'SUPPLEMENTARY',
    orderIndex: 14,
    summary: 'Foundational subsequence DP archetypes: Longest Increasing Subsequence (O(N log N)) and Longest Common Subsequence.',
    whatItIs: 'LIS finds longest strictly increasing subsequence (patience sorting + binary search); LCS aligns two sequences.',
    whyItMatters: 'Dozens of DP problems reduce directly to LIS (Russian Doll Envelopes, Bitonic) or LCS (Palindromic Subsequence, Shortest Common Supersequence).',
    whenToUse: 'Non-contiguous order-preserving subsequences.',
    recognitionSignals: 'Subsequence (can delete elements), nested envelopes/bridges, common characters.',
    whenNotToUse: 'Contiguous subarrays/substrings (use Sliding Window or String DP contiguous reset).',
    walkthrough: 'LIS O(N log N): maintain tails[] of smallest ending value for length i+1; binary search replacement index.',
    pseudocode: 'for x of nums: idx = lowerBound(tails, x); tails[idx] = x',
    jsTemplate: 'function lengthOfLIS(nums) { const tails = []; for (const x of nums) { let l = 0, r = tails.length; while (l < r) { const m = (l + r) >> 1; if (tails[m] < x) l = m + 1; else r = m; } tails[l] = x; } return tails.length; }',
    tsTemplate: 'export function lengthOfLIS(nums: number[]): number { const tails: number[] = []; for (const x of nums) { let l = 0, r = tails.length; while (l < r) { const m = (l + r) >> 1; if (tails[m] < x) l = m + 1; else r = m; } tails[l] = x; } return tails.length; }',
    timeComplexity: 'LIS O(N log N), LCS O(M * N)',
    spaceComplexity: 'LIS O(N), LCS O(min(M, N))',
    commonMistakes: 'Thinking tails[] itself is the actual LIS sequence (only its length is guaranteed).',
    edgeCases: 'Strictly increasing vs non-decreasing (lowerBound vs upperBound).',
    prerequisites: ['2d-dynamic-programming', 'binary-search-on-answer'],
    relatedProblemSlugs: ['longest-increasing-subsequence', 'longest-common-subsequence', 'russian-doll-envelopes'],
  },
  {
    slug: 'segment-tree',
    title: 'Segment Tree',
    category: 'SUPPLEMENTARY',
    orderIndex: 15,
    summary: 'Binary tree over array intervals supporting O(log N) range queries and point/lazy range updates.',
    whatItIs: 'Each node stores an associative aggregate (sum, min, max, gcd) for interval [l, r].',
    whyItMatters: 'Handles mutable arrays where Prefix Sum breaks.',
    whenToUse: 'Dynamic range min/max/sum queries with updates, My Calendar III / Skyline variants.',
    recognitionSignals: 'Interleaved update(idx, val) and query(l, r) over N <= 10^5.',
    whenNotToUse: 'Static immutable arrays (use Prefix Sum) or pure prefix sums (Fenwick Tree is simpler).',
    walkthrough: '1. Build tree in 4*N array (or iterative 2*N).\n2. Query splits interval across left/right children.\n3. Update walks leaf-to-root.',
    pseudocode: 'query(node, l, r, ql, qr): if covered return tree[node]; merge(left, right)',
    jsTemplate: 'class SegTree { constructor(n) { this.n = n; this.t = Array(2 * n).fill(0); } update(i, v) { for (this.t[i += this.n] = v; i > 1; i >>= 1) this.t[i >> 1] = this.t[i] + this.t[i ^ 1]; } query(l, r) { let s = 0; for (l += this.n, r += this.n; l < r; l >>= 1, r >>= 1) { if (l & 1) s += this.t[l++]; if (r & 1) s += this.t[--r]; } return s; } }',
    tsTemplate: 'export class SegTree { private t: number[]; constructor(private n: number) { this.t = new Array<number>(2 * n).fill(0); } update(i: number, v: number): void { for (this.t[(i += this.n)] = v; i > 1; i >>= 1) this.t[i >> 1] = this.t[i] + this.t[i ^ 1]; } query(l: number, r: number): number { let s = 0; for (l += this.n, r += this.n; l < r; l >>= 1, r >>= 1) { if (l & 1) s += this.t[l++]; if (r & 1) s += this.t[--r]; } return s; } }',
    timeComplexity: 'O(N) build, O(log N) query/update',
    spaceComplexity: 'O(N)',
    commonMistakes: 'Half-open [l, r) vs closed [l, r] bounds in iterative segment tree.',
    edgeCases: 'Empty range queries, non-invertible ops like min/max requiring identity elements.',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['my-calendar-i', 'the-skyline-problem'],
  },
  {
    slug: 'fenwick-tree',
    title: 'Fenwick Tree (Binary Indexed Tree)',
    category: 'SUPPLEMENTARY',
    orderIndex: 16,
    summary: 'Compact 1-indexed array structure using i & -i bit tricks for O(log N) prefix queries and updates.',
    whatItIs: 'Stores partial sums over power-of-two ranges determined by lowest set bit.',
    whyItMatters: 'Half the code and memory of a Segment Tree for prefix sums and inversion counting.',
    whenToUse: 'Dynamic prefix sums, count smaller numbers after self, count inversions.',
    recognitionSignals: 'Point add + prefix sum query; coordinate-compressed order statistics.',
    whenNotToUse: 'Range minimum/maximum queries (non-invertible -> use Segment Tree).',
    walkthrough: '1. Use 1-indexed array of size n + 1.\n2. add(i, delta): while i <= n: bit[i] += delta; i += i & -i.\n3. sum(i): while i > 0: res += bit[i]; i -= i & -i.',
    pseudocode: 'add(i, d): while i <= n { bit[i] += d; i += i & -i; }',
    jsTemplate: 'class Fenwick { constructor(n) { this.bit = Array(n + 1).fill(0); } add(i, d) { for (; i < this.bit.length; i += i & -i) this.bit[i] += d; } sum(i) { let s = 0; for (; i > 0; i -= i & -i) s += this.bit[i]; return s; } }',
    tsTemplate: 'export class Fenwick { private bit: number[]; constructor(n: number) { this.bit = new Array<number>(n + 1).fill(0); } add(i: number, d: number): void { for (; i < this.bit.length; i += i & -i) this.bit[i] += d; } sum(i: number): number { let s = 0; for (; i > 0; i -= i & -i) s += this.bit[i]; return s; } }',
    timeComplexity: 'O(log N) update/query',
    spaceComplexity: 'O(N)',
    commonMistakes: 'Calling add(0, d) — 0 & -0 is 0, causing an infinite loop!',
    edgeCases: '1-based indexing requirement; coordinate compression for large/negative values.',
    prerequisites: ['prefix-sum'],
    relatedProblemSlugs: ['count-inversions'],
  },
  {
    slug: 'bitmask-dp',
    title: 'Bitmask DP',
    category: 'SUPPLEMENTARY',
    orderIndex: 17,
    summary: 'Encodes subset membership of N <= 20 items inside an integer bitmask state.',
    whatItIs: 'DP table indexed by mask in [0 .. (1<<n)-1] representing visited/assigned elements.',
    whyItMatters: 'Solves Traveling Salesman, minimum team skill coverage, and assignment problems.',
    whenToUse: 'Small N (typically N <= 20) where subsets/permutations matter.',
    recognitionSignals: 'N <= 16..20, skills coverage, Hamiltonian path, assign N tasks to N workers.',
    whenNotToUse: 'N > 22 (2^N explodes past memory/time limits).',
    walkthrough: '1. Represent subset S as bitmask.\n2. Transition mask -> mask | (1 << next).\n3. Iterate mask 0..(1<<n)-1.',
    pseudocode: 'dp[mask | (1 << j)] = best(dp[mask | (1 << j)], dp[mask] + cost(j))',
    jsTemplate: 'function hasBit(mask, i) { return (mask & (1 << i)) !== 0; }',
    tsTemplate: 'export const setBit = (mask: number, i: number): number => mask | (1 << i);',
    timeComplexity: 'O(N * 2^N) or O(2^N * M)',
    spaceComplexity: 'O(2^N)',
    commonMistakes: 'Using signed 32-bit shift (1 << 31) in JS (overflows negative) when N > 30.',
    edgeCases: 'Empty mask = 0 base case, unreachable states.',
    prerequisites: ['2d-dynamic-programming'],
    relatedProblemSlugs: ['minimum-number-of-software-developers', 'hamiltonian-path-and-cycle'],
  },
  {
    slug: 'kmp',
    title: 'KMP String Matching',
    category: 'SUPPLEMENTARY',
    orderIndex: 18,
    summary: 'Exact substring search in guaranteed O(N + M) using the Longest Proper Prefix-Suffix (LPS) table.',
    whatItIs: 'Precomputes fallback lengths lps[i] for pattern so text pointer i never moves backward.',
    whyItMatters: 'Eliminates O(N * M) worst-case backtracking in string matching and repeating-prefix checks.',
    whenToUse: 'Exact pattern matching, shortest palindrome via s + "#" + rev(s), repeated substring pattern.',
    recognitionSignals: 'Find pattern in text in linear worst-case time; prefix == suffix.',
    whenNotToUse: 'Multi-pattern dictionary matching (use Aho-Corasick / Trie) or rolling hash comparison.',
    walkthrough: '1. Build lps[] for pattern.\n2. Scan text with i, pattern with j.\n3. On mismatch, jump j = lps[j - 1].',
    pseudocode: 'while j > 0 && p[i] != p[j]: j = lps[j-1]; if p[i] == p[j]: j++; lps[i] = j',
    jsTemplate: 'function buildLps(p) { const lps = Array(p.length).fill(0); for (let i = 1, len = 0; i < p.length; ) { if (p[i] === p[len]) lps[i++] = ++len; else if (len > 0) len = lps[len - 1]; else lps[i++] = 0; } return lps; }',
    tsTemplate: 'export function buildLps(p: string): number[] { const lps = new Array<number>(p.length).fill(0); let i = 1, len = 0; while (i < p.length) { if (p[i] === p[len]) { len++; lps[i] = len; i++; } else if (len > 0) { len = lps[len - 1]; } else { lps[i] = 0; i++; } } return lps; }',
    timeComplexity: 'O(N + M)',
    spaceComplexity: 'O(M)',
    commonMistakes: 'Advancing i on mismatch when len > 0 (must stay at i and fall back len = lps[len - 1]).',
    edgeCases: 'Empty pattern, pattern longer than text, overlapping matches.',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['pattern-matching'],
  },
  {
    slug: 'rabin-karp',
    title: 'Rabin-Karp Rolling Hash',
    category: 'SUPPLEMENTARY',
    orderIndex: 19,
    summary: 'Polynomial rolling hash enabling O(1) window hash updates for substring search and duplicate detection.',
    whatItIs: 'Maintains hash(s[l..r]) mod M so sliding right removes s[l]*B^(k-1) and appends s[r+1].',
    whyItMatters: 'Generalizes cleanly to Longest Duplicate Substring + Binary Search and 2D pattern matching.',
    whenToUse: 'Substring match, longest repeated substring, multi-pattern equal-length search.',
    recognitionSignals: 'Duplicate substring of length L; substring match with hash verification.',
    whenNotToUse: 'When deterministic worst-case O(N+M) without collision verification is mandatory (use KMP).',
    walkthrough: '1. Precompute base^(m-1) mod P.\n2. Slide window subtracting leading term, multiplying by base, adding trailing char.\n3. Verify equality on hash hit.',
    pseudocode: 'h = ((h - out * pow) * base + in) % MOD',
    jsTemplate: '// Use BigInt or double-hashing (two primes) in JS/TS to prevent 53-bit overflow and collisions.',
    tsTemplate: 'export function modHash(s: string, base = 131n, mod = 1000000007n): bigint { let h = 0n; for (let i = 0; i < s.length; i++) h = (h * base + BigInt(s.charCodeAt(i))) % mod; return h; }',
    timeComplexity: 'O(N + M) expected',
    spaceComplexity: 'O(1) search / O(N) dedup',
    commonMistakes: 'Integer overflow in 53-bit JS numbers without BigInt; skipping exact string check on hash match.',
    edgeCases: 'Negative modulo after subtraction ((h % mod + mod) % mod).',
    prerequisites: ['big-o-analysis'],
    relatedProblemSlugs: ['pattern-matching'],
  },
];

export interface MasterSeedDataset {
  days: SeedDayUnit[];
  patterns: SeedPatternEntry[];
  weeklyRoadmap: WeeklyRoadmapSeed[];
  googleCollection: typeof GOOGLE_MUST_SOLVE_20;
  concepts: SeedConceptModule[];
  problems: CanonicalProblemSeed[];
  audit: IngestionAuditReport;
}

export function buildMasterSeedDataset(params: {
  dayWiseCsv: string;
  grokkingReadmeMd: string;
  grokkingRevisionMd?: string;
}): MasterSeedDataset {
  const sourceA = parseDayWiseCurriculumCsv(params.dayWiseCsv);
  const sourceB = parseGrokkingPatternsMarkdown(params.grokkingReadmeMd, params.grokkingRevisionMd);

  const problemMap = new Map<string, CanonicalProblemSeed>();
  const proposedMappings: IngestionAuditReport['proposedMappings'] = [];
  let mergedDuplicates = 0;
  let totalSourceProblemEntries = 0;

  const upsertProblem = (entry: {
    slug: string;
    title: string;
    difficulty: Difficulty;
    sourceDifficultyRaw?: string;
    patternNumber?: number;
    conceptSlug?: string;
    links?: PlatformLink[];
    source: string;
    needsReview?: boolean;
  }) => {
    totalSourceProblemEntries += 1;
    const existing = problemMap.get(entry.slug);
    if (existing) {
      mergedDuplicates += 1;
      if (
        entry.title &&
        entry.title.toLowerCase() !== existing.canonicalTitle.toLowerCase() &&
        !existing.aliases.some((a) => a.alias.toLowerCase() === entry.title.toLowerCase())
      ) {
        existing.aliases.push({ alias: entry.title, source: entry.source });
      }
      if (existing.difficulty === 'UNKNOWN' && entry.difficulty !== 'UNKNOWN') {
        existing.difficulty = entry.difficulty;
        existing.sourceDifficultyRaw = entry.sourceDifficultyRaw;
      }
      if (entry.patternNumber !== undefined && !existing.patternNumbers.includes(entry.patternNumber)) {
        existing.patternNumbers.push(entry.patternNumber);
        if (existing.primaryPatternNumber === undefined) {
          existing.primaryPatternNumber = entry.patternNumber;
        }
      }
      if (entry.conceptSlug && !existing.conceptSlugs.includes(entry.conceptSlug)) {
        existing.conceptSlugs.push(entry.conceptSlug);
      }
      for (const link of entry.links ?? []) {
        if (!existing.platformLinks.some((l) => l.url === link.url)) {
          existing.platformLinks.push(link);
        }
      }
      if (!existing.primaryUrl) {
        existing.primaryUrl =
          existing.platformLinks.find((l) => l.platform === 'LeetCode')?.url ||
          existing.platformLinks[0]?.url;
      }
      if (entry.needsReview) existing.needsReview = true;
      return;
    }

    const links = entry.links ?? [];
    const primaryUrl =
      links.find((l) => l.platform === 'LeetCode')?.url || links[0]?.url;

    problemMap.set(entry.slug, {
      slug: entry.slug,
      canonicalTitle: entry.title,
      aliases: [],
      difficulty: entry.difficulty,
      sourceDifficultyRaw: entry.sourceDifficultyRaw,
      primaryPatternNumber: entry.patternNumber,
      patternNumbers: entry.patternNumber !== undefined ? [entry.patternNumber] : [],
      conceptSlugs: entry.conceptSlug ? [entry.conceptSlug] : [],
      primaryUrl,
      platformLinks: [...links],
      sourceOrigin: entry.source,
      needsReview: Boolean(entry.needsReview),
    });
  };

  // Infer rough pattern/concept association by curriculum phase for Source A
  const inferPatternForDay = (day: number): number | undefined => {
    if (day >= 15 && day <= 18) return 7;
    if (day >= 19 && day <= 23) return 6;
    if (day >= 24 && day <= 36) return 11;
    if (day >= 37 && day <= 46) return 9;
    if (day >= 47 && day <= 49) return 12;
    if (day >= 50 && day <= 54) return 21;
    if (day >= 55 && day <= 59) return 22;
    if (day >= 60 && day <= 64) return 17;
    if (day >= 65 && day <= 74) return 21;
    if (day >= 75 && day <= 81) return 12;
    return undefined;
  };

  // Ingest Source A
  for (const day of sourceA.days) {
    for (const item of day.items) {
      if (item.itemType !== 'PROBLEM' || !item.canonicalSlug) continue;
      const links: PlatformLink[] = item.originalUrl
        ? [{ platform: detectPlatformName(item.originalUrl), url: item.originalUrl }]
        : [];
      upsertProblem({
        slug: item.canonicalSlug,
        title: item.title,
        difficulty: item.difficulty,
        sourceDifficultyRaw: item.sourceDifficultyRaw,
        patternNumber: inferPatternForDay(day.dayNumber),
        links,
        source: `SOURCE_A_DAY_${day.dayNumber}`,
      });
    }
  }

  // Ingest Source B
  for (const pat of sourceB.patterns) {
    for (const item of pat.items) {
      if (item.itemType !== 'PROBLEM' || !item.canonicalSlug) continue;
      upsertProblem({
        slug: item.canonicalSlug,
        title: item.title,
        difficulty: item.difficulty,
        sourceDifficultyRaw: item.sourceDifficultyRaw,
        patternNumber: pat.number,
        links: item.links,
        source: `SOURCE_B_PATTERN_${pat.number}`,
        needsReview: item.needsReview,
      });
      if (item.needsReview) {
        proposedMappings.push({
          sourceTitle: item.title,
          source: `Source B Pattern ${pat.number}`,
          proposedCanonicalSlug: item.canonicalSlug,
          reason: 'Generic challenge label or multiple external URLs in source row.',
        });
      }
    }
  }

  // Ingest Source D (Google Must-Solve 20)
  for (const g of GOOGLE_MUST_SOLVE_20) {
    upsertProblem({
      slug: g.canonicalSlug,
      title: g.title,
      difficulty: g.difficulty,
      patternNumber: g.patternNumber,
      links: [{ platform: 'LeetCode', url: g.url }],
      source: 'SOURCE_D_GOOGLE_MUST_SOLVE',
    });
  }

  // Link Source E supplementary modules to existing canonical problems (no duplication!)
  for (const mod of SUPPLEMENTARY_MODULES) {
    for (const pSlug of mod.relatedProblemSlugs) {
      const prob = problemMap.get(pSlug);
      if (prob && !prob.conceptSlugs.includes(mod.slug)) {
        prob.conceptSlugs.push(mod.slug);
      }
    }
  }

  const problems = Array.from(problemMap.values());
  const missingUrls = problems.filter((p) => !p.primaryUrl).length;
  const unresolvedRecords = problems.filter((p) => p.needsReview).length;

  const audit: IngestionAuditReport = {
    sourceEntries: totalSourceProblemEntries,
    canonicalProblems: problems.length,
    mergedDuplicates,
    unresolvedRecords,
    missingUrls,
    sourceInconsistencies: [
      ...sourceA.inconsistencies,
      ...sourceB.inconsistencies,
      'Source C roadmap lists 13 documented weeks; Week 14 is explicitly flagged as an Abhyas-created consolidation & mock interview week.',
      'Source F (user personal 24-concept list & videos) is not locally supplied and remains open for user import.',
    ],
    proposedMappings,
    gaps: [
      'Day 79 missing from Source A curriculum.',
      'Source F personal 24-concept list and videos not supplied initially.',
      `${missingUrls} canonical problems currently have no external URL in the supplied sources.`,
    ],
  };

  return {
    days: sourceA.days,
    patterns: sourceB.patterns,
    weeklyRoadmap: WEEKLY_ROADMAP_DEFINITIONS,
    googleCollection: GOOGLE_MUST_SOLVE_20,
    concepts: SUPPLEMENTARY_MODULES,
    problems,
    audit,
  };
}
