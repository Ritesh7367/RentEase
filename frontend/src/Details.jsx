import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Expand,
  MapPin,
  Users,
  Armchair,
  Star,
  Check,
  UserRound,
  MessageCircle,
  CalendarDays,
  ImageOff,
} from "lucide-react";
import { api, label, money, today } from "./api";
import { Form, Field, Load, Pages } from "./UI";
import { ReviewCard } from "./ReviewCard";
import Panel from "./Panel";
import { usePanel } from "./usePanel";
import "./Details.css";

function Gallery({ property }) {
  const { images = [], title } = property;
  const [index, setIndex] = useState(0);
  const [failed, fail] = useState([]);
  const start = useRef(null);
  const viewer = usePanel("photo-viewer");
  const url = images[index]?.url;
  const change = (step) =>
    setIndex((i) => (i + step + images.length) % images.length);
  function picture(large) {
    return (
      <div
        className="property-photo"
        onTouchStart={(e) => {
          start.current = e.touches.length === 1 ? e.touches[0] : null;
        }}
        onTouchEnd={(e) => {
          if (!start.current || images.length < 2) return;
          const dx = e.changedTouches[0].clientX - start.current.clientX;
          const dy = e.changedTouches[0].clientY - start.current.clientY;
          if (Math.abs(dx) > Math.max(40, Math.abs(dy)))
            change(dx < 0 ? 1 : -1);
          start.current = null;
        }}
      >
        {url && !failed.includes(url) ? (
          <>
            <img
              src={url}
              alt={title + " — photo " + (index + 1)}
              onError={() => fail((list) => [...list, url])}
            />
            {!large && (
              <button
                className="expand-picture"
                aria-label="View full photo"
                onClick={viewer.open}
              >
                <Expand />
              </button>
            )}
          </>
        ) : (
          <span className="missing-photo">
            <ImageOff />
            Photo unavailable
          </span>
        )}
        {images.length > 1 && (
          <>
            <button
              aria-label="Previous photo"
              className="previous-picture"
              onClick={() => change(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next photo"
              className="next-picture"
              onClick={() => change(1)}
            >
              <ChevronRight />
            </button>
            <span className="photo-count" aria-live="polite">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>
    );
  }
  return (
    <>
      {picture(false)}
      {viewer.visible && (
        <Panel mode="photo-viewer" title="Property photos" close={viewer.close}>
          {picture(true)}
        </Panel>
      )}
    </>
  );
}

function Reservation({ p, user, go, notify }) {
  const [start, setStart] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const booking = useRef(null);
  const tenant = user?.role === "tenant";
  const available = p.isAvailable && p.status === "approved";
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(booking.current);
    return () => observer.disconnect();
  }, []);
  const login = () => {
    sessionStorage.returnTo = "property/" + p._id;
    go("login");
  };
  async function contact() {
    setBusy(true);
    try {
      const chat = await api("conversations/create", "POST", {
        propertyId: p._id,
      });
      go("messages/" + chat._id);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <aside className="reservation" ref={booking} tabIndex={-1}>
        <div className="host-line">
          <UserRound />
          <div>
            <small>Listed by</small>
            <strong>{p.owner?.fullname || "Property owner"}</strong>
          </div>
          {tenant && (
            <button
              onClick={contact}
              disabled={busy}
              aria-label="Message owner"
            >
              <MessageCircle />
              Message
            </button>
          )}
        </div>
        {available &&
          (!user ? (
            <button className="primary" onClick={login}>
              Sign in to book
            </button>
          ) : (
            tenant && (
              <>
                <h2>
                  <CalendarDays />
                  Request a booking
                </h2>
                <Form
                  submit="Request booking"
                  action={async (f) => {
                    if (f.endDate <= f.startDate)
                      throw Error("Move-out must be after move-in.");
                    await api("bookings/create", "POST", {
                      ...f,
                      propertyId: p._id,
                      occupants: Number(f.occupants),
                    });
                    notify("Request sent to the owner");
                    go("bookings");
                  }}
                >
                  <Field
                    type="date"
                    title="Move in"
                    name="startDate"
                    min={today()}
                    onChange={(e) => setStart(e.target.value)}
                  />
                  <Field
                    type="date"
                    title="Move out"
                    name="endDate"
                    min={
                      start
                        ? new Date(Date.parse(start) + 86400000)
                            .toISOString()
                            .slice(0, 10)
                        : today()
                    }
                  />
                  <Field
                    name="occupants"
                    title="Occupants"
                    type="number"
                    defaultValue={1}
                    min="1"
                    max={p.capacity}
                  />
                  <Field
                    optional
                    name="message"
                    title="Message (optional)"
                    type="textarea"
                    placeholder="Add a note for the owner"
                    maxLength={500}
                  />
                </Form>
              </>
            )
          ))}
      </aside>
      {available && (!user || tenant) && !visible && (
        <div className="quick-book">
          {tenant && (
            <button
              aria-label="Message owner"
              disabled={busy}
              onClick={contact}
            >
              <MessageCircle />
            </button>
          )}
          <button
            className="primary"
            onClick={
              tenant
                ? () => {
                    booking.current.focus({ preventScroll: true });
                    booking.current.scrollIntoView({ block: "start" });
                  }
                : login
            }
          >
            <CalendarDays />
            {tenant ? "Choose dates" : "Sign in to book"}
          </button>
        </div>
      )}
    </>
  );
}

export function Details({ id, ...props }) {
  return (
    <Load path={"properties/" + id}>
      {(p) => {
        const addr = p.address || {};
        const available = p.isAvailable && p.status === "approved";
        return (
          <div className="property-view">
            <a className="return-link" href="#explore">
              <ArrowLeft />
              Explore properties
            </a>
            <div className="property-grid">
              <section className="property-main">
                <Gallery property={p} />
                <div className="property-labels">
                  <b>{label(p.propertyType)}</b>
                  <span className={available ? "vacant" : "unavailable"}>
                    {available ? "Available" : "Unavailable"}
                  </span>
                  {p.totalReviews > 0 && (
                    <button
                      className="property-rating"
                      onClick={() =>
                        document.getElementById("stay-reviews").scrollIntoView()
                      }
                    >
                      <Star />
                      {p.averageRating} ({p.totalReviews})
                    </button>
                  )}
                </div>
                <h1>{p.title}</h1>
                <p className="property-address">
                  <MapPin />
                  {[
                    addr.street,
                    addr.landmark,
                    addr.city,
                    addr.state,
                    addr.pincode,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <div className="rent-summary">
                  <div>
                    Monthly rent<strong>{money(p.rent)}</strong>
                  </div>
                  <div>
                    Security deposit
                    <strong>{money(p.securityDeposit ?? 0)}</strong>
                  </div>
                </div>
                <div className="property-facts">
                  <span>
                    <Armchair />
                    {label(p.furnishing)}
                  </span>
                  <span>
                    <Users />
                    Up to {p.capacity} {p.capacity === 1 ? "person" : "people"}
                  </span>
                </div>
                <div className="property-copy">
                  <h2>
                    About this{" "}
                    {label(p.propertyType)?.toLowerCase() === "pg"
                      ? "PG"
                      : p.propertyType}
                  </h2>
                  <p>{p.description}</p>
                  <p>
                    Preferred tenant ·{" "}
                    <strong>
                      {p.preferredTenant === "any"
                        ? "No preference"
                        : label(p.preferredTenant)}
                    </strong>
                  </p>
                  {p.amenities?.length > 0 && (
                    <>
                      <h2>Amenities</h2>
                      <div className="amenity-list">
                        {p.amenities.map((x) => (
                          <span key={x}>
                            <Check />
                            {label(x)}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </section>
              <Reservation p={p} {...props} />
              <section id="stay-reviews">
                <h2>
                  Reviews{p.totalReviews > 0 ? " (" + p.totalReviews + ")" : ""}
                </h2>
                <Pages
                  path={"reviews/property/" + id}
                  items="reviews"
                  empty="No reviews yet."
                >
                  {(rows) =>
                    rows.map((r) => (
                      <ReviewCard publicView review={r} key={r._id} />
                    ))
                  }
                </Pages>
              </section>
            </div>
          </div>
        );
      }}
    </Load>
  );
}
