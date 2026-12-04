import type { OnboardingData } from '../types/onboarding';
import {
  calculateEstimatedCount,
  getPrimaryGuardrail,
  toArray,
} from '../utils/mission';

interface BlueprintSummaryScreenProps {
  data: OnboardingData;
  userEmail?: string | null;
  missionStarted: boolean;
  onStartMission: () => void;
  onEditAnswers: () => void;
  onResign?: () => void;
  onStartOver: () => void;
}

function formatOffsetDate(daysAhead: number): string {
  if (daysAhead === 0) return 'Today';
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function BlueprintSummaryScreen({
  data,
  userEmail,
  missionStarted,
  onStartMission,
  onEditAnswers,
  onResign,
  onStartOver,
}: BlueprintSummaryScreenProps) {
  const estimatedCount = calculateEstimatedCount(data);
  const weeklyGift = Math.max(10, Math.round(estimatedCount * 0.05));
  const reclaimHours = Math.max(5, Math.round(estimatedCount * 0.25));
  const guardrail = getPrimaryGuardrail(data);
  const motivations = toArray(data.motivation);
  const signerLabel =
    data.displayName?.trim() ||
    (userEmail ? userEmail.split('@')[0] : 'Your commitment');
  const signedDateLabel = data.signedAt
    ? new Date(data.signedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  const milestones = [
    {
      day: 'Day 1',
      desc: 'Clear your first tile & break the autopilot loop',
      date: formatOffsetDate(0),
      now: true,
    },
    {
      day: 'Day 7',
      desc: 'Morning energy & mental clarity begin stabilizing',
      date: formatOffsetDate(7),
      now: false,
    },
    {
      day: 'Day 30',
      desc: 'Urge intensity drops & sleep quality improves',
      date: formatOffsetDate(30),
      now: false,
    },
    {
      day: 'Day 90',
      desc: 'Dopamine baseline reset & stronger self-control',
      date: formatOffsetDate(90),
      now: false,
    },
  ];

  return (
    <section className="screen" aria-label="Your Recovery Plan">
      <div className="step-top step-top-spaced">
        <button
          type="button"
          className="back"
          onClick={missionStarted ? onStartMission : onEditAnswers}
          aria-label={missionStarted ? 'Back to Dashboard' : 'Back to Step 7'}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <span className="step-label">Your Blueprint</span>
      </div>

      <h2 className="q-title">Your recovery plan</h2>
      <p className="q-sub">
        Personalized to help you{' '}
        <strong>{(data.goal ?? 'build self-control').toLowerCase()}</strong>.
      </p>

      <div className="blueprint-stack">
        <div className="blueprint-stats">
          <div className="stat-card primary">
            <span className="stat-label">Time to Reclaim</span>
            <span className="stat-value">~{reclaimHours} hrs</span>
            <span className="stat-sub">Life energy won back</span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Mission Count</span>
            <span className="stat-value">~{estimatedCount.toLocaleString()}</span>
            <span className="stat-sub">
              &minus;1 daily + &minus;{weeklyGift.toLocaleString()} weekly gift
            </span>
          </div>
        </div>

        <div className="roadmap-card">
          <div className="section-mini-title">90-Day Recovery Roadmap</div>
          <div className="timeline">
            {milestones.map((m) => (
              <div
                key={m.day}
                className={`timeline-row${m.now ? ' now' : ''}`}
              >
                <span className="timeline-dot" aria-hidden="true" />
                <div>
                  <div className="timeline-day">{m.day}</div>
                  <div className="timeline-desc">{m.desc}</div>
                </div>
                <span className="timeline-date">{m.date}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="guardrail-card">
          <span className="guardrail-icon" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#184e43"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </span>
          <div>
            <div className="guardrail-title">
              Guardrail for {guardrail.contextLabel}
            </div>
            <div className="guardrail-text">{guardrail.tip}</div>
          </div>
        </div>

        {motivations.length > 0 && (
          <div>
            <div className="section-mini-title">Why You Started</div>
            <div className="why-pills">
              {motivations.map((item) => (
                <span key={item} className="why-pill">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#184e43"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {data.signatureDataUrl && (
          <div className="blueprint-signed-card">
            <div className="blueprint-signed-head">
              <div>
                <div className="section-mini-title" style={{ marginBottom: 2 }}>
                  Signed Commitment Pact
                </div>
                <div className="blueprint-signed-meta">
                  Signed by <strong>{signerLabel}</strong>
                  {signedDateLabel ? ` · ${signedDateLabel}` : ''}
                </div>
              </div>
              <span className="blueprint-signed-badge">&#10003; Signed</span>
            </div>

            <div className="blueprint-signature-paper">
              <img
                src={data.signatureDataUrl}
                alt={`Commitment signature for ${signerLabel}`}
                className="blueprint-signature-img"
              />
              <div className="signature-baseline" aria-hidden="true" />
            </div>

            {onResign && (
              <button
                type="button"
                className="blueprint-resign-link"
                onClick={onResign}
              >
                Update signature
              </button>
            )}
          </div>
        )}
      </div>

      <div className="footer-area">
        <button type="button" className="cta" onClick={onStartMission}>
          {missionStarted ? 'Back to My Mission →' : 'Start Day 1 Mission →'}
        </button>

        <div className="secondary-actions">
          <button type="button" className="secondary-link" onClick={onEditAnswers}>
            Edit answers
          </button>
          <span aria-hidden="true" style={{ color: 'var(--border)' }}>
            &bull;
          </span>
          <button type="button" className="secondary-link" onClick={onStartOver}>
            Restart
          </button>
        </div>
      </div>
    </section>
  );
}
