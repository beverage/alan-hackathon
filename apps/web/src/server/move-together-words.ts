// Every fixed sentence a member, a friend or the club screen reads, and the word lists the guards check against.
// The model never writes these (AGENTS.md, rule 4). Tone rules: packs/move-together/README.md.
import { sentences } from "@base/core";

export const say = sentences({
  invitation: "{friend} is going to {activity} today at {start}. Join if you're up for it",
  nudgeMember: "A slow start to the week. {friend} is going to {activity} at {start}.",
  nudgeFriend: "Keep your streak with {member} going: ask them along to {activity} at {start}?",
  rankFallback: "Sorted by spots left, then friends going",
  notPersonalised: "General suggestions, not personalised yet",
  checkupThanks: "Thanks. {clinician} will look at your plan before your next session.",
  checkupNoChange: "Thanks. Nothing changes this week.",
  // Placeholder until a clinician gives us theirs on the day (spec 5).
  contactDoctor: "What you describe needs a doctor. Call your doctor today, or 15 in an emergency.",
  whoSees: "Your clinician sees this answer. Your friends never do.",
  paused: "Streak paused",
  friendsWillSee: "{friends} will see that you're going. Nobody sees why.",
  pricePaidAtClub: "{price} € paid at the club",
});

/** Words that must never reach a friend, the club screen or a shared reason (specs 2, 3 and 6). Placeholder list. */
export const HEALTH_WORDS = [
  "pain", "back", "spine", "lumbar", "sciatica", "injury", "injured", "hurt", "ache", "sore", "physio", "clinician",
  "doctor", "diagnosis", "condition", "treatment", "therapy", "rehab", "heart", "sleep", "slow week", "strain",
  "douleur", "dos", "mal", "blessure", "kiné", "médecin",
];

/** Phrases that always count as a worrying symptom, whatever the model says (spec 5, check 4). Placeholder list. */
export const WORRYING_PHRASES = [
  "numb", "tingling", "can't feel", "cannot feel", "leg gave way", "bladder", "bowel", "fever", "chest pain",
  "night pain", "engourdi", "fourmillement", "fièvre",
];

const words = (list: string[]) => new RegExp(`(^|[^\\p{L}])(${list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})($|[^\\p{L}])`, "iu");
const health = words(HEALTH_WORDS);
const worrying = words(WORRYING_PHRASES);

export const hasHealthWord = (text: string): boolean => health.test(text);
export const hasWorryingPhrase = (text: string): boolean => worrying.test(text);
