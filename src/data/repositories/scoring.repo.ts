import type { Prisma } from "@prisma/client";
import { db } from "@/data/db";
import { calculateGroupStandings } from "@/domain/tournament/groupStandings";
import type { GroupMatchResult } from "@/domain/tournament/types";
import { calculatePredictionScore } from "@/domain/scoring/scoringEngine";
import type {
  ScoreCategory,
  ScoringRules
} from "@/domain/scoring/scoringRules";
import { getPredictionStatusLabel } from "@/domain/predictions/dashboardSummary";
import { rankThirdPlacedTeams } from "@/domain/tournament/thirdPlacedTeams";
import {
  resolveKnockoutBracket,
  type KnockoutTemplateMatch
} from "@/domain/tournament/knockoutBracket";
import type { ScoreBreakdown } from "@/domain/scoring/scoringEngine";
import { buildOfficialActualRoundOf32Matches } from "@/domain/tournament/officialActualRoundOf32";
import {
  findPredictionGroupEditorData,
  findPredictionKnockoutEditorData
} from "./predictions.repo";
import { requireCurrentTournament } from "./tournament.repo";
import scoringRulesSeed from "../../../prisma/seed/fifa-2026/scoring-rules.json";

const activeScoringRules = scoringRulesSeed as ScoringRules;

export type LeaderboardDetailItem = {
  label: string;
  description: string;
  points: number;
};

export type LeaderboardDetails = Record<ScoreCategory, LeaderboardDetailItem[]>;

export type LeaderboardEntry = {
  rank: number;
  predictionId: string;
  predictionName: string;
  username: string;
  status: string;
  totalPoints: number;
  breakdown: Prisma.JsonValue;
  details: LeaderboardDetails;
  calculatedAt: Date | null;
};

export async function recalculateAllPredictionScores() {
  const tournament = await requireCurrentTournament();
  const [actualData, predictions] = await Promise.all([
    buildActualScoringData(tournament.id),
    db.prediction.findMany({
      where: { tournamentId: tournament.id },
      include: { user: true }
    })
  ]);

  const calculatedScores = await Promise.all(
    predictions.map(async (prediction) => {
      const predictionData = await buildPredictionScoringData(
        prediction.userId,
        prediction.id
      );

      return {
        predictionId: prediction.id,
        score: calculatePredictionScore({
          rules: activeScoringRules,
          predictedGroupResults: predictionData.predictedGroupResults,
          actualGroupResults: actualData.actualGroupResults,
          predictedKnockoutResults: predictionData.predictedKnockoutResults,
          actualKnockoutResults: actualData.actualKnockoutResults,
          predictedQualifiedForR32: predictionData.predictedQualifiedForR32,
          actualQualifiedForR32: actualData.actualQualifiedForR32,
          predictedQualifiedForR16: predictionData.predictedQualifiedForR16,
          actualQualifiedForR16: actualData.actualQualifiedForR16,
          predictedQualifiedForQF: predictionData.predictedQualifiedForQF,
          actualQualifiedForQF: actualData.actualQualifiedForQF,
          predictedQualifiedForSF: predictionData.predictedQualifiedForSF,
          actualQualifiedForSF: actualData.actualQualifiedForSF,
          predictedFinalists: predictionData.predictedFinalists,
          actualFinalists: actualData.actualFinalists,
          predictedThirdPlaceId: predictionData.predictedThirdPlaceId,
          actualThirdPlaceId: actualData.actualThirdPlaceId,
          predictedChampionId: predictionData.predictedChampionId,
          actualChampionId: actualData.actualChampionId
        })
      };
    })
  );

  await db.$transaction(
    calculatedScores.map(({ predictionId, score }) =>
      db.predictionScore.upsert({
        where: { predictionId },
        create: {
          predictionId,
          totalPoints: score.totalPoints,
          breakdown: score.breakdown,
          calculatedAt: new Date()
        },
        update: {
          totalPoints: score.totalPoints,
          breakdown: score.breakdown,
          calculatedAt: new Date()
        }
      })
    )
  );
}

