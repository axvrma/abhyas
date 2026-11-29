import { Difficulty, PlatformLink } from '@abhyas/shared-types';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function normalizePlatformUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let pathname = u.pathname.replace(/\/+$/, '');
    if (host === 'leetcode.com' && pathname.startsWith('/problems/')) {
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        pathname = `/problems/${parts[1]}/`;
      }
    } else if (pathname) {
      pathname = `${pathname}/`;
    }
    return `https://${host}${pathname}`;
  } catch {
    return trimmed;
  }
}

export function detectPlatformName(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('leetcode.com')) return 'LeetCode';
  if (lower.includes('geeksforgeeks.org')) return 'GeeksforGeeks';
  if (lower.includes('lintcode.com')) return 'LintCode';
  if (lower.includes('educative.io')) return 'Educative';
  if (lower.includes('interviewbit.com')) return 'InterviewBit';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('coderbyte.com')) return 'CoderByte';
  return 'External';
}

export function extractMarkdownLinks(text: string): {
  cleanText: string;
  links: PlatformLink[];
} {
  const links: PlatformLink[] = [];
  const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const label = match[1].trim();
    const rawHref = match[2].trim();
    const normalized = normalizePlatformUrl(rawHref);
    if (normalized) {
      links.push({
        platform: detectPlatformName(normalized),
        url: normalized,
        label,
      });
    } else if (rawHref) {
      links.push({
        platform: 'Repo',
        url: rawHref,
        label,
      });
    }
  }
  const cleanText = text.replace(regex, '').replace(/<br\s*\/?>/gi, '').trim();
  return { cleanText, links };
}

export function parseDifficultyAndTitle(rawTitle: string): {
  title: string;
  difficulty: Difficulty;
  sourceDifficultyRaw?: string;
} {
  let working = rawTitle.replace(/\s+/g, ' ').trim();
  // Remove leading Challenge prefixes like "Problem Challenge 1:" or "*" markers
  working = working.replace(/^\*+/, '').replace(/\*+$/, '').trim();

  let difficulty: Difficulty = 'UNKNOWN';
  let sourceDifficultyRaw: string | undefined;

  // Match parenthesized difficulty: "(easy)", "(Medium)", "(hard)"
  const parenMatch = working.match(/\((easy|medium|hard)\)\s*$/i);
  if (parenMatch) {
    sourceDifficultyRaw = parenMatch[1];
    difficulty = parenMatch[1].toUpperCase() as Difficulty;
    working = working.slice(0, parenMatch.index).trim();
  } else {
    // Match trailing word in CSV like "Number Of Islands Easy"
    const trailingMatch = working.match(/\s+(Easy|Medium|Hard)\s*$/i);
    if (trailingMatch) {
      sourceDifficultyRaw = trailingMatch[1];
      difficulty = trailingMatch[1].toUpperCase() as Difficulty;
      working = working.slice(0, trailingMatch.index).trim();
    }
  }

  return { title: working, difficulty, sourceDifficultyRaw };
}

/**
 * Curated canonical alias table so cross-curriculum duplicates resolve deterministically
 * without risking false merges (e.g. Word Search vs Word Search II, Meeting Rooms I vs II).
 */
