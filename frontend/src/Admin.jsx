import DateRange from "./DatePicker";
import AdminSelect from "./AdminSelect";
import { useState } from "react";
import {
  Users,
  Building2,
  CalendarDays,
  ClipboardList,
  Star,
  ChevronRight,
  ArrowUpRight,
  Search,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { label, query, types, date } from "./api";
import { Field, Pages, Load } from "./UI";
import { Action, BookingSummary } from "./Workspace";
import { PropertyCard } from "./Properties";
import { ReviewCard } from "./ReviewCard";
import "./Admin.css";

const propertyStates = ["pending", "approved", "rejected"];
const bookingStates = [...propertyStates, "cancelled", "completed"];
const groups = {
  users: {
    title: "Users",
    icon: Users,
    fields: ["tenant", "owner", "admin", "blocked", "active"],
  },
  properties: { title: "Properties", icon: Building2, fields: propertyStates },
  bookings: { title: "Bookings", icon: CalendarDays, fields: bookingStates },
  reviews: { title: "Reviews", icon: Star, fields: ["visible", "hidden"] },
};
function breakdown(page, values, total) {
  return (
    <section className="distribution">
      <h2>
        {page === "users"
          ? "User roles"
          : page === "properties"
            ? "Listing approvals"
            : "Booking status"}
      </h2>
      <div className="segments" aria-hidden="true">
        {Object.entries(values).map(([key, n]) => (
          <span
            key={key}
            className={key}
            style={{ width: (total ? (100 * n) / total : 0) + "%" }}
          />
        ))}
      </div>
      {Object.entries(values).map(([key, n]) => (
        <a key={key} href={"#" + page + "/" + key}>
          <i className={key} />
          {label(key)}
          <strong>{n}</strong>
          <ChevronRight />
        </a>
      ))}
    </section>
  );
}
function Overview({ data }) {
  const { users: u, properties: p, bookings: b } = data;
  const tiles = [
    ["users", "Users", u.totalUsers, Users],
    ["properties", "Properties", p.totalProperties, Building2],
    ["bookings", "Bookings", b.totalBookings, CalendarDays],
    ["properties/pending", "Pending listings", p.pending, ClipboardList],
  ];
  return (
    <>
      <div className="metrics">
        {tiles.map(([path, name, count, Icon]) => (
          <a href={"#" + path} key={path}>
            <Icon />
            <ArrowUpRight />
            <strong>{count.toLocaleString("en-IN")}</strong>
            <span>{name}</span>
          </a>
        ))}
      </div>
      <div className="admin-queue">
        <div>
          <CheckCircle2 />
          <div>
            <h2>
              {p.pending
                ? p.pending === 1
                  ? "1 listing needs approval"
                  : p.pending + " listings need approval"
                : "All listings reviewed"}
            </h2>
            <p>
              {p.pending
                ? "Check the property details and photos before approving."
                : "There are no pending properties."}
            </p>
          </div>
        </div>
        <a
          className="primary"
          href={p.pending ? "#properties/pending" : "#properties"}
        >
          {p.pending ? "Review listings" : "View properties"}
          <ChevronRight />
        </a>
      </div>
      <div className="admin-charts">
        {breakdown(
          "users",
          {
            tenant: u.totalTenants,
            owner: u.totalOwners,
            admin: u.totalAdmins,
          },
          u.totalUsers,
        )}
        {breakdown(
          "properties",
          { approved: p.approved, pending: p.pending, rejected: p.rejected },
          p.totalProperties,
        )}
        {breakdown(
          "bookings",
          {
            approved: b.approved,
            pending: b.pending,
            completed: b.completed,
            rejected: b.rejected,
            cancelled: b.cancelled,
          },
          b.totalBookings,
        )}
      </div>
      <div className="admin-shortcuts">
        <a href="#users/blocked">
          <ShieldCheck />
          Blocked accounts <strong>{u.blockedUsers}</strong>
          <ChevronRight />
        </a>
        <a href="#reviews">
          <Star />
          Manage reviews
          <ChevronRight />
        </a>
        <a href="#explore">
          <Search />
          Explore properties
          <ChevronRight />
        </a>
      </div>
    </>
  );
}
function initial(page, id) {
  if (!groups[page].fields.includes(id)) return {};
  if (page === "users")
    return ["blocked", "active"].includes(id)
      ? { isBlocked: String(id === "blocked") }
      : { role: id };
  if (page === "reviews") return { isHidden: String(id === "hidden") };
  return { status: id };
}
function Filters({ page, filters, apply }) {
  const [key, reset] = useState(0);
  const users = page === "users",
    properties = page === "properties";
  return (
    <form
      key={key}
      className="admin-filters"
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        apply(f);
      }}
    >
      {(users || properties) && (
        <Field
          optional
          type="search"
          name="search"
          title="Search"
          placeholder={
            users ? "Name, email or username" : "Title or description"
          }
          defaultValue={filters.search}
        />
      )}
      {users && (
        <>
          <AdminSelect
            title="Role"
            options={["tenant", "owner", "admin"]}
            empty="All roles"
            name="role"
            defaultValue={filters.role}
          />
          <AdminSelect
            title="Account status"
            name="isBlocked"
            empty="All accounts"
            options={[
              ["false", "Active"],
              ["true", "Blocked"],
            ]}
            defaultValue={filters.isBlocked}
          />
        </>
      )}
      {properties && (
        <>
          <Field
            optional
            title="City"
            name="city"
            placeholder="Any city"
            defaultValue={filters.city}
          />
          <AdminSelect
            title="Property type"
            name="propertyType"
            empty="All types"
            options={types}
            defaultValue={filters.propertyType}
          />
        </>
      )}
      {(properties || page === "bookings") && (
        <AdminSelect
          name="status"
          title="Status"
          empty="All statuses"
          options={properties ? propertyStates : bookingStates}
          defaultValue={filters.status}
        />
      )}
      {page === "bookings" && <DateRange filters={filters} />}
      {page === "reviews" && (
        <>
          <AdminSelect
            title="Visibility"
            name="isHidden"
            empty="All reviews"
            options={[
              ["false", "Visible"],
              ["true", "Hidden"],
            ]}
            defaultValue={filters.isHidden}
          />
          <AdminSelect
            title="Rating"
            name="rating"
            empty="All ratings"
            options={[5, 4, 3, 2, 1].map((n) => [
              String(n),
              n + (n === 1 ? " star" : " stars"),
            ])}
            defaultValue={filters.rating}
          />
        </>
      )}
      <div>
        <button className="primary">
          <Search />
          Apply
        </button>
        <button
          type="button"
          aria-label="Reset filters"
          title="Reset filters"
          onClick={() => {
            reset(key + 1);
            apply({});
          }}
        >
          <RotateCcw />
        </button>
      </div>
    </form>
  );
}
function Account({ x, props }) {
  const [failed, fail] = useState(false);
  return (
    <article className="account-row">
      <div className="user-info">
        {x.avtar && !failed ? (
          <img
            className="navPhoto"
            alt=""
            src={x.avtar}
            onError={() => fail(true)}
          />
        ) : (
          <span className="navPhoto">
            {x.fullname?.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div>
          <strong>{x.fullname}</strong>
          <small>@{x.username}</small>
        </div>
      </div>
      <div className="user-contact">
        {x.email}
        <small>
          {x.phone || (x.createdAt ? "Joined " + date(x.createdAt) : "")}
        </small>
      </div>
      <div className="user-flags">
        <b>{label(x.role)}</b>
        <span className={x.isBlocked ? "blocked" : "enabled"}>
          {x.isBlocked ? "Blocked" : "Active"}
        </span>
      </div>
      {x._id !== props.user._id && x.role !== "admin" && (
        <Action
          {...props}
          className={x.isBlocked ? "restore" : "restrict"}
          subject={x.email}
          text={x.isBlocked ? "Unblock user" : "Block user"}
          body={{ isBlocked: !x.isBlocked }}
          path={"admin/users/" + x._id + "/status"}
        />
      )}
    </article>
  );
}
function Entry({ x, props }) {
  const path = "admin/" + props.page + "/" + x._id;
  switch (props.page) {
    case "users":
      return <Account x={x} props={props} />;
    case "properties":
      return (
        <PropertyCard p={x}>
          {x.status === "pending" ? (
            <>
              <Action
                {...props}
                className="primary"
                text="Approve listing"
                subject={x.title}
                path={path + "/approve"}
              />
              <Action
                {...props}
                className="restrict"
                text="Reject listing"
                subject={x.title}
                path={path + "/reject"}
                reason="rejectionReason"
              />
            </>
          ) : (
            <span className="reviewed-by">
              {x.reviewedBy?.fullname
                ? "Reviewed by " + x.reviewedBy.fullname
                : "Review complete"}
            </span>
          )}
        </PropertyCard>
      );
    case "bookings":
      return (
        <article className="panel stay">
          <BookingSummary booking={x} />
        </article>
      );
    case "reviews":
      return (
        <ReviewCard review={x}>
          <div className="actions">
            <Action
              {...props}
              className={x.isHidden ? "restore" : "remove-review"}
              text={x.isHidden ? "Restore review" : "Hide review"}
              subject={x.comment}
              path={path + (x.isHidden ? "/restore" : "/hide")}
              reason={!x.isHidden && "hiddenReason"}
            />
          </div>
        </ReviewCard>
      );
  }
}
export function Admin(props) {
  const { page, id, version } = props;
  const dashboard = page === "dashboard";
  const [filters, apply] = useState(() => (dashboard ? {} : initial(page, id)));
  const [revision, reload] = useState(0);
  const title = dashboard ? "Dashboard" : groups[page].title;
  return (
    <div className="administration">
      <div className="admin-heading">
        <div>
          {dashboard ? (
            <span>
              <ShieldCheck />
              Administration
            </span>
          ) : (
            <a href="#dashboard">
              <ArrowLeft />
              Dashboard
            </a>
          )}
          <h1>{title}</h1>
        </div>
        <button
          onClick={() => reload((x) => x + 1)}
          title="Refresh"
          aria-label={"Refresh " + title}
        >
          <RefreshCw />
        </button>
      </div>
      {dashboard ? (
        <Load version={revision} path="admin/dashboard">
          {(data) => <Overview data={data} />}
        </Load>
      ) : (
        <>
          <Filters {...{ page, filters, apply }} />
          <Pages
            path={"admin/" + page + "?" + query(filters)}
            items={page}
            version={version + revision}
            empty={"No matching " + page + "."}
            onData={({ pagination }) => (
              <p className="admin-count">
                {pagination["total" + title] ?? ""} {page}
              </p>
            )}
          >
            {(rows) => (
              <div className={"admin-results " + page + "-results"}>
                {rows.map((x) => (
                  <Entry key={x._id} x={x} props={props} />
                ))}
              </div>
            )}
          </Pages>
        </>
      )}
    </div>
  );
}
