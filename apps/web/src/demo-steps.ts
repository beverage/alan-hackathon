// The demo's clock steps, shared by /desk and /projector.
// shortcut: the demo's steps are the times of the stub moments, in the fixture's order (companion.md section 8);
// give the pack its own steps file when the fixture goes.
import moments from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const steps = moments.map((m, i) => ({ at: m.moment.at, label: `${i + 1}. ${m.moment.at.slice(5, 16).replace("T", " ")} ${m.moment.memberId}` }));
export const plus = (wall: string, minutes: number) => new Date(Date.parse(`${wall}Z`) + minutes * 60_000).toISOString().slice(0, 19);
