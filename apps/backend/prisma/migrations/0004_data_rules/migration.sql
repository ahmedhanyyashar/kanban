-- A done state is a field of the column, not its title. Columns already called "Done" keep counting.
ALTER TABLE "column" ADD COLUMN "isDone" BOOLEAN NOT NULL DEFAULT false;
UPDATE "column" SET "isDone" = true WHERE lower(trim("title")) = 'done';

-- A task's column belongs to the task's board: the database refuses any other pair.
ALTER TABLE "task" DROP CONSTRAINT "task_columnId_fkey";
CREATE UNIQUE INDEX "column_id_boardId_key" ON "column"("id", "boardId");
ALTER TABLE "task" ADD CONSTRAINT "task_columnId_boardId_fkey" FOREIGN KEY ("columnId", "boardId") REFERENCES "column"("id", "boardId") ON DELETE CASCADE ON UPDATE CASCADE;

-- A board has exactly one owner membership, and it is the board's owner. Checked when the
-- transaction commits, so a board and its owner row can be written in either order.
CREATE UNIQUE INDEX "board_member_one_owner" ON "board_member"("boardId") WHERE "role" = 'owner';

CREATE FUNCTION "check_board_owner"() RETURNS trigger AS $$
DECLARE
  target uuid;
BEGIN
  IF TG_TABLE_NAME = 'board' THEN
    target := COALESCE(NEW."id", OLD."id");
  ELSE
    target := COALESCE(NEW."boardId", OLD."boardId");
  END IF;
  -- a board that is gone has nothing to check
  IF EXISTS (SELECT 1 FROM "board" b WHERE b."id" = target) AND NOT EXISTS (
    SELECT 1 FROM "board" b JOIN "board_member" m ON m."boardId" = b."id" AND m."userId" = b."ownerId" AND m."role" = 'owner'
    WHERE b."id" = target
  ) THEN
    RAISE EXCEPTION 'board % needs an owner membership for its owner', target USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "board_owner_check" AFTER INSERT OR UPDATE ON "board"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_board_owner"();
CREATE CONSTRAINT TRIGGER "board_member_owner_check" AFTER INSERT OR UPDATE OR DELETE ON "board_member"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_board_owner"();
