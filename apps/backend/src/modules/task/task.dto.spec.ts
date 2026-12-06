import { describe, expect, it } from "vitest";

import { LIMITS } from "@repo/shared/limits";

import { UpdateColumnDto } from "@/modules/column/column.dto";

import { MoveTaskDto } from "./task.dto";

const columnId = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("a card or column position", () => {
  it("accepts a finite position within the range", () => {
    for (const position of [0, 1500.5, LIMITS.maxPosition])
      expect(MoveTaskDto.schema.safeParse({ columnId, position }).success).toBe(
        true,
      );
  });

  it("refuses a position that is not finite, negative or beyond the range", () => {
    for (const position of [
      Number.NaN,
      Infinity,
      -Infinity,
      -1,
      LIMITS.maxPosition + 1,
      "1000",
    ]) {
      expect(MoveTaskDto.schema.safeParse({ columnId, position }).success).toBe(
        false,
      );
      expect(UpdateColumnDto.schema.safeParse({ position }).success).toBe(
        false,
      );
    }
  });
});
