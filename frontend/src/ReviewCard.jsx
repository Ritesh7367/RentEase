import { useState } from "react";
import { Building2, Star, MapPin, UserRound, EyeOff } from "lucide-react";
import { date } from "./api";
import "./Reviews.css";

const scores = [1, 2, 3, 4, 5];
export function RatingInput({ initial }) {
  const [rating, setRating] = useState(initial ?? 5);
  return (
    <fieldset className="rating-input">
      <legend>Your rating</legend>
      <div>
        {scores.map((n) => (
          <label key={n}>
            <input
              type="radio"
              name="rating"
              value={n}
              aria-label={n + " out of 5"}
              checked={rating === n}
              onChange={() => setRating(n)}
            />
            <Star className={n <= rating ? "filled" : ""} />
          </label>
        ))}
        <span>{rating}/5</span>
      </div>
    </fieldset>
  );
}
export function ReviewCard({ review: r, publicView = false, children }) {
  const [broken, fail] = useState(false);
  const photo = publicView ? r.tenant?.avtar : r.property?.images?.[0]?.url;
  const location = [r.property?.address?.city, r.property?.address?.state]
    .filter(Boolean)
    .join(", ");
  const Fallback = publicView ? UserRound : Building2;
  return (
    <article className={"review-card" + (publicView ? " public-review" : "")}>
      <div className="review-subject">
        {photo && !broken ? (
          <img alt="" src={photo} onError={() => fail(true)} />
        ) : (
          <span>
            <Fallback />
          </span>
        )}
        <div>
          <h3>
            {publicView
              ? r.tenant?.fullname || "Former tenant"
              : r.property?.title || "Property unavailable"}
          </h3>
          {!publicView && r.tenant?.fullname ? (
            <p>
              <UserRound />
              {r.tenant.fullname}
            </p>
          ) : !publicView && location ? (
            <p>
              <MapPin />
              {location}
            </p>
          ) : null}
        </div>
      </div>
      <div className="review-score">
        <span aria-label={r.rating + " out of 5 stars"} role="img">
          {scores.map((n) => (
            <Star key={n} className={n <= r.rating ? "filled" : ""} />
          ))}
        </span>
        {r.createdAt && <time dateTime={r.createdAt}>{date(r.createdAt)}</time>}
      </div>
      <p className="review-comment">{r.comment}</p>
      {r.isHidden && (
        <div className="hidden-review">
          <EyeOff />
          Hidden{r.hiddenReason && " · " + r.hiddenReason}
        </div>
      )}
      {children}
    </article>
  );
}