export async function findLeaderboard(): Promise<LeaderboardEntry[]> {
  const tournament = await requireCurrentTournament();
  const predictions = await db.prediction.findMany({
    where: { tournamentId: tournament.id },
    include: {
      user: true,
      score: true
    },
    orderBy: [{ updatedAt: "asc" }, { createdAt: "asc" }]
  });
  const entriesWithStatus = await Promise.all(
    predictions.map(async (prediction) => {
      const [groupMatchesCompleted, knockoutMatchesCompleted, details] =
        await Promise.all([
          db.predictedMatchResult.count({
            where: {
              predictionId: prediction.id,
              match: { stage: "GROUP" },
              homeGoals: { not: null },
              awayGoals: { not: null }
            }
          }),
          db.predictedMatchResult.count({
            where: {
              predictionId: prediction.id,
              match: { stage: { not: "GROUP" } },
              qualifiedTeamId: { not: null }
            }
          }),
          buildLeaderboardDetails(prediction.userId, prediction.id)
        ]);
      const liveBreakdown = buildBreakdownFromDetails(details);
      const liveTotalPoints = Object.values(liveBreakdown).reduce(
        (total, item) => total + item.points,
        0
      );

      return {
        predictionId: prediction.id,
        predictionName: prediction.name,
        username: prediction.user.username,
        status: getPredictionStatusLabel({
          groupMatchesCompleted,
          knockoutMatchesCompleted
        }),
        totalPoints: liveTotalPoints,
        breakdown: liveBreakdown as Prisma.JsonValue,
        details,
        calculatedAt: prediction.score?.calculatedAt ?? null
      };
    })
  );
  const entries = entriesWithStatus.sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      a.predictionName.localeCompare(b.predictionName) ||
      a.username.localeCompare(b.username) ||
      a.predictionId.localeCompare(b.predictionId)
  );

  return entries.map((entry, index) => ({
    rank: index + 1,
    ...entry
  }));
}

