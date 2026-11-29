export interface DecisionPromptNode {
  id: string;
  question: string;
  signal: string;
  recommendations: Array<{
    patternSlug: string;
    patternName: string;
    whyItApplies: string;
    whyItMightNotApply: string;
  }>;
}

export const PATTERN_DECISION_TREE: DecisionPromptNode[] = [
  {
    id: 'contiguous-subarray',
    question: 'Does the problem ask about a contiguous subarray or substring (max/min/count/target)?',
    signal: 'Keywords: subarray, substring, window, consecutive, at most K distinct',
    recommendations: [
      {
        patternSlug: 'sliding-window',
        patternName: 'Sliding Window',
        whyItApplies: 'When window validity is monotonic as right expands and left shrinks (positive numbers, frequency counts).',
        whyItMightNotApply: 'Fails if negative numbers break monotonicity (e.g. subarray sum = K with negatives -> use Prefix Sum + Hash Map).',
      },
      {
        patternSlug: 'prefix-sum',
        patternName: 'Prefix Sum',
        whyItApplies: 'Turns arbitrary range sum or count-of-subarrays-equal-K queries with negative numbers into O(n) hash lookups.',
        whyItMightNotApply: 'Not helpful for non-invertible window properties like distinct character counts or max-in-window.',
      },
    ],
  },
  {
    id: 'sorted-input',
    question: 'Is the input array sorted, rotated-sorted, or does the answer space itself have a monotonic yes/no boundary?',
    signal: 'Keywords: sorted, rotated, search, minimum possible maximum, Koko/capacity/days',
    recommendations: [
      {
        patternSlug: 'modified-binary-search',
        patternName: 'Modified Binary Search / Binary Search on Answer',
        whyItApplies: 'Halves search space to O(log N) whenever a monotonic predicate splits feasible vs infeasible values.',
        whyItMightNotApply: 'Cannot be used if no monotonic decision predicate exists.',
      },
      {
        patternSlug: 'two-pointers',
        patternName: 'Two Pointers',
        whyItApplies: 'Finds pairs/triplets or partitions in O(N) without extra space on sorted arrays.',
        whyItMightNotApply: 'If order must be preserved without sorting and no sorted invariant holds, Hash Map is better.',
      },
    ],
  },
  {
    id: 'top-k-median',
    question: 'Do you need Top K elements, Kth smallest/largest, merging K sorted streams, or a streaming median?',
    signal: 'Keywords: Kth, top K, closest, stream median, merge K sorted',
    recommendations: [
      {
        patternSlug: 'top-k-elements',
        patternName: 'Top K Elements (Heap) / Quickselect',
        whyItApplies: 'Maintains a size-K heap in O(N log K) or partitions via Quickselect in average O(N).',
        whyItMightNotApply: 'If K is near N or full order is required, sorting in O(N log N) is simpler.',
      },
      {
        patternSlug: 'two-heaps',
        patternName: 'Two Heaps',
        whyItApplies: 'Balances lower half (max-heap) and upper half (min-heap) for O(log N) inserts and O(1) median.',
        whyItMightNotApply: 'Not needed for static arrays where Quickselect finds median in O(N).',
      },
      {
        patternSlug: 'k-way-merge',
        patternName: 'K-way Merge',
        whyItApplies: 'Min-heap over K sorted list heads yields global sorted order in O(N log K).',
        whyItMightNotApply: 'Unsuitable if the input lists are unsorted.',
      },
    ],
  },
  {
    id: 'dependencies-order',
    question: 'Are there prerequisite dependencies or ordering constraints between tasks/items?',
    signal: 'Keywords: prerequisites, course schedule, alien dictionary, build order, DAG',
    recommendations: [
      {
        patternSlug: 'topological-sort',
        patternName: 'Topological Sort (Kahn BFS / DFS)',
        whyItApplies: 'Produces valid linear ordering and detects cycles in directed graphs.',
        whyItMightNotApply: 'Does not apply to undirected graphs or when shortest weighted path is asked.',
      },
    ],
  },
  {
    id: 'connected-components',
    question: 'Do you need connected components, cycle detection, island counting, or dynamic connectivity?',
    signal: 'Keywords: islands, provinces, connected, redundant edge, merge accounts, grid',
    recommendations: [
      {
        patternSlug: 'island-matrix-traversal',
        patternName: 'Graph / Matrix Traversal (BFS/DFS)',
        whyItApplies: 'Explores static graphs or 2D grids in O(V+E) to measure sizes, shortest unweighted distances, or components.',
        whyItMightNotApply: 'Less ergonomic than Union Find when edges arrive dynamically online.',
      },
      {
        patternSlug: 'union-find',
        patternName: 'Union Find (Disjoint Set Union)',
        whyItApplies: 'Near O(1) amortized union/find for dynamic undirected connectivity and Kruskal MST.',
        whyItMightNotApply: 'Cannot model directed reachability or shortest path distances.',
      },
    ],
  },
  {
    id: 'overlapping-subproblems',
    question: 'Do you need optimal min/max/count of ways over choices with overlapping subproblems?',
    signal: 'Keywords: number of ways, minimum cost, maximum profit, partition, subsequence, knapsack',
    recommendations: [
      {
        patternSlug: '0-1-knapsack',
        patternName: 'Dynamic Programming (1D/2D/Knapsack/State Machine)',
        whyItApplies: 'Caches repeated subproblem states when greedy choice property fails.',
        whyItMightNotApply: 'If all valid combinations/permutations themselves must be enumerated, use Backtracking instead.',
      },
      {
        patternSlug: 'greedy-algorithms',
        patternName: 'Greedy Algorithms',
        whyItApplies: 'Works in O(N log N) or O(N) when local optimal choice provably leads to global optimum.',
        whyItMightNotApply: 'Fails on general knapsack/coin change weights without greedy-choice proof.',
      },
    ],
  },
  {
    id: 'next-greater-smaller',
    question: 'Do you need the next/previous greater or smaller element, span, or largest rectangle?',
    signal: 'Keywords: next greater, daily temperatures, stock span, histogram, remove K digits',
    recommendations: [
      {
        patternSlug: 'monotonic-stack',
        patternName: 'Monotonic Stack',
        whyItApplies: 'Maintains monotonic order so each element enters and leaves the stack once -> O(N).',
        whyItMightNotApply: 'If you need sliding-window max/min across fixed width K, use a Monotonic Queue (deque).',
      },
    ],
  },
];

