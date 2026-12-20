import type { MatchResult, TeamSide } from "./types";

export type EloMode = "1v1" | "2v2";

export interface EloPlayerInput {
  userId: string;
  team: TeamSide;
  ratingBefore: number;
  /** Number of rated matches already played in this mode (before this match). Used for K-factor. */
  matchesPlayedInMode: number;
}

export interface EloOutcome {
  /** Winner team for team modes / winner side; null for draw. */
  winnerTeam: TeamSide | null;
  /** If true, treat as draw (overrides winnerTeam). */
  isDraw?: boolean;
  /**
   * User IDs who were disqualified/forfeited. They are treated as losers.
   * In 1v1, DQing a player means the other wins. In 2v2, DQing a player makes their team lose
   * unless both teams are fully DQ'd (then draw).
   */
  dqUserIds?: string[];
}

export interface EloPlayerResult {
  userId: string;
  team: TeamSide;
  ratingBefore: number;
  ratingAfter: number;
  delta: number;
  result: MatchResult;
}

export interface EloComputation {
  mode: EloMode;
  /** Per-player results. */
  players: EloPlayerResult[];
  /** Team-average ratings used for expectation (useful for UI/debug). */
  teamAverages: Record<TeamSide, number>;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

function kFactor(matchesPlayedInMode: number): number {
  // K=40 for first 10 matches, K=24 after.
  return matchesPlayedInMode < 10 ? 40 : 24;
}

function roundDelta(x: number): number {
  // Round half-up away from zero for rating changes.
  return x >= 0 ? Math.round(x) : -Math.round(Math.abs(x));
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/**
 * Calculate Elo updates for a 1v1 or 2v2 match.
 *
 * Rules:
 * - 2v2 uses team average Elo vs opposing team average Elo to compute expected score.
 * - Each player gets an individual K-factor (40 for first 10 matches in that mode, else 24).
 * - The same team score (win/draw/loss) is applied to both teammates, producing potentially
 *   slightly different deltas if their K-factors differ (fair for provisional players).
 * - Forfeit/DQ: dqUserIds are treated as losing. In 1v1, opponent wins. In 2v2, a team loses
 *   if any member is DQ'd AND the other team has no DQ'd members; if both teams have DQ'd members,
 *   result is a draw unless only one side remains (handled by caller preference; we default to draw
 *   when both sides disqualified).
 */
export function calculateElo(
  mode: EloMode,
  players: EloPlayerInput[],
  outcome: EloOutcome,
): EloComputation {
  if (mode === "1v1" && players.length !== 2) {
    throw new Error("1v1 Elo requires exactly 2 players");
  }
  if (mode === "2v2" && players.length !== 4) {
    throw new Error("2v2 Elo requires exactly 4 players");
  }

  const alpha = players.filter((p) => p.team === "ALPHA");
  const beta = players.filter((p) => p.team === "BETA");
  if (mode === "1v1") {
    if (alpha.length !== 1 || beta.length !== 1) {
      throw new Error("1v1 Elo requires one ALPHA and one BETA player");
    }
  } else {
    if (alpha.length !== 2 || beta.length !== 2) {
      throw new Error("2v2 Elo requires two ALPHA and two BETA players");
    }
  }

  const teamAverages: Record<TeamSide, number> = {
    ALPHA: avg(alpha.map((p) => p.ratingBefore)),
    BETA: avg(beta.map((p) => p.ratingBefore)),
  };

  const dq = new Set(outcome.dqUserIds ?? []);
  const alphaDq = alpha.some((p) => dq.has(p.userId));
  const betaDq = beta.some((p) => dq.has(p.userId));

  let scoreAlpha: number;
  let scoreBeta: number;
  let resolvedWinner: TeamSide | null = outcome.winnerTeam;

  if (outcome.isDraw) {
    scoreAlpha = 0.5;
    scoreBeta = 0.5;
    resolvedWinner = null;
  } else if (alphaDq && betaDq) {
    // Both sides DQ'd => draw.
    scoreAlpha = 0.5;
    scoreBeta = 0.5;
    resolvedWinner = null;
  } else if (alphaDq) {
    scoreAlpha = 0;
    scoreBeta = 1;
    resolvedWinner = "BETA";
  } else if (betaDq) {
    scoreAlpha = 1;
    scoreBeta = 0;
    resolvedWinner = "ALPHA";
  } else if (resolvedWinner === "ALPHA") {
    scoreAlpha = 1;
    scoreBeta = 0;
  } else if (resolvedWinner === "BETA") {
    scoreAlpha = 0;
    scoreBeta = 1;
  } else {
    // No winner specified and not a draw => treat as draw for safety.
    scoreAlpha = 0.5;
    scoreBeta = 0.5;
    resolvedWinner = null;
  }

  const expectedAlpha = expectedScore(teamAverages.ALPHA, teamAverages.BETA);
  const expectedBeta = 1 - expectedAlpha;

  const results: EloPlayerResult[] = players.map((p) => {
    const isAlpha = p.team === "ALPHA";
    const score = isAlpha ? scoreAlpha : scoreBeta;
    const expected = isAlpha ? expectedAlpha : expectedBeta;
    const k = kFactor(p.matchesPlayedInMode);
    let delta = roundDelta(k * (score - expected));

    // Prevent negative ratings; clamp delta so ratingAfter >= 100.
    const minRating = 100;
    const ratingAfterUnclamped = p.ratingBefore + delta;
    if (ratingAfterUnclamped < minRating) {
      delta = minRating - p.ratingBefore;
    }
    const ratingAfter = p.ratingBefore + delta;

    let result: MatchResult;
    if (dq.has(p.userId)) {
      result = "DQ";
    } else if (score === 0.5) {
      result = "DRAW";
    } else if (score === 1) {
      result = "WIN";
    } else {
      result = "LOSS";
    }

    // Safety clamp (should be unnecessary)
    return {
      userId: p.userId,
      team: p.team,
      ratingBefore: p.ratingBefore,
      ratingAfter: clamp(ratingAfter, minRating, 99999),
      delta,
      result,
    };
  });

  // Sanity: if it was a decisive result, ensure winners gained at least 1 (unless rating floor hit badly).
  // This avoids a weird 0-delta in extreme mismatches with rounding.
  if (resolvedWinner) {
    for (const r of results) {
      if (r.result === "WIN" && r.delta === 0) {
        r.delta = 1;
        r.ratingAfter = r.ratingBefore + 1;
      }
      if (r.result === "LOSS" && r.delta === 0) {
        // loser in decisive match should lose at least 1 unless already at floor
        if (r.ratingBefore > 100) {
          r.delta = -1;
          r.ratingAfter = r.ratingBefore - 1;
        }
      }
    }
  }

  return { mode, players: results, teamAverages };
}

/**
 * Convenience for 1v1.
 */
export function calculateElo1v1(params: {
  playerA: { userId: string; ratingBefore: number; matchesPlayedInMode: number };
  playerB: { userId: string; ratingBefore: number; matchesPlayedInMode: number };
  winner: "A" | "B" | "DRAW";
  dqUserIds?: string[];
}): EloComputation {
  const outcome: EloOutcome = {
    winnerTeam: params.winner === "A" ? "ALPHA" : params.winner === "B" ? "BETA" : null,
    isDraw: params.winner === "DRAW",
    dqUserIds: params.dqUserIds,
  };
  return calculateElo(
    "1v1",
    [
      { userId: params.playerA.userId, team: "ALPHA", ratingBefore: params.playerA.ratingBefore, matchesPlayedInMode: params.playerA.matchesPlayedInMode },
      { userId: params.playerB.userId, team: "BETA", ratingBefore: params.playerB.ratingBefore, matchesPlayedInMode: params.playerB.matchesPlayedInMode },
    ],
    outcome,
  );
}