async function buildLeaderboardDetails(
  userId: string,
  predictionId: string
): Promise<LeaderboardDetails> {
  const [actualData, predictionData, predictedGroupResults] = await Promise.all([
    buildActualLeaderboardData(),
    buildPredictionLeaderboardData(userId, predictionId),
    db.predictedMatchResult.findMany({
      where: { predictionId, match: { stage: "GROUP" } },
      include: { match: true }
    })
  ]);
  const predictedGroupByMatchId = new Map(
    predictedGroupResults.map((result) => [result.matchId, result])
  );
  const predictedKnockoutByMatchNo = new Map(
    predictionData.predictedKnockoutResults.map((result) => [
      result.matchNo,
      result
    ])
  );
  const details = createEmptyDetails();

  for (const actual of actualData.groupResults) {
    if (!isCompleteScore(actual)) {
      continue;
    }

    const predicted = predictedGroupByMatchId.get(actual.matchId);

    if (!predicted || !isCompleteScore(predicted)) {
      continue;
    }

    const item = {
      label: `${actual.matchNo}: ${actual.homeTeamName} ${actual.homeGoals}-${actual.awayGoals} ${actual.awayTeamName}`,
      description: `Tu prediccion: ${predicted.homeGoals}-${predicted.awayGoals}`,
      points: 0
    };

    if (
      predicted.homeGoals === actual.homeGoals &&
      predicted.awayGoals === actual.awayGoals
    ) {
      details.groupExactScore.push({
        ...item,
        points: activeScoringRules.groupExactScore
      });
      continue;
    }

    if (
      getOutcome(predicted.homeGoals, predicted.awayGoals) ===
      getOutcome(actual.homeGoals, actual.awayGoals)
    ) {
      details.groupOutcome.push({
        ...item,
        points: activeScoringRules.groupOutcome
      });
    }
  }

  for (const actual of actualData.knockoutResults) {
    if (!isCompleteKnockoutScore(actual)) {
      continue;
    }

    const predicted = predictedKnockoutByMatchNo.get(actual.matchNo);

    if (
      !predicted ||
      !isCompleteScore(predicted) ||
      !predicted.qualifiedTeamId ||
      predicted.homeGoals !== actual.homeGoals ||
      predicted.awayGoals !== actual.awayGoals ||
      predicted.qualifiedTeamId !== actual.qualifiedTeamId ||
      predicted.homeTeamId !== actual.homeTeamId ||
      predicted.awayTeamId !== actual.awayTeamId
    ) {
      continue;
    }

    details.groupExactScore.push({
      label: `${actual.matchNo}: ${actual.homeTeamName} ${actual.homeGoals}-${actual.awayGoals} ${actual.awayTeamName}`,
      description: `Tu prediccion: ${predicted.homeGoals}-${predicted.awayGoals}`,
      points: activeScoringRules.groupExactScore
    });
  }

  addQualifiedDetails({
    details,
    category: "qualifiedForR32",
    predictedTeams: predictionData.predictedQualifiedForR32,
    actualTeams: actualData.qualifiedForR32,
    description: "Clasificado a dieciseisavos",
    points: activeScoringRules.qualifiedForR32
  });
  addQualifiedDetails({
    details,
    category: "qualifiedForR16",
    predictedTeams: predictionData.predictedQualifiedForR16,
    actualTeams: actualData.qualifiedForR16,
    description: "Clasificado a octavos",
    points: activeScoringRules.qualifiedForR16
  });
  addQualifiedDetails({
    details,
    category: "qualifiedForQF",
    predictedTeams: predictionData.predictedQualifiedForQF,
    actualTeams: actualData.qualifiedForQF,
    description: "Clasificado a cuartos",
    points: activeScoringRules.qualifiedForQF
  });
  addQualifiedDetails({
    details,
    category: "qualifiedForSF",
    predictedTeams: predictionData.predictedQualifiedForSF,
    actualTeams: actualData.qualifiedForSF,
    description: "Clasificado a semifinales",
    points: activeScoringRules.qualifiedForSF
  });
  addQualifiedDetails({
    details,
    category: "finalists",
    predictedTeams: predictionData.predictedFinalists,
    actualTeams: actualData.finalists,
    description: "Finalista",
    points: activeScoringRules.finalists
  });

  if (
    actualData.thirdPlace &&
    predictionData.thirdPlace &&
    actualData.thirdPlace.teamId === predictionData.thirdPlace.teamId
  ) {
    details.thirdPlace.push({
      label: actualData.thirdPlace.teamName,
      description: "Tercer clasificado acertado",
      points: activeScoringRules.thirdPlace
    });
  }

  if (
    actualData.champion &&
    predictionData.champion &&
    actualData.champion.teamId === predictionData.champion.teamId
  ) {
    details.champion.push({
      label: actualData.champion.teamName,
      description: "Campeon acertado",
      points: activeScoringRules.champion
    });
  }

  return details;
}

