import type { Difficulty, MatchProblemResult, MatchViolation, Problem, TeamSide } from "@/lib/types";

export const BASE_POINTS: Record<Difficulty, number> = {
  EASY: 100,
  MEDIUM: 200,
  HARD: 300,
};

export const MAX_SPEED_BONUS = 50;
export const WRONG_ATTEMPT_PENALTY = 20;
export const VIOLATION_POINT_PENALTY = 10;
export const WARNING_STRIKES = 1;

export interface TeamScore {
  solved: number;
  basePoints: number;
  speedBonus: number;
  wrongPenalty: number;
  violationPenalty: number;
  points: number;
  effectiveMs: number;
}

export type TeamScores = Record<TeamSide, TeamScore>;

interface SolvePoints {
  base: number;
  bonus: number;
  wrong: number;
  total: number;
  solveMs: number;
}

export function solvePoints(
  problem: Pick<Problem, "difficulty"> | undefined,
  result: MatchProblemResult,
  startedAt: string | null | undefined,
  durationMinutes: number,
): SolvePoints {
  if (!result.solved_at) return { base: 0, bonus: 0, wrong: 0, total: 0, solveMs: 0 };

  const base = BASE_POINTS[(problem?.difficulty ?? "MEDIUM") as Difficulty];
  const solvedMs = new Date(result.solved_at).getTime();
  const startMs = startedAt ? new Date(startedAt).getTime() : Number.NaN;
  const solveMs = Number.isFinite(startMs)
    ? Math.max(0, solvedMs - startMs)
    : Math.max(0, Number(result.penalty_ms ?? 0));
  const windowMs = Math.max(1, durationMinutes) * 60_000;
  const ratio = Math.min(1, Math.max(0, solveMs / windowMs));
  const bonus = Math.max(0, Math.round(MAX_SPEED_BONUS * (1 - ratio)));
  const wrong = -WRONG_ATTEMPT_PENALTY * Number(result.wrong_attempts ?? 0);
  // Solving a problem should never yield negative points.
  return { base, bonus, wrong, total: Math.max(0, base + bonus + wrong), solveMs };
}

function violationPointDelta(violation: MatchViolation, team: TeamSide): number {
  const meta = violation.metadata as Record<string, unknown | null> | null | undefined;
  if (!meta) return 0;

  let total = 0;
  const offender = meta.offenderTeam ?? meta.team;
  if (offender === team) {
    const delta = Number(meta.pointDelta ?? 0);
    if (Number.isFinite(delta)) total += delta;
  }
  const opponent = meta.opponentTeam;
  if (opponent === team) {
    const delta = Number(meta.opponentDelta ?? 0);
    if (Number.isFinite(delta)) total += delta;
  }
  return total;
}

export function calculateTeamScores(input: {
  problems: Pick<Problem, "id" | "difficulty">[];
  results: MatchProblemResult[];
  violations: MatchViolation[];
  startedAt?: string | null;
  durationMinutes: number;
}): TeamScores {
  const problemById = new Map(input.problems.map((p) => [p.id, p]));

  const build = (team: TeamSide): TeamScore => {
    let solved = 0;
    let basePoints = 0;
    let speedBonus = 0;
    let wrongPenalty = 0;
    let effectiveMs = 0;

    for (const result of input.results) {
      if (result.team !== team || !result.solved_at) continue;
      solved += 1;
      const points = solvePoints(
        problemById.get(result.problem_id),
        result,
        input.startedAt,
        input.durationMinutes,
      );
      basePoints += points.base;
      speedBonus += points.bonus;
      wrongPenalty += points.wrong;
      effectiveMs += points.solveMs + Number(result.wrong_attempts ?? 0) * 20_000;
    }

    const violationPenalty = input.violations.reduce(
      (sum, violation) => sum + violationPointDelta(violation, team),
      0,
    );

    const solveTotal = input.results
      .filter((r) => r.team === team && r.solved_at)
      .reduce(
        (sum, r) =>
          sum +
          solvePoints(
            problemById.get(r.problem_id),
            r,
            input.startedAt,
            input.durationMinutes,
          ).total,
        0,
      );

    return {
      solved,
      basePoints,
      speedBonus,
      wrongPenalty,
      violationPenalty,
      points: solveTotal + violationPenalty,
      effectiveMs,
    };
  };

  return { ALPHA: build("ALPHA"), BETA: build("BETA") };
}

/** Higher points win; faster effective time breaks a tie. */
export function winningTeamFromScores(scores: TeamScores): TeamSide | null {
  if (scores.ALPHA.points !== scores.BETA.points) {
    return scores.ALPHA.points > scores.BETA.points ? "ALPHA" : "BETA";
  }
  if (scores.ALPHA.effectiveMs !== scores.BETA.effectiveMs) {
    return scores.ALPHA.effectiveMs < scores.BETA.effectiveMs ? "ALPHA" : "BETA";
  }
  return null;
}
