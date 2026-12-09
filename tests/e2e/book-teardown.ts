import { existsSync, rmSync } from "node:fs";
import { deleteTestBookings } from "./book-data";
import { isOurTestQr, QR_FILE, QR_MARKER } from "./book-setup";

export default async function globalTeardown() {
  // Only the exact test QR setup wrote (its hash is in the marker); never a QR someone else put there.
  if (isOurTestQr()) rmSync(QR_FILE, { force: true });
  if (existsSync(QR_MARKER)) rmSync(QR_MARKER, { force: true });
  const { MONGODB_URI_BOOKINGS: uri, MONGODB_DB: dbName, DATA_ENCRYPTION_KEY: key } = process.env;
  if (uri && dbName && key) await deleteTestBookings(uri, dbName, key);
}
