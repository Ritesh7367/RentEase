import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { api } from "./api";
import VerifyForm from "./VerifyForm";
import { Field, Form } from "./UI";
import "./ResetPassword.css";

function Secret({ name, title }) {
  const [visible, set] = useState(false);
  return (
    <div className="auth-field">
      <label htmlFor={name}>{title}</label>
      <div>
        <LockKeyhole />
        <input
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          placeholder={
            name === "confirm"
              ? "Repeat your password"
              : "At least 8 characters"
          }
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + title.toLowerCase()}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}

export default function ResetPassword({ notify }) {
  const [grant, setGrant] = useState(null);
  async function verify(data) {
    const { resetToken } = await api("users/reset/verify", "POST", data);
    setGrant({ email: data.email, resetToken });
  }
  async function reset({ newPassword, confirm }) {
    if (newPassword !== confirm) throw Error("Passwords do not match.");
    await api("users/reset/complete", "POST", { ...grant, newPassword });
    sessionStorage.removeItem("rentSession");
    location.replace("#login");
    notify("Password reset. Sign in with your new password.");
  }
  return (
    <div className="auth-layout recovery">
      <div className="auth-image">
        <div>
          Welcome back
          <br />
          <span>to RentEase.</span>
        </div>
      </div>
      <section className="auth-content">
        <h1>{grant ? "Set a new password" : "Forgot password?"}</h1>
        <p>
          {grant
            ? "Your code is verified. Choose a new password within 5 minutes."
            : "Enter the email address you use for RentEase."}
        </p>
        {grant ? (
          <Form className="auth-form" action={reset} submit="Reset password">
            <Secret name="newPassword" title="New password" />
            <Secret name="confirm" title="Confirm password" />
            <button
              className="restart-reset"
              type="button"
              onClick={() => setGrant(null)}
            >
              Request a new code
            </button>
          </Form>
        ) : (
          <VerifyForm
            className="auth-form"
            submit="Send reset code"
            scope="reset"
            action={verify}
          >
            <Field
              name="email"
              title="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              maxLength={254}
            />
          </VerifyForm>
        )}
        <a className="login-return" href="#login">
          <ArrowLeft />
          Back to sign in
        </a>
      </section>
    </div>
  );
}
