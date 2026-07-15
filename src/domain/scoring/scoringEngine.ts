import type { ScoreCategory, ScoringRules } from "./scoringRules";

export type ScorableMatchResult = {
  matchId: string;
  homeGoals: number | null;
  awayGoals: number | null;
  qualifiedTeamId?: string | null;
};

export type ScorableKnockoutMatchResult = ScorableMatchResult & {
  matchNo: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
};

export type PredictionScoringInput = {
  rules: ScoringRules;
  predictedGroupResults: ScorableMatchResult[];
  actualGroupResults: ScorableMatchResult[];
  predictedKnockoutResults: ScorableKnockoutMatchResult[];
  actualKnockoutResults: ScorableKnockoutMatchResult[];
  predictedQualifiedForR32: string[];
  actualQualifiedForR32: string[];
  predictedQualifiedForR16: string[];
  actualQualifiedForR16: string[];
  predictedQualifiedForQF: string[];
  actualQualifiedForQF: string[];
  predictedQualifiedForSF: string[];
  actualQualifiedForSF: string[];
  predictedFinalists: string[];
  actualFinalists: string[];
  predictedThirdPlaceId: string | null;
  actualThirdPlaceId: string | null;
  predictedChampionId: string | null;
  actualChampionId: string | null;
};

export type ScoreBreakdownItem = {
  count: number;
  points: number;
};

export type ScoreBreakdown = Record<ScoreCategory, ScoreBreakdownItem>;

export type PredictionScoreResult = {
  totalPoints: number;
  breakdown: ScoreBreakdown;
};

export function calculatePredictionScore(
  input: PredictionScoringInput
): PredictionScoreResult {
  const breakdown = createEmptyBreakdown();

  scoreGroupResults(input, breakdown);
  scoreKnockoutExactScores(input, breakdown);
  scoreQualifiedTeams(
    input.predictedQualifiedForR32,
    input.actualQualifiedForR32,
    "qualifiedForR32",
    input.rules.qualifiedForR32,
    breakdown
  );
  scoreQualifiedTeams(
    input.predictedQualifiedForR16,
    input.actualQualifiedForR16,
    "qualifiedForR16",
    input.rules.qualifiedForR16,
    breakdown
  );
  scoreQualifiedTeams(
    input.predictedQualifiedForQF,
    input.actualQualifiedForQF,
    "qualifiedForQF",
    input.rules.qualifiedForQF,
    breakdown
  );
  scoreQualifiedTeams(
    input.predictedQualifiedForSF,
    input.actualQualifiedForSF,
    "qualifiedForSF",
    input.rules.qualifiedForSF,
    breakdown
  );
  scoreQualifiedTeams(
    input.predictedFinalists,
    input.actualFinalists,
    "finalists",
    input.rules.finalists,
    breakdown
  );
  scoreThirdPlace(input, breakdown);
  scoreChampion(input, breakdown);

  return {
    totalPoints: Object.values(breakdown).reduce(
      (total, item) => total + item.points,
      0
    ),
    breakdown
  };
}

function scoreGroupResults(
  input: PredictionScoringInput,
  breakdown: ScoreBreakdown
) {
  const predictedByMatchId = new Map(
    input.predictedGroupResults.map((result) => [result.matchId, result])
  );

  for (const actual of input.actualGroupResults) {
    if (!isCompleteScore(actual)) {
      continue;
    }

    const predicted = predictedByMatchId.get(actual.matchId);

    if (!predicted || !isCompleteScore(predicted)) {
      continue;
    }

    if (
      predicted.homeGoals === actual.homeGoals &&
      predicted.awayGoals === actual.awayGoals
    ) {
      addScore(breakdown, "groupExactScore", input.rules.groupExactScore);
      continue;
    }

    if (
      getOutcome(predicted.homeGoals, predicted.awayGoals) ===
      getOutcome(actual.homeGoals, actual.awayGoals)
    ) {
      addScore(breakdown, "groupOutcome", input.rules.groupOutcome);
    }
  }
}