async function buildActualLeaderboardData() {
  const tournament = await requireCurrentTournament();
  const [
    actualGroupResults,
    groups,
    actualKnockoutResults,
    knockoutMatches,
    teams
  ] = await Promise.all([
      db.actualMatchResult.findMany({
        where: { match: { tournamentId: tournament.id, stage: "GROUP" } },
        include: {
          match: {
            include: {
              homeTeam: true,
              awayTeam: true
            }
          }
        }
      }),
      db.group.findMany({
        where: { tournamentId: tournament.id },
        orderBy: { code: "asc" },
        include: {
          slots: {
            orderBy: { slot: "asc" },
            include: { team: true }
          },
          matches: {
            where: { stage: "GROUP" },
            include: { actualResult: true }
          }
        }
      }),
      db.actualMatchResult.findMany({
        where: {
          match: { tournamentId: tournament.id, stage: { not: "GROUP" } }
        },
        include: {
          qualifiedTeam: true,
          match: true
        }
      }),
      db.match.findMany({
        where: { tournamentId: tournament.id, stage: { not: "GROUP" } },
        orderBy: { order: "asc" }
      }),
      db.team.findMany({
        where: { tournamentId: tournament.id }
      })
    ]);
  const groupStandings = buildActualGroupStandings(groups);
  const actualKnockoutResolved = buildActualResolvedKnockoutResults(
    knockoutMatches,
    actualKnockoutResults,
    teams
  );
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const allGroupsComplete = groupStandings.every((group) => group.standings);
  const qualifiedForR32 = allGroupsComplete
    ? groupStandings.flatMap((group) =>
        (group.standings ?? [])
          .filter((standing) => standing.position <= 2)
          .map((standing) => ({
            teamId: standing.teamId,
            teamName: group.teamNameById.get(standing.teamId) ?? standing.teamId
          }))
      )
    : [];
  const bestThirds = allGroupsComplete
    ? rankThirdPlacedTeams(
        groupStandings.flatMap((group) => {
          const third = group.standings?.find(
            (standing) => standing.position === 3
          );
          const team = group.teams.find(
            (candidate) => candidate.id === third?.teamId
          );

          return third && team
            ? [
                {
                  groupCode: group.code,
                  teamId: third.teamId,
                  points: third.points,
                  goalDifference: third.goalDifference,
                  goalsFor: third.goalsFor,
                  fifaRankingSeed: team.fifaRankingSeed
                }
              ]
            : [];
        })
      )
        .slice(0, 8)
        .map((team) => ({
          teamId: team.teamId,
          teamName:
            groupStandings
              .find((group) => group.teamNameById.has(team.teamId))
              ?.teamNameById.get(team.teamId) ?? team.teamId
        }))
    : [];

  return {
    groupResults: actualGroupResults.map((result) => ({
      matchId: result.matchId,
      matchNo: result.match.matchNo,
      homeTeamName: result.match.homeTeam?.shortName ?? result.match.homeSource,
      awayTeamName: result.match.awayTeam?.shortName ?? result.match.awaySource,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals
    })),
    knockoutResults: actualKnockoutResolved.map((result) => ({
      matchId: result.matchId,
      matchNo: result.matchNo,
      homeTeamId: result.homeTeamId,
      awayTeamId: result.awayTeamId,
      homeTeamName: result.homeTeamId
        ? (teamById.get(result.homeTeamId)?.shortName ?? result.homeTeamId)
        : null,
      awayTeamName: result.awayTeamId
        ? (teamById.get(result.awayTeamId)?.shortName ?? result.awayTeamId)
        : null,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      qualifiedTeamId: result.qualifiedTeamId
    })),
    qualifiedForR32: [...qualifiedForR32, ...bestThirds],
    qualifiedForR16: getActualQualifiedTeamsFromStage(
      actualKnockoutResults,
      "R32"
    ),
    qualifiedForQF: getActualQualifiedTeamsFromStage(
      actualKnockoutResults,
      "R16"
    ),
    qualifiedForSF: getActualQualifiedTeamsFromStage(
      actualKnockoutResults,
      "QF"
    ),
    finalists: getActualQualifiedTeamsFromStage(actualKnockoutResults, "SF"),
    thirdPlace: getActualQualifiedTeamsFromStage(
      actualKnockoutResults,
      "THIRD_PLACE"
    )[0]?.teamId
      ? {
          teamId: getActualQualifiedTeamsFromStage(
            actualKnockoutResults,
            "THIRD_PLACE"
          )[0].teamId,
          teamName: getActualQualifiedTeamsFromStage(
            actualKnockoutResults,
            "THIRD_PLACE"
          )[0].teamName
        }
      : null,
    champion: getActualQualifiedTeamsFromStage(
      actualKnockoutResults,
      "FINAL"
    )[0]?.teamId
      ? {
          teamId: getActualQualifiedTeamsFromStage(
            actualKnockoutResults,
            "FINAL"
          )[0].teamId,
          teamName: getActualQualifiedTeamsFromStage(
            actualKnockoutResults,
            "FINAL"
          )[0].teamName
        }
      : null
  };
}

