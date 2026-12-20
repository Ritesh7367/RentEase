import { ArrowUp } from "lucide-react";
import { ContactLinks } from "./InfoPages";
import { label } from "./api";
import "./HomeFooter.css";

function jump(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.focus({ preventScroll: true });
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
  if (id === "explore-title" || id === "info-title")
    window.scrollTo({ top: 0, behavior });
  else target.scrollIntoView({ block: "start", behavior });
}

export default function HomeFooter({ user, links, page }) {
  const home = page === "explore";
  return (
    <footer className="home-footer">
      <div className="footer-inner">
        <div className="footer-grid">
          <div className="footer-intro">
            <a
              className="brand"
              href="#explore"
              onClick={(e) => {
                if (!home) return;
                e.preventDefault();
                jump("explore-title");
              }}
            >
              <img src="/house-tree.svg" alt="" />
              Rent<span>Ease</span>
            </a>
            <p>
              Find a room, PG or flat that fits your budget and feels like home.
            </p>
          </div>
          <section>
            <h2>RentEase</h2>
            {home ? (
              <>
                <button onClick={() => jump("property-search")}>
                  Search properties
                </button>
                <button onClick={() => jump("property-results")}>
                  View listings
                </button>
              </>
            ) : (
              <a href="#explore">Explore properties</a>
            )}
            <a
              href="#about"
              aria-current={page === "about" ? "page" : undefined}
            >
              About Us
            </a>
            <a
              href="#contact"
              aria-current={page === "contact" ? "page" : undefined}
            >
              Contact Us
            </a>
          </section>
          <section>
            <h2>{user?.role === "admin" ? "Administration" : "Account"}</h2>
            {user ? (
              <>
                <a href="#profile">My profile</a>
                {links
                  .filter((x) => x !== "explore")
                  .map((x) => (
                    <a key={x} href={"#" + x}>
                      {x === "properties" && user.role === "owner"
                        ? "My listings"
                        : label(x)}
                    </a>
                  ))}
              </>
            ) : (
              <>
                <a href="#login">Sign in</a>
                <a href="#register">Create account</a>
              </>
            )}
          </section>
          <section className="footer-connect">
            <h2>Connect</h2>
            <ContactLinks footer />
          </section>
        </div>
        <div className="footer-bottom">
          <small>© {new Date().getFullYear()} RentEase</small>
          <button onClick={() => jump(home ? "explore-title" : "info-title")}>
            Back to top <ArrowUp />
          </button>
        </div>
      </div>
    </footer>
  );
}
