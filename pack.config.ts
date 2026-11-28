// The one registration point for an idea pack. Base code reads this file and never imports a pack by name.
// To plug a pack in: point `dir` at packs/<idea>, then add its schema files and seed file below.
export type PackConfig = {
  name: string;
  dir: string | null;
  schema: string[]; // SQL files, relative to the repo root, applied after db/schema.sql
  seed: string | null; // a .ts module relative to the repo root, exporting `seed(sql)`
};

export const pack: PackConfig = {
  name: "move-together",
  dir: "packs/move-together",
  schema: ["packs/move-together/schema.sql"],
  seed: "packs/move-together/seed.ts",
};