const CANONICAL_KEY_ALIASES: Record<string, string> = {
  'number of islands': 'number-of-islands',
  'lru cache': 'lru-cache',
  'sliding window max': 'sliding-window-maximum',
  'sliding window maximum': 'sliding-window-maximum',
  'merge k sorted lists': 'merge-k-sorted-lists',
  'median priority queue': 'median-from-data-stream',
  'find the median of a number stream': 'median-from-data-stream',
  'median from data stream': 'median-from-data-stream',
  'course schedule ii': 'course-schedule-ii',
  'alien dictionary': 'alien-dictionary',
  'redundant connection': 'redundant-connection',
  'meeting rooms ii': 'meeting-rooms-ii',
  'meeting rooms i i': 'meeting-rooms-ii',
  'minimum meeting rooms': 'meeting-rooms-ii',
  'wildcard pattern matching': 'wildcard-matching',
  'wildcard matching': 'wildcard-matching',
  'longest increasing subsequence': 'longest-increasing-subsequence',
  'word search ii': 'word-search-ii',
  'word search': 'word-search',
  'smallest range covering elements from k lists': 'smallest-range-covering-k-lists',
  'smallest number range': 'smallest-range-covering-k-lists',
  'smallest range covering k lists': 'smallest-range-covering-k-lists',
  'k closest points to the origin': 'k-closest-points-to-origin',
  'k closest points to origin': 'k-closest-points-to-origin',
  'binary tree maximum path sum': 'binary-tree-maximum-path-sum',
  'path with maximum sum': 'binary-tree-maximum-path-sum',
  'trapping rain water': 'trapping-rain-water',
  'word ladder': 'word-ladder',
  'longest directory path': 'longest-directory-path',
  'robot room cleaner': 'robot-room-cleaner',
  'random pick with weight': 'random-pick-with-weight',
  'quick select': 'quickselect',
  'quickselect': 'quickselect',
  'fibonacci dp': 'fibonacci-number',
  'climb stairs': 'climbing-stairs',
  'get stair paths': 'climbing-stairs',
  'get maze paths': 'unique-paths',
  'unique paths': 'unique-paths',
  'rotate by 90 degree': 'rotate-image',
  'search in sorted 2d array': 'search-a-2d-matrix',
  'search a 2d matrix': 'search-a-2d-matrix',
  'spiral display': 'spiral-matrix',
  'reverse a number': 'reverse-integer',
  'gcd lcm': 'find-greatest-common-divisor-of-array',
  'balanced brackets': 'valid-parentheses',
  'balanced parentheses': 'valid-parentheses',
  'valid parentheses': 'valid-parentheses',
  'largest area histogram': 'largest-rectangle-in-histogram',
  'largest rectangle in histogram': 'largest-rectangle-in-histogram',
  'is linkedlist a palindrome': 'palindrome-linked-list',
  'palindrome linkedlist': 'palindrome-linked-list',
  'palindrome linked list': 'palindrome-linked-list',
  'detect loop in a linkedlist': 'linked-list-cycle',
  'linkedlist cycle': 'linked-list-cycle',
  'mid of linkedlist': 'middle-of-the-linked-list',
  'middle of the linkedlist': 'middle-of-the-linked-list',
  'k reverse a linkedlist': 'reverse-nodes-in-k-group',
  'reverse every k element sub list': 'reverse-nodes-in-k-group',
  'reverse a linkedlist': 'reverse-linked-list',
  'reverse a linkedlist pi': 'reverse-linked-list',
  'level order traversal': 'binary-tree-level-order-traversal',
  'level order traversal in binary tree': 'binary-tree-level-order-traversal',
  'binary tree level order traversal': 'binary-tree-level-order-traversal',
  'reverse level order': 'binary-tree-level-order-traversal-ii',
  'reverse level order traversal': 'binary-tree-level-order-traversal-ii',
  'right view of a binary tree': 'binary-tree-right-side-view',
  'diameter of a binary tree': 'diameter-of-binary-tree',
  'tree diameter': 'diameter-of-binary-tree',
  'serialize and deserialize a binary tree': 'serialize-and-deserialize-binary-tree',
  'serialize and deserialize binary tree': 'serialize-and-deserialize-binary-tree',
  'lowest common ancestor of binary tree': 'lowest-common-ancestor-of-a-binary-tree',
  'first non repeating character': 'first-unique-character-in-a-string',
  'longest substring with non repeating characters': 'longest-substring-without-repeating-characters',
  'no repeat substring': 'longest-substring-without-repeating-characters',
  'longest substring with exactly k unique characters': 'longest-substring-with-k-distinct-characters',
  'longest substring with k distinct characters': 'longest-substring-with-k-distinct-characters',
  'find all anagrams in a string': 'find-all-anagrams-in-a-string',
  'string anagrams': 'find-all-anagrams-in-a-string',
  'smallest substring of a string containing all characters of another string': 'minimum-window-substring',
  'smallest window containing substring': 'minimum-window-substring',
  'max frequency stack': 'maximum-frequency-stack',
  'frequency stack': 'maximum-frequency-stack',
  'top k frequent elements': 'top-k-frequent-elements',
  'top k frequent numbers': 'top-k-frequent-elements',
  'shortest unsorted continuous subarray': 'shortest-unsorted-continuous-subarray',
  'minimum window sort': 'shortest-unsorted-continuous-subarray',
  'container with most water': 'container-with-most-water',
  'merge intervals': 'merge-intervals',
  'insert intervals': 'insert-interval',
  'insert interval': 'insert-interval',
  'valid palindrome 2': 'valid-palindrome-ii',
  'valid palindrome ii': 'valid-palindrome-ii',
  'valid palindrome ii easy': 'valid-palindrome-ii',
  'flood fill': 'flood-fill',
  'is graph bipartite': 'is-graph-bipartite',
  'reconstruct itinerary': 'reconstruct-itinerary',
  'find itenrary from tickets': 'reconstruct-itinerary',
  'zero one knapsack': '0-1-knapsack',
  '0 1 knapsack': '0-1-knapsack',
  'longest common subsequence': 'longest-common-subsequence',
  'edit distance': 'edit-distance',
  'regular expression matching': 'regular-expression-matching',
  'solve sudoku': 'sudoku-solver',
  'sudoku solver': 'sudoku-solver',
  'n queens': 'n-queens',
  'n-queens': 'n-queens',
  'word break': 'word-break',
  'word break i': 'word-break',
  'search in rotated sorted array': 'search-in-rotated-sorted-array',
  'search in rotated array': 'search-in-rotated-sorted-array',
  'median of two sorted arrays': 'median-of-two-sorted-arrays',
  'pair with target sum': 'two-sum',
  'two sum': 'two-sum',
  'triplet sum to zero': '3sum',
  'quadruple sum to target': '4sum',
  'quadruplet sum': '4sum',
  'quadruplet sum 2': '4sum-ii',
  'longest consecutive sequence of elements': 'longest-consecutive-sequence',
  'longest consecutive sequence': 'longest-consecutive-sequence',
  'group anagram': 'group-anagrams',
  'group anagrams': 'group-anagrams',
  'rotting oranges': 'rotting-oranges',
};

