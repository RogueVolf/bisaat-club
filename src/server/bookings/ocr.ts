import "server-only";
import path from "node:path";
import sharp from "sharp";
import { createWorker, OEM, PSM, type Worker } from "tesseract.js";

/**
 * On-server OCR of a payment screenshot with Tesseract (tesseract.js, WebAssembly, free). The English model is
 * bundled in ./tessdata (see its README) and read from disk: nothing is fetched at run time. next.config.ts
 * traces it, and tesseract.js's worker script and core WebAssembly, into the server functions.
 *
 * One worker is started on first use and reused while the function instance stays warm. Route handlers that
 * call this set `export const maxDuration = 60`.
 */

const TIMEOUT_MS = 20_000;
const LANG_PATH = path.join(process.cwd(), "src/server/bookings/tessdata");

let workerPromise: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  if (workerPromise) return workerPromise;
  const starting = (async () => {
    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: LANG_PATH,
      gzip: false,
      // Read the model straight from langPath; never write a cache copy (the deployed filesystem is read-only)
      cacheMethod: "none",
      // A failed job already rejects its own promise; without a handler tesseract.js also throws, uncaught
      errorHandler: () => {},
    });
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    return worker;
  })();
  workerPromise = starting;
  // A worker that failed to start is not kept, so the next call tries again
  starting.catch(() => {
    if (workerPromise === starting) workerPromise = null;
  });
  return starting;
}

/** Stops the worker (tests, and after a timeout, when the worker may still be busy). */
export async function stopOcr(): Promise<void> {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try {
    await (await pending).terminate();
  } catch {
    // already gone
  }
}

/** Greyscale, upscaled ×2 when under 1000 px wide (small text reads better), contrast stretched. */
async function prepare(image: Buffer): Promise<Buffer> {
  const pipeline = sharp(image).rotate().greyscale();
  const width = (await sharp(image).metadata()).autoOrient.width;
  if (width > 0 && width < 1000) pipeline.resize({ width: width * 2, kernel: "lanczos3" });
  return pipeline.normalise().png().toBuffer();
}

/**
 * The text Tesseract reads from a payment screenshot (any format sharp decodes), or "" when it takes longer
 * than 20 s. Never logs the text: it may hold the payer's name and UPI handle.
 */
export async function readPaymentText(image: Buffer): Promise<string> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
    timer.unref();
  });
  const work = (async () => {
    const prepared = await prepare(image);
    const worker = await getWorker();
    const { data } = await worker.recognize(prepared);
    return data.text;
  })();
  try {
    const text = await Promise.race([work, timeout]);
    if (text === null) {
      // The worker is still busy with this image: drop it so the next call starts a fresh one
      work.catch(() => {});
      await stopOcr();
      return "";
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}