async function buildPredictionLeaderboardData(
  userId: string,
  predictionId: string
) {
  const [groupData, knockoutData] = await Promise.all([
    findPredictionGroupEditorData(userId, predictionId),
    findPredictionKnockoutEditorData(userId, predictionId)
  ]);

  return {
    predictedQualifiedForR32: groupData?.qualificationSummary
      ? [
          ...groupData.qualificationSummary.direct.map((team) => ({
            teamId: team.teamId,
            teamName: team.teamName
          })),
          ...groupData.qualificationSummary.bestThirds.map((team) => ({
            teamId: team.teamId,
            teamName: team.teamName
          }))
        ]
      : [],
    predictedQualifiedForR16: getPredictedQualifiedTeamsFromStage(
      knockoutData?.matches ?? [],
      "R32"
    ),
    predictedQualifiedForQF: getPredictedQualifiedTeamsFromStage(
      knockoutData?.matches ?? [],
      "R16"
    ),
    predictedQualifiedForSF: getPredictedQualifiedTeamsFromStage(
      knockoutData?.matches ?? [],
      "QF"
    ),
    predictedFinalists: getPredictedQualifiedTeamsFromStage(
      knockoutData?.matches ?? [],
      "SF"
    ),
    thirdPlace:
      getPredictedQualifiedTeamsFromStage(
        knockoutData?.matches ?? [],
        "THIRD_PLACE"
      )[0] ?? null,
    champion: knockoutData?.champion ?? null,
    predictedKnockoutResults: (knockoutData?.matches ?? []).map((match) => ({
      matchId: match.id,
      matchNo: match.matchNo,
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      homeGoals: match.homeGoals,
      awayGoals: match.awayGoals,
      qualifiedTeamId: match.qualifiedTeamId
    }))
  };
}

function buildActualGroupStandings(
  groups: Array<{
    code: string;
    slots: Array<{
      team: {
        id: string;
        name: string;
        fifaCode: string;
        fifaRankingSeed: number;
      };
    }>;
    matches: Array<{
      homeTeamId: string | null;
      awayTeamId: string | null;
      actualResult: {
        homeGoals: number | null;
        awayGoals: number | null;
      } | null;
    }>;
  }>
) {
  return groups.map((group) => {
    const teams = group.slots.map(({ team }) => ({
      id: team.id,
      name: team.name,
      fifaCode: team.fifaCode,
      fifaRankingSeed: team.fifaRankingSeed
    }));
    const teamNameById = new Map(teams.map((team) => [team.id, team.name]));
    const completedMatches: GroupMatchResult[] = group.matches.flatMap(
      (match) =>
        match.homeTeamId &&
        match.awayTeamId &&
        match.actualResult?.homeGoals !== null &&
        match.actualResult?.homeGoals !== undefined &&
        match.actualResult.awayGoals !== null &&
        match.actualResult.awayGoals !== undefined
          ? [
              {
                homeTeamId: match.homeTeamId,
                awayTeamId: match.awayTeamId,
                homeGoals: match.actualResult.homeGoals,
                awayGoals: match.actualResult.awayGoals
              }
            ]
          : []
    );

    return {
      code: group.code,
      teams,
      teamNameById,
      standings:
        completedMatches.length === 6
          ? calculateGroupStandings(teams, completedMatches)
          : null
    };
  });
}

function createEmptyDetails(): LeaderboardDetails {
  return {
    groupExactScore: [],
    groupOutcome: [],
    qualifiedForR32: [],
    qualifiedForR16: [],
    qualifiedForQF: [],
    qualifiedForSF: [],
    finalists: [],
    thirdPlace: [],
    champion: []
  };
}

