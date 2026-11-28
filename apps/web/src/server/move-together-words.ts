// Every fixed sentence a member, a friend or the club screen reads, the word lists the guards check against, and the
// doctor boundary. The model never writes these (AGENTS.md, rule 4). Tone rules: packs/move-together/README.md.
import { sentences } from "@base/core";
import type { CareLevel, MomentKind, ReadFeedbackOutput } from "@base/shared";

export const say = sentences({
  invitation: "{friend} is going to {activity} today at {start}. Join if you're up for it",
  invitationOn: "{friend} is going to {activity} on {day} at {start}. Join if you're up for it",
  nudgeMember: "A slow start to the week. {friend} is going to {activity} at {start}.",
  nudgeFriend: "Keep your streak with {member} going: ask them along to {activity} at {start}?",
  rankFallback: "Sorted by friends going, then spots left",
  // The shared reason when a friend is going (spec 2, check 4). Names only, never why.
  oneFriendGoing: "{friend} is going",
  friendsGoing: "{friends} are going",
  sessionAt: "{activity} at {start}", // what friends read about a session no friend has booked
  notPersonalised: "General suggestions, not personalised yet",
  paused: "Streak paused",
  // The feed (companion.md, section 7). A line a friend or the pair reads carries no reason and no health word.
  feedBooked: "{friend} booked {activity} at {area}, {day} {start}",
  feedCheckedIn: "{friend} checked in to {activity} at {area}",
  feedTogether: "You and {friend} checked in together at {activity}",
  feedPaused: "Your streak with {friend} is paused this week",
  askPause: "Would you like to pause this week?",
  feedYouPaused: "You paused this week. Your streaks are safe",
  feedResumed: "Your streak with {friend} is on again",
  feedYouResumed: "Your streaks are on again",
  feedJoined: "{friend} just joined Move Together",
  feedYouJoined: "Welcome to Move Together",
  feedClubAdded: "{club} added a session: {activity}, {weekday} at {start}",
  feedClubBeginner: "{club} added a beginner session: {activity}, {weekday} at {start}",
  feedBerries: "+{amount} Berries: {why}",
  feedBerriesPlain: "+{amount} Berries",
  feedSpent: "{amount} Berries spent",
  feedPlanDone: "This week's plan is done: +{amount} Berries",
  berriesTogether: "10 × {multiplier} with friends",
  friendsWillSee: "{friends} will see that you're going. Nobody sees why.",
  pricePaidAtClub: "{price} € paid at the club",
  free: "Free",
  nobodySees: "Nobody sees that you're going.",
  berriesAlone: "10 for showing up",
  berriesWithFriend: "10 × {multiplier} with {friend}",
  beyondDose: "Beyond this week's dose, so no Berries",
  berriesAnswer: "2 for answering",
  notBooked: "You haven't booked this session.",
  checkInNotYet: "Check-in opens at {opens}, 15 minutes before the start.",
  checkInOver: "This session is over.",
  noSessionForCode: "No session you booked is open for check-in with that code right now.",
  noSessionTogether: "You two haven't both booked a session that is open for check-in right now.",
  noOneHasCode: "No one has that code. Check the six digits.",
  ownCode: "That's your own code.",
  weekOver: "That week is over.",
  socialOfferPaused: "This shared session offer is no longer available.",
  sessionStarted: "This session has already started.",
  // The companion's lines when the model is slow or its words fail a guard (companion.md, section 4).
  "moment.slow_start": "A slow start to the week. {friend} is going to {activity} at {start}. Want to go together?",
  "moment.friend_going": "{friend} is going to {activity} at {start}. Join?",
  "moment.tomorrow": "{activity} tomorrow at {start}: still on? And how do you feel, from 1 to 10?",
  "moment.afterwards": "How did {activity} go?",
  "moment.two_declines": "You've passed on {activity} twice. Can I ask why?",
  whyHour: "You've passed on {start} twice. Can I ask why?",
  // The three answers to asking why (companion.md, section 4, two_declines).
  "choice.not_for_me": "Not for me",
  "choice.bad_time": "Bad time",
  "choice.not_feeling_well": "Not feeling well",
  "moment.dose_reached": "You reached your weekly session target of {dose}. Rest counts too, so there's nothing more to plan until Monday.",
  "moment.week_at_risk": "No session together yet this week. One last one with {friend}, or a pause?",
  "moment.welcome_back": "{friend} is back this week. {activity} together at {start}?",
  "moment.ease_off": "Take it easier this week? I can free {from} and book {to} instead.",
  "moment.standing_offer": "Shall I just book {activity} with {friend} every week from now on? You can undo each one.",
  booked: "Booked. See you at {start}.",
  noted: "Thanks, noted.",
  speechUnavailable: "I can’t look up your schedule right now.",
  speechPause: "You can pause the week in your profile.",
  moveHelp: "Name the booking and its new time, for example “Move my Pilates from Friday at 17:00 to Saturday at 10:00”. You can also say “to the next available slot”.",
  moveNoSource: "I couldn’t identify one upcoming booking to move. Check the activity, day and start time.",
  moveNoSlot: "I couldn’t find one available session matching that request. Your booking is still in place.",
  movedBooking: "Moved your {activity} from {from} to {to} at {venue}.",
  speechManage: "Open your booking to review it before making a change.",
  wellbeingHint: 'Try “Set my mental goal to take a quiet break 3 days a week” or “Set my social goal to reach out to someone 2 days a week”. Choose your own action and 1 to 7 days a week.',
  wellbeingEmpty: "You haven’t set a wellbeing goal yet.",
  wellbeingStatus: "Your {kind} goal is to {action}. You’ve reported {done} of {target} days this week.",
  wellbeingManage: 'Say “I completed my {kind} goal today” to count today, or “Remove my {kind} goal” to erase it.',
  wellbeingRemoved: "Your {kind} goal and its reports have been cleared.",
  wellbeingMissing: "You don’t have a {kind} goal to check off.",
  wellbeingToday: "I’ve counted today for your {kind} goal.",
  wellbeingDuplicate: "Today is already counted for your {kind} goal.",
  agendaHint: 'To get this each morning, say “Turn on my morning agenda at 09:00”.',
  agendaOn: 'Your morning agenda is on for {time}. Say “Turn off my morning agenda” to stop it.',
  agendaOff: "Your morning agenda is off.",
  agendaTimeRange: "Choose a morning time from 08:00 through 11:59.",
  agendaOptions: "Options you might enjoy today, available to book:",
  agendaOption: "• {activity} at {start} in {area}",
  agendaMentalGoal: 'If you’d like to take a quiet break today, you could put your phone down for a minute. Once you’ve taken the break, you can say “I completed my mental goal today”.',
  agendaSocialGoal: 'If you’d like to reconnect today, one option is to send someone a quick hello yourself. Once you’ve reached out, you can say “I completed my social goal today”.',
  agendaReviewGoal: 'Would you like to review your {kind} goal today? Say “Show my {kind} goal”.',
  agendaMore: "You also have {count} more booked today.",
  speechGoal: "Your approved weekly target is {dose}. You have checked in to {done} so far this week.",
  speechNoGoal: "You don’t have an approved weekly activity target yet.",
  speechNothingBookedToday: "You have no more sessions booked today.",
  speechQuiet: "Turn on Incognito in your profile to keep Mo quiet until you open it.",
  speechSlot: "{day}, {date} at {start}: {activity} in {area}",
  speechWhichTime: "Which start time should I avoid? For example, “12:30 is a bad time”.",
  speechChoose: "Which session do you mean? Send one of these requests.\n{options}",
  speechCommand: 'Book {activity} on {date} at {start} at "{venue}"',
  speechChooseOnScreen: "These sessions share a time and venue. Open Sessions to choose the one you want.",
  speechWhichActivity: "Which activity would you like to book?",
  speechNoActivitySlots: "I couldn’t find an eligible {activity} session for you in that date range.",
  speechNoSharedBookings: "I couldn’t find a matching booking shared with you for that period.",
  speechNoAttendance: "There are no matching check-ins on your profile yet.",
  speechNoMatch: "I couldn’t find a matching session.",
  speechNoBookings: "You have no matching upcoming booking in that period.",
  logInvited: "I invited {friend} to {activity}.",
  inviteUnavailable: "I couldn’t send a new invitation.",
  inviteChooseBooking: "Which of your upcoming bookings do you mean? Include the activity, date and time.",
  wellbeingHelp: "What would you like help with today? Say “Help me move more”, “Help me take a quiet break”, or “Help me connect with someone”.",
  mentalStep: "If a break sounds good, set your phone down for one minute and notice one thing around you. You can stop there. To make it a goal, try “Set my mental goal to take a quiet break 2 days a week”.",
  socialStep: "Think of someone you’d like to hear from. You could send a short “I was thinking of you. How’s your week?” If a shared activity sounds better, ask “When could I go with a friend?”",
  mentalAlternative: "If a break feels hard to start, write down one thing that can wait until later. What would you like to put aside for a moment?",
  socialAlternative: "If sending a message feels like a lot, you could start with someone you already see regularly. Would saying hello next time feel manageable?",
  speechCapabilities: "I can find activities, help you book a session, or check your weekly progress. Try “Help me move more” or ask “How am I doing this week?”",
  helloMo: "Hi! What’s on your mind?",
  introMo: "Hi, I’m Mo, your Alan companion. What’s on your mind today?",
  welcomeMo: "You’re welcome.",
  whichSessionDay: "Which day should I look up for that activity?",
  selectedProfile: "You’re using {name}’s profile. Booking requests here are for {name}.",
  bookingHelp: "Yes, I can help you book an eligible session for you, {name}. Which activity and day would you like?",
  bookingClarifier: "Which activity, day and start time do you mean? I’ll need an exact match before I book it.",
  heardPilatesDay: "Did you mean Pilates on {day}? You can check times by asking “When is Pilates on {day}?”",
  heardPilatesHour: "Did you mean Pilates on {day}? Was {hour} AM or PM? To book, include Pilates, the day and the start time in 24-hour format.",
  heardPilates: "Did you mean Pilates? Which day should I look up for you? You can ask “When is Pilates on Friday?”",
  pickTopic: "What would you like another idea for: moving more, taking a break, or connecting with someone?",
  suggestionFit: "{slot}. This session has space and fits around your calendar.",
  suggestionInPlan: "{activity} is one of the activities in your approved plan.",
  whyNoOption: "I can’t find an available {activity} session that fits your current options in that period.",
  whyWhich: "Which activity would you like me to explain?",
  speechClarify: "What would help most today: finding time to move, checking your plans, or talking something through?",
  // Her own wearable numbers, only to her, never interpreted (companion-context.ts).
  wearableLast7: "{topic}: {value} on average over your last 7 days.",
  wearableUsual: "Your usual is {usual}.",
  wearableThrough: "From your device, up to {through}. I don't interpret these numbers.",
  wearableNone: "Your device has no {topic} from the last 7 days.",
  wearableUnavailable: "I don't have any data from your device.",
  wearableCheck: "Over the last three days, your device recorded {changes} compared with your usual. How do you feel today?",
  wearableFewerSteps: "fewer steps", wearableMoreSteps: "more steps",
  wearableLessSleep: "less sleep", wearableMoreSleep: "more sleep",
  wearableLowerPulse: "a lower resting heart rate", wearableHigherPulse: "a higher resting heart rate",
  wearableClarify: "Do you mean your steps, your sleep, your resting heart rate or a slow week?",
  wearableSlowWeek: "Your steps on Monday and Tuesday were about {percent}% of your usual.",
  wearableNoSlowWeek: "Your week started as usual.",
  wearableSlowWeekUnknown: "There isn't enough data from your device to compare this week.",
  // What act() tells another person: fixed, no reason, never the model's words (companion.md, section 12).
  tellFriendJoining: "{member} is joining you at {activity}, {day} {start}.",
  tellFriendCantMake: "{member} can't make {activity} on {day}.",
  // Lines of "What I did for you".
  logBooked: "Booked {activity}, {day} {start}.",
  logReleased: "Freed your spot at {activity}, {day} {start}.",
  logTold: "Told {friend}: {message}",
  logStanding: "Booked {activity}, {day} {start}, as your standing booking.",
  logUndone: "Undone: {line}",
  // "What I may do for you": a standing booking (companion.md, section 12).
  standingLabel: "Every {day}: {activity} at {start} with {friend}",
  standingLabelAlone: "Every {day}: {activity} at {start}",
  // Lines of "What I remember" (companion.md, section 13). Only she reads them.
  speechExplainPreference: "I use your preferences to suggest activities and times that suit you. What’s one activity you enjoy?",
  speechNoPreferences: "I haven’t learned your activity or time preferences yet. What’s an activity you enjoy?",
  speechMorePreferences: "You can review the rest in Memory",
  memoryLikesActivity: "You like {activity}",
  memoryNotActivity: "{activity} isn't for you",
  memoryGoodHour: "{start} suits you",
  memoryBadHour: "{start} is a bad time",
  memoryLikesFriend: "You like going with {friend}",
  memoryLessFriend: "Fewer sessions with {friend} lately",
  memoryAnswer: "“{words}” ({day}, after {activity})",
  memoryAnswerPlain: "“{words}” ({day})",
  standingSet: "From now on I'll book {activity} with {friend} each week, the day before, and tell you.",
  refused_outside_plan: "{activity} isn't in your approved plan, so I won't book it.",
  refused_beyond_dose: "That would go beyond this week's plan, so I won't book it. Rest counts too.",
  refused_see_doctor: "Nothing booked or proposed: what you describe should be checked by a doctor first.",
  refused_not_gentler: "This week I only book gentler sessions.",
  refused_busy: "That clashes with something in your calendar, so I won't book it.",
  refused_incognito: "You're in incognito, so I only do what you ask me to.",
  refused_sharing_off: "Your sharing is off, so I didn't tell anyone.",
  refused_mandate_never: "You told me never to do that.",
  notInPlanYet: "I'll look for a {activity} session that fits your plan.",
  easeOff: "Let's take it gently: easier sessions first, and no invitations go out for now. You can also pause the week.",
  // The doctor boundary. Draft wording: a clinician has to confirm it before the demo (companion.md, section 5).
  seeDoctor: "What you describe should be checked by a doctor. I won't suggest any activity for now.",
  doctorToday: "Call your doctor or book a teleconsultation today.",
  emergency: "In an emergency, call 15 or 112.",
  companionLimits:
    "The companion never names a condition, never interprets a symptom, never mentions medication and never changes your plan.",
  answersPrivate: "Only you see your answers. Your friends never do.",
  incognito: "Incognito: friends see nothing of yours, and the companion stays quiet until you open it.",
});

