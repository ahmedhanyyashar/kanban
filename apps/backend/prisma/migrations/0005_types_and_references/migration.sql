-- migration-lint: allow the tables are small (a demo-scale app) and the type changes rewrite them in well under a second
-- Every instant becomes a timestamp with a time zone. The old values were written as UTC, so they are read as UTC.
ALTER TABLE "user"
  ALTER COLUMN "banExpires" SET DATA TYPE TIMESTAMPTZ(3) USING "banExpires" AT TIME ZONE 'UTC',
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "session"
  ALTER COLUMN "expiresAt" SET DATA TYPE TIMESTAMPTZ(3) USING "expiresAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "account"
  ALTER COLUMN "accessTokenExpiresAt" SET DATA TYPE TIMESTAMPTZ(3) USING "accessTokenExpiresAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "refreshTokenExpiresAt" SET DATA TYPE TIMESTAMPTZ(3) USING "refreshTokenExpiresAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "verification"
  ALTER COLUMN "expiresAt" SET DATA TYPE TIMESTAMPTZ(3) USING "expiresAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "board"
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "board_member"
  ALTER COLUMN "joinedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "joinedAt" AT TIME ZONE 'UTC';
ALTER TABLE "column"
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "task"
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "activity"
  ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';

-- A due date is a calendar day, not an instant at UTC midnight.
ALTER TABLE "task" ALTER COLUMN "dueDate" SET DATA TYPE DATE USING "dueDate"::date;

-- The length limits of the API hold in the database too. A longer row stops the migration instead of being cut.
ALTER TABLE "board" ALTER COLUMN "title" SET DATA TYPE VARCHAR(120), ALTER COLUMN "description" SET DATA TYPE VARCHAR(1000);
ALTER TABLE "column" ALTER COLUMN "title" SET DATA TYPE VARCHAR(100);
ALTER TABLE "task" ALTER COLUMN "title" SET DATA TYPE VARCHAR(255), ALTER COLUMN "description" SET DATA TYPE VARCHAR(5000);

-- A person's id kept in a task or a session points to an account that exists, and is cleared when the account goes.
-- Ids left behind by deleted accounts are cleared first.
ALTER TABLE "task" ALTER COLUMN "createdBy" DROP NOT NULL;
UPDATE "task" SET "createdBy" = NULL WHERE "createdBy" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = "task"."createdBy");
UPDATE "session" SET "impersonatedBy" = NULL WHERE "impersonatedBy" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = "session"."impersonatedBy");
ALTER TABLE "task" ADD CONSTRAINT "task_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "session" ADD CONSTRAINT "session_impersonatedBy_fkey" FOREIGN KEY ("impersonatedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
