import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, captcha } from "better-auth/plugins";

import { PASSWORD_LENGTH } from "@repo/shared/password";
import { ADMIN_ROLES, DEFAULT_ROLE, ac, roles } from "@repo/shared/permissions";

import { env } from "@/env";
import type { PrismaClient } from "@/generated/prisma/client";

import { avatarAllowed } from "./avatar";
import { assertNotBreached } from "./breached-password";
import {
  SESSION_IDLE_SECONDS,
  SESSION_RENEW_SECONDS,
  makeRoomForSession,
} from "./session-policy";

function checkAvatar<T extends { image?: string | null | undefined }>(user: T) {
  if (!avatarAllowed(user.image))
    throw new APIError("BAD_REQUEST", {
      message: "The picture address is not allowed",
    });
  return { data: user };
}

const webUrls = env.TRUSTED_ORIGINS.split(",");

/** The one auth instance: the module builds it with the API's Prisma client, and so does the seed script. */
export function createAuth(db: PrismaClient) {
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: prismaAdapter(db, { provider: "postgresql" }),
    // Decided, not defaulted: passwords are hashed with scrypt (the library's), at least 10 characters
    // (the longest a person may choose is the library's 128), and a session unused for 2 days ends (each use renews
    // it, at most once an hour) and a person has at most 5 live sessions (session-policy.ts). The cookie is first-party, HttpOnly, Secure over HTTPS and SameSite=Lax, and a
    // write from an origin outside the trusted list is refused (the library's origin check).
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_LENGTH.min,
      maxPasswordLength: PASSWORD_LENGTH.max,
    },
    session: {
      expiresIn: SESSION_IDLE_SECONDS,
      updateAge: SESSION_RENEW_SECONDS,
    },
    // Better Auth limits only in production unless told to; guessing a password is slowed in every environment (SR-06)
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: env.AUTH_ATTEMPTS_PER_MINUTE },
        "/sign-up/email": { window: 60, max: env.AUTH_ATTEMPTS_PER_MINUTE },
      },
    },
    // Sign in with Google, when both are set
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            },
          },
        }
      : {}),
    trustedOrigins: [...webUrls],
    // A new password found in the public breach list is refused (the check fails open, see breached-password.ts)
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const body: unknown = ctx.body;
        if (env.BREACHED_PASSWORD_CHECK === "on")
          await assertNotBreached(ctx.path, body);
      }),
    },
    // An avatar address is shown to other members' browsers, so it cannot point at a server the member runs.
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            await makeRoomForSession(db, session.userId);
            return { data: session };
          },
        },
      },
      user: {
        create: { before: (user) => Promise.resolve(checkAvatar(user)) },
        update: { before: (user) => Promise.resolve(checkAvatar(user)) },
      },
    },
    plugins: [
      // Sign-up needs a Turnstile token (header x-captcha-response) when a secret is set; off otherwise
      ...(env.TURNSTILE_SECRET_KEY
        ? [
            captcha({
              provider: "cloudflare-turnstile",
              secretKey: env.TURNSTILE_SECRET_KEY,
              endpoints: ["/sign-up/email"],
              siteVerifyURLOverride: env.TURNSTILE_VERIFY_URL,
            }),
          ]
        : []),
      admin({
        ac,
        roles,
        defaultRole: DEFAULT_ROLE,
        adminRoles: [...ADMIN_ROLES],
      }),
    ],
  });
}