export function normalizeTitleForKey(rawTitle: string): string {
  return rawTitle
    .toLowerCase()
    .replace(/^problem challenge \d+\s*:\s*/i, '')
    .replace(/\bgenric\b/g, 'generic')
    .replace(/\blisnkedlist\b/g, 'linkedlist')
    .replace(/\bitenrary\b/g, 'itinerary')
    .replace(/\bcontruct\b/g, 'construct')
    .replace(/\belement element\b/g, 'element')
    .replace(/\blinkedlist\b/g, 'linked list')
    .replace(/\bi\s+i\b/g, 'ii')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function cleanDisplayTitle(rawTitle: string): string {
  return rawTitle
    .replace(/^problem challenge \d+\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\bgenric\b/gi, 'generic')
    .replace(/\blisnkedlist\b/gi, 'linkedlist')
    .replace(/\bitenrary\b/gi, 'itinerary')
    .replace(/\bcontruct\b/gi, 'construct')
    .replace(/\belement element\b/gi, 'element')
    .replace(/\bI I\b/g, 'II')
    .trim();
}

export function resolveCanonicalSlug(
  rawTitle: string,
  primaryLeetCodeUrl?: string | null,
): string {
  const { title } = parseDifficultyAndTitle(rawTitle);
  const key = normalizeTitleForKey(title);
  if (CANONICAL_KEY_ALIASES[key]) {
    return CANONICAL_KEY_ALIASES[key];
  }
  if (primaryLeetCodeUrl) {
    const match = primaryLeetCodeUrl.match(/leetcode\.com\/problems\/([^/]+)/i);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  }
  return slugify(key || rawTitle);
}
