import { describe, expect, it } from "vitest";
import { calculatePredictionScore } from "@/domain/scoring/scoringEngine";
import { defaultScoringRules } from "@/domain/scoring/scoringRules";

describe("scoring engine", () => {
  it("scores exact group results, round qualifications and champion", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [
        { matchId: "M1", homeGoals: 2, awayGoals: 1 },
        { matchId: "M2", homeGoals: 1, awayGoals: 1 },
        { matchId: "M3", homeGoals: 0, awayGoals: 1 }
      ],
      predictedGroupResults: [
        { matchId: "M1", homeGoals: 2, awayGoals: 1 },
        { matchId: "M2", homeGoals: 2, awayGoals: 2 },
        { matchId: "M3", homeGoals: 1, awayGoals: 0 }
      ],
      actualKnockoutResults: [],
      predictedKnockoutResults: [],
      actualQualifiedForR32: ["A", "B", "C"],
      predictedQualifiedForR32: ["A", "C", "D"],
      actualQualifiedForR16: ["A", "B"],
      predictedQualifiedForR16: ["A", "D"],
      actualQualifiedForQF: ["A"],
      predictedQualifiedForQF: ["A"],
      actualQualifiedForSF: ["A"],
      predictedQualifiedForSF: ["B"],
      actualFinalists: [],
      predictedFinalists: [],
      actualThirdPlaceId: null,
      predictedThirdPlaceId: null,
      actualChampionId: "A",
      predictedChampionId: "A"
    });

    expect(score.breakdown.groupExactScore).toEqual({ count: 1, points: 3 });
    expect(score.breakdown.groupOutcome).toEqual({ count: 1, points: 1 });
    expect(score.breakdown.qualifiedForR32).toEqual({ count: 2, points: 4 });
    expect(score.breakdown.qualifiedForR16).toEqual({ count: 1, points: 3 });
    expect(score.breakdown.qualifiedForQF).toEqual({ count: 1, points: 4 });
    expect(score.breakdown.qualifiedForSF).toEqual({ count: 0, points: 0 });
    expect(score.breakdown.finalists).toEqual({ count: 0, points: 0 });
    expect(score.breakdown.thirdPlace).toEqual({ count: 0, points: 0 });
    expect(score.breakdown.champion).toEqual({ count: 1, points: 10 });
    expect(score.totalPoints).toBe(25);
  });

  it("does not double count exact score as outcome", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [{ matchId: "M1", homeGoals: 3, awayGoals: 0 }],
      predictedGroupResults: [{ matchId: "M1", homeGoals: 3, awayGoals: 0 }],
      actualKnockoutResults: [],
      predictedKnockoutResults: [],
      actualQualifiedForR32: [],
      predictedQualifiedForR32: [],
      actualQualifiedForR16: [],
      predictedQualifiedForR16: [],
      actualQualifiedForQF: [],
      predictedQualifiedForQF: [],
      actualQualifiedForSF: [],
      predictedQualifiedForSF: [],
      actualFinalists: [],
      predictedFinalists: [],
      actualThirdPlaceId: null,
      predictedThirdPlaceId: null,
      actualChampionId: null,
      predictedChampionId: null
    });

    expect(score.breakdown.groupExactScore.count).toBe(1);
    expect(score.breakdown.groupOutcome.count).toBe(0);
    expect(score.totalPoints).toBe(defaultScoringRules.groupExactScore);
  });

  it("returns zero when there are no actual results", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [],
      predictedGroupResults: [{ matchId: "M1", homeGoals: 3, awayGoals: 0 }],
      actualKnockoutResults: [],
      predictedKnockoutResults: [],
      actualQualifiedForR32: [],
      predictedQualifiedForR32: ["A"],
      actualQualifiedForR16: [],
      predictedQualifiedForR16: ["A"],
      actualQualifiedForQF: [],
      predictedQualifiedForQF: ["A"],
      actualQualifiedForSF: [],
      predictedQualifiedForSF: ["A"],
      actualFinalists: [],
      predictedFinalists: ["A"],
      actualThirdPlaceId: null,
      predictedThirdPlaceId: "A",
      actualChampionId: null,
      predictedChampionId: "A"
    });

    expect(score.totalPoints).toBe(0);
  });

  it("scores exact knockout results when the predicted fixture matches the actual fixture", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [],
      predictedGroupResults: [],
      actualKnockoutResults: [
        {
          matchId: "actual-m75",
          matchNo: "M75",
          homeTeamId: "NED",
          awayTeamId: "MAR",
          homeGoals: 1,
          awayGoals: 1,
          qualifiedTeamId: "MAR"
        }
      ],
      predictedKnockoutResults: [
        {
          matchId: "predicted-m75",
          matchNo: "M75",
          homeTeamId: "NED",
          awayTeamId: "MAR",
          homeGoals: 1,
          awayGoals: 1,
          qualifiedTeamId: "MAR"
        }
      ],
      actualQualifiedForR32: [],
      predictedQualifiedForR32: [],
      actualQualifiedForR16: [],
      predictedQualifiedForR16: [],
      actualQualifiedForQF: [],
      predictedQualifiedForQF: [],
      actualQualifiedForSF: [],
      predictedQualifiedForSF: [],
      actualFinalists: [],
      predictedFinalists: [],
      actualThirdPlaceId: null,
      predictedThirdPlaceId: null,
      actualChampionId: null,
      predictedChampionId: null
    });

    expect(score.breakdown.groupExactScore).toEqual({ count: 1, points: 3 });
    expect(score.totalPoints).toBe(defaultScoringRules.groupExactScore);
  });

  it("does not score exact knockout results for a different fixture with the same score", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [],
      predictedGroupResults: [],
      actualKnockoutResults: [
        {
          matchId: "actual-m75",
          matchNo: "M75",
          homeTeamId: "NED",
          awayTeamId: "MAR",
          homeGoals: 1,
          awayGoals: 1,
          qualifiedTeamId: "MAR"
        }
      ],
      predictedKnockoutResults: [
        {
          matchId: "predicted-m75",
          matchNo: "M75",
          homeTeamId: "NED",
          awayTeamId: "SCO",
          homeGoals: 1,
          awayGoals: 1,
          qualifiedTeamId: "NED"
        }
      ],
      actualQualifiedForR32: [],
      predictedQualifiedForR32: [],
      actualQualifiedForR16: [],
      predictedQualifiedForR16: [],
      actualQualifiedForQF: [],
      predictedQualifiedForQF: [],
      actualQualifiedForSF: [],
      predictedQualifiedForSF: [],
      actualFinalists: [],
      predictedFinalists: [],
      actualThirdPlaceId: null,
      predictedThirdPlaceId: null,
      actualChampionId: null,
      predictedChampionId: null
    });

    expect(score.breakdown.groupExactScore).toEqual({ count: 0, points: 0 });
    expect(score.totalPoints).toBe(0);
  });

  it("scores the third-place winner separately from the champion", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [],
      predictedGroupResults: [],
      actualKnockoutResults: [],
      predictedKnockoutResults: [],
      actualQualifiedForR32: [],
      predictedQualifiedForR32: [],
      actualQualifiedForR16: [],
      predictedQualifiedForR16: [],
      actualQualifiedForQF: [],
      predictedQualifiedForQF: [],
      actualQualifiedForSF: [],
      predictedQualifiedForSF: [],
      actualFinalists: [],
      predictedFinalists: [],
      actualThirdPlaceId: "CRO",
      predictedThirdPlaceId: "CRO",
      actualChampionId: "ARG",
      predictedChampionId: "FRA"
    });

    expect(score.breakdown.thirdPlace).toEqual({ count: 1, points: 5 });
    expect(score.breakdown.champion).toEqual({ count: 0, points: 0 });
    expect(score.totalPoints).toBe(defaultScoringRules.thirdPlace);
  });

  it("scores seven points for each predicted finalist", () => {
    const score = calculatePredictionScore({
      rules: defaultScoringRules,
      actualGroupResults: [],
      predictedGroupResults: [],
      actualKnockoutResults: [],
      predictedKnockoutResults: [],
      actualQualifiedForR32: [],
      predictedQualifiedForR32: [],
      actualQualifiedForR16: [],
      predictedQualifiedForR16: [],
      actualQualifiedForQF: [],
      predictedQualifiedForQF: [],
      actualQualifiedForSF: [],
      predictedQualifiedForSF: [],
      actualFinalists: ["ARG", "FRA"],
      predictedFinalists: ["FRA", "BRA"],
      actualThirdPlaceId: null,
      predictedThirdPlaceId: null,
      actualChampionId: "ARG",
      predictedChampionId: "BRA"
    });

    expect(score.breakdown.finalists).toEqual({ count: 1, points: 7 });
    expect(score.breakdown.champion).toEqual({ count: 0, points: 0 });
    expect(score.totalPoints).toBe(defaultScoringRules.finalists);
  });
});
