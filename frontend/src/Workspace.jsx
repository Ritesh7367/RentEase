import { useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";
import { Send } from "lucide-react";
import {
  api,
  query,
  label,
  money,
  date,
  socketToken,
  renew,
  today,
} from "./api";
import { Field, Form, Pages, Load } from "./UI";
import { PropertyCard } from "./Properties";

function Action({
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
          </Form>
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
      <Field
        name="rating"
        title="Rating out of 5"
        options={["5", "4", "3", "2", "1"]}
        defaultValue={r?.rating}
      />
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
      <div className="row heading">
        <h1>Bookings</h1>
        <Field
          optional
          name="status"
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
                subject={b.property?.title}
                path={"bookings/" + b._id + "/" + action}
                text={label(action) + " booking"}
                reason={reason}
              />
            );
            return (
              <article className="panel" key={b._id}>
                <div className="row heading">
                  <h2>{b.property?.title || "Property unavailable"}</h2>
                  <b>{label(b.status)}</b>
                </div>
                <p>
                  {date(b.startDate)} – {date(b.endDate)} · {b.occupants}{" "}
                  occupant(s)
                </p>
                <p>
                  {money(b.monthlyRent)}/month · {money(b.securityDeposit)}{" "}
                  deposit
                </p>
                <p>
                  {[b.tenant?.fullname, b.owner?.fullname]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>{b.message}</p>
                <p>{b.rejectionReason || b.cancellationReason}</p>
                {!admin && (
                  <div className="actions">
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
                            <ReviewEditor bookingId={b._id} done={done} />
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
        <h1>Reviews</h1>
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
        version={version}
      >
        {(rows) =>
          rows.map((r) => (
            <article className="panel" key={r._id}>
              <h2>
                {r.property?.title} · {r.rating}/5
              </h2>
              <p>
                {r.tenant?.fullname} {r.isHidden && " · Hidden"}
              </p>
              <p>{r.comment}</p>
              <p>{r.hiddenReason}</p>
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
                        show("Edit review", <ReviewEditor r={r} done={done} />)
                      }
                    >
                      Edit
                    </button>
                    <Action
                      {...props}
                      text="Delete review"
                      method="DELETE"
                      subject={r.comment}
                      path={"reviews/" + r._id}
                    />
                  </>
                )}
              </div>
            </article>
          ))
        }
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
                          k.replace(/[A-Z]/g, (m) => " " + m.toLowerCase())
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
            )
          )
        }
      </Pages>
    </>
  );
}
function Thread({ messages, user, id, notify }) {
  const end = useRef();
  const last = messages.at(-1)?._id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
    const incoming = messages.findLast(
      (m) => (m.sender?._id || m.sender) !== user._id && !m.isRead
    );
    if (incoming)
      api("messages/" + id + "/read", "PATCH", {
        lastMessageId: incoming._id,
      }).catch((e) => notify(e.message));
  }, [id, last, messages, user, notify]);
  return (
    <div className="thread">
      {messages.map((m) => (
        <p
          className={(m.sender?._id || m.sender) === user._id ? "mine" : ""}
          key={m._id}
        >
          {m.content}
          <small>
            {new Date(m.createdAt).toLocaleString()} {m.isRead ? " · Read" : ""}
          </small>
        </p>
      ))}
      <div ref={end} />
    </div>
  );
}
export function Messages({ user, id, notify }) {
  const [version, refresh] = useState(0),
    [live, set] = useState(false);
  const other = user.role === "tenant" ? "owner" : "tenant";
  useEffect(() => {
    let stopped = false,
      socket;
    const reload = () => refresh((x) => x + 1);
    async function start() {
      try {
        const token = await socketToken();
        if (stopped) return;
        socket = io({ auth: { token }, transports: ["websocket"] });
        socket.on("connect", () => {
          set(true);
          reload();
        });
        socket.on("disconnect", () => set(false));
        socket.on("newMessage", reload);
        socket.on("messagesRead", reload);
        socket.on("sessionExpired", async () => {
          try {
            socket.auth = { token: await renew() };
            if (!stopped) socket.connect();
          } catch {
            set(false);
          }
        });
      } catch {
        if (!stopped) set(false);
      }
    }
    start();
    return () => {
      stopped = true;
      socket?.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!live) {
      const timer = setInterval(() => {
        if (!document.hidden) refresh((x) => x + 1);
      }, 20000);
      return () => clearInterval(timer);
    }
  }, [live]);
  return (
    <>
      <div className="row heading">
        <h1>Messages</h1>
        <button onClick={() => refresh(version + 1)}>Refresh</button>
      </div>
      <div className="columns">
        <section className="panel">
          <Load path="messages/unread-count" version={version}>
            {(d) => <p>{d.totalUnreadMessages} unread</p>}
          </Load>
          <Pages
            path="conversations/my-conversations"
            items="conversations"
            version={version}
            empty="No conversations yet."
          >
            {(rows) =>
              rows.map((c) => (
                <a
                  className={"chat " + (id === c._id ? "active" : "")}
                  key={c._id}
                  href={"#messages/" + c._id}
                >
                  {c.property?.title} · {c[other]?.fullname}
                  <p>
                    {c.lastMessage?.content}{" "}
                    {c.unreadCount > 0 && <b>{c.unreadCount}</b>}
                  </p>
                </a>
              ))
            }
          </Pages>
        </section>
        {id ? (
          <section className="panel" key={id}>
            <Load path={"conversations/" + id}>
              {(c) => (
                <h2>
                  {c[other]?.fullname} · {c.property?.title}
                </h2>
              )}
            </Load>
            <Pages
              path={"messages/" + id}
              version={version}
              items="messages"
              empty="Start the conversation."
            >
              {(rows) => (
                <Thread messages={rows} user={user} id={id} notify={notify} />
              )}
            </Pages>
            <Form
              submit={
                <>
                  <Send /> Send
                </>
              }
              action={async (f, d, form) => {
                await api("messages/send", "POST", {
                  conversationId: id,
                  content: f.content,
                  clientMessageId: crypto.randomUUID(),
                });
                form.reset();
                refresh((x) => x + 1);
              }}
            >
              <Field
                title="Message"
                name="content"
                maxLength={2000}
                type="textarea"
              />
            </Form>
          </section>
        ) : (
          <div className="blank">Select a conversation</div>
        )}
      </div>
    </>
  );
}
