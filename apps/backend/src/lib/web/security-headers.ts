import helmet from "helmet";

import { AVATAR_HOSTS } from "../auth/avatar";

const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * The security headers for every response, the app's pages included: helmet's defaults (scripts and requests
 * from this origin only, no objects, HTTPS only, no content sniffing), with pictures allowed from this origin
 * and the avatar hosts only, the Turnstile check allowed to load, and the page kept out of every frame.
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      "img-src": [
        "'self'",
        "data:",
        ...AVATAR_HOSTS.map((host) => `https://${host}`),
      ],
      "script-src": ["'self'", TURNSTILE],
      "frame-src": [TURNSTILE],
      "connect-src": ["'self'", TURNSTILE],
      "frame-ancestors": ["'none'"],
    },
  },
  frameguard: { action: "deny" },
});
