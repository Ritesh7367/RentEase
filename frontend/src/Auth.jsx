import VerifyForm from "./VerifyForm";
import { useState } from "react";
import {
  ArrowRight,
  AtSign,
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  UserRound,
} from "lucide-react";
import { api } from "./api";
import { Form } from "./UI";
import "./Auth.css";

function Input({ title, icon: Icon, optional = false, children, ...props }) {
  return (
    <div className="auth-field">
      <label htmlFor={props.name}>{title}</label>
      <div>
        <Icon aria-hidden="true" />
        <input id={props.name} required={!optional} {...props} />
        {children}
      </div>
    </div>
  );
}
export function Auth({ register, login, go, notify }) {
  const [show, toggle] = useState(false);
  const [role, choose] = useState("tenant");
  const owner = register && role === "owner";
  const AccountForm = register ? VerifyForm : Form;
  const submit = register ? "Send verification code" : "Sign in";
  async function authenticate(f) {
    if (register) {
      await api("users/register", "POST", f);
      go("login");
      notify("Account created. Sign in to continue.");
      return;
    }
    const identifier = f.identifier.trim();
    const key = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)
      ? "email"
      : "username";
    const { user } = await api("users/login", "POST", {
      [key]: identifier,
      password: f.password,
    });
    login(user);
  }
  return (
    <div className={"auth-layout" + (register ? " joining" : "")}>
      <div className="auth-image">
        <div>
          {owner ? (
            <>
              List your space.
              <br />
              <span>Find a tenant.</span>
            </>
          ) : (
            <>
              Find a place
              <br />
              <span>to call home.</span>
            </>
          )}
        </div>
      </div>
      <section className="auth-content">
        <h1>{register ? "Create an account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Choose how you’ll use RentEase."
            : "Sign in to your RentEase account."}
        </p>
        <AccountForm
          {...(register ? { scope: "register" } : {})}
          className="auth-form"
          submit={
            <>
              {submit}
              <ArrowRight />
            </>
          }
          action={authenticate}
        >
          {register ? (
            <>
              <fieldset className="role-choices">
                <legend>Account type</legend>
                {["tenant", "owner"].map((value) => (
                  <label key={value}>
                    <input
                      name="role"
                      type="radio"
                      value={value}
                      checked={role === value}
                      onChange={() => choose(value)}
                    />
                    {value === "tenant" ? <KeyRound /> : <Building2 />}
                    {value === "tenant" ? "Tenant" : "Owner"}
                    {role === value && <Check />}
                  </label>
                ))}
              </fieldset>
              <div className="auth-pair">
                <Input
                  icon={UserRound}
                  title="Full name"
                  name="fullname"
                  autoComplete="name"
                  placeholder="Your name"
                  pattern=".*\S.*"
                />
                <Input
                  icon={AtSign}
                  title="Username"
                  name="username"
                  autoCapitalize="none"
                  autoComplete="username"
                  spellCheck={false}
                  placeholder="Username"
                  pattern=".*\S.*"
                />
              </div>
              <Input
                icon={Mail}
                name="email"
                type="email"
                title="Email address"
                autoComplete="email"
                placeholder="you@example.com"
              />
              <Input
                icon={Phone}
                name="phone"
                optional
                type="tel"
                title="Phone (optional)"
                autoComplete="tel"
                placeholder="Phone number"
              />
            </>
          ) : (
            <Input
              icon={UserRound}
              name="identifier"
              title="Email or username"
              placeholder="Enter your email or username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              pattern=".*\S.*"
            />
          )}
          <Input
            title="Password"
            name="password"
            icon={LockKeyhole}
            type={show ? "text" : "password"}
            autoComplete={register ? "new-password" : "current-password"}
            placeholder={
              register ? "At least 8 characters" : "Enter your password"
            }
            minLength={8}
            maxLength={72}
          >
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              onClick={() => toggle(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </Input>
          {!register && (
            <a className="forgot-link" href="#forgot-password">
              Forgot password?
            </a>
          )}
        </AccountForm>
        <p className="auth-switch">
          {register ? "Already have an account?" : "New to RentEase?"}{" "}
          <a href={register ? "#login" : "#register"}>
            {register ? "Sign in" : "Create an account"}
          </a>
        </p>
      </section>
    </div>
  );
}
