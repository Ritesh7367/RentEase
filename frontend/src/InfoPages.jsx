import { api } from "./api";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Mail,
  MessageCircle,
  Send,
} from "lucide-react";
import { Field } from "./UI";
import ChoiceField from "./AdminSelect";
import "./InfoPages.css";

const email = "riteshss452@gmail.com";
const handle = "ritesh_0736";

function Instagram() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.6" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ContactLinks({ footer = false }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
    } catch {
      setCopied(null);
    }
  }
  return (
    <div className="contact-links">
      <div>
        <a href={"mailto:" + email}>
          <Mail />
          {email}
        </a>
        {!footer && (
          <button
            onClick={copy}
            type="button"
            aria-label="Copy email address"
            title="Copy email address"
          >
            {copied ? <Check /> : <Copy />}
          </button>
        )}
      </div>
      {!footer && (
        <span role="status">
          {copied === null
            ? "Select the email address above to copy it."
            : copied
              ? "Email address copied."
              : ""}
        </span>
      )}
      <a
        href={"https://www.instagram.com/" + handle + "/"}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={"Instagram @" + handle + " (opens in a new tab)"}
      >
        <Instagram />@{handle}
        <ArrowUpRight />
      </a>
    </div>
  );
}

export function About({ user }) {
  return (
    <div className="info-page">
      <section className="about-banner">
        <div>
          <h1 id="info-title" tabIndex={-1}>
            About <span>RentEase</span>
          </h1>
          <p>
            We bring tenants and property owners together so they can compare
            options, ask questions and agree on a stay.
          </p>
          <a className="primary" href="#explore">
            Explore properties
            <ArrowRight />
          </a>
        </div>
      </section>
      <div className="about-grid">
        <section>
          <KeyRound />
          <h2>For tenants</h2>
          <p>
            Search by city and budget, or look for rooms, PGs and flats near
            you. Compare rent and deposits, read reviews and message the owner
            before requesting a booking.
          </p>
          <a href={user?.role === "tenant" ? "#bookings" : "#explore"}>
            {user?.role === "tenant" ? "My bookings" : "Find a home"}
            <ArrowRight />
          </a>
        </section>
        <section>
          <Building2 />
          <h2>For property owners</h2>
          <p>
            List your property with photos, rent and amenities. After an admin
            approves your listing, tenants can contact you and request dates.
            You decide which requests to accept.
          </p>
          <a
            href={
              user?.role === "owner"
                ? "#properties"
                : user
                  ? "#contact"
                  : "#register"
            }
          >
            {user?.role === "owner"
              ? "My listings"
              : user
                ? "Ask about listing"
                : "Create an account"}
            <ArrowRight />
          </a>
        </section>
      </div>
      <section className="info-callout">
        <div>
          <h2>Have a question?</h2>
          <p>Get help with your account, listing or booking.</p>
        </div>
        <a className="primary" href="#contact">
          Contact us
          <ArrowRight />
        </a>
      </section>
    </div>
  );
}

export function Contact({ user }) {
  const [sending, setSending] = useState(false),
    [error, setError] = useState(""),
    [sent, setSent] = useState(false);
  const canChat = ["tenant", "owner"].includes(user?.role);
  async function submit(e) {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setError("");
    setSent(false);
    if (!data.message.trim()) {
      setError("Please enter a message.");
      return;
    }
    setSending(true);
    try {
      await api("contact", "POST", data);
      form.reset();
      setSent(true);
    } catch (err) {
      setError(err.message || "Could not send your message. Please try again.");
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="info-page contact-page">
      <div className="contact-layout">
        <div>
          <section className="contact-intro">
            <h1 id="info-title" tabIndex={-1}>
              Contact <span>us</span>
            </h1>
            <p>
              For help with your account, a listing or a booking, email RentEase
              or reach out on Instagram.
            </p>
            <ContactLinks />
          </section>
          <section className="property-help">
            <MessageCircle />
            <div>
              <h2>Questions about a property?</h2>
              <p>
                {user?.role === "owner"
                  ? "Reply to tenant enquiries in your inbox."
                  : "Sign in as a tenant and choose Message on a property page to ask the owner about a visit or availability."}
              </p>
              <a href={canChat ? "#messages" : "#explore"}>
                {canChat ? "Open messages" : "Explore properties"}
                <ArrowRight />
              </a>
            </div>
          </section>
        </div>
        <section className="contact-form">
          <h2>Send a message</h2>
          <form
            onSubmit={submit}
            onChange={() => {
              setSent(false);
              setError("");
            }}
            aria-busy={sending}
          >
            <fieldset disabled={sending}>
              <Field
                title="Your name"
                name="name"
                autoComplete="name"
                defaultValue={user?.fullname}
                placeholder="Full name"
                maxLength={80}
                pattern=".*\S.*"
              />
              <Field
                name="email"
                title="Your email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                defaultValue={user?.email}
                maxLength={254}
              />
              <ChoiceField
                name="topic"
                title="Topic"
                options={[
                  "Booking",
                  "Property listing",
                  "Account",
                  "Feedback",
                  "Other",
                ]}
              />
              <Field
                name="message"
                type="textarea"
                title="Message"
                placeholder="How can we help?"
                maxLength={800}
              />
              <small>
                We’ll reply to the email address above. Leave out passwords and
                payment details.
              </small>
              <button className="primary" type="submit" disabled={sending}>
                <Send />
                {sending ? "Sending…" : "Send message"}
              </button>
            </fieldset>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {sent && (
              <p role="status">
                <Check />
                Message sent to RentEase.
              </p>
            )}
          </form>
        </section>
      </div>
      <section className="info-faq">
        <h2>Common questions</h2>
        {[
          [
            "Is my booking confirmed when I request it?",
            "The request starts as pending. Open Bookings to see whether the owner has approved it.",
          ],
          [
            "How do I change my profile photo?",
            "Open My profile, tap the camera icon and choose a JPG, PNG or WebP image up to 5 MB. Review the preview and select Update photo.",
          ],
          [
            "Why isn’t my listing visible?",
            "Open My listings to check its status. A listing must be approved and available to appear in Explore. If it was rejected, check the reason before editing it.",
          ],
        ].map(([question, answer]) => (
          <details key={question}>
            <summary>
              {question}
              <ChevronDown />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
