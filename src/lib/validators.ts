import { z } from "zod";

export const languageSchema = z.enum(["java", "cpp", "python"]);
export const difficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);
export const difficultyModeSchema = z.enum(["EASY", "MEDIUM", "HARD", "MIXED"]);
export const roomModeSchema = z.enum(["SPRINT_15", "SPRINT_30", "SPRINT_45", "CUSTOM"]);
export const judgeModeSchema = z.enum(["JUDGE0", "LEETCODE"]);
export const teamSchema = z.enum(["ALPHA", "BETA"]);
export const violationTypeSchema = z.enum([
  "FULLSCREEN_EXIT",
  "TAB_HIDDEN",
  "WINDOW_BLUR",
  "CONTEXT_MENU",
  "PASTE_ATTEMPT",
]);

export const usernameSchema = z
  .string()
  .min(3)
  .max(24)
  .regex(/^[a-zA-Z0-9_]+$/, "Username may contain letters, numbers, and underscores only");

export const profileUpdateSchema = z.object({
  display_name: z.string().min(1).max(50).optional().nullable(),
  bio: z.string().max(280).optional(),
  preferred_language: languageSchema.optional(),
  github_handle: z.string().max(200).optional().nullable(),
  leetcode_handle: z.string().max(200).optional().nullable(),
  codeforces_handle: z.string().max(50).optional().nullable(),
});

export const createRoomSchema = z.object({
  mode: roomModeSchema,
  isTeamMode: z.boolean().default(false),
  // Kept for older clients. The arena now always uses LeetCode judging.
  judgeMode: judgeModeSchema.default("LEETCODE"),
  difficultyMode: difficultyModeSchema.default("MIXED"),
  durationMinutes: z.number().int().min(5).max(120).optional(),
  problemCount: z.number().int().min(1).max(5).optional(),
  topics: z.array(z.string().min(1).max(40)).max(12).default([]),
});

export const joinRoomSchema = z.object({
  code: z.string().length(6).toUpperCase(),
});

export const selectProblemsSchema = z.object({
  difficultyMode: difficultyModeSchema,
  problemCount: z.number().int().min(1).max(5),
  topics: z.array(z.string().min(1).max(40)).max(12).default([]),
  excludeProblemIds: z.array(z.string().uuid()).max(200).default([]),
  // Optional: exclude problems recently played by these users (server will look up)
  excludeUserIds: z.array(z.string().uuid()).max(10).default([]),
});

export const runCodeSchema = z.object({
  matchId: z.string().uuid(),
  problemId: z.string().uuid(),
  language: languageSchema,
  sourceCode: z.string().min(1).max(65536),
  // If provided, run against this custom input only. Otherwise run against sample cases.
  customInput: z.string().max(10000).optional().nullable(),
});

export const submitCodeSchema = z.object({
  matchId: z.string().uuid(),
  problemId: z.string().uuid(),
  language: languageSchema,
  sourceCode: z.string().min(1).max(65536),
});

export const integrityEventSchema = z.object({
  matchId: z.string().uuid(),
  eventType: violationTypeSchema,
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export const finalizeMatchSchema = z.object({
  matchId: z.string().uuid(),
  // Optional reason (time_up, all_solved, manual). Server will verify.
  reason: z.enum(["time_up", "all_solved", "manual"]).optional(),
});

export const forfeitMatchSchema = z.object({
  matchId: z.string().uuid(),
});

export const leetcodeVerifySchema = z.object({
  matchId: z.string().uuid(),
  problemId: z.string().uuid(),
});

// Seed problem schema (for scripts/seed-problems.ts)
export const seedTestCaseSchema = z.object({
  input: z.string(),
  expected_output: z.string(),
  is_hidden: z.boolean(),
  ordinal: z.number().int().min(0).optional(),
});

export const seedProblemSchema = z.object({
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/),
  title: z.string().min(2).max(200),
  difficulty: difficultySchema,
  topics: z.array(z.string().min(1).max(40)).min(1).max(10),
  statement_markdown: z.string().min(20),
  constraints_markdown: z.string().default(""),
  starter_code: z.object({
    java: z.string().min(1),
    cpp: z.string().min(1),
    python: z.string().min(1),
  }),
  time_limit_ms: z.number().int().min(500).max(10000).default(2000),
  memory_limit_mb: z.number().int().min(64).max(1024).default(256),
  is_active: z.boolean().default(true),
  test_cases: z.array(seedTestCaseSchema).min(2),
});

export const seedProblemsFileSchema = z.object({
  problems: z.array(seedProblemSchema).min(1),
});

export type SeedProblem = z.infer<typeof seedProblemSchema>;
export type SeedProblemsFile = z.infer<typeof seedProblemsFileSchema>;
