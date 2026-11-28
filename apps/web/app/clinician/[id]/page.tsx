"use client";
// The clinician page (spec 1, thryve-plan T5). Step 1: first approval of the plan. The review banner (step 2) and the
// summary panels (step 3) slot in beside the main card. `?sample=first` swaps in local sample data, for viewing only.
import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { createClient } from "@base/shared";
import type { ClinicianView, Plan } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import styles from "./clinician.module.css";
import { clinicianName, initials, pickPlan, shortDate } from "./plan-view";
import { firstApprovalSample } from "./samples";

const api = createClient("");
const SOURCE_CHIP = "HAS";

function ClinicianPage() {
  const { id } = useParams<{ id: string }>();
  const sample = useSearchParams().get("sample") === "first";
  const { data: polled, error } = usePoll(() => api.clinicianView(id));
  const [approvedLocal, setApprovedLocal] = useState<Plan | null>(null);
  const [pending, setPending] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const v: ClinicianView | null | undefined = sample ? firstApprovalSample : polled;

  async function approve(plan: Plan) {
    if (sample) return;
    setPending(true);
    setApproveError(null);
    try {
      setApprovedLocal(await api.approvePlan(plan.id, { clinicianId: "claire" }));
    } catch {
      setApproveError("Could not save the approval just now. Nothing has changed; you can try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.root}>
      <main className={styles.wrap}>
        {!sample && error && !v && <p className={styles.muted}>Can&apos;t reach the API: {error.message}</p>}
        {v && <Body v={v} plan={sample ? v.plan : pickPlan(approvedLocal, v.plan)} pending={pending} sample={sample} approveError={approveError} onApprove={approve} />}
      </main>
    </div>
  );
}

function Body({ v, plan, pending, sample, approveError, onApprove }: {
  v: ClinicianView;
  plan: Plan;
  pending: boolean;
  sample: boolean;
  approveError: string | null;
  onApprove: (p: Plan) => void;
}) {
  const draft = plan.status !== "approved";
  const approvedPill =
    plan.approvedBy && plan.approvedAt
      ? `Plan approved ${shortDate(plan.approvedAt)} by ${clinicianName(plan.approvedBy)}`
      : "Plan approved";
  return (
    <>
      <header className={styles.head}>
        <div className={styles.avatar} aria-hidden="true">{initials(v.member.name)}</div>
        <div className={styles.who}>
          <h1 className={styles.name}>{v.member.name}</h1>
          <div className={styles.sub}>Chronic low back pain</div>
        </div>
        <span className={styles.pill}>{draft ? "First plan · not approved yet" : approvedPill}</span>
      </header>

      <div className={styles.cols}>
        <section className={`${styles.card} ${styles.main}`}>
          <div>
            <h2 className={styles.title}>{draft ? "Recommended plan" : "The approved plan"}</h2>
            {draft && <div className={styles.lead}>Drafted by the agent from the HAS guidance. Nothing changes until you approve.</div>}
          </div>

          <div className={styles.section}>
            <h3 className={styles.label}>Limits</h3>
            {plan.limits.map((l) => (
              <div key={l} className={styles.row}>
                <div className={styles.rowText}>{l}</div>
                <span className={styles.chip}>{SOURCE_CHIP}</span>
              </div>
            ))}
          </div>

          <div className={styles.section}>
            <h3 className={styles.label}>Weekly dose</h3>
            <div className={styles.dose}>
              <span className={styles.doseLabel}>Sessions per week</span>
              <span className={styles.doseValue}>{plan.weeklyDose}</span>
              {draft && <span className={styles.doseNote}>Recommended by the agent. The HAS guidance gives no number: you decide.</span>}
            </div>
          </div>

          <div className={styles.section}>
            <h3 className={styles.label}>Activity types</h3>
            <div className={styles.acts}>
              {plan.activityTypes.map((a) => (
                <div key={a.activityId} className={styles.act}>
                  <div className={styles.actName}>{a.label}</div>
                  <div className={styles.actReason}>{a.reason}</div>
                  <span className={styles.chip}>{SOURCE_CHIP}</span>
                </div>
              ))}
            </div>
          </div>

          {draft && !sample && (
            <div className={styles.actions}>
              <button type="button" className={styles.approve} disabled={pending} onClick={() => onApprove(plan)}>
                {pending ? "Approving…" : "Approve"}
              </button>
              {approveError && <div className={styles.error} role="status">{approveError}</div>}
            </div>
          )}
        </section>

        <aside className={styles.side}>
          {draft ? (
            <>
              <div className={`${styles.card} ${styles.sideCard}`}>
                <h2 className={styles.sideTitle}>Before you approve</h2>
                <ul className={styles.list}>
                  <li>{v.member.name} sees suggestions marked as not personalised.</li>
                  <li>Nothing is booked from this plan.</li>
                </ul>
              </div>
              <div className={`${styles.card} ${styles.sideCard}`}>
                <h2 className={styles.sideTitle}>After you approve</h2>
                <ul className={styles.list}>
                  <li>{v.member.name}&apos;s home shows the approved plan&apos;s dose and activity types.</li>
                  <li>Suggestions follow the approved plan.</li>
                </ul>
              </div>
            </>
          ) : null}
        </aside>
      </div>
    </>
  );
}

export default function Clinician() {
  return (
    <Suspense fallback={null}>
      <ClinicianPage />
    </Suspense>
  );
}