export interface DiagnosticQuestionAnswer {
  topic: string;
  correct: boolean;
  confidence: number; // 1..5
  timeSeconds: number;
}

export interface DiagnosticEvaluation {
  overallScore: number;
  weakTopics: string[];
  strongTopics: string[];
  recommendedStartingDay: number;
  recommendedMode: 'CURRICULUM' | 'PATTERN_MASTERY' | 'GUIDED';
  summary: string;
}

export function evaluateDiagnostic(answers: DiagnosticQuestionAnswer[]): DiagnosticEvaluation {
  if (answers.length === 0) {
    return {
      overallScore: 0,
      weakTopics: [],
      strongTopics: [],
      recommendedStartingDay: 1,
      recommendedMode: 'GUIDED',
      summary: 'Diagnostic skipped or no answers recorded. Starting with Guided foundational baseline.',
    };
  }

  const byTopic = new Map<string, { correct: number; total: number }>();
  for (const a of answers) {
    const entry = byTopic.get(a.topic) ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (a.correct) entry.correct += 1;
    byTopic.set(a.topic, entry);
  }

  const weakTopics: string[] = [];
  const strongTopics: string[] = [];
  let totalCorrect = 0;

  for (const [topic, stats] of byTopic.entries()) {
    totalCorrect += stats.correct;
    const ratio = stats.correct / stats.total;
    if (ratio < 0.6) weakTopics.push(topic);
    else strongTopics.push(topic);
  }

  const overallScore = Math.round((totalCorrect / answers.length) * 100);
  let recommendedStartingDay = 1;
  let recommendedMode: 'CURRICULUM' | 'PATTERN_MASTERY' | 'GUIDED' = 'GUIDED';

  if (overallScore >= 80) {
    recommendedStartingDay = 37; // Hash maps, heaps, sliding windows, trees/graphs/DP
    recommendedMode = 'PATTERN_MASTERY';
  } else if (overallScore >= 55) {
    recommendedStartingDay = 15; // Stacks, linked lists, trees
    recommendedMode = 'GUIDED';
  } else {
    recommendedStartingDay = 1;
    recommendedMode = 'CURRICULUM';
  }

  return {
    overallScore,
    weakTopics,
    strongTopics,
    recommendedStartingDay,
    recommendedMode,
    summary: `Scored ${overallScore}% (${totalCorrect}/${answers.length}). ${
      weakTopics.length > 0
        ? `Prioritize: ${weakTopics.join(', ')}.`
        : 'Solid fundamentals across tested topics.'
    }`,
  };
}
