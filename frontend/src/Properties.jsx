import "./Explore.css";
export { Properties } from "./Listings";
export { Details } from "./Details";
import PropertyType from "./PropertyType";
import Panel from "./Panel";
import { usePanel } from "./usePanel";
import { useState, useRef } from "react";
import {
  Search,
  MapPin,
  Building2,
  IndianRupee,
  LocateFixed,
  SlidersHorizontal,
  Users,
  Armchair,
  Star,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  SearchX,
} from "lucide-react";
import { query, label, money, furnishing, tenants } from "./api";
import { Pages, Field } from "./UI";
function Photo({ p, admin }) {
  const [i, set] = useState(0);
  const [broken, fail] = useState(null);
  const images = p.images || [],
    src = images[i]?.url;
  const image =
    src && src !== broken ? (
      <img src={src} loading="lazy" alt={p.title} onError={() => fail(src)} />
    ) : (
      <Building2 />
    );
  return (
    <div className="home-image">
      {admin ? (
        image
      ) : (
        <a href={"#property/" + p._id} aria-label={"View " + p.title}>
          {image}
        </a>
      )}
      <span className="home-type">{label(p.propertyType)}</span>
      {admin ? (
        <span className={"stay-status " + p.status}>{label(p.status)}</span>
      ) : (
        p.totalReviews > 0 && (
          <span className="home-score">
            <Star />
            {p.averageRating} ({p.totalReviews})
          </span>
        )
      )}
      {images.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => set((i + images.length - 1) % images.length)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => set((i + 1) % images.length)}
          >
            <ChevronRight />
          </button>
          <small aria-live="polite">
            {i + 1} / {images.length}
          </small>
        </>
      )}
    </div>
  );
}
export function PropertyCard({ p, children }) {
  return (
    <article className="home-card">
      <Photo p={p} admin={!!children} />
      <div className="home-info">
        <div className="home-rent">
          {money(p.rent)} <small>/ month</small>
          {p.distanceKm != null && <b>{p.distanceKm} km</b>}
        </div>
        <h3>{p.title}</h3>
        <p>
          <MapPin />
          {[
            ...new Set(
              [p.address?.street, p.address?.city, p.address?.state].filter(
                Boolean,
              ),
            ),
          ].join(", ")}
        </p>
        <div className="home-spec">
          <span>
            <Armchair />
            {label(p.furnishing)}
          </span>
          <span>
            <Users />
            {p.capacity} {p.capacity === 1 ? "person" : "people"}
          </span>
        </div>
        {children && (
          <div className="moderate">
            <strong>{p.owner?.fullname || "Owner unavailable"}</strong>
            <small>{p.owner?.email}</small>
            {!p.isAvailable && <b>Paused</b>}
            {p.owner?.isBlocked && <b>Owner blocked</b>}
            {p.rejectionReason && <p>{p.rejectionReason}</p>}
            <details>
              <summary>Property details</summary>
              <p>{p.description}</p>
              <p>{p.amenities?.join(" · ")}</p>
              <p>Deposit · {money(p.securityDeposit ?? 0)}</p>
              <p>Preferred tenant · {label(p.preferredTenant)}</p>
              <p>
                {p.address?.landmark} {p.address?.pincode}
              </p>
            </details>
          </div>
        )}
      </div>
      <div className="home-controls">
        {children || (
          <a href={"#property/" + p._id}>
            View details <ArrowUpRight />
          </a>
        )}
      </div>
    </article>
  );
}
export function Explore({ notify }) {
  const [filters, set] = useState({}),
    [draft, setDraft] = useState({}),
    panel = usePanel("filter-panel"),
    finder = useRef(null),
    [sort, order] = useState("latest"),
    [key, reset] = useState(0);
  const advanced = Object.fromEntries(
    [
      "search",
      "state",
      "minRent",
      "capacity",
      "furnishing",
      "preferredTenant",
      "amenities",
    ]
      .filter((k) => filters[k])
      .map((k) => [k, filters[k]]),
  );
  const count = Object.keys(advanced).length;
  function readBar() {
    return Object.fromEntries(new FormData(finder.current));
  }
  function clear() {
    set({});
    reset(key + 1);
    order("latest");
  }
  const nearby = filters.latitude != null;
  const path =
    (nearby ? "properties/nearby?" : "properties?") +
    query({ ...filters, sort: nearby ? undefined : sort });
  function search(f, coordinates) {
    if (coordinates) {
      delete f.city;
      delete f.search;
      delete f.preferredTenant;
      delete f.state;
    }
    if (f.minRent && f.maxRent && Number(f.minRent) > Number(f.maxRent)) {
      notify("Maximum rent must be at least the minimum rent.");
      return;
    }
    if (f.city) f.city = f.city.trim();
    set({ ...f, ...coordinates });
  }
  return (
    <div className="discover">
      <section className="hero">
        <h1 id="explore-title" tabIndex={-1}>
          Find your next
          <br />
          <span>home.</span>
        </h1>
        <p>Rooms, PGs and flats that fit your budget.</p>
        <form
          key={key}
          className="finder"
          id="property-search"
          tabIndex={-1}
          ref={finder}
          onSubmit={(e) => {
            e.preventDefault();
            search({ ...advanced, ...readBar() });
          }}
        >
          <div className="bar">
            <div>
              <MapPin />
              <Field
                name="city"
                title="Location"
                type="search"
                autoComplete="address-level2"
                placeholder="Enter a city"
                optional
              />
            </div>
            <div>
              <Building2 />
              <PropertyType optional />
            </div>
            <div>
              <IndianRupee />
              <Field
                name="maxRent"
                title="Max rent (₹)"
                inputMode="numeric"
                type="number"
                min="1"
                placeholder="Any budget"
                optional
              />
            </div>
            <button className="primary">
              <Search />
              Search<span className="mobile-search-text">properties</span>
            </button>
          </div>
          <div className="row tools">
            <button
              type="button"
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (!form.reportValidity()) return;
                if (!navigator.geolocation)
                  return notify(
                    "Location unavailable. Search by city instead.",
                  );
                navigator.geolocation.getCurrentPosition(
                  ({ coords }) => {
                    form.elements.city.value = "";
                    search(
                      { ...advanced, ...readBar() },
                      {
                        latitude: coords.latitude,
                        longitude: coords.longitude,
                      },
                    );
                  },
                  () =>
                    notify(
                      "Location unavailable. Allow location access or enter a city.",
                    ),
                );
              }}
            >
              <LocateFixed />
              Near me
            </button>
            <button
              type="button"
              className="filter-trigger"
              aria-expanded={panel.visible}
              aria-haspopup="dialog"
              aria-controls="filter-panel"
              onClick={() => {
                setDraft(readBar());
                panel.open();
              }}
            >
              <SlidersHorizontal />
              Filters{count > 0 && " (" + count + ")"}
            </button>
            {Object.values(filters).some(Boolean) && (
              <button type="button" onClick={clear}>
                Clear all
              </button>
            )}
          </div>
        </form>
      </section>
      {panel.visible && (
        <Panel mode="filter-panel" title="Filters" close={panel.close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              if (data.maxRent && Number(data.minRent) > Number(data.maxRent)) {
                const field = e.currentTarget.elements.minRent;
                field.setCustomValidity("Minimum rent exceeds maximum rent");
                field.reportValidity();
                field.setCustomValidity("");
                return;
              }
              const bar = readBar();
              bar.maxRent = data.maxRent;
              finder.current.elements.maxRent.value = data.maxRent;
              if (nearby && !bar.city)
                search(
                  { ...bar, ...data },
                  { latitude: filters.latitude, longitude: filters.longitude },
                );
              else search({ ...bar, ...data });
              panel.close();
            }}
          >
            <div className="filter-inputs">
              {(!nearby || draft.city) && (
                <Field
                  optional
                  title="Keyword"
                  name="search"
                  defaultValue={filters.search}
                  placeholder="Title or description"
                />
              )}
              <Field
                optional
                title="Min rent (₹)"
                name="minRent"
                min="1"
                type="number"
                placeholder="No minimum"
                defaultValue={filters.minRent}
              />
              <Field
                optional
                title="Max rent (₹)"
                name="maxRent"
                min="1"
                type="number"
                placeholder="No maximum"
                defaultValue={draft.maxRent}
              />
              <Field
                optional
                title="Occupants"
                name="capacity"
                type="number"
                min="1"
                placeholder="Any"
                defaultValue={filters.capacity}
              />
              <Field
                optional
                title="Furnishing"
                name="furnishing"
                options={furnishing}
                empty="All"
                defaultValue={filters.furnishing}
              />
              {(!nearby || draft.city) && (
                <>
                  <Field
                    optional
                    title="State"
                    name="state"
                    placeholder="Any state"
                    defaultValue={filters.state}
                  />
                  <Field
                    optional
                    title="Preferred tenant"
                    name="preferredTenant"
                    options={tenants}
                    empty="All"
                    defaultValue={filters.preferredTenant}
                  />
                </>
              )}
              <Field
                optional
                title="Amenities"
                name="amenities"
                placeholder="Wi-Fi, parking"
                defaultValue={filters.amenities}
              />
            </div>
            <div className="filter-actions">
              <button
                type="button"
                onClick={() => {
                  clear();
                  panel.close();
                }}
              >
                Reset
              </button>
              <button className="primary">Apply filters</button>
            </div>
          </form>
        </Panel>
      )}
      <div className="row heading" id="property-results" tabIndex={-1}>
        <h2>
          {nearby
            ? "Within 5 km"
            : filters.city
              ? "Homes in " + filters.city
              : "Available properties"}
        </h2>
        {!nearby && (
          <Field
            name="sort"
            title="Sort results"
            compact
            value={sort}
            onValueChange={order}
            options={[
              ["latest", "Newest first"],
              ["rent-low", "Lowest rent"],
              ["rent-high", "Highest rent"],
              ["oldest", "Oldest first"],
            ]}
          />
        )}
      </div>

      {Object.keys(advanced).length > 0 && (
        <div className="applied">
          {Object.entries(advanced).map(([k, v]) => (
            <span key={k}>
              {k === "minRent"
                ? "From " + money(v)
                : k === "capacity"
                  ? v + " occupants"
                  : label(v)}
            </span>
          ))}
        </div>
      )}
      <Pages
        path={path}
        items="properties"
        empty={
          <section className="discovery-empty">
            <SearchX />
            <h3>No properties found</h3>
            <p>Try another city or a different budget.</p>
            <button onClick={clear}>Clear search</button>
          </section>
        }
      >
        {(rows) => (
          <div className="home-grid">
            {rows.map((p) => (
              <PropertyCard p={p} key={p._id} />
            ))}
          </div>
        )}
      </Pages>
    </div>
  );
}
