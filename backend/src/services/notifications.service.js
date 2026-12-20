import { User } from "../models/user.model.js";
import { sendEmail } from "./email.service.js";

// Event mail is best effort. A mail outage must not undo a committed booking.
export async function notifyUser(id, subject, text) {
  try {
    const user = await User.findById(id).select("email emailVerified").lean();
    if (user?.emailVerified) await sendEmail(user.email, subject, text);
  } catch {
    console.error("RentEase notification failed:", subject);
  }
}

export function notifyBooking(book) {
  const status = book.status;
  const dates =
    book.startDate.toISOString().slice(0, 10) +
    " to " +
    book.endDate.toISOString().slice(0, 10);
  const summary =
    "Stay: " +
    dates +
    "\nBooking reference: " +
    book._id +
    "\n\nOpen Bookings in RentEase for details.";
  const title =
    status === "pending" ? "Booking request received" : "Booking " + status;
  return Promise.all([
    notifyUser(
      book.tenant,
      title,
      (status === "pending"
        ? "Your request was sent to the owner. It is waiting for approval."
        : "Your booking is now " + status + ".") +
        "\n\n" +
        summary
    ),
    notifyUser(
      book.owner,
      status === "pending" ? "New booking request" : title,
      (status === "pending"
        ? "A tenant requested a stay."
        : "A booking for your property is now " + status + ".") +
        "\n\n" +
        summary
    ),
  ]);
}

export function notifyListing(property) {
  const subject =
    property.status === "pending"
      ? "Listing submitted for review"
      : "Listing " + property.status;
  return notifyUser(
    property.owner,
    subject,
    subject +
      ".\n\nListing reference: " +
      property._id +
      "\nOpen My listings in RentEase for details."
  );
}
