export type MasteryLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

export const MASTERY_LABELS: Record<MasteryLevel, { title: string; description: string; rank: number }> = {
  L0: { title: 'Not Attempted', description: 'No recorded attempt or evidence yet.', rank: 0 },
  L1: { title: 'Understood', description: 'Understands the provided solution and reasoning.', rank: 1 },
  L2: { title: 'Assisted', description: 'Solved using hints or external guidance.', rank: 2 },
  L3: { title: 'Independent', description: 'Solved independently without hints.', rank: 3 },
  L4: { title: 'Retained', description: 'Independently solved again after a meaningful delay.', rank: 4 },
  L5: { title: 'Mastered', description: 'Retained, clearly explained, and validated on a variation or assessment.', rank: 5 },
};

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'UNKNOWN';

export type AttemptOutcome =
  | 'NOT_ATTEMPTED'
  | 'UNABLE_TO_SOLVE'
  | 'UNDERSTOOD_SOLUTION'
  | 'SOLVED_WITH_HINTS'
  | 'SOLVED_INDEPENDENTLY'
  | 'SOLVED_OPTIMALLY'
  | 'REVISED_SUCCESSFULLY'
  | 'NEEDS_REVISION';

export type VerificationSource =
  | 'USER_REPORTED'
  | 'EXTERNAL_PLATFORM'
  | 'LOCAL_RUNNER'
  | 'ASSESSMENT';

export type PlannerMode =
  | 'GUIDED'
  | 'CURRICULUM'
  | 'PATTERN_MASTERY'
  | 'INTERVIEW'
  | 'REVISION'
  | 'RECOVERY'
  | 'CUSTOM';

export type RevisionMode =
  | 'SOLVE_AGAIN'
  | 'EXPLAIN_APPROACH'
  | 'IMPLEMENT_FROM_MEMORY'
  | 'IDENTIFY_PATTERN'
  | 'RECALL_COMPLEXITY'
  | 'REVIEW_MISTAKES'
  | 'UNFAMILIAR_VARIATION'
  | 'FLASHCARD_RECALL';

export type MistakeCategory =
  | 'INCORRECT_PATTERN'
  | 'MISUNDERSTOOD_PROBLEM'
  | 'INCORRECT_COMPLEXITY'
  | 'OFF_BY_ONE'
  | 'MISSING_EDGE_CASE'
  | 'INCORRECT_RECURSION_BASE_CASE'
  | 'INCORRECT_DP_STATE'
  | 'INCORRECT_GRAPH_TRAVERSAL'
  | 'INCORRECT_DATA_STRUCTURE'
  | 'SYNTAX_OR_IMPLEMENTATION'
  | 'TIME_MANAGEMENT'
  | 'OTHER';

export const MISTAKE_CATEGORY_LABELS: Record<MistakeCategory, string> = {
  INCORRECT_PATTERN: 'Incorrect pattern identification',
  MISUNDERSTOOD_PROBLEM: 'Misunderstood problem',
  INCORRECT_COMPLEXITY: 'Incorrect complexity',
  OFF_BY_ONE: 'Off-by-one error',
  MISSING_EDGE_CASE: 'Missing edge case',
  INCORRECT_RECURSION_BASE_CASE: 'Incorrect recursion base case',
  INCORRECT_DP_STATE: 'Incorrect DP state',
  INCORRECT_GRAPH_TRAVERSAL: 'Incorrect graph traversal',
  INCORRECT_DATA_STRUCTURE: 'Incorrect data structure',
  SYNTAX_OR_IMPLEMENTATION: 'Syntax or implementation mistake',
  TIME_MANAGEMENT: 'Time management',
  OTHER: 'Other',
};

export type HeatmapMetric =
  | 'STUDY_MINUTES'
  | 'PROBLEMS_ATTEMPTED'
  | 'PROBLEMS_SOLVED'
  | 'INDEPENDENTLY_SOLVED'
  | 'REVISIONS_COMPLETED'
  | 'CONCEPTS_LEARNED'
  | 'MEANINGFUL_ACTIVITY';

export type ThemePreference = 'system' | 'light' | 'dark';

export type ResourceType =
  | 'YOUTUBE_VIDEO'
  | 'YOUTUBE_PLAYLIST'
  | 'ARTICLE'
  | 'PDF'
  | 'DOCUMENT'
  | 'NOTE';

export type InterviewMode =
  | 'DIAGNOSTIC'
  | 'BLIND_PRACTICE'
  | 'PATTERN_RECOGNITION'
  | 'COMPLEXITY_QUIZ'
  | 'IMPLEMENTATION_CHALLENGE'
  | 'TIMED_SINGLE'
  | 'MOCK_INTERVIEW'
  | 'CURATED_COLLECTION'
  | 'WEAK_TOPIC'
  | 'WEEKLY_ASSESSMENT';

export type AiHintLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type AiMentorMode =
  | 'SOCRATIC'
  | 'PROGRESSIVE_HINTS'
  | 'CONCEPT_EXPLAIN'
  | 'CODE_REVIEW'
  | 'COMPLEXITY_REVIEW'
  | 'EDGE_CASES'
  | 'MOCK_INTERVIEWER'
  | 'FLASHCARD_GEN'
  | 'MISTAKE_ANALYSIS';

export type CodeLanguage = 'typescript' | 'javascript' | 'python';

export interface PlatformLink {
  platform: string;
  url: string;
  label?: string;
}

export interface HeatmapDayCell {
  date: string; // YYYY-MM-DD in configured timezone
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  breakdown: {
    studyMinutes: number;
    problemsAttempted: number;
    problemsSolved: number;
    independentlySolved: number;
    revisionsCompleted: number;
    conceptsLearned: number;
    meaningfulEvents: number;
  };
}

export interface HeatmapCalendar {
  timezone: string;
  year: number | 'rolling';
  metric: HeatmapMetric;
  totalActiveDays: number;
  currentStreak: number;
  longestStreak: number;
  totalValue: number;
  weeks: Array<{
    weekStart: string;
    days: Array<HeatmapDayCell | null>;
  }>;
}

export interface IngestionAuditReport {
  sourceEntries: number;
  canonicalProblems: number;
  mergedDuplicates: number;
  unresolvedRecords: number;
  missingUrls: number;
  sourceInconsistencies: string[];
  proposedMappings: Array<{
    sourceTitle: string;
    source: string;
    proposedCanonicalSlug: string;
    reason: string;
  }>;
  gaps: string[];
}

export interface PlanTaskCandidate {
  type: 'CONCEPT' | 'RESOURCE' | 'PROBLEM' | 'REVISION' | 'REFLECTION' | 'ASSESSMENT';
  targetId: string;
  title: string;
  estimatedMinutes: number;
  reason: string;
  priorityScore: number;
  difficulty?: Difficulty;
  masteryLevel?: MasteryLevel;
  metadata?: Record<string, unknown>;
}