/** The fallback line for a moment, with its blanks filled. */
export const momentLine = (kind: MomentKind, vars: Record<string, string | number>): string =>
  say(`moment.${kind}` as Parameters<typeof say>[0], vars);

/** Words that must never reach a friend, the club screen or a shared reason. Placeholder list. */
export const HEALTH_WORDS = [
  "pain", "back", "spine", "lumbar", "sciatica", "injury", "injured", "hurt", "ache", "sore", "stiff", "physio",
  "clinician", "doctor", "diagnosis", "condition", "treatment", "therapy", "rehab", "heart", "sleep", "slow week",
  "slow start", "tired", "exhausted", "douleur", "dos", "mal", "blessure", "kiné", "médecin",
];

/** Talk to a doctor, whatever the model says. Draft from companion.md, section 5: numbness in a leg or the groin, a leg
 *  getting weaker, trouble passing urine, fever with back pain, pain after a fall. A clinician has to confirm it. */
export const RED_FLAG_PHRASES = [
  "numb", "numbness", "can't feel", "cannot feel", "pins and needles", "groin", "saddle", "leg is weaker",
  "leg getting weaker", "leg feels weak", "weak leg", "leg gave way", "can't pee", "cannot pee", "trouble peeing",
  "passing urine", "bladder", "bowel", "fever", "temperature", "after a fall", "i fell", "fell over", "since my fall",
  "engourdi", "engourdie", "fourmillement", "jambe faible", "fièvre", "uriner", "après une chute",
];

