import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { buildMasterSeedDataset, SeedPatternEntry } from '@abhyas/content-importer';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');

function buildPatternGuide(p: SeedPatternEntry) {
  const map: Record<number, { signals: string; complexity: string; space: string; template: string; mistake: string }> = {
    1: {
      signals: 'Sorted array, pair/triplet sum, palindrome check, in-place deduplication or partitioning.',
      complexity: 'O(N)',
      space: 'O(1)',
      template: 'let l = 0, r = arr.length - 1;\nwhile (l < r) {\n  // evaluate arr[l], arr[r] and advance l++ or r--\n}',
      mistake: 'Skipping duplicate elements improperly in 3Sum/4Sum or using <= vs < in loop guard.',
    },
    2: {
      signals: 'Linked list cycle, cycle start, middle node, happy number sequence.',
      complexity: 'O(N)',
      space: 'O(1)',
      template: 'let slow = head, fast = head;\nwhile (fast && fast.next) {\n  slow = slow.next;\n  fast = fast.next.next;\n  if (slow === fast) return true;\n}',
      mistake: 'Dereferencing fast.next without checking fast !== null first.',
    },
    3: {
      signals: 'Contiguous subarray/substring length, max/min/count under monotonic window invariant.',
      complexity: 'O(N)',
      space: 'O(K) or O(1)',
      template: 'let l = 0;\nfor (let r = 0; r < arr.length; r++) {\n  // expand window with arr[r]\n  while (windowInvalid()) {\n    // shrink from arr[l++]\n  }\n}',
      mistake: 'Using sliding window when negative numbers violate window monotonicity.',
    },
    4: {
      signals: 'Overlapping intervals [start, end], meeting rooms, calendar conflicts, CPU load.',
      complexity: 'O(N log N)',
      space: 'O(N)',
      template: 'intervals.sort((a, b) => a[0] - b[0]);\nconst merged = [intervals[0]];\nfor (const cur of intervals.slice(1)) {\n  const last = merged[merged.length - 1];\n  if (cur[0] <= last[1]) last[1] = Math.max(last[1], cur[1]);\n  else merged.push(cur);\n}',
      mistake: 'Forgetting to sort by start time or merging touching intervals inconsistently.',
    },
    5: {
      signals: 'Array of length N containing numbers in range [1..N] or [0..N], missing/duplicate numbers.',
      complexity: 'O(N)',
      space: 'O(1)',
      template: 'let i = 0;\nwhile (i < nums.length) {\n  const j = nums[i] - 1;\n  if (nums[i] > 0 && nums[i] <= nums.length && nums[i] !== nums[j]) {\n    [nums[i], nums[j]] = [nums[j], nums[i]];\n  } else i++;\n}',
      mistake: 'Infinite swap loop when duplicate values are not checked via nums[i] !== nums[j].',
    },
    6: {
      signals: 'Reverse linked list, reverse sublist [m..n], reverse K-group in O(1) space.',
      complexity: 'O(N)',
      space: 'O(1)',
      template: 'let prev = null, cur = head;\nwhile (cur) {\n  const next = cur.next;\n  cur.next = prev;\n  prev = cur;\n  cur = next;\n}',
      mistake: 'Losing the pointer before the sublist or failing to reconnect tail of previous group.',
    },
    7: {
      signals: 'Nested brackets, expression evaluation, undo/backtracking state, simplify path.',
      complexity: 'O(N)',
      space: 'O(N)',
      template: 'const stack: string[] = [];\nfor (const ch of s) { /* push / match / pop */ }',
      mistake: 'Popping from an empty stack without guarding stack.length > 0.',
    },
    8: {
      signals: 'Next greater/smaller element, daily temperatures, stock span, largest histogram rectangle.',
      complexity: 'O(N)',
      space: 'O(N)',
      template: 'const st: number[] = [];\nfor (let i = 0; i < nums.length; i++) {\n  while (st.length && nums[st[st.length - 1]] < nums[i]) {\n    const idx = st.pop()!;\n    ans[idx] = nums[i];\n  }\n  st.push(i);\n}',
      mistake: 'Storing values instead of indices, losing distance/width calculations.',
    },
    9: {
      signals: 'O(1) frequency count, two-sum complement, grouping anagrams, LRU Cache (Map + DLL).',
      complexity: 'O(N)',
      space: 'O(N)',
      template: 'const freq = new Map<string, number>();\nfor (const x of items) freq.set(x, (freq.get(x) ?? 0) + 1);',
      mistake: 'Assuming object keys preserve numeric insertion order or neglecting hash collision worst cases.',
    },
    10: {
      signals: 'Level-by-level tree traversal, zigzag order, right view, minimum depth.',
      complexity: 'O(N)',
      space: 'O(W) max width',
      template: 'const q = root ? [root] : [];\nwhile (q.length) {\n  const size = q.length;\n  for (let i = 0; i < size; i++) { /* process level */ }\n}',
      mistake: 'Not snapshotting queue.length before iterating the current level.',
    },
    11: {
      signals: 'Root-to-leaf path sum, tree diameter, max path sum, LCA, subtree properties.',
      complexity: 'O(N)',
      space: 'O(H) recursion stack',
      template: 'function dfs(node: TreeNode | null): number {\n  if (!node) return 0;\n  const left = dfs(node.left), right = dfs(node.right);\n  return 1 + Math.max(left, right);\n}',
      mistake: 'Returning split path (left + node + right) upward to parent instead of single branch.',
    },
    12: {
      signals: 'Vertices and edges, reachability, shortest unweighted path (BFS), cycle/components (DFS).',
      complexity: 'O(V + E)',
      space: 'O(V + E)',
      template: 'const visited = new Set<number>();\n// mark visited ON ENQUEUE in BFS to prevent duplicate pushes',
      mistake: 'Marking visited on dequeue in BFS, causing exponential duplicate queue entries.',
    },
    13: {
      signals: '2D grid islands, flood fill, closed islands, multi-source BFS (rotting oranges).',
      complexity: 'O(R * C)',
      space: 'O(R * C)',
      template: 'const dirs = [[1,0],[-1,0],[0,1],[0,-1]];\n// check bounds 0 <= nr < R && 0 <= nc < C',
      mistake: 'Forgetting to mutate grid or visited set before recursing/enqueuing.',
    },
    14: {
      signals: 'Streaming median, sliding window median, IPO capital maximization.',
      complexity: 'O(log N) insert, O(1) peek',
      space: 'O(N)',
      template: '// MaxHeap for lower half, MinHeap for upper half; keep size diff <= 1',
      mistake: 'Allowing heap sizes to drift by more than 1 or violating maxHeap.top <= minHeap.top.',
    },
    15: {
      signals: 'Power set, subsets with duplicates, permutations, balanced parentheses generation.',
      complexity: 'O(N * 2^N) or O(N * N!)',
      space: 'O(N * 2^N)',
      template: '// Sort first if deduping: if (i > start && nums[i] === nums[i-1]) continue;',
      mistake: 'Forgetting to sort before skipping adjacent duplicates.',
    },
    16: {
      signals: 'Sorted or rotated array, boundary search (first/last position), bitonic peak, search on answer.',
      complexity: 'O(log N)',
      space: 'O(1)',
      template: 'let l = 0, r = nums.length - 1;\nwhile (l <= r) {\n  const m = l + ((r - l) >> 1);\n  // compare nums[m]\n}',
      mistake: 'Infinite loop with l = m when r = l + 1; always verify termination on size-2 intervals.',
    },
    17: {
      signals: 'Find single/missing/duplicate element using a ^ a = 0 and a ^ 0 = a.',
      complexity: 'O(N)',
      space: 'O(1)',
      template: 'let xorAll = 0;\nfor (const x of nums) xorAll ^= x;\nconst rsb = xorAll & -xorAll;',
      mistake: 'Operator precedence bugs: bitwise ^ and & bind looser than === in JS/TS!',
    },
    18: {
      signals: 'Top K frequent, Kth largest in stream, K closest points, task scheduler.',
      complexity: 'O(N log K)',
      space: 'O(K)',
      template: '// Maintain size-K min-heap for Top K largest (pop smallest when size > K)',
      mistake: 'Using a max-heap of size N when a min-heap of size K is cleaner and O(N log K).',
    },
    19: {
      signals: 'Merge K sorted lists/arrays, Kth smallest in sorted matrix, smallest range covering K lists.',
      complexity: 'O(N log K)',
      space: 'O(K)',
      template: '// Push head of each of the K lists into a min-heap; pop min and push its successor',
      mistake: 'Forgetting to track currentMax alongside min-heap in Smallest Range Covering K Lists.',
    },
    20: {
      signals: 'Local optimal choice holds globally: interval scheduling, valid palindrome II, jump reachability.',
      complexity: 'O(N) or O(N log N)',
      space: 'O(1) or O(N)',
      template: '// Prove exchange argument: swapping any non-greedy step cannot improve optimum.',
      mistake: 'Applying greedy when counterexamples require DP (e.g. arbitrary coin denominations).',
    },
    21: {
      signals: 'Subset sum, equal partition, target sum, bounded capacity items usable once.',
      complexity: 'O(N * Sum)',
      space: 'O(Sum)',
      template: 'for (const w of weights) {\n  for (let s = target; s >= w; s--) dp[s] ||= dp[s - w];\n}',
      mistake: 'Iterating sum forward instead of backward in 1D 0/1 Knapsack, reusing an item twice.',
    },
    22: {
      signals: 'Constraint satisfaction, Sudoku, N-Queens, Word Search, Combination Sum.',
      complexity: 'Exponential with pruning',
      space: 'O(Depth)',
      template: 'function backtrack(state) {\n  if (isGoal(state)) { record(state); return; }\n  for (const choice of candidates(state)) {\n    apply(choice); backtrack(state); undo(choice);\n  }\n}',
      mistake: 'Mutating shared path/board state without restoring it on return.',
    },
    23: {
      signals: 'Prefix dictionary, autocomplete, Word Search II pruning, wildcard "." dictionary.',
      complexity: 'O(L) insert/search',
      space: 'O(Total Chars)',
      template: 'class TrieNode { children = new Map<string, TrieNode>(); isEnd = false; }',
      mistake: 'Returning true on prefix match without checking node.isEnd for full word search.',
    },
    24: {
      signals: 'Course prerequisites, Alien Dictionary character order, build order in DAG.',
      complexity: 'O(V + E)',
      space: 'O(V + E)',
      template: '// Kahn BFS: enqueue nodes with indegree === 0; check processedCount === totalNodes for cycle',
      mistake: 'Duplicate edges inflating indegree or forgetting cycle detection when order.length < V.',
    },
    25: {
      signals: 'Dynamic connectivity, Redundant Connection, Accounts Merge, Kruskal MST.',
      complexity: 'O(alpha(N)) per op',
      space: 'O(N)',
      template: 'find(x) { return parent[x] === x ? x : (parent[x] = find(parent[x])); }',
      mistake: 'Omitting path compression or union by rank/size.',
    },
    26: {
      signals: 'Calendar bookings, 132 pattern, sliding window bounded range, rank queries.',
      complexity: 'O(log N) per op',
      space: 'O(N)',
      template: '// Use balanced BST (TreeMap/TreeSet) or coordinate-compressed Fenwick/Segment Tree in JS/TS',
      mistake: 'Assuming JS Map/Set is sorted by key (JS Map preserves insertion order, not value order).',
    },
    27: {
      signals: 'Supplementary category: concurrent tree traversal, thread-safe iterators, synchronization.',
      complexity: 'Workload dependent',
      space: 'Thread/Worker pool',
      template: '// Supplementary category preserved from source curriculum — focus on mutex/atomics/channel safety.',
      mistake: 'Shared mutable state without synchronization primitives or lock ordering.',
    },
    28: {
      signals: 'Supplementary category: cross-pattern synthesis and hard order-statistic drills.',
      complexity: 'Problem dependent',
      space: 'Problem dependent',
      template: '// Combine binary search on value range, heaps, or partitioning depending on constraints.',
      mistake: 'Treating Miscellaneous as a single algorithm instead of decomposing constraints.',
    },
  };
  return map[p.number] ?? map[28];
}

