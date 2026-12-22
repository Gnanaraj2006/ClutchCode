export type Difficulty = "EASY" | "MEDIUM" | "HARD";
export type Language = "java" | "cpp" | "python";
export type RoomMode = "SPRINT_15" | "SPRINT_30" | "SPRINT_45" | "CUSTOM";
export type RoomStatus = "OPEN" | "STARTING" | "IN_MATCH" | "CLOSED";
export type MatchStatus = "PENDING" | "ACTIVE" | "FINALIZED" | "CANCELLED";
export type TeamSide = "ALPHA" | "BETA";
export type MatchResult = "WIN" | "LOSS" | "DRAW" | "DQ";
export type JudgeMode = "JUDGE0" | "LEETCODE";
export type ViolationType =
  | "FULLSCREEN_EXIT"
  | "TAB_HIDDEN"
  | "WINDOW_BLUR"
  | "CONTEXT_MENU"
  | "PASTE_ATTEMPT";

export type DifficultyMode = "EASY" | "MEDIUM" | "HARD" | "MIXED";

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string;
  preferred_language: Language;
  github_handle: string | null;
  leetcode_handle: string | null;
  codeforces_handle: string | null;
  rating_1v1: number;
  rating_2v2: number;
  matches_played_1v1: number;
  matches_played_2v2: number;
  wins_1v1: number;
  wins_2v2: number;
  losses_1v1: number;
  losses_2v2: number;
  draws_1v1: number;
  draws_2v2: number;
  win_streak: number;
  best_streak: number;
  total_problems_solved: number;
  fastest_solve_ms: number | null;
  created_at: string;
}

export interface Problem {
  id: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  topics: string[];
  statement_markdown: string;
  constraints_markdown: string;
  starter_code: Record<Language, string>;
  time_limit_ms: number;
  memory_limit_mb: number;
  is_active: boolean;
  leetcode_slug?: string | null;
  leetcode_url?: string | null;
}

export interface SampleTestCase {
  id: string;
  problem_id: string;
  input: string;
  expected_output: string;
  is_hidden: false;
  ordinal: number;
}

export interface Room {
  id: string;
  code: string;
  creator_id: string;
  mode: RoomMode;
  status: RoomStatus;
  is_team_mode: boolean;
  /** Legacy optional column; all active rooms use LeetCode judging. */
  judge_mode?: JudgeMode | null;
  difficulty_mode: DifficultyMode;
  duration_minutes: number;
  problem_count: number;
  topics: string[];
  max_players: number;
  created_at: string;
  started_at: string | null;
}

export interface RoomParticipant {
  room_id: string;
  user_id: string;
  team: TeamSide;
  is_ready: boolean;
  is_creator: boolean;
  joined_at: string;
  profile?: Pick<Profile, "username" | "avatar_url" | "rating_1v1" | "rating_2v2">;
}

export interface RoomMessage {
  id: string;
  room_id: string;
  user_id: string;
  message: string;
  created_at: string;
  profile?: Pick<Profile, "username" | "avatar_url">;
}

export interface Match {
  id: string;
  room_id: string;
  mode: RoomMode;
  is_team_mode: boolean;
  /** Legacy optional column; all active matches use LeetCode judging. */
  judge_mode?: JudgeMode | null;
  status: MatchStatus;
  problem_ids: string[];
  duration_minutes: number;
  started_at: string | null;
  ends_at: string | null;
  winner_team: TeamSide | null;
  winner_user_id: string | null;
  is_draw: boolean;
  finalized_at: string | null;
  created_at: string;
}

export interface MatchPlayer {
  match_id: string;
  user_id: string;
  team: TeamSide;
  rating_before: number;
  rating_after: number | null;
  rating_delta: number | null;
  result: MatchResult | null;
  solved_count: number;
  penalty_ms: number;
  last_solve_at: string | null;
  is_dq: boolean;
  forfeited_at: string | null;
  profile?: Pick<Profile, "username" | "avatar_url" | "rating_1v1" | "rating_2v2">;
}

export interface MatchProblemResult {
  id: string;
  match_id: string;
  problem_id: string;
  team: TeamSide;
  solved_by_user_id: string | null;
  solved_at: string | null;
  attempts: number;
  wrong_attempts: number;
  penalty_ms: number;
  verification_method?: string | null;
  leetcode_submission_id?: string | null;
}

export interface Submission {
  id: string;
  match_id: string;
  problem_id: string;
  user_id: string;
  language: Language;
  source_code: string;
  verdict: string;
  passed_count: number;
  total_count: number;
  runtime_ms: number | null;
  memory_kb: number | null;
  stderr: string | null;
  created_at: string;
}

export interface MatchViolation {
  id: string;
  match_id: string;
  user_id: string;
  event_type: ViolationType;
  metadata: Record<string, unknown>;
  strike_number: number | null;
  created_at: string;
}

export interface RatingHistoryPoint {
  id: string;
  user_id: string;
  match_id: string;
  mode: "1v1" | "2v2";
  rating_before: number;
  rating_after: number;
  delta: number;
  created_at: string;
}

export type RankTier = "Newbie" | "Pupil" | "Specialist" | "Expert" | "Master";

export function getRankTier(rating: number): RankTier {
  if (rating >= 1900) return "Master";
  if (rating >= 1600) return "Expert";
  if (rating >= 1400) return "Specialist";
  if (rating >= 1200) return "Pupil";
  return "Newbie";
}

export function tierColor(tier: RankTier): string {
  switch (tier) {
    case "Master":
      return "text-amber-400";
    case "Expert":
      return "text-violet-400";
    case "Specialist":
      return "text-cyan-400";
    case "Pupil":
      return "text-green-400";
    default:
      return "text-slate-400";
  }
}

export const MODE_CONFIG: Record<
  RoomMode,
  { label: string; durationMinutes: number; problemCount: number; defaultDifficulty: DifficultyMode }
> = {
  SPRINT_15: { label: "Sprint 15", durationMinutes: 15, problemCount: 1, defaultDifficulty: "MIXED" },
  SPRINT_30: { label: "Sprint 30", durationMinutes: 30, problemCount: 2, defaultDifficulty: "MIXED" },
  SPRINT_45: { label: "Sprint 45", durationMinutes: 45, problemCount: 3, defaultDifficulty: "MIXED" },
  CUSTOM: { label: "Custom", durationMinutes: 30, problemCount: 2, defaultDifficulty: "MIXED" },
};
