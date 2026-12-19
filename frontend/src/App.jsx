import { useState, useEffect } from "react";
import { Menu, LogOut } from "lucide-react";
import { api, label } from "./api";
import { Form, Field, Modal } from "./UI";
import { Explore, Details, Properties } from "./Properties";
import { Bookings, Reviews, Admin, Messages } from "./Workspace";
import "@fontsource-variable/plus-jakarta-sans";
import "./App.css";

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
function Profile({ user, setUser, logout, notify }) {
  return (
    <>
      <h1>My profile</h1>
      <div className="columns">
        <section className="panel">
          <h2>{label(user.role)} account</h2>
          <Form
            action={async (f) => {
              setUser(await api("users/updateprofile", "PATCH", f));
              notify("Profile updated");
            }}
            submit="Save changes"
          >
            <Identity user={user} />
          </Form>
        </section>
        <section className="panel">
          <h2>Account settings</h2>
          {user.avtar && (
            <img className="avatar" src={user.avtar} alt="Profile" />
          )}
          <Form
            submit="Update photo"
            action={async (_, d) => {
              setUser(await api("users/updateavtar", "PATCH", d));
              notify("Photo updated");
            }}
          >
            <Field
              title="Profile photo"
              name="avtar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
            />
          </Form>
          <Form
            submit="Change password"
            action={async (f) => {
              await api("users/changepassword", "POST", f);
              logout();
              notify("Password changed. Please sign in again.");
            }}
          >
            <Field
              name="oldPassword"
              type="password"
              title="Current password"
            />
            <Field
              name="newPassword"
              type="password"
              title="New password"
              minLength={8}
              maxLength={72}
            />
          </Form>
        </section>
      </div>
    </>
  );
}
const routes = {
  tenant: ["explore", "bookings", "messages", "reviews"],
  owner: ["properties", "bookings", "messages", "explore"],
  admin: ["dashboard", "users", "properties", "bookings", "reviews"],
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
    [menu, toggle] = useState(false),
    [notice, notify] = useState(""),
    [modal, open] = useState(null),
    [version, update] = useState(0);
  const go = (path) => {
    location.assign("#" + path);
    toggle(false);
  };
  useEffect(() => {
    const changed = () => {
      setRoute(current());
      toggle(false);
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
          <nav className={menu ? "open" : ""}>
            {links.map((x) => (
              <a
                onClick={() => toggle(false)}
                className={page === x ? "active" : ""}
                key={x}
                href={"#" + x}
              >
                {x === "properties" && user.role === "owner"
                  ? "My listings"
                  : label(x)}
              </a>
            ))}
          </nav>
          <div className="actions">
            {user ? (
              <>
                <AccountLink user={user} />
                <button
                  aria-label="Sign out"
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
                </button>
              </>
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
                aria-label="Menu"
                onClick={() => toggle(!menu)}
              >
                <Menu />
              </button>
            )}
          </div>
        </div>
      </header>
      <main key={route}>{screen()}</main>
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
