import Panel from "./Panel";
import { usePanel } from "./usePanel";
import { useState, useEffect } from "react";
import {
  Menu,
  LogOut,
  Camera,
  Pencil,
  Mail,
  Phone,
  LockKeyhole,
  ChevronRight,
  UserRound,
  Compass,
  CalendarDays,
  MessageCircle,
  Star,
  Building2,
  LayoutDashboard,
  Users,
} from "lucide-react";
import { api, label } from "./api";
import { Form, Field, Modal } from "./UI";
import { Explore, Details, Properties } from "./Properties";
import { Messages } from "./Messages";
import { Bookings, Reviews, Admin } from "./Workspace";
import "@fontsource-variable/plus-jakarta-sans";
import "./App.css";
import "./Account.css";

function Identity({ user }) {
  return (
    <>
      <Field name="fullname" title="Full name" defaultValue={user?.fullname} />
      <Field name="username" title="Username" defaultValue={user?.username} />
      <Field
        type="email"
        name="email"
        title="Email"
        defaultValue={user?.email}
      />
      <Field
        type="tel"
        name="phone"
        title="Phone (optional)"
        optional
        defaultValue={user?.phone}
      />
    </>
  );
}
function Auth({ register, go, login, notify }) {
  return (
    <div className="auth panel">
      <h1>{register ? "Create an account" : "Welcome back"}</h1>
      <Form
        submit={register ? "Create account" : "Sign in"}
        action={async (f) => {
          if (register) {
            await api("users/register", "POST", f);
            go("login");
            notify("Account created. Sign in to continue.");
          } else {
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
        }}
      >
        {register ? (
          <>
            <Field
              name="role"
              title="Account type"
              options={["tenant", "owner"]}
            />
            <Identity />
          </>
        ) : (
          <Field
            title="Email or username"
            name="identifier"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            pattern=".*\S.*"
          />
        )}
        <Field
          title="Password"
          name="password"
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          minLength={8}
          maxLength={72}
        />
      </Form>
      <a href={register ? "#login" : "#register"}>
        {register
          ? "Already registered? Sign in"
          : "New to RentEase? Create an account"}
      </a>
    </div>
  );
}
function PhotoEditor({ save }) {
  const [preview, previewPhoto] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <Form
      submit="Update photo"
      action={async (_, data) => {
        if (data.get("avtar").size > 5 * 1024 * 1024)
          throw Error("Choose a photo under 5 MB.");
        save(await api("users/updateavtar", "PATCH", data), "Photo updated");
      }}
    >
      {preview && (
        <img className="photoPreview" src={preview} alt="New profile preview" />
      )}
      <Field
        title="Choose a photo"
        name="avtar"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) =>
          previewPhoto(
            e.target.files.length ? URL.createObjectURL(e.target.files[0]) : "",
          )
        }
      />
      <small>JPG, PNG or WebP · Up to 5 MB</small>
    </Form>
  );
}
function Profile({ user, setUser, logout, notify }) {
  const [section, select] = useState(""),
    [broken, markBroken] = useState(null);
  const panel = usePanel("profile-panel");
  const open = (title) => {
    select(title);
    panel.open();
  };
  const save = (updated, message) => {
    setUser(updated);
    panel.close();
    notify(message);
  };
  return (
    <div className="profile-page">
      <h1>My profile</h1>
      <div className="profile-layout">
        <section className="profile-summary">
          <div className="profile-banner" />
          <button
            type="button"
            className="profile-picture"
            onClick={() => open("Profile photo")}
            aria-label="Change profile photo"
          >
            {user.avtar && broken !== user.avtar ? (
              <img
                src={user.avtar}
                alt=""
                onError={() => markBroken(user.avtar)}
              />
            ) : (
              user.fullname
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((x) => x[0])
                .join("")
                .toUpperCase()
            )}
            <span>
              <Camera />
            </span>
          </button>
          <h2>{user.fullname}</h2>
          <p>@{user.username}</p>
          <b>{label(user.role)}</b>
        </section>
        <div className="profile-options">
          <section className="personal-info">
            <div className="info-heading">
              <h2>Personal details</h2>
              <button onClick={() => open("Edit profile")}>
                <Pencil />
                Edit
              </button>
            </div>
            <div className="contact-row">
              <Mail />
              <div>
                <small>Email address</small>
                {user.email}
              </div>
            </div>
            <div className="contact-row">
              <Phone />
              <div>
                <small>Phone number</small>
                {user.phone || "Not added"}
              </div>
            </div>
          </section>
          <section className="account-options">
            <button onClick={() => open("Change password")}>
              <LockKeyhole />
              Change password
              <ChevronRight />
            </button>
            <button
              className="logout"
              onClick={async () => {
                try {
                  await api("users/logout", "POST");
                  logout();
                } catch (e) {
                  notify(e.message);
                }
              }}
            >
              <LogOut />
              Log out
            </button>
          </section>
        </div>
      </div>
      {panel.visible && (
        <Panel mode="profile-panel" title={section} close={panel.close}>
          {section === "Edit profile" ? (
            <Form
              submit="Save changes"
              action={async (f) =>
                save(
                  await api("users/updateprofile", "PATCH", f),
                  "Profile updated",
                )
              }
            >
              <Identity user={user} />
            </Form>
          ) : section === "Profile photo" ? (
            <PhotoEditor save={save} />
          ) : (
            <Form
              submit="Change password"
              action={async (f) => {
                if (f.newPassword !== f.confirm)
                  throw Error("The new passwords do not match.");
                await api("users/changepassword", "POST", {
                  oldPassword: f.oldPassword,
                  newPassword: f.newPassword,
                });
                sessionStorage.removeItem("rentSession");
                setUser(null);
                location.replace("#login");
                notify("Password changed. Please sign in again.");
              }}
            >
              <Field
                name="oldPassword"
                type="password"
                autoComplete="current-password"
                title="Current password"
              />
              <Field
                name="newPassword"
                type="password"
                autoComplete="new-password"
                title="New password"
                minLength={8}
                maxLength={72}
                placeholder="At least 8 characters"
              />
              <Field
                name="confirm"
                type="password"
                autoComplete="new-password"
                title="Confirm new password"
                minLength={8}
                maxLength={72}
              />
            </Form>
          )}
        </Panel>
      )}
    </div>
  );
}
const routes = {
  tenant: ["explore", "bookings", "messages", "reviews"],
  owner: ["properties", "bookings", "messages", "explore"],
  admin: ["dashboard", "users", "properties", "bookings", "reviews"],
};
const navIcons = {
  explore: Compass,
  bookings: CalendarDays,
  messages: MessageCircle,
  reviews: Star,
  properties: Building2,
  dashboard: LayoutDashboard,
  users: Users,
};
const current = () => location.hash.slice(1);
function AccountLink({ user }) {
  const [failed, setFailed] = useState(null);
  const parts = user.fullname.trim().split(/\s+/);
  const initials = parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <a
      href="#profile"
      className="account"
      aria-label={user.fullname + " — My profile"}
      title="My profile"
    >
      {user.avtar && failed !== user.avtar ? (
        <img
          className="navPhoto"
          src={user.avtar}
          alt=""
          onError={() => setFailed(user.avtar)}
        />
      ) : (
        <span className="navPhoto" aria-hidden="true">
          {initials}
        </span>
      )}
      <span className="accountName">{parts[0]}</span>
    </a>
  );
}
export default function App() {
  const [user, setUser] = useState(undefined),
    [route, setRoute] = useState(current),
    [notice, notify] = useState(""),
    [modal, open] = useState(null),
    [version, update] = useState(0);
  const menu = usePanel("drawer");
  const go = (path) => {
    location.assign("#" + path);
  };
  useEffect(() => {
    const changed = () => {
      setRoute(current());

      open(null);
      window.scrollTo(0, 0);
    };
    const expire = () => {
      sessionStorage.removeItem("rentSession");
      setUser(null);
      open(null);
      location.hash = "login";
    };
    window.addEventListener("hashchange", changed);
    window.addEventListener("expired", expire);
    let live = true;
    api("users/me")
      .then((u) => {
        if (live) setUser(u);
      })
      .catch(() => {
        if (live) setUser(null);
      });
    return () => {
      live = false;
      window.removeEventListener("hashchange", changed);
      window.removeEventListener("expired", expire);
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 3800);
      return () => clearTimeout(t);
    }
  }, [notice]);
  if (user === undefined) return <main>Opening RentEase…</main>;
  const links = routes[user?.role] || ["explore"];
  const [page, id] = (route || links[0]).split("/");
  const logout = () => {
    sessionStorage.removeItem("rentSession");
    setUser(null);
    go("login");
  };
  const login = (u) => {
    sessionStorage.setItem("rentSession", "1");
    setUser(u);
    go(sessionStorage.returnTo || routes[u.role][0]);
    sessionStorage.removeItem("returnTo");
  };
  const done = (message) => {
    open(null);
    update((x) => x + 1);
    notify(message);
  };
  const props = {
    user,
    go,
    notify,
    done,
    version,
    show: (title, content) => open({ title, content }),
  };
  function navigation(navigate) {
    return (
      <>
        {links.map((x) => {
          const Icon = navIcons[x];
          return (
            <a
              onClick={navigate}
              aria-current={page === x ? "page" : undefined}
              className={page === x ? "active" : ""}
              key={x}
              href={"#" + x}
            >
              <Icon aria-hidden="true" />
              {x === "properties" && user.role === "owner"
                ? "My listings"
                : label(x)}
            </a>
          );
        })}
      </>
    );
  }
  function screen() {
    if (page === "property" && id) return <Details {...props} id={id} />;
    if (page === "explore") return <Explore {...props} />;
    if (!user)
      return (
        <Auth
          key={page}
          register={page === "register"}
          {...{ go, login, notify }}
        />
      );
    if (page === "profile")
      return <Profile {...{ user, setUser, logout, notify }} />;
    if (!links.includes(page))
      return <a href={"#" + links[0]}>Go to your home page</a>;
    if (user.role === "admin") return <Admin {...props} page={page} />;
    if (page === "properties") return <Properties {...props} />;
    if (page === "messages") return <Messages {...props} id={id} />;
    if (page === "bookings") return <Bookings {...props} />;
    return <Reviews {...props} />;
  }
  return (
    <>
      <header>
        <div className="wrap">
          <a className="brand" href={"#" + links[0]}>
            <img src="/house-tree.svg" alt="" />
            Rent<span>Ease</span>
          </a>
          <nav aria-label="Main navigation">{navigation()}</nav>
          <div className="actions">
            {user ? (
              <AccountLink user={user} />
            ) : (
              <>
                <a href="#login">Sign in</a>
                <a href="#register" className="primary">
                  Get started
                </a>
              </>
            )}
            {user && (
              <button
                className="mobile"
                aria-label="Open menu"
                aria-controls="drawer"
                aria-expanded={menu.visible}
                aria-haspopup="dialog"
                onClick={menu.open}
              >
                <Menu />{" "}
              </button>
            )}
          </div>
        </div>
      </header>
      {menu.visible && user && (
        <Panel mode="drawer" title="Menu" close={menu.close}>
          <a href="#profile" className="drawer-user" onClick={menu.navigate}>
            <UserRound />
            <span>
              {user.fullname}
              <small>View profile</small>
            </span>
            <ChevronRight />
          </a>
          <nav aria-label="Mobile navigation">{navigation(menu.navigate)}</nav>
        </Panel>
      )}
      <main key={page === "messages" ? page : route}>{screen()}</main>
      {modal && (
        <Modal title={modal.title} close={() => open(null)}>
          {modal.content}
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
}
