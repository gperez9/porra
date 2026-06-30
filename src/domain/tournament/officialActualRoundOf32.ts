import type {
  KnockoutTemplateMatch,
  ResolvedKnockoutMatch
} from "./knockoutBracket";

export const officialActualRoundOf32Fixtures = [
  { matchNo: "M73", homeFifaCode: "RSA", awayFifaCode: "CAN" },
  { matchNo: "M74", homeFifaCode: "GER", awayFifaCode: "PAR" },
  { matchNo: "M75", homeFifaCode: "NED", awayFifaCode: "MAR" },
  { matchNo: "M76", homeFifaCode: "BRA", awayFifaCode: "JPN" },
  { matchNo: "M77", homeFifaCode: "FRA", awayFifaCode: "SWE" },
  { matchNo: "M78", homeFifaCode: "CIV", awayFifaCode: "NOR" },
  { matchNo: "M79", homeFifaCode: "MEX", awayFifaCode: "ECU" },
  { matchNo: "M80", homeFifaCode: "ENG", awayFifaCode: "COD" },
  { matchNo: "M81", homeFifaCode: "USA", awayFifaCode: "BIH" },
  { matchNo: "M82", homeFifaCode: "BEL", awayFifaCode: "SEN" },
  { matchNo: "M83", homeFifaCode: "POR", awayFifaCode: "CRO" },
  { matchNo: "M84", homeFifaCode: "ESP", awayFifaCode: "AUT" },
  { matchNo: "M85", homeFifaCode: "SUI", awayFifaCode: "ALG" },
  { matchNo: "M86", homeFifaCode: "ARG", awayFifaCode: "CPV" },
  { matchNo: "M87", homeFifaCode: "COL", awayFifaCode: "GHA" },
  { matchNo: "M88", homeFifaCode: "AUS", awayFifaCode: "EGY" }
] as const;

export function buildOfficialActualRoundOf32Matches(
  template: KnockoutTemplateMatch[],
  teams: Array<{
    id: string;
    fifaCode: string;
  }>
): ResolvedKnockoutMatch[] {
  const fixtureByMatchNo = new Map<
    string,
    (typeof officialActualRoundOf32Fixtures)[number]
  >(
    officialActualRoundOf32Fixtures.map((fixture) => [
      fixture.matchNo,
      fixture
    ])
  );
  const teamIdByFifaCode = new Map(
    teams.map((team) => [team.fifaCode, team.id])
  );

  return template
    .filter((match) => match.stage === "R32")
    .sort((a, b) => a.order - b.order)
    .map((match) => {
      const fixture = fixtureByMatchNo.get(match.matchNo);

      if (!fixture) {
        throw new Error(
          `Missing official Round of 32 fixture for ${match.matchNo}.`
        );
      }

      return {
        ...match,
        homeTeamId: teamIdByFifaCode.get(fixture.homeFifaCode) ?? null,
        awayTeamId: teamIdByFifaCode.get(fixture.awayFifaCode) ?? null
      };
    });
}
