import { z } from "zod";

// The template's secret is public: a copied template must not start in production.
const TEMPLATE_SECRET_PREFIX = "local-development-";

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    PORT: z.coerce.number().default(3001),
    TRUST_PROXY: z.string().min(1).default("0"),
    TRUSTED_ORIGINS: z.string().min(1).default("http://localhost:3100"),
    // the built web app, served by this API when set (one address for both, as in production)
    WEB_DIST: z.string().min(1).optional(),
    OTEL_EXPORTER_OTLP_ENDPOINT: z.url().optional(),
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    // a new password is checked against the public breach list (only a hash prefix is sent); "off" skips it
    BREACHED_PASSWORD_CHECK: z.enum(["on", "off"]).default("on"),
    // Cloudflare Turnstile secret: when set, sign-up needs a valid bot-check token; unset leaves the check off
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    // only for tests: the address the token is checked at (the provider's own when unset)
    TURNSTILE_VERIFY_URL: z.url().optional(),
    // sign-in and sign-up attempts a person may make in a minute; only the end-to-end run raises it
    AUTH_ATTEMPTS_PER_MINUTE: z.coerce.number().int().positive().default(5),
    // requests a client may make to the API in a minute; only the end-to-end run raises it
    API_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(120),
    LLM_API_KEY: z.string().min(1).optional(),
    // model calls a person may make in a UTC day, and all people together (the ceiling on what the key can cost)
    AI_DAILY_LIMIT_PER_USER: z.coerce.number().int().positive().default(30),
    AI_DAILY_LIMIT_TOTAL: z.coerce.number().int().positive().default(300),
    LLM_MODEL: z.string().min(1).default("gemini-flash-latest"),
  })
  .refine(
    (e) =>
      e.NODE_ENV !== "production" ||
      !e.BETTER_AUTH_SECRET.startsWith(TEMPLATE_SECRET_PREFIX),
    {
      path: ["BETTER_AUTH_SECRET"],
      message: "the template's development secret cannot be used in production",
    },
  );

// The only place this app reads the environment.
export const env = envSchema.parse(process.env);
