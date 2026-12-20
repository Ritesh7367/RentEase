let refreshing, token;
export function renew() {
  if (!refreshing)
    refreshing = api("users/refreshtoken", "POST", {}, false)
      .then((data) => data.accessToken)
      .finally(() => (refreshing = null));
  return refreshing;
}
export const socketToken = () => token || renew();
export async function api(path, method = "GET", data, retry = true) {
  const multipart = data instanceof FormData;
  const response = await fetch("/api/v1/" + path, {
    method,
    credentials: "include",
    headers: data && !multipart ? { "Content-Type": "application/json" } : {},
    body: multipart ? data : JSON.stringify(data),
  });
  if (
    response.status === 401 &&
    retry &&
    !["users/login", "users/register", "users/refreshtoken"].includes(path) &&
    (sessionStorage.rentSession || token)
  ) {
    try {
      await renew();
    } catch (error) {
      if (error.status === 401 || error.status === 403)
        window.dispatchEvent(new Event("expired"));
      throw error;
    }
    return api(path, method, data, false);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success)
    throw Object.assign(
      new Error(
        result?.message ||
          "Cannot reach RentEase. Check the API server on port 8000."
      ),
      { status: response.status }
    );
  if (result.data?.accessToken) token = result.data.accessToken;
  if (path === "users/logout" || path === "users/changepassword" || path === "users/reset/complete") token = null;
  return result.data;
}
export const label = (s) =>
  s === "pg"
    ? "PG"
    : s?.replaceAll("-", " ").replace(/^./, (x) => x.toUpperCase());
export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const types = ["room", "pg", "flat", "hostel", "house"];
export const furnishing = ["furnished", "semi-furnished", "unfurnished"];
export const tenants = ["any", "students", "working-professionals", "family"];
export const query = (fields) =>
  new URLSearchParams(
    Object.entries(fields).filter(([, v]) => v !== "" && v != null)
  ).toString();
export const date = (s) =>
  new Date(s).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
