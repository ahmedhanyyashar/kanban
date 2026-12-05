import compression from "compression";

/** Compresses text answers (JSON, HTML, scripts) larger than 1 kB when the client accepts it. */
export const compress = compression({ threshold: 1024 });
