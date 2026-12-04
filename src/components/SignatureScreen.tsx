import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { OnboardingData } from '../types/onboarding';

interface SignatureScreenProps {
  data: OnboardingData;
  userEmail: string | null;
  onBack: () => void;
  onSaveSignature: (signatureDataUrl: string) => void;
}

export function SignatureScreen({
  data,
  userEmail,
  onBack,
  onSaveSignature,
}: SignatureScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [hasDrawn, setHasDrawn] = useState(false);
  const [reuseSaved, setReuseSaved] = useState(Boolean(data.signatureDataUrl));

  const signerLabel =
    data.displayName?.trim() ||
    (userEmail ? userEmail.split('@')[0] : 'yourself');

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.strokeStyle = '#184e43';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    };

    resizeCanvas();
  }, [reuseSaved]);

  const getRelativePoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getRelativePoint(e);
    lastPointRef.current = pt;

    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    setHasDrawn(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    const pt = getRelativePoint(e);
    const prev = lastPointRef.current ?? pt;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  };

  const handleClear = () => {
    if (reuseSaved) {
      setReuseSaved(false);
      setHasDrawn(false);
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  };

  const handleConfirm = () => {
    if (reuseSaved && data.signatureDataUrl) {
      onSaveSignature(data.signatureDataUrl);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSaveSignature(dataUrl);
  };

  const canContinue = (reuseSaved && Boolean(data.signatureDataUrl)) || hasDrawn;

  return (
    <section className="screen" aria-label="Sign your commitment">
      <div className="step-top step-top-spaced">
        <button type="button" className="back" onClick={onBack} aria-label="Go back">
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
        <span className="step-label">Commitment Pact</span>
      </div>

      <h2 className="q-title">Sign your promise</h2>
      <p className="q-sub">
        Make it real for <strong>{signerLabel}</strong> before seeing your blueprint.
      </p>

      <div className="pledge-card">
        <p className="pledge-text">
          &ldquo;I commit to{' '}
          <strong>{(data.goal ?? 'build self-control').toLowerCase()}</strong> — showing up
          for myself one clean day at a time, starting{' '}
          <strong>{todayFormatted}</strong>.&rdquo;
        </p>

        <div className="signature-pad-head">
          <span className="signature-pad-label">Your signature</span>
          <button
            type="button"
            className="signature-clear-btn"
            onClick={handleClear}
            disabled={!canContinue}
          >
            {reuseSaved ? 'Re-sign' : 'Clear'}
          </button>
        </div>

        <div className="signature-box">
          {reuseSaved && data.signatureDataUrl ? (
            <img
              src={data.signatureDataUrl}
              alt="Your saved commitment signature"
              className="signature-preview-img"
            />
          ) : (
            <>
              <canvas
                ref={canvasRef}
                className="signature-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              />
              {!hasDrawn && (
                <span className="signature-placeholder" aria-hidden="true">
                  Draw your signature here
                </span>
              )}
            </>
          )}
          <div className="signature-baseline" aria-hidden="true" />
        </div>

        <p className="signature-hint">
          Use your finger or mouse to sign inside the white box. This appears on your
          Blueprint.
        </p>
      </div>

      <div className="footer-area">
        <button
          type="button"
          className="cta"
          disabled={!canContinue}
          onClick={handleConfirm}
        >
          Lock In Signature &amp; View Blueprint &rarr;
        </button>
      </div>
    </section>
  );
}
