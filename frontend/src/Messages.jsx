import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  Search,
  ArrowLeft,
  RefreshCw,
  Send,
  MessagesSquare,
  CheckCheck,
} from "lucide-react";
import { api, renew, socketToken } from "./api";
import { Load, Pages } from "./UI";
import "./Messages.css";

function Avatar({ person }) {
  const [failed, fail] = useState(null);
  if (person?.avtar && failed !== person.avtar)
    return (
      <img
        className="navPhoto"
        src={person.avtar}
        onError={() => fail(person.avtar)}
        alt=""
      />
    );
  return (
    <span className="navPhoto" aria-hidden="true">
      {person?.fullname
        ?.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase() || "?"}
    </span>
  );
}
const time = (value) =>
  new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
function day(value) {
  const d = new Date(value);
  return d.toDateString() === new Date().toDateString()
    ? "Today"
    : d.toLocaleDateString([], {
        day: "numeric",
        month: "short",
        year:
          d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
      });
}
const listPath = "conversations/my-conversations?limit=50";
function Inbox({ other, id, version, user }) {
  const [term, change] = useState("");
  const query = term.trim().toLowerCase();
  return (
    <section className="inbox">
      <div className="chat-search">
        <Search />
        <input
          type="search"
          aria-label="Search conversations"
          placeholder="Search people or properties"
          value={term}
          onChange={(e) => change(e.target.value)}
        />
      </div>
      <Load path={listPath} version={version}>
        {(data) => <ConversationList {...{ other, id, user, query, data }} />}
      </Load>
    </section>
  );
}
function ConversationList({ other, id, user, query, data }) {
  const [more, setMore] = useState({ rows: [], page: 1 });
  const [attempt, retry] = useState(0);
  const total = data.pagination.totalPages;
  const [requested, request] = useState(1);
  const target = query ? total : requested;
  useEffect(() => {
    if (more.page >= target) return;
    let stopped = false;
    const page = more.page + 1;
    api(listPath + "&page=" + page).then(
      (result) => {
        if (!stopped)
          setMore((prev) => ({
            page,
            rows: prev.rows.concat(result.conversations),
          }));
      },
      (error) => {
        if (!stopped) setMore((prev) => ({ ...prev, error }));
      },
    );
    return () => {
      stopped = true;
    };
  }, [more.page, target, attempt]);
  const items = Array.from(
    new Map(
      [...data.conversations, ...more.rows].map((c) => [c._id, c]),
    ).values(),
  ).filter(
    (c) =>
      !query ||
      [c[other]?.fullname, c[other]?.username, c.property?.title].some((x) =>
        x?.toLowerCase().includes(query),
      ),
  );
  return (
    <>
      {items.map((c) => {
        const last = c.lastMessage,
          person = c[other];
        return (
          <a
            key={c._id}
            className="conversation"
            href={"#messages/" + c._id}
            aria-current={id === c._id ? "page" : undefined}
          >
            <Avatar person={person} />
            <div>
              <strong>{person?.fullname || "Former user"}</strong>
              <span>{c.property?.title || "Property unavailable"}</span>
              <small>
                {last
                  ? (last.sender === user._id ? "You: " : "") + last.content
                  : "Start a conversation"}
              </small>
            </div>
            <div className="chat-meta">
              {last?.createdAt && (
                <time>
                  {day(last.createdAt) === "Today"
                    ? time(last.createdAt)
                    : day(last.createdAt)}
                </time>
              )}
              {c.unreadCount > 0 && <b>{c.unreadCount}</b>}
            </div>
          </a>
        );
      })}
      {more.page < target ? (
        more.error ? (
          <button onClick={() => retry(attempt + 1)}>
            Retry loading chats
          </button>
        ) : (
          <p role="status">Loading conversations…</p>
        )
      ) : (
        !items.length && (
          <div className="no-chats">
            <MessagesSquare />
            <h2>{query ? "No matches" : "No conversations yet"}</h2>
            <p>
              {query
                ? "Try another name or property."
                : other === "owner"
                  ? "Open a property and tap Message owner."
                  : "Messages from tenants will appear here."}
            </p>
            {!query && other === "owner" && (
              <a href="#explore">Explore properties</a>
            )}
          </div>
        )
      )}
      {more.page < total && more.page >= target && (
        <button onClick={() => request(more.page + 1)}>
          More conversations
        </button>
      )}
    </>
  );
}
function Thread({ messages, user, id, notify, refreshInbox }) {
  const end = useRef(null),
    pinned = useRef(true),
    read = useRef(null);
  const last = messages.at(-1);
  const latest = last?._id;
  const outgoing = (last?.sender?._id || last?.sender) === user._id;
  useEffect(() => {
    const box = end.current?.parentElement;
    if (box && (pinned.current || outgoing)) box.scrollTop = box.scrollHeight;
  }, [latest, outgoing]);
  useEffect(() => {
    const incoming = messages.findLast(
      (m) => (m.sender?._id || m.sender) !== user._id && !m.isRead,
    );
    if (!incoming || read.current === incoming._id) return;
    read.current = incoming._id;
    api("messages/" + id + "/read", "PATCH", { lastMessageId: incoming._id })
      .then(() => refreshInbox((x) => x + 1))
      .catch((e) => {
        read.current = null;
        notify(e.message);
      });
  }, [messages, user, id, notify, refreshInbox]);
  return (
    <div
      role="log"
      className="chat-log"
      onScroll={(e) => {
        const box = e.currentTarget;
        pinned.current =
          box.scrollHeight - box.scrollTop - box.clientHeight < 70;
      }}
    >
      {messages.map((m, i) => {
        const mine = (m.sender?._id || m.sender) === user._id;
        return (
          <div key={m._id}>
            {(!i || day(m.createdAt) !== day(messages[i - 1].createdAt)) && (
              <div className="chat-day">{day(m.createdAt)}</div>
            )}
            <div className={"bubble" + (mine ? " outgoing" : "")}>
              {m.content}
              <small>
                {time(m.createdAt)}
                {mine && m.isRead && <CheckCheck aria-label="Read" />}
              </small>
            </div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}

function Composer({ id, sent, notify }) {
  const [value, edit] = useState(""),
    [busy, setBusy] = useState(false);
  const input = useRef();
  async function submit(e) {
    e.preventDefault();
    if (busy || !value.trim()) return;
    setBusy(true);
    try {
      await api("messages/send", "POST", {
        conversationId: id,
        content: value.trim(),
        clientMessageId: crypto.getRandomValues(new Uint32Array(4)).join("-"),
      });
      edit("");
      input.current?.style.removeProperty("height");
      sent();
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        ref={input}
        rows={1}
        maxLength={2000}
        aria-label="Message"
        placeholder="Type a message…"
        value={value}
        readOnly={busy}
        onChange={(e) => {
          edit(e.target.value);
          e.target.style.height = "auto";
          e.target.style.height = e.target.scrollHeight + 2 + "px";
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            matchMedia("(pointer:fine)").matches
          ) {
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }
        }}
      />
      <button
        className="primary"
        aria-label="Send message"
        disabled={busy || !value.trim()}
      >
        <Send />
      </button>
    </form>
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

  const [readVersion, refreshInbox] = useState(0);
  const frame = useRef();
  const [sentCount, markSent] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!id || !viewport) return;
    const size = () =>
      frame.current?.style.setProperty(
        "--visible-height",
        viewport.height + "px",
      );
    size();
    viewport.addEventListener("resize", size);
    return () => viewport.removeEventListener("resize", size);
  }, [id]);
  return (
    <div ref={frame} className={"messaging" + (id ? " reading" : "")}>
      <div className="inbox-title">
        <h1>Messages</h1>
        <Load path="messages/unread-count" version={version + readVersion}>
          {(d) =>
            d.totalUnreadMessages > 0 ? (
              <b>{d.totalUnreadMessages} unread</b>
            ) : null
          }
        </Load>
        <button
          aria-label="Refresh conversations"
          onClick={() => refresh((x) => x + 1)}
        >
          <RefreshCw />
        </button>
      </div>
      <div className="mailbox">
        <Inbox {...{ id, user, other }} version={version + readVersion} />
        {id ? (
          <section className="chat-window" key={id}>
            <div className="chat-header">
              <a aria-label="Back to messages" href="#messages">
                <ArrowLeft />
              </a>
              <Load path={"conversations/" + id}>
                {(c) => (
                  <>
                    <Avatar person={c[other]} />
                    <div>
                      <strong>{c[other]?.fullname || "Former user"}</strong>
                      <span>{c.property?.title || "Property unavailable"}</span>
                    </div>
                  </>
                )}
              </Load>
              <button
                aria-label="Refresh chat"
                onClick={() => refresh((x) => x + 1)}
              >
                <RefreshCw />
              </button>
            </div>
            <Pages
              resetPage={sentCount}
              path={"messages/" + id}
              version={version}
              items="messages"
              empty="Send a message to start the conversation."
            >
              {(rows) => (
                <Thread
                  refreshInbox={refreshInbox}
                  messages={rows}
                  user={user}
                  id={id}
                  notify={notify}
                />
              )}
            </Pages>
            <Composer
              id={id}
              notify={notify}
              sent={() => {
                markSent((n) => n + 1);
                refresh((x) => x + 1);
              }}
            />
          </section>
        ) : (
          <section className="chat-placeholder">
            <MessagesSquare />
            <h2>Select a conversation</h2>
            <p>Choose a chat to see your messages.</p>
          </section>
        )}
      </div>
    </div>
  );
}
