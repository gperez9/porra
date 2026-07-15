export type ScoringRules = {
  groupExactScore: number;
  groupOutcome: number;
  qualifiedForR32: number;
  qualifiedForR16: number;
  qualifiedForQF: number;
  qualifiedForSF: number;
  finalists: number;
  thirdPlace: number;
  champion: number;
};

export type ScoreCategory =
  | "groupExactScore"
  | "groupOutcome"
  | "qualifiedForR32"
  | "qualifiedForR16"
  | "qualifiedForQF"
  | "qualifiedForSF"
  | "finalists"
  | "thirdPlace"
  | "champion";

export const defaultScoringRules: ScoringRules = {
  groupExactScore: 3,
  groupOutcome: 1,
  qualifiedForR32: 2,
  qualifiedForR16: 3,
  qualifiedForQF: 4,
  qualifiedForSF: 5,
  finalists: 7,
  thirdPlace: 5,
  champion: 10
};