async function ensureFts5(prisma: PrismaClient) {
  await prisma.$queryRawUnsafe(`PRAGMA journal_mode = WAL;`);
  await prisma.$executeRawUnsafe(`PRAGMA foreign_keys = ON;`);
  await prisma.$executeRawUnsafe(`
    CREATE VIRTUAL TABLE IF NOT EXISTS global_search_fts USING fts5(
      entityType,
      entityId,
      title,
      subtitle,
      body,
      tokenize='porter unicode61'
    );
  `);
  await prisma.$executeRawUnsafe(`DELETE FROM global_search_fts;`);
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const dayWiseCsv = readFileSync(resolve(ROOT_DIR, 'source-material/curriculum-sheet.csv'), 'utf8');
    const grokkingReadmeMd = readFileSync(
      resolve(ROOT_DIR, 'source-material/grokking-patterns-readme.md'),
      'utf8',
    );
    const grokkingRevisionMd = readFileSync(
      resolve(ROOT_DIR, 'source-material/grokking-revision.md'),
      'utf8',
    );

    const dataset = buildMasterSeedDataset({
      dayWiseCsv,
      grokkingReadmeMd,
      grokkingRevisionMd,
    });

    // Write normalized content snapshots into content/
    const dirs = ['curricula', 'concepts', 'patterns', 'collections', 'resources', 'problems'];
    for (const d of dirs) {
      mkdirSync(resolve(ROOT_DIR, 'content', d), { recursive: true });
    }
    writeFileSync(
      resolve(ROOT_DIR, 'content/patterns/patterns-28.json'),
      JSON.stringify(dataset.patterns, null, 2),
    );
    writeFileSync(
      resolve(ROOT_DIR, 'content/concepts/supplementary-19.json'),
      JSON.stringify(dataset.concepts, null, 2),
    );
    writeFileSync(
      resolve(ROOT_DIR, 'content/curricula/day-wise-89.json'),
      JSON.stringify(dataset.days, null, 2),
    );
    writeFileSync(
      resolve(ROOT_DIR, 'content/curricula/weekly-roadmap-14.json'),
      JSON.stringify(dataset.weeklyRoadmap, null, 2),
    );
    writeFileSync(
      resolve(ROOT_DIR, 'content/collections/google-must-solve-20.json'),
      JSON.stringify(dataset.googleCollection, null, 2),
    );
    writeFileSync(
      resolve(ROOT_DIR, 'content/problems/canonical-problems.json'),
      JSON.stringify(dataset.problems, null, 2),
    );
    writeFileSync(
      resolve(ROOT_DIR, 'content/ingestion-audit.json'),
      JSON.stringify(dataset.audit, null, 2),
    );

    await ensureFts5(prisma);

    // 1. Upsert all 28 Patterns
    const patternIdByNum = new Map<number, string>();
    for (const pat of dataset.patterns) {
      const guide = buildPatternGuide(pat);
      const record = await prisma.pattern.upsert({
        where: { number: pat.number },
        update: {
          slug: pat.slug,
          title: pat.title,
          originalTitle: pat.originalTitle,
          isConventionalPattern: pat.isConventionalPattern,
          description: pat.description,
          usage: pat.usage,
          whatItIs: pat.description,
          whyItMatters: `Essential pattern for recognizing and solving ${pat.title} problems systematically.`,
          whenToUse: pat.usage,
          recognitionSignals: guide.signals,
          whenNotToUse:
            pat.isConventionalPattern
              ? `Avoid forcing ${pat.title} when constraints violate its core invariant.`
              : 'Supplementary category — decompose into core DSA primitives first.',
          walkthrough: `1. Scan problem for ${pat.title} recognition signals.\n2. Verify complexity fits input constraints.\n3. Implement template and verify edge cases.`,
          pseudocode: guide.template,
          jsTemplate: guide.template,
          tsTemplate: guide.template,
          timeComplexity: guide.complexity,
          spaceComplexity: guide.space,
          commonMistakes: guide.mistake,
          edgeCases: 'Empty input, single element, duplicates, boundary indices.',
          isGeneratedContent: true,
          sourceOrigin: 'SOURCE_B_GROKKING',
        },
        create: {
          slug: pat.slug,
          number: pat.number,
          title: pat.title,
          originalTitle: pat.originalTitle,
          isConventionalPattern: pat.isConventionalPattern,
          description: pat.description,
          usage: pat.usage,
          whatItIs: pat.description,
          whyItMatters: `Essential pattern for recognizing and solving ${pat.title} problems systematically.`,
          whenToUse: pat.usage,
          recognitionSignals: guide.signals,
          whenNotToUse:
            pat.isConventionalPattern
              ? `Avoid forcing ${pat.title} when constraints violate its core invariant.`
              : 'Supplementary category — decompose into core DSA primitives first.',
          walkthrough: `1. Scan problem for ${pat.title} recognition signals.\n2. Verify complexity fits input constraints.\n3. Implement template and verify edge cases.`,
          pseudocode: guide.template,
          jsTemplate: guide.template,
          tsTemplate: guide.template,
          timeComplexity: guide.complexity,
          spaceComplexity: guide.space,
          commonMistakes: guide.mistake,
          edgeCases: 'Empty input, single element, duplicates, boundary indices.',
          isGeneratedContent: true,
          sourceOrigin: 'SOURCE_B_GROKKING',
        },
      });
      patternIdByNum.set(pat.number, record.id);
    }

    // 2. Upsert 19 Supplementary Algorithm Modules (Concepts) + prerequisites
    const conceptIdBySlug = new Map<string, string>();
    for (const c of dataset.concepts) {
      const rec = await prisma.concept.upsert({
        where: { slug: c.slug },
        update: {
          title: c.title,
          category: c.category,
          summary: c.summary,
          whatItIs: c.whatItIs,
          whyItMatters: c.whyItMatters,
          whenToUse: c.whenToUse,
          recognitionSignals: c.recognitionSignals,
          whenNotToUse: c.whenNotToUse,
          walkthrough: c.walkthrough,
          pseudocode: c.pseudocode,
          jsTemplate: c.jsTemplate,
          tsTemplate: c.tsTemplate,
          timeComplexity: c.timeComplexity,
          spaceComplexity: c.spaceComplexity,
          commonMistakes: c.commonMistakes,
          edgeCases: c.edgeCases,
          isGeneratedContent: true,
          sourceOrigin: 'SOURCE_E_ABHYAS_SUPPLEMENTARY',
          orderIndex: c.orderIndex,
        },
        create: {
          slug: c.slug,
          title: c.title,
          category: c.category,
          summary: c.summary,
          whatItIs: c.whatItIs,
          whyItMatters: c.whyItMatters,
          whenToUse: c.whenToUse,
          recognitionSignals: c.recognitionSignals,
          whenNotToUse: c.whenNotToUse,
          walkthrough: c.walkthrough,
          pseudocode: c.pseudocode,
          jsTemplate: c.jsTemplate,
          tsTemplate: c.tsTemplate,
          timeComplexity: c.timeComplexity,
          spaceComplexity: c.spaceComplexity,
          commonMistakes: c.commonMistakes,
          edgeCases: c.edgeCases,
          isGeneratedContent: true,
          sourceOrigin: 'SOURCE_E_ABHYAS_SUPPLEMENTARY',
          orderIndex: c.orderIndex,
        },
      });
      conceptIdBySlug.set(c.slug, rec.id);
    }

    for (const c of dataset.concepts) {
      const cId = conceptIdBySlug.get(c.slug)!;
      for (const preSlug of c.prerequisites) {
        const preId = conceptIdBySlug.get(preSlug);
        if (!preId) continue;
        await prisma.conceptPrerequisite.upsert({
          where: { conceptId_prerequisiteId: { conceptId: cId, prerequisiteId: preId } },
          update: {},
          create: { conceptId: cId, prerequisiteId: preId },
        });
      }
    }

    // 3. Upsert Canonical Problems + Aliases + Pattern/Concept links
    const problemIdBySlug = new Map<string, string>();
    for (const p of dataset.problems) {
      const primaryPatId =
        p.primaryPatternNumber !== undefined ? patternIdByNum.get(p.primaryPatternNumber) : undefined;

      const prob = await prisma.problem.upsert({
        where: { slug: p.slug },
        update: {
          canonicalTitle: p.canonicalTitle,
          difficulty: p.difficulty,
          sourceDifficultyRaw: p.sourceDifficultyRaw,
          primaryPatternId: primaryPatId ?? null,
          primaryUrl: p.primaryUrl ?? null,
          platformLinksJson: JSON.stringify(p.platformLinks),
          sourceOrigin: p.sourceOrigin,
          needsReview: p.needsReview,
        },
        create: {
          slug: p.slug,
          canonicalTitle: p.canonicalTitle,
          difficulty: p.difficulty,
          sourceDifficultyRaw: p.sourceDifficultyRaw,
          primaryPatternId: primaryPatId ?? null,
          primaryUrl: p.primaryUrl ?? null,
          platformLinksJson: JSON.stringify(p.platformLinks),
          sourceOrigin: p.sourceOrigin,
          needsReview: p.needsReview,
          hintsJson: JSON.stringify([
            'Identify the input constraints and target time complexity before choosing a data structure.',
            'Write down a small non-trivial test case and dry-run invariants step by step.',
          ]),
          edgeCasesJson: JSON.stringify([
            'Empty or single-element input',
            'Duplicate values or negative numbers',
            'Boundary indices (0, n-1)',
          ]),
        },
      });
      problemIdBySlug.set(p.slug, prob.id);

      for (const alias of p.aliases) {
        await prisma.problemAlias.upsert({
          where: { problemId_alias: { problemId: prob.id, alias: alias.alias } },
          update: { source: alias.source },
          create: { problemId: prob.id, alias: alias.alias, source: alias.source },
        });
      }

      for (const pNum of p.patternNumbers) {
        const patId = patternIdByNum.get(pNum);
        if (!patId) continue;
        await prisma.problemPattern.upsert({
          where: { problemId_patternId: { problemId: prob.id, patternId: patId } },
          update: { isPrimary: pNum === p.primaryPatternNumber },
          create: {
            problemId: prob.id,
            patternId: patId,
            isPrimary: pNum === p.primaryPatternNumber,
          },
        });
      }

      for (const cSlug of p.conceptSlugs) {
        const cId = conceptIdBySlug.get(cSlug);
        if (!cId) continue;
        await prisma.problemConcept.upsert({
          where: { problemId_conceptId: { problemId: prob.id, conceptId: cId } },
          update: {},
          create: { problemId: prob.id, conceptId: cId },
        });
      }
    }

    // 4. Upsert Source A: Day 1–89 Curriculum (idempotent refresh of units/items)
    const dayCurriculum = await prisma.curriculum.upsert({
      where: { slug: 'day-wise-dsa-89' },
      update: {
        title: 'Original Day-Wise DSA Curriculum (Days 1–89)',
        description:
          'Authoritative 89-day structured DSA curriculum from fundamentals through advanced DP & graphs. Day 79 is preserved as a documented source gap.',
        sourceType: 'DAY_WISE',
      },
      create: {
        slug: 'day-wise-dsa-89',
        title: 'Original Day-Wise DSA Curriculum (Days 1–89)',
        description:
          'Authoritative 89-day structured DSA curriculum from fundamentals through advanced DP & graphs. Day 79 is preserved as a documented source gap.',
        sourceType: 'DAY_WISE',
        isEditable: true,
      },
    });

    for (const day of dataset.days) {
      const unit = await prisma.curriculumUnit.upsert({
        where: {
          curriculumId_unitNumber: { curriculumId: dayCurriculum.id, unitNumber: day.dayNumber },
        },
        update: {
          title: day.title,
          phaseLabel: day.phaseLabel,
          isGap: day.isGap,
          orderIndex: day.dayNumber,
          description: day.isGap
            ? 'Day 79 is missing in the supplied spreadsheet export. Add custom problems or notes to this unit whenever desired.'
            : null,
        },
        create: {
          curriculumId: dayCurriculum.id,
          unitNumber: day.dayNumber,
          title: day.title,
          phaseLabel: day.phaseLabel,
          isGap: day.isGap,
          orderIndex: day.dayNumber,
          description: day.isGap
            ? 'Day 79 is missing in the supplied spreadsheet export. Add custom problems or notes to this unit whenever desired.'
            : null,
        },
      });

      const existingItemsCount = await prisma.curriculumItem.count({ where: { unitId: unit.id } });
      if (existingItemsCount === 0 && day.items.length > 0) {
        await prisma.curriculumItem.createMany({
          data: day.items.map((item) => ({
            unitId: unit.id,
            problemId: item.canonicalSlug ? problemIdBySlug.get(item.canonicalSlug) ?? null : null,
            title: item.title,
            itemType: item.itemType,
            orderIndex: item.orderIndex,
            sourceStatus: item.sourceStatus ?? null,
            originalUrl: item.originalUrl ?? null,
          })),
        });
      }
    }

    // 5. Upsert Source C: 14-Week Pattern Roadmap
    const weekCurriculum = await prisma.curriculum.upsert({
      where: { slug: 'weekly-pattern-roadmap-14' },
      update: {
        title: '14-Week Pattern Mastery Roadmap',
        description:
          '13 documented pattern weeks mapped from Grokking Coding Interview Patterns plus Week 14 (Abhyas-created consolidation, revision & mock interview week).',
        sourceType: 'WEEKLY_ROADMAP',
      },
      create: {
        slug: 'weekly-pattern-roadmap-14',
        title: '14-Week Pattern Mastery Roadmap',
        description:
          '13 documented pattern weeks mapped from Grokking Coding Interview Patterns plus Week 14 (Abhyas-created consolidation, revision & mock interview week).',
        sourceType: 'WEEKLY_ROADMAP',
        isEditable: true,
      },
    });

    for (const wk of dataset.weeklyRoadmap) {
      const unit = await prisma.curriculumUnit.upsert({
        where: {
          curriculumId_unitNumber: { curriculumId: weekCurriculum.id, unitNumber: wk.weekNumber },
        },
        update: {
          title: wk.title,
          phaseLabel: wk.isSupplemental ? 'Abhyas Consolidation & Readiness' : `Weeks 1–13: Pattern Mastery`,
          description: wk.description,
          isSupplemental: wk.isSupplemental,
          orderIndex: wk.weekNumber,
        },
        create: {
          curriculumId: weekCurriculum.id,
          unitNumber: wk.weekNumber,
          title: wk.title,
          phaseLabel: wk.isSupplemental ? 'Abhyas Consolidation & Readiness' : `Weeks 1–13: Pattern Mastery`,
          description: wk.description,
          isSupplemental: wk.isSupplemental,
          orderIndex: wk.weekNumber,
        },
      });

      const existingCount = await prisma.curriculumItem.count({ where: { unitId: unit.id } });
      if (existingCount === 0) {
        const itemsToInsert: Array<{
          unitId: string;
          problemId: string | null;
          title: string;
          itemType: string;
          orderIndex: number;
          originalUrl: string | null;
          notes: string | null;
        }> = [];
        let order = 1;
        for (const patNum of wk.patternNumbers) {
          const pat = dataset.patterns.find((p) => p.number === patNum);
          if (!pat) continue;
          for (const item of pat.items) {
            itemsToInsert.push({
              unitId: unit.id,
              problemId: item.canonicalSlug ? problemIdBySlug.get(item.canonicalSlug) ?? null : null,
              title: item.title,
              itemType: item.itemType,
              orderIndex: order++,
              originalUrl: item.links[0]?.url ?? null,
              notes: `Pattern ${pat.number}: ${pat.title}`,
            });
          }
        }
        if (wk.isSupplemental) {
          itemsToInsert.push(
            {
              unitId: unit.id,
              problemId: null,
              title: 'Blind Pattern Recognition Drill (Mixed 26 Patterns)',
              itemType: 'THEORY',
              orderIndex: 1,
              originalUrl: null,
              notes: 'Abhyas supplementary recommendation — run in Interview -> Blind Practice.',
            },
            {
              unitId: unit.id,
              problemId: null,
              title: 'Clear Overdue Spaced Revisions & Mistake Journal Audit',
              itemType: 'THEORY',
              orderIndex: 2,
              originalUrl: null,
              notes: 'Abhyas supplementary recommendation — verify retention at L4/L5.',
            },
            {
              unitId: unit.id,
              problemId: null,
              title: 'Timed 60-Minute Mock Interview (Unseen Medium + Hard)',
              itemType: 'THEORY',
              orderIndex: 3,
              originalUrl: null,
              notes: 'Abhyas supplementary recommendation — evaluate independent solving speed.',
            },
          );
        }
        if (itemsToInsert.length > 0) {
          await prisma.curriculumItem.createMany({ data: itemsToInsert });
        }
      }
    }

    // 6. Upsert Source D: Google Must-Solve 20 Collection
    const googleCol = await prisma.collection.upsert({
      where: { slug: 'google-must-solve-20' },
      update: {
        title: 'Google Must-Solve 20',
        description:
          'Curated 20-problem collection spanning LRU Cache, Word Ladder, Two Heaps, Graphs, DP, Trie, and Interval/Heap synthesis.',
        disclaimer:
          'User-provided Google interview preparation collection. Does not represent verified company-specific interview frequency.',
      },
      create: {
        slug: 'google-must-solve-20',
        title: 'Google Must-Solve 20',
        description:
          'Curated 20-problem collection spanning LRU Cache, Word Ladder, Two Heaps, Graphs, DP, Trie, and Interval/Heap synthesis.',
        disclaimer:
          'User-provided Google interview preparation collection. Does not represent verified company-specific interview frequency.',
        isCurated: true,
      },
    });

    for (const g of dataset.googleCollection) {
      const problemId = problemIdBySlug.get(g.canonicalSlug);
      if (!problemId) continue;
      await prisma.collectionItem.upsert({
        where: { collectionId_problemId: { collectionId: googleCol.id, problemId } },
        update: { orderIndex: g.order },
        create: { collectionId: googleCol.id, problemId, orderIndex: g.order },
      });
    }

    // 7. Starter Flashcards (only create if none exist yet)
    const flashcardCount = await prisma.flashcard.count();
    if (flashcardCount === 0) {
      const cards: Array<{
        cardType: string;
        front: string;
        back: string;
        hint: string;
        patternId?: string;
        conceptId?: string;
        sourceOrigin: string;
      }> = [];
      for (const pat of dataset.patterns.slice(0, 26)) {
        const patId = patternIdByNum.get(pat.number);
        const guide = buildPatternGuide(pat);
        cards.push({
          cardType: 'PATTERN',
          front: `When should you recognize and apply "${pat.title}"?`,
          back: `${guide.signals}\n\nComplexity: ${guide.complexity} time, ${guide.space} space.\nWatch out for: ${guide.mistake}`,
          hint: pat.usage,
          patternId: patId,
          sourceOrigin: 'ABHYAS_CORE',
        });
      }
      for (const mod of dataset.concepts) {
        const cId = conceptIdBySlug.get(mod.slug);
        cards.push({
          cardType: 'COMPLEXITY',
          front: `${mod.title}: When to use & complexity?`,
          back: `${mod.whenToUse}\n\nTime: ${mod.timeComplexity} | Space: ${mod.spaceComplexity}\nPitfall: ${mod.commonMistakes}`,
          hint: mod.recognitionSignals,
          conceptId: cId,
          sourceOrigin: 'ABHYAS_CORE',
        });
      }
      await prisma.flashcard.createMany({ data: cards });
    }

    // 8. Default Assessment Templates (idempotent by title check)
    const assessmentCount = await prisma.assessment.count();
    if (assessmentCount === 0) {
      await prisma.assessment.createMany({
        data: [
          {
            title: 'First-Run DSA Diagnostic Assessment',
            mode: 'DIAGNOSTIC',
            timeLimitMins: 25,
            isBlind: false,
            configJson: JSON.stringify({
              topics: [
                'Arrays and Strings',
                'Searching and Sorting',
                'Recursion',
                'Linked Lists',
                'Trees',
                'Graphs',
                'Dynamic Programming',
                'Complexity Analysis',
                'Pattern Recognition',
              ],
            }),
          },
          {
            title: 'Pattern Recognition Drill (Blind Signals)',
            mode: 'PATTERN_RECOGNITION',
            timeLimitMins: 15,
            isBlind: true,
            configJson: JSON.stringify({ questionCount: 10 }),
          },
          {
            title: 'Big-O & Complexity Analysis Quiz',
            mode: 'COMPLEXITY_QUIZ',
            timeLimitMins: 15,
            isBlind: false,
            configJson: JSON.stringify({ questionCount: 10 }),
          },
          {
            title: 'Blind 45-Minute Senior Mock Interview',
            mode: 'MOCK_INTERVIEW',
            timeLimitMins: 45,
            isBlind: true,
            configJson: JSON.stringify({ problemCount: 2 }),
          },
          {
            title: 'Google Must-Solve Timed Practice',
            mode: 'CURATED_COLLECTION',
            timeLimitMins: 60,
            isBlind: true,
            configJson: JSON.stringify({ collectionSlug: 'google-must-solve-20', problemCount: 2 }),
          },
        ],
      });
    }

    // 9. Populate FTS5 global search index
    const allProblems = await prisma.problem.findMany({
      select: { id: true, canonicalTitle: true, difficulty: true, sourceOrigin: true },
    });
    for (const p of allProblems) {
      await prisma.$executeRaw`
        INSERT INTO global_search_fts (entityType, entityId, title, subtitle, body)
        VALUES ('PROBLEM', ${p.id}, ${p.canonicalTitle}, ${p.difficulty}, ${p.sourceOrigin});
      `;
    }
    const allPatterns = await prisma.pattern.findMany({
      select: { id: true, title: true, description: true, recognitionSignals: true },
    });
    for (const pat of allPatterns) {
      await prisma.$executeRaw`
        INSERT INTO global_search_fts (entityType, entityId, title, subtitle, body)
        VALUES ('PATTERN', ${pat.id}, ${pat.title}, 'Algorithmic Pattern', ${pat.description + ' ' + pat.recognitionSignals});
      `;
    }
    const allConcepts = await prisma.concept.findMany({
      select: { id: true, title: true, summary: true, recognitionSignals: true },
    });
    for (const c of allConcepts) {
      await prisma.$executeRaw`
        INSERT INTO global_search_fts (entityType, entityId, title, subtitle, body)
        VALUES ('CONCEPT', ${c.id}, ${c.title}, 'Concept Module', ${c.summary + ' ' + c.recognitionSignals});
      `;
    }

    console.log('Abhyas seed completed successfully!');
    console.log(JSON.stringify(dataset.audit, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