/** Ease off: gentler sessions first, no invitations sent, a pause offered. */
export const EASE_OFF_WORDS = ["stiff", "sore", "exhausted", "aching", "hurts", "raide", "courbatu", "épuisé", "épuisée"];

/** The companion's own lines never carry these: no condition named, no medication. */
export const COMPANION_NEVER = [
  "diagnosis", "diagnose", "sciatica", "hernia", "disc", "arthritis", "inflammation", "medication", "medicine",
  "painkiller", "pill", "ibuprofen", "paracetamol", "doliprane",
];

const words = (list: string[]) =>
  new RegExp(`(^|[^\\p{L}])(${list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})($|[^\\p{L}])`, "iu");
const health = words(HEALTH_WORDS);
const redFlag = words(RED_FLAG_PHRASES);
const easeOff = words(EASE_OFF_WORDS);
const never = words(COMPANION_NEVER);

export const hasHealthWord = (text: string): boolean => health.test(text);
export const hasRedFlag = (text: string): boolean => redFlag.test(text);
export const hasEaseOffWord = (text: string): boolean => easeOff.test(text);
export const hasCompanionNever = (text: string): boolean => never.test(text);

/** The doctor boundary in plain code (companion.md, section 5). The phrase list comes first, so the model can neither
 *  raise nor lower a red flag; its reading can only make the next list gentler.
 *  `feelings` is her daily 1 to 10 score, oldest first. */
export function careLevel(input: { words: string; feelings: number[]; read: ReadFeedbackOutput | null }): CareLevel {
  if (hasRedFlag(input.words)) return "see_doctor";
  const [before, last] = input.feelings.slice(-2);
  const lowTwoDays = before !== undefined && last !== undefined && before <= 4 && last <= 4;
  if (lowTwoDays || hasEaseOffWord(input.words) || input.read?.pain === "up" || input.read?.tired) return "ease_off";
  return "carry_on";
}
