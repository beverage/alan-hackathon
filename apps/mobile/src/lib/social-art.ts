// Bundled fictional illustrations. Feed visibility is determined by the server.
const portraits: Record<string, number | undefined> = {
  nina: require("../../assets/images/social/nina.jpg"),
  hugo: require("../../assets/images/social/hugo.jpg"),
  ines: require("../../assets/images/social/ines.jpg"),
  paul: require("../../assets/images/social/paul.jpg"),
  maya: require("../../assets/images/social/maya.jpg"),
  louis: require("../../assets/images/social/louis.jpg"),
  zoe: require("../../assets/images/social/zoe.jpg"),
  sophie: require("../../assets/images/social/sophie.jpg"),
  marc: require("../../assets/images/social/marc.jpg"),
  lea: require("../../assets/images/social/lea.jpg"),
};

export function portraitFor(name: string) {
  const key = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return Object.hasOwn(portraits, key) ? portraits[key] : undefined;
}

const activities: Record<string, number | undefined> = {
  aqua_fitness: require("../../assets/images/social/aqua_fitness.jpg"),
  boxing: require("../../assets/images/social/boxing.jpg"),
  cycling: require("../../assets/images/social/cycling.jpg"),
  gym_strength: require("../../assets/images/social/gym_strength.jpg"),
  meditation: require("../../assets/images/social/meditation.jpg"),
  nordic_walking: require("../../assets/images/social/nordic_walking.jpg"),
  pilates: require("../../assets/images/social/pilates.jpg"),
  swimming: require("../../assets/images/social/swimming.jpg"),
  tai_chi: require("../../assets/images/social/tai_chi.jpg"),
  walking: require("../../assets/images/social/walking.jpg"),
  yoga: require("../../assets/images/social/yoga.jpg"),
  running_moderate: require("../../assets/images/social/running.jpg"),
  running_intensive: require("../../assets/images/social/running.jpg"),
};

export function artFor(activity?: string) {
  return activity && Object.hasOwn(activities, activity) ? activities[activity] : undefined;
}

// Earlier servers send only fixed display sentences. Read the named activity from those templates
// while the app and API roll out independently. Never infer attendance from a companion message.
export function legacyPostDetails(kind: string, text: string): { actorName?: string; activityId?: string } {
  let actorName: string | undefined;
  let label: string | undefined;
  if (kind === "booked" || kind === "checked_in" || kind === "together") {
    const match = /^(?:You and )?(.+?) (?:booked|checked in together at|checked in to) (.+?)(?: at | in |, |$)/.exec(text);
    if (match) [, actorName, label] = match;
  } else if (kind === "club_session") {
    label = /added (?:a beginner session|a session): (.+?),/.exec(text)?.[1];
  }
  const aliases: Record<string, string> = { "guided meditation": "meditation", "gym strength circuit": "gym_strength" };
  const normalized = label?.toLowerCase();
  return { actorName, activityId: normalized ? aliases[normalized] ?? normalized.replaceAll(" ", "_") : undefined };
}