function buildBreakdownFromDetails(details: LeaderboardDetails): ScoreBreakdown {
  return Object.fromEntries(
    Object.entries(details).map(([category, items]) => [
      category,
      {
        count: items.length,
        points: items.reduce((total, item) => total + item.points, 0)
      }
    ])
  ) as ScoreBreakdown;
}

function addQualifiedDetails({
  actualTeams,
  category,
  description,
  details,
  points,
  predictedTeams
}: {
  actualTeams: Array<{ teamId: string; teamName: string }>;
  category: ScoreCategory;
  description: string;
  details: LeaderboardDetails;
  points: number;
  predictedTeams: Array<{ teamId: string; teamName: string }>;
}) {
  const predictedQualified = new Set(predictedTeams.map((team) => team.teamId));

  for (const team of actualTeams) {
    if (predictedQualified.has(team.teamId)) {
      details[category].push({
        label: team.teamName,
        description,
        points
      });
    }
  }
}

function isCompleteScore(result: {
  homeGoals: number | null;
  awayGoals: number | null;
}): result is { homeGoals: number; awayGoals: number } {
  return result.homeGoals !== null && result.awayGoals !== null;
}

function isCompleteKnockoutScore(result: {
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeGoals: number | null;
  awayGoals: number | null;
  qualifiedTeamId: string | null;
}): result is {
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
    result.qualifiedTeamId !== null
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

async function buildActualScoringData(tournamentId: string) {
  const [
    actualGroupResults,
    groups,
    actualKnockoutResults,
    knockoutMatches,
    teams
  ] = await Promise.all([
    db.actualMatchResult.findMany({
      where: { match: { tournamentId, stage: "GROUP" } },
      include: { match: true }
    }),
    db.group.findMany({
      where: { tournamentId },
      orderBy: { code: "asc" },
      include: {
        slots: {
          orderBy: { slot: "asc" },
          include: { team: true }
        },
        matches: {
          where: { stage: "GROUP" },
          include: { actualResult: true }
        }
      }
    }),
    db.actualMatchResult.findMany({
      where: { match: { tournamentId, stage: { not: "GROUP" } } },
      include: {
        qualifiedTeam: true,
        match: true
      }
    }),
    db.match.findMany({
      where: { tournamentId, stage: { not: "GROUP" } },
      orderBy: { order: "asc" }
    }),
    db.team.findMany({
      where: { tournamentId }
    })
  ]);
  const groupStandings = groups.map((group) => {
    const teams = group.slots.map(({ team }) => ({
      id: team.id,
      name: team.name,
      fifaCode: team.fifaCode,
      fifaRankingSeed: team.fifaRankingSeed
    }));
    const completedMatches: GroupMatchResult[] = group.matches.flatMap(
      (match) =>
        match.homeTeamId &&
        match.awayTeamId &&
        match.actualResult?.homeGoals !== null &&
        match.actualResult?.homeGoals !== undefined &&
        match.actualResult.awayGoals !== null &&
        match.actualResult.awayGoals !== undefined
          ? [
              {
                homeTeamId: match.homeTeamId,
                awayTeamId: match.awayTeamId,
                homeGoals: match.actualResult.homeGoals,
                awayGoals: match.actualResult.awayGoals
              }
            ]
          : []
    );

    return {
      code: group.code,
      teams,
      standings:
        completedMatches.length === 6
          ? calculateGroupStandings(teams, completedMatches)
          : null
    };
  });
  const allGroupsComplete = groupStandings.every((group) => group.standings);
  const directQualified = allGroupsComplete
    ? groupStandings.flatMap((group) =>
        (group.standings ?? [])
          .filter((standing) => standing.position <= 2)
          .map((standing) => standing.teamId)
      )
    : [];
  const bestThirds = allGroupsComplete
    ? rankThirdPlacedTeams(
        groupStandings.flatMap((group) => {
          const third = group.standings?.find(
            (standing) => standing.position === 3
          );
          const team = group.teams.find(
            (candidate) => candidate.id === third?.teamId
          );

          return third && team
            ? [
                {
                  groupCode: group.code,
                  teamId: third.teamId,
                  points: third.points,
                  goalDifference: third.goalDifference,
                  goalsFor: third.goalsFor,
                  fifaRankingSeed: team.fifaRankingSeed
                }
              ]
            : [];
        })
      )
        .slice(0, 8)
        .map((team) => team.teamId)
    : [];

  return {
    actualGroupResults: actualGroupResults.map((result) => ({
      matchId: result.matchId,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals
    })),
    actualKnockoutResults: buildActualResolvedKnockoutResults(
      knockoutMatches,
      actualKnockoutResults,
      teams
    ),
    actualQualifiedForR32: [...directQualified, ...bestThirds],
    actualQualifiedForR16: getActualQualifiedTeamIdsFromStage(
      actualKnockoutResults,
      "R32"
    ),
    actualQualifiedForQF: getActualQualifiedTeamIdsFromStage(
      actualKnockoutResults,
      "R16"
    ),
    actualQualifiedForSF: getActualQualifiedTeamIdsFromStage(
      actualKnockoutResults,
      "QF"
    ),
    actualFinalists: getActualQualifiedTeamIdsFromStage(
      actualKnockoutResults,
      "SF"
    ),
    actualThirdPlaceId:
      getActualQualifiedTeamIdsFromStage(
        actualKnockoutResults,
        "THIRD_PLACE"
      )[0] ?? null,
    actualChampionId:
      getActualQualifiedTeamIdsFromStage(actualKnockoutResults, "FINAL")[0] ??
      null
  };
}

async function buildPredictionScoringData(
  userId: string,
  predictionId: string
) {
  const [groupResults, groupData, knockoutData] = await Promise.all([
    db.predictedMatchResult.findMany({
      where: { predictionId, match: { stage: "GROUP" } }
    }),
    findPredictionGroupEditorData(userId, predictionId),
    findPredictionKnockoutEditorData(userId, predictionId)
  ]);

  return {
    predictedGroupResults: groupResults.map((result) => ({
      matchId: result.matchId,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals
    })),
    predictedKnockoutResults: (knockoutData?.matches ?? []).map((match) => ({
      matchId: match.id,
      matchNo: match.matchNo,
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      homeGoals: match.homeGoals,
      awayGoals: match.awayGoals,
      qualifiedTeamId: match.qualifiedTeamId
    })),
    predictedQualifiedForR32: groupData?.qualificationSummary
      ? [
          ...groupData.qualificationSummary.direct.map((team) => team.teamId),
          ...groupData.qualificationSummary.bestThirds.map(
            (team) => team.teamId
          )
        ]
      : [],
    predictedQualifiedForR16: getPredictedQualifiedTeamIdsFromStage(
      knockoutData?.matches ?? [],
      "R32"
    ),
    predictedQualifiedForQF: getPredictedQualifiedTeamIdsFromStage(
      knockoutData?.matches ?? [],
      "R16"
    ),
    predictedQualifiedForSF: getPredictedQualifiedTeamIdsFromStage(
      knockoutData?.matches ?? [],
      "QF"
    ),
    predictedFinalists: getPredictedQualifiedTeamIdsFromStage(
      knockoutData?.matches ?? [],
      "SF"
    ),
    predictedThirdPlaceId:
      getPredictedQualifiedTeamIdsFromStage(
        knockoutData?.matches ?? [],
        "THIRD_PLACE"
      )[0] ?? null,
    predictedChampionId: knockoutData?.champion?.teamId ?? null
  };
}

function buildActualResolvedKnockoutResults(
  knockoutMatches: Array<{
    id: string;
    matchNo: string;
    stage: string;
    homeSource: string;
    awaySource: string;
    order: number;
  }>,
  actualKnockoutResults: Array<{
    matchId: string;
    homeGoals: number | null;
    awayGoals: number | null;
    qualifiedTeamId: string | null;
    match: { matchNo: string };
  }>,
  teams: Array<{
    id: string;
    fifaCode: string;
  }>
) {
  const template = knockoutMatches.map((match) => ({
    matchNo: match.matchNo,
    stage: match.stage as KnockoutTemplateMatch["stage"],
    homeSource: match.homeSource,
    awaySource: match.awaySource,
    order: match.order
  }));
  const roundOf32Matches = buildOfficialActualRoundOf32Matches(
    template,
    teams
  );
  const resolvedMatches = resolveKnockoutBracket(
    template,
    roundOf32Matches,
    actualKnockoutResults.map((result) => ({
      matchNo: result.match.matchNo,
      qualifiedTeamId: result.qualifiedTeamId
    }))
  );
  const matchRowByMatchNo = new Map(
    knockoutMatches.map((match) => [match.matchNo, match])
  );
  const actualResultByMatchId = new Map(
    actualKnockoutResults.map((result) => [result.matchId, result])
  );

  return resolvedMatches.map((match) => {
    const matchRow = matchRowByMatchNo.get(match.matchNo);
    const actualResult = matchRow
      ? actualResultByMatchId.get(matchRow.id)
      : undefined;
    const hasUsableResult =
      actualResult?.qualifiedTeamId &&
      (actualResult.qualifiedTeamId === match.homeTeamId ||
        actualResult.qualifiedTeamId === match.awayTeamId);

    return {
      matchId: matchRow?.id ?? match.matchNo,
      matchNo: match.matchNo,
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      homeGoals: hasUsableResult ? (actualResult.homeGoals ?? null) : null,
      awayGoals: hasUsableResult ? (actualResult.awayGoals ?? null) : null,
      qualifiedTeamId: hasUsableResult ? actualResult.qualifiedTeamId : null
    };
  });
}

function getActualQualifiedTeamsFromStage(
  results: Array<{
    qualifiedTeamId: string | null;
    qualifiedTeam: { name: string } | null;
    match: { stage: string };
  }>,
  stage: string
) {
  return results.flatMap((result) =>
    result.match.stage === stage && result.qualifiedTeamId
      ? [
          {
            teamId: result.qualifiedTeamId,
            teamName: result.qualifiedTeam?.name ?? result.qualifiedTeamId
          }
        ]
      : []
  );
}

function getActualQualifiedTeamIdsFromStage(
  results: Array<{
    qualifiedTeamId: string | null;
    match: { stage: string };
  }>,
  stage: string
) {
  return results.flatMap((result) =>
    result.match.stage === stage && result.qualifiedTeamId
      ? [result.qualifiedTeamId]
      : []
  );
}

function getPredictedQualifiedTeamsFromStage(
  matches: Array<{
    stage: string;
    qualifiedTeamId: string | null;
    homeTeamId: string | null;
    awayTeamId: string | null;
    homeTeamName: string | null;
    awayTeamName: string | null;
  }>,
  stage: string
) {
  return matches.flatMap((match) => {
    if (match.stage !== stage || !match.qualifiedTeamId) {
      return [];
    }

    const teamName =
      match.qualifiedTeamId === match.homeTeamId
        ? match.homeTeamName
        : match.qualifiedTeamId === match.awayTeamId
          ? match.awayTeamName
          : null;

    return [
      {
        teamId: match.qualifiedTeamId,
        teamName: teamName ?? match.qualifiedTeamId
      }
    ];
  });
}

function getPredictedQualifiedTeamIdsFromStage(
  matches: Array<{
    stage: string;
    qualifiedTeamId: string | null;
  }>,
  stage: string
) {
  return matches.flatMap((match) =>
    match.stage === stage && match.qualifiedTeamId
      ? [match.qualifiedTeamId]
      : []
  );
}
