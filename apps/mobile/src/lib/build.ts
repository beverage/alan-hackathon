// Pure: what the settings screen shows as the build label. At 17:00 all three phones must show the same label.
export type BuildInfo = {
  variant: string;
  commit: string;
  updateId: string | null;
  channel: string | null;
  isEmbeddedLaunch: boolean;
  createdAt: Date | null;
};

export function buildLabel(b: BuildInfo): string {
  const update = b.isEmbeddedLaunch || !b.updateId ? "embedded" : `update ${b.updateId.slice(0, 8)}`;
  const when = b.createdAt ? ` · ${b.createdAt.toISOString().slice(0, 16).replace("T", " ")}Z` : "";
  return `${b.variant} · ${b.commit} · ${update}${b.channel ? ` (${b.channel})` : ""}${when}`;
}
