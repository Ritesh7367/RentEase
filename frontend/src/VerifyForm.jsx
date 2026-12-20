import { useEffect, useState } from "react";
import { MailCheck, ArrowLeft } from "lucide-react";
import { api } from "./api";
import "./VerifyForm.css";

// Keep the original fields mounted for edits, never write the form to browser storage.
export default function VerifyForm({
  scope,
  action,
  submit,
  children,
  className = "",
  currentEmail,
  verifyExisting = false,
}) {
  const [challenge, setChallenge] = useState(null);
  const [remaining, tick] = useState(0);
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, enter] = useState("");
  useEffect(() => {
    if (!challenge) return;
    function update() {
      tick(Math.max(0, Math.ceil((challenge.retryAt - Date.now()) / 1000)));
    }
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [challenge]);
  async function request(email) {
    const result = await api("users/" + scope + "/otp", "POST", { email });
    setChallenge({
      ...result,
      email,
      retryAt: Date.now() + result.resendAfter * 1000,
    });
    tick(result.resendAfter);
    enter("");
  }
  async function run(task) {
    if (busy) return;
    setBusy(true);
    warn("");
    try {
      await task();
    } catch (err) {
      warn(err.message);
    } finally {
      setBusy(false);
    }
  }
  function send(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const email = values.email?.trim().toLowerCase();
    run(async () => {
      if (
        scope === "register" &&
        new TextEncoder().encode(values.password).length > 72
      )
        throw Error("Use a shorter password (up to 72 bytes).");
      if (!challenge) {
        if (scope === "profile" && !verifyExisting && email === currentEmail)
          return action(values);
        return request(email);
      }
      if (challenge.email !== email)
        throw Error("The email has changed. Go back and request a new code.");
      await action({
        ...values,
        otp: code,
        challengeId: challenge.challengeId,
      });
    });
  }
  return (
    <form
      className={"verify-form " + className}
      onSubmit={send}
      aria-busy={busy}
    >
      <fieldset className="pending-fields" disabled={busy} hidden={!!challenge}>
        {children}
      </fieldset>
      {challenge && (
        <div className="verify-step">
          <MailCheck />
          <h2>
            {scope === "reset" ? "Enter reset code" : "Verify your email"}
          </h2>
          <p role="status">
            {scope === "reset"
              ? "If an account exists, we’ll send a six-digit code to "
              : "Enter the six-digit code sent to "}
            <strong>{challenge.email}</strong>. It expires in 10 minutes.
          </p>
          <label>
            Verification code
            <input
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              placeholder="000000"
              value={code}
              readOnly={busy}
              required
              onChange={(e) =>
                enter(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
            />
          </label>
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setChallenge(null);
                enter("");
                warn("");
              }}
            >
              <ArrowLeft />
              Back
            </button>
            <button
              type="button"
              disabled={busy || remaining > 0}
              onClick={() => run(() => request(challenge.email))}
            >
              {remaining ? "Resend in " + remaining + "s" : "Resend code"}
            </button>
          </div>
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <button className="primary" disabled={busy}>
        {busy
          ? "Please wait…"
          : challenge
            ? scope === "reset"
              ? "Verify code"
              : scope === "register"
                ? "Verify and create account"
                : "Verify and save"
            : submit}
      </button>
    </form>
  );
}
