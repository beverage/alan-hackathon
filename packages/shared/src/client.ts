// One typed client for the web pages and the phone app. Every response is checked against its schema,
// so a server that drifts from the contract fails loudly on the client instead of rendering nonsense.
import { z } from "zod";
import { AudioUploaded, CreateNote, Health, Note, User } from "./schemas.ts";
import {
  ActionLog,
  AnswerMoment,
  AnswerResult,
  ApprovePlan,
  BookingCreated,
  Invitation,
  CheckInResult,
  ClinicianView,
  CreateBooking,
  CreateCheckIn,
  CreateFriendship,
  CreatePause,
  CurrentMoment,
  DemoClock,
  FairPlay,
  Impact,
  Feed,
  Friendship,
  Member,
  MemberHome,
  Mandate,
  MemoryList,
  Pause,
  Plan,
  Profile,
  ProjectorCurrent,
  SessionDetail,
  SessionList,
  SetDemoClock,
  SayResult,
  SayToCompanion,
  UpdateMandate,
  UpdateMemoryLine,
  UpdatePlan,
  UpdateSharing,
  SetPauseReason,
  PauseReasonSet,
  WeekPause,
  PickChoice,
  PickedChoice,
} from "./move-together.ts";

export class ApiCallError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createClient(baseUrl: string, fetchFn: typeof fetch = fetch) {
  const root = baseUrl.replace(/\/$/, "");

  async function call<T>(schema: z.ZodType<T>, path: string, init?: RequestInit): Promise<T> {
    const res = await fetchFn(root + path, init);
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const message = (body as { error?: string } | null)?.error ?? res.statusText;
      throw new ApiCallError(res.status, message);
    }
    return schema.parse(body);
  }

  const enc = encodeURIComponent;

  const json = (method: string, data: unknown): RequestInit => ({
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });

  return {
    health: () => call(Health, "/api/health"),
    users: () => call(z.array(User), "/api/users"),
    notes: () => call(z.array(Note), "/api/notes"),
    latestNote: () => call(Note.nullable(), "/api/notes/latest"),
    createNote: async (input: CreateNote) => call(Note, "/api/notes", json("POST", CreateNote.parse(input))),
    uploadAudio: (form: FormData) => call(AudioUploaded, "/api/audio", { method: "POST", body: form }),

    // Move Together (packages/shared/src/move-together.ts)
    memberHome: (id: string) => call(MemberHome, `/api/members/${enc(id)}/home`),
    declineInvitation: (memberId: string, invitationId: string) =>
      call(Invitation, `/api/members/${enc(memberId)}/invitations/${enc(invitationId)}/decline`, json("POST", {})),
    sessions: (id: string, date?: string) =>
      call(SessionList, `/api/members/${enc(id)}/sessions${date ? `?date=${enc(date)}` : ""}`),
    sessionDetail: (id: string, sessionId: string) => call(SessionDetail, `/api/members/${enc(id)}/sessions/${enc(sessionId)}`),
    profile: (id: string) => call(Profile, `/api/members/${enc(id)}/profile`),
    updateSharing: (id: string, input: UpdateSharing) =>
      call(Member, `/api/members/${enc(id)}/sharing`, json("PATCH", UpdateSharing.parse(input))),
    moment: (id: string) => call(CurrentMoment, `/api/members/${enc(id)}/moment`),
    answerMoment: (id: string, input: AnswerMoment) =>
      call(AnswerResult, `/api/members/${enc(id)}/answers`, json("POST", AnswerMoment.parse(input))),
    pickChoice: (id: string, input: PickChoice) =>
      call(PickedChoice, `/api/members/${enc(id)}/choice`, json("POST", PickChoice.parse(input))),
    memory: (id: string) => call(MemoryList, `/api/members/${enc(id)}/memory`),
    updateMemoryLine: (id: string, lineId: string, input: UpdateMemoryLine) =>
      call(MemoryList, `/api/members/${enc(id)}/memory/${enc(lineId)}`, json("PATCH", UpdateMemoryLine.parse(input))),
    deleteMemoryLine: (id: string, lineId: string) =>
      call(MemoryList, `/api/members/${enc(id)}/memory/${enc(lineId)}`, { method: "DELETE" }),
    feed: (id: string) => call(Feed, `/api/members/${enc(id)}/feed`),
    say: (id: string, input: SayToCompanion) =>
      call(SayResult, `/api/members/${enc(id)}/say`, json("POST", SayToCompanion.parse(input))),
    actions: (id: string) => call(ActionLog, `/api/members/${enc(id)}/actions`),
    undoAction: (id: string, actionId: string) =>
      call(ActionLog, `/api/members/${enc(id)}/actions/${enc(actionId)}/undo`, { method: "POST" }),
    mandate: (id: string) => call(Mandate, `/api/members/${enc(id)}/mandate`),
    updateMandate: (id: string, input: UpdateMandate) =>
      call(Mandate, `/api/members/${enc(id)}/mandate`, json("PATCH", UpdateMandate.parse(input))),
    createBooking: (input: CreateBooking) => call(BookingCreated, "/api/bookings", json("POST", CreateBooking.parse(input))),
    checkIn: (input: CreateCheckIn) => call(CheckInResult, "/api/check-ins", json("POST", CreateCheckIn.parse(input))),
    createPause: (input: CreatePause) => call(Pause, "/api/pauses", json("POST", CreatePause.parse(input))),
    setPauseReason: (id: string, input: SetPauseReason) =>
      call(PauseReasonSet, `/api/members/${enc(id)}/pause-reason`, json("POST", SetPauseReason.parse(input))),
    /** The week holding `day` (default: today on the demo clock). */
    weekPause: (id: string, day?: string) =>
      call(WeekPause, `/api/members/${enc(id)}/pause-reason${day ? `?week=${enc(day)}` : ""}`),
    createFriendship: (input: CreateFriendship) =>
      call(Friendship, "/api/friendships", json("POST", CreateFriendship.parse(input))),
    clinicianView: (memberId: string) => call(ClinicianView, `/api/clinician/members/${enc(memberId)}`),
    updatePlan: (id: string, input: UpdatePlan) => call(Plan, `/api/plans/${enc(id)}`, json("PATCH", UpdatePlan.parse(input))),
    approvePlan: (id: string, input: ApprovePlan) =>
      call(Plan, `/api/plans/${enc(id)}/approve`, json("POST", ApprovePlan.parse(input))),
    projector: () => call(ProjectorCurrent, "/api/projector/current"),
    demoClock: () => call(DemoClock, "/api/demo/clock"),
    setDemoClock: (input: SetDemoClock) => call(DemoClock, "/api/demo/clock", json("POST", SetDemoClock.parse(input))),
    resetDemo: () => call(DemoClock, "/api/demo/reset", { method: "POST" }),
    fairPlay: () => call(FairPlay, "/api/fairplay"),
    impact: () => call(Impact, "/api/metrics"),
  };
}

export type Client = ReturnType<typeof createClient>;
