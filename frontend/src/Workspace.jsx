import { ReviewCard, RatingInput } from "./ReviewCard";
import { useState } from "react";

import { Building2, Users, CalendarDays, Star } from "lucide-react";
import "./Bookings.css";
import { api, query, label, money, date, today } from "./api";
import { Field, Form, Pages, Load } from "./UI";
import { PropertyCard } from "./Properties";

function Action({
  className,
  text,
  path,
  reason,
  body,
  method = "PATCH",
  show,
  done,
  subject,
}) {
  return (
    <button
      className={className}
      onClick={() =>
        show(
          text + "?",
          <Form
            submit={text}
            action={async (f) => {
              await api(path, method, body || f);
              done("Changes saved");
            }}
          >
            <p>{subject}</p>
            {reason && (
              <Field
                title="Reason"
                name={reason}
                type="textarea"
                maxLength={500}
              />
            )}
          </Form>,
        )
      }
    >
      {text}
    </button>
  );
}
function ReviewEditor({ bookingId, r, done }) {
  return (
    <Form
      submit="Save review"
      action={async (f) => {
        await api("reviews/" + (r?._id || "create"), r ? "PATCH" : "POST", {
          ...f,
          rating: +f.rating,
          bookingId,
        });
        done("Review saved");
      }}
    >
      <RatingInput initial={r?.rating} />
      <Field
        name="comment"
        title="Your review (10–1000 characters)"
        type="textarea"
        minLength={10}
        maxLength={1000}
        defaultValue={r?.comment}
      />
    </Form>
  );
}
const statuses = ["pending", "approved", "rejected", "cancelled", "completed"];
function BookingSummary({ booking: b }) {
  const [broken, setBroken] = useState(false);
  const photo = b.property?.images?.[0]?.url;
  const reason = b.rejectionReason || b.cancellationReason;
  return (
    <>
      <div className="stay-head">
        {photo && !broken ? (
          <img
            src={photo}
            alt=""
            loading="lazy"
            onError={() => setBroken(true)}
          />
        ) : (
          <span className="stay-icon">
            <Building2 />
          </span>
        )}
        <div>
          <span className={"stay-status " + b.status}>{label(b.status)}</span>
          <h2>{b.property?.title || "Property unavailable"}</h2>
        </div>
      </div>
      <dl className="stay-facts">
        <div>
          <dt>
            <CalendarDays />
            Move in
          </dt>
          <dd>{date(b.startDate)}</dd>
        </div>
        <div>
          <dt>
            <CalendarDays />
            Move out
          </dt>
          <dd>{date(b.endDate)}</dd>
        </div>
        <div>
          <dt>Monthly rent</dt>
          <dd>{money(b.monthlyRent)}</dd>
        </div>
        <div>
          <dt>Deposit</dt>
          <dd>{money(b.securityDeposit)}</dd>
        </div>
      </dl>
      <div className="stay-people">
        <span>
          <Users />
          {b.occupants} {b.occupants === 1 ? "occupant" : "occupants"}
        </span>
        {b.tenant?.fullname && <span>Tenant · {b.tenant.fullname}</span>}
        {b.owner?.fullname && <span>Owner · {b.owner.fullname}</span>}
      </div>
      {b.message && (
        <details className="stay-note">
          <summary>Booking message</summary>
          <p>{b.message}</p>
        </details>
      )}
      {reason && (
        <p className="stay-reason">
          <strong>
            {b.rejectionReason ? "Rejection" : "Cancellation"} reason
          </strong>{" "}
          {reason}
        </p>
      )}
    </>
  );
}
export function Bookings(props) {
  const { user, version, show, done } = props;
  const [status, set] = useState("");
  const owner = user.role === "owner",
    admin = user.role === "admin";
  const path = admin
    ? "admin/bookings"
    : owner
      ? "bookings/received-bookings"
      : "bookings/my-bookings";
  return (
    <>
      <div className="row heading bookings-title">
        <h1>Bookings</h1>
        <Field
          optional
          name="status"
          aria-label="Filter by booking status"
          empty="All statuses"
          options={statuses}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <Pages
        version={version}
        path={path + "?" + query({ status })}
        items="bookings"
        empty="No bookings found."
      >
        {(rows) =>
          rows.map((b) => {
            const pending = b.status === "pending",
              approved = b.status === "approved";
            const act = (action, reason) => (
              <Action
                {...props}
                className={action}
                subject={b.property?.title}
                path={"bookings/" + b._id + "/" + action}
                text={label(action) + " booking"}
                reason={reason}
              />
            );
            return (
              <article className="panel stay" key={b._id}>
                <BookingSummary booking={b} />
                {!admin && (
                  <div className={"stay-actions " + b.status}>
                    {owner && pending && (
                      <>
                        {act("approve")}
                        {act("reject", "rejectionReason")}
                      </>
                    )}
                    {(pending ||
                      (approved && b.startDate.slice(0, 10) > today())) &&
                      act("cancel", "cancellationReason")}
                    {owner &&
                      approved &&
                      b.endDate.slice(0, 10) <= today() &&
                      act("complete")}
                    {!owner && b.status === "completed" && (
                      <button
                        onClick={() =>
                          show(
                            "Review your stay",
                            <ReviewEditor bookingId={b._id} done={done} />,
                          )
                        }
                      >
                        Write review
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })
        }
      </Pages>
    </>
  );
}
export function Reviews(props) {
  const { user, version, show, done } = props;
  const admin = user.role === "admin";
  const [filter, set] = useState("");
  return (
    <>
      <div className="row heading">
        <h1>{admin ? "Reviews" : "My reviews"}</h1>
        {admin && (
          <select aria-label="Visibility" onChange={(e) => set(e.target.value)}>
            <option value="">All reviews</option>
            <option value="true">Hidden</option>
            <option value="false">Visible</option>
          </select>
        )}
      </div>
      <Pages
        path={
          admin
            ? "admin/reviews?" + query({ isHidden: filter })
            : "reviews/my-reviews"
        }
        items="reviews"
        empty={
          <div className="review-empty">
            <Star />
            <h2>{admin ? "No matching reviews" : "No reviews yet"}</h2>
            {!admin && (
              <>
                <p>
                  After a completed stay, open your booking to share a review.
                </p>
                <a href="#bookings">View bookings →</a>
              </>
            )}
          </div>
        }
        version={version}
      >
        {(rows) => (
          <div className="review-list">
            {rows.map((r) => (
              <ReviewCard key={r._id} review={r}>
                <div className="actions">
                  {admin ? (
                    <Action
                      {...props}
                      text={r.isHidden ? "Restore review" : "Hide review"}
                      subject={r.comment}
                      path={
                        "admin/reviews/" +
                        r._id +
                        (r.isHidden ? "/restore" : "/hide")
                      }
                      reason={!r.isHidden && "hiddenReason"}
                    />
                  ) : (
                    <>
                      <button
                        onClick={() =>
                          show(
                            "Edit review",
                            <ReviewEditor r={r} done={done} />,
                          )
                        }
                      >
                        Edit
                      </button>
                      <Action
                        {...props}
                        text="Delete review"
                        className="remove-review"
                        method="DELETE"
                        subject={r.comment}
                        path={"reviews/" + r._id}
                      />
                    </>
                  )}
                </div>
              </ReviewCard>
            ))}
          </div>
        )}
      </Pages>
    </>
  );
}
export function Admin(props) {
  const { page, user, version } = props;
  const [filters, set] = useState({});
  if (page === "dashboard")
    return (
      <>
        <h1>Dashboard</h1>
        <Load path="admin/dashboard">
          {(stats) => (
            <div className="stats">
              {Object.entries(stats).map(([key, values]) => (
                <section className="panel" key={key}>
                  <h2>{label(key)}</h2>
                  {Object.entries(values)
                    .filter(([k, v]) => k !== "_id" && typeof v === "number")
                    .map(([k, v]) => (
                      <p className="row heading" key={k}>
                        {label(
                          k.replace(/[A-Z]/g, (m) => " " + m.toLowerCase()),
                        )}
                        <strong>{v}</strong>
                      </p>
                    ))}
                  <a href={"#" + key}>Manage {key} →</a>
                </section>
              ))}
            </div>
          )}
        </Load>
      </>
    );
  if (page === "bookings") return <Bookings {...props} />;
  if (page === "reviews") return <Reviews {...props} />;
  const users = page === "users";
  return (
    <>
      <h1>{label(page)}</h1>
      <Form className="filters" action={set} submit="Search">
        <Field
          optional
          title="Keyword"
          name="search"
          placeholder={users ? "Name or email" : "Title"}
        />
        <Field
          optional
          title={users ? "Role" : "Status"}
          options={users ? ["tenant", "owner", "admin"] : statuses.slice(0, 3)}
          empty="All"
          name={users ? "role" : "status"}
        />
      </Form>
      <Pages
        path={"admin/" + page + "?" + query(filters)}
        items={page}
        version={version}
      >
        {(rows) =>
          rows.map((x) =>
            users ? (
              <article className="panel" key={x._id}>
                <h2>{x.fullname}</h2>
                <p>
                  {x.email} · @{x.username} · {label(x.role)} ·{" "}
                  {x.isBlocked ? "Blocked" : "Active"}
                </p>
                {x._id !== user._id && x.role !== "admin" && (
                  <Action
                    {...props}
                    subject={x.email}
                    text={x.isBlocked ? "Unblock user" : "Block user"}
                    body={{ isBlocked: !x.isBlocked }}
                    path={"admin/users/" + x._id + "/status"}
                  />
                )}
              </article>
            ) : (
              <PropertyCard key={x._id} p={x}>
                {x.status === "pending" ? (
                  <>
                    <Action
                      {...props}
                      text="Approve listing"
                      subject={x.title}
                      path={"admin/properties/" + x._id + "/approve"}
                    />
                    <Action
                      {...props}
                      text="Reject listing"
                      subject={x.title}
                      path={"admin/properties/" + x._id + "/reject"}
                      reason="rejectionReason"
                    />
                  </>
                ) : (
                  <b>{label(x.status)}</b>
                )}
              </PropertyCard>
            ),
          )
        }
      </Pages>
    </>
  );
}