function scoreKnockoutExactScores(
  input: PredictionScoringInput,
  breakdown: ScoreBreakdown
) {
  const predictedByMatchNo = new Map(
    input.predictedKnockoutResults.map((result) => [result.matchNo, result])
  );

  for (const actual of input.actualKnockoutResults) {
    if (!isCompleteKnockoutScore(actual)) {
      continue;
    }

    const predicted = predictedByMatchNo.get(actual.matchNo);

    if (!predicted || !isCompleteKnockoutScore(predicted)) {
      continue;
    }

    if (!isSameKnockoutFixture(predicted, actual)) {
      continue;
    }

    if (
      predicted.homeGoals === actual.homeGoals &&
      predicted.awayGoals === actual.awayGoals &&
      predicted.qualifiedTeamId === actual.qualifiedTeamId
    ) {
      addScore(breakdown, "groupExactScore", input.rules.groupExactScore);
    }
  }
}

function scoreQualifiedTeams(
  predictedTeamIds: string[],
  actualTeamIds: string[],
  category: ScoreCategory,
  points: number,
  breakdown: ScoreBreakdown
) {
  const predictedQualified = new Set(predictedTeamIds);

  for (const teamId of new Set(actualTeamIds)) {
    if (predictedQualified.has(teamId)) {
      addScore(breakdown, category, points);
    }
  }
}

function scoreChampion(
  input: PredictionScoringInput,
  breakdown: ScoreBreakdown
) {
  if (
    input.actualChampionId &&
    input.predictedChampionId &&
    input.actualChampionId === input.predictedChampionId
  ) {
    addScore(breakdown, "champion", input.rules.champion);
  }
}

function scoreThirdPlace(
  input: PredictionScoringInput,
  breakdown: ScoreBreakdown
) {
  if (
    input.actualThirdPlaceId &&
    input.predictedThirdPlaceId &&
    input.actualThirdPlaceId === input.predictedThirdPlaceId
  ) {
    addScore(breakdown, "thirdPlace", input.rules.thirdPlace);
  }
}

function createEmptyBreakdown(): ScoreBreakdown {
  return {
    groupExactScore: { count: 0, points: 0 },
    groupOutcome: { count: 0, points: 0 },
    qualifiedForR32: { count: 0, points: 0 },
    qualifiedForR16: { count: 0, points: 0 },
    qualifiedForQF: { count: 0, points: 0 },
    qualifiedForSF: { count: 0, points: 0 },
    finalists: { count: 0, points: 0 },
    thirdPlace: { count: 0, points: 0 },
    champion: { count: 0, points: 0 }
  };
}

function addScore(
  breakdown: ScoreBreakdown,
  category: ScoreCategory,
  points: number
) {
  breakdown[category].count += 1;
  breakdown[category].points += points;
}

function isCompleteScore(
  result: ScorableMatchResult
): result is ScorableMatchResult & { homeGoals: number; awayGoals: number } {
  return result.homeGoals !== null && result.awayGoals !== null;
}

function isCompleteKnockoutScore(
  result: ScorableKnockoutMatchResult
): result is ScorableKnockoutMatchResult & {
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number;
  awayGoals: number;
  qualifiedTeamId: string;
} {
  return (
    result.homeTeamId !== null &&
    result.awayTeamId !== null &&
    result.homeGoals !== null &&
    result.awayGoals !== null &&
    result.qualifiedTeamId !== null &&
    result.qualifiedTeamId !== undefined
  );
}

function isSameKnockoutFixture(
  predicted: ScorableKnockoutMatchResult,
  actual: ScorableKnockoutMatchResult
) {
  return (
    predicted.homeTeamId === actual.homeTeamId &&
    predicted.awayTeamId === actual.awayTeamId
  );
}

function getOutcome(homeGoals: number, awayGoals: number) {
  if (homeGoals > awayGoals) {
    return "HOME";
  }

  if (homeGoals < awayGoals) {
    return "AWAY";
  }

  return "DRAW";
}
