import { existsSync, rmSync } from "node:fs";
import { deleteTestBookings } from "./book-data";
import { QR_FILE, QR_MARKER } from "./book-setup";

export default async function globalTeardown() {
  if (existsSync(QR_MARKER)) {
    rmSync(QR_FILE, { force: true });
    rmSync(QR_MARKER, { force: true });
  }
  const { MONGODB_URI_BOOKINGS: uri, MONGODB_DB: dbName, DATA_ENCRYPTION_KEY: key } = process.env;
  if (uri && dbName && key) await deleteTestBookings(uri, dbName, key);
}
