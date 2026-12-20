import { ReviewCard, RatingInput } from "./ReviewCard";
import { useState } from "react";

import { Building2, Users, CalendarDays, Star } from "lucide-react";
import "./Bookings.css";
import { api, query, label, money, date, today } from "./api";
import { Field, Form, Pages } from "./UI";

export function Action({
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
export function BookingSummary({ booking: b }) {
  const requested =
    b.createdAt && Number.isFinite(Date.parse(b.createdAt))
      ? new Date(b.createdAt).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        })
      : null;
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
          {requested && (
            <small className="request-date">
              Requested on <time dateTime={b.createdAt}>{requested}</time>
            </small>
          )}
        </div>
      </div>
      <dl className="stay-facts">
        <div>
          <dt>
            <CalendarDays />
            Move in
          </dt>
          <dd>
            {b.startDate && Number.isFinite(Date.parse(b.startDate)) ? (
              <time dateTime={b.startDate}>{date(b.startDate)}</time>
            ) : (
              "Unavailable"
            )}
          </dd>
        </div>
        <div>
          <dt>
            <CalendarDays />
            Move out
          </dt>
          <dd>
            {b.endDate && Number.isFinite(Date.parse(b.endDate)) ? (
              <time dateTime={b.endDate}>{date(b.endDate)}</time>
            ) : (
              "Unavailable"
            )}
          </dd>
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
  const owner = user.role === "owner";
  const path = owner ? "bookings/received-bookings" : "bookings/my-bookings";
  return (
    <>
      <div className="row heading bookings-title">
        <h1>Bookings</h1>
        <Field
          optional
          name="status"
          title="Booking status"
          compact
          value={status}
          empty="All statuses"
          options={statuses}
          onValueChange={set}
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
                {
                  <div className={"stay-actions " + b.status}>
                    {owner && pending && (
                      <>
                        {act("approve")}
                        {act("reject", "rejectionReason")}
                      </>
                    )}
                    {(pending ||
                      (approved && b.startDate?.slice(0, 10) > today())) &&
                      act("cancel", "cancellationReason")}
                    {owner &&
                      approved &&
                      b.endDate?.slice(0, 10) <= today() &&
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
                }
              </article>
            );
          })
        }
      </Pages>
    </>
  );
}
export function Reviews(props) {
  const { version, show, done } = props;
  return (
    <>
      <div className="row heading">
        <h1>My reviews</h1>
      </div>
      <Pages
        path="reviews/my-reviews"
        items="reviews"
        empty={
          <div className="review-empty">
            <Star />
            <h2>No reviews yet</h2>
            {
              <>
                <p>
                  After a completed stay, open your booking to share a review.
                </p>
                <a href="#bookings">View bookings →</a>
              </>
            }
          </div>
        }
        version={version}
      >
        {(rows) => (
          <div className="review-list">
            {rows.map((r) => (
              <ReviewCard key={r._id} review={r}>
                <div className="actions">
                  {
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
                  }
                </div>
              </ReviewCard>
            ))}
          </div>
        )}
      </Pages>
    </>
  );
}
