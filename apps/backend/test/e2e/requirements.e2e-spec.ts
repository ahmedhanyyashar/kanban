import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { Api, idOf } from "./helpers";

// Board edit, invites, columns, task create, the activity limit, and ids that belong to another board.

const api = new Api();
const boardId: Record<string, string> = {};
const columnIds: Record<string, string[]> = {};
const taskIds: Record<string, string> = {};

const boardDetail = z.object({
  board: z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable().optional(),
    color: z.string().nullable().optional(),
    columns: z.array(
      z.object({ id: z.string(), title: z.string(), position: z.number() }),
    ),
  }),
});

async function makeBoard(who: string, title: string) {
  const made = await api.call(who, "post", "/boards", { title });
  expect(made.status).toBe(201);
  const id = z.object({ board: idOf }).parse(made.data).board.id;
  const detail = await api.call(who, "get", `/boards/${id}`);
  boardId[title] = id;
  columnIds[title] = boardDetail
    .parse(detail.data)
    .board.columns.map((c) => c.id);
  return id;
}

beforeAll(async () => {
  await api.start();
  await api.signUp("alice");
  await api.signUp("bob");
  await makeBoard("alice", "Alpha");
  await makeBoard("bob", "Beta");
  const made = await api.call(
    "bob",
    "post",
    `/boards/${boardId["Beta"]}/tasks`,
    {
      columnId: columnIds["Beta"]?.[0],
      title: "Bob's task",
    },
  );
  expect(made.status).toBe(201);
  taskIds["Beta"] = z.object({ task: idOf }).parse(made.data).task.id;
});

afterAll(() => api.stop());

describe("editing a board", () => {
  it("changes the title, description and colour", async () => {
    const path = `/boards/${boardId["Alpha"]}`;
    const edited = await api.call("alice", "patch", path, {
      title: "Alpha 2",
      description: "About it",
      color: "#112233",
    });
    expect(edited.status).toBe(200);
    const detail = boardDetail.parse(
      (await api.call("alice", "get", path)).data,
    ).board;
    expect(detail.title).toBe("Alpha 2");
    expect(detail.description).toBe("About it");
    expect(detail.color).toBe("#112233");
  });

  it("refuses an empty change and a bad colour", async () => {
    const path = `/boards/${boardId["Alpha"]}`;
    expect((await api.call("alice", "patch", path, {})).status).toBe(422);
    expect(
      (await api.call("alice", "patch", path, { color: "red" })).status,
    ).toBe(422);
  });
});

describe("inviting people", () => {
  const membersOf = async () =>
    z
      .object({
        members: z.array(z.object({ id: z.string(), role: z.string() })),
      })
      .parse(
        (await api.call("alice", "get", `/boards/${boardId["Alpha"]}`)).data,
      ).members;
  const members = () => `/boards/${boardId["Alpha"]}/members`;

  it("answers an email with no account as it answers one with an account, and adds nobody", async () => {
    const before = (await membersOf()).length;
    const unknown = await api.call("alice", "post", members(), {
      email: "nobody-here@example.com",
    });
    expect(unknown.status).toBe(201);
    expect(await membersOf()).toHaveLength(before);
    const known = await api.call("alice", "post", members(), {
      email: api.emailOf("bob"),
    });
    expect(known.status).toBe(201);
    const keys = (body: unknown) =>
      Object.keys(
        z.object({ member: z.record(z.string(), z.unknown()) }).parse(body)
          .member,
      );
    expect(keys(unknown.data)).toEqual(keys(known.data));
    expect(unknown.data).toEqual({
      member: { email: "nobody-here@example.com", role: "member" },
    });
  });

  it("adds once, takes a repeat invite without a second entry, and changes the role", async () => {
    const invite = { email: api.emailOf("bob") };
    expect((await api.call("alice", "post", members(), invite)).status).toBe(
      201,
    );
    expect((await api.call("alice", "post", members(), invite)).status).toBe(
      201,
    );
    const detail = await membersOf();
    expect(detail.filter((m) => m.id === api.ids["bob"])).toHaveLength(1);

    await api.call("alice", "post", members(), {
      ...invite,
      role: "admin",
    });
    const after = await membersOf();
    expect(after.find((m) => m.id === api.ids["bob"])?.role).toBe("admin");
  });

  it("answers 400 when the owner is invited", async () => {
    const res = await api.call("alice", "post", members(), {
      email: api.emailOf("alice"),
    });
    expect(res.status).toBe(400);
  });
});

describe("columns on the server", () => {
  const base = () => `/boards/${boardId["Alpha"]}/columns`;
  const titles = async () =>
    boardDetail
      .parse(
        (await api.call("alice", "get", `/boards/${boardId["Alpha"]}`)).data,
      )
      .board.columns.sort((a, b) => a.position - b.position);

  it("adds, renames and moves a column", async () => {
    const before = (await titles()).length;
    const added = await api.call("alice", "post", base(), { title: "Extra" });
    expect(added.status).toBe(201);
    const id = z.object({ column: idOf }).parse(added.data).column.id;
    expect(await titles()).toHaveLength(before + 1);

    const renamed = await api.call("alice", "patch", `${base()}/${id}`, {
      title: "Extra renamed",
    });
    expect(renamed.status).toBe(200);
    expect((await titles()).some((c) => c.title === "Extra renamed")).toBe(
      true,
    );

    const moved = await api.call("alice", "patch", `${base()}/${id}`, {
      position: 0,
    });
    expect(moved.status).toBe(200);
    expect((await titles())[0]?.id).toBe(id);
  });

  it("refuses an empty title", async () => {
    expect(
      (await api.call("alice", "post", base(), { title: "   " })).status,
    ).toBe(422);
  });
});

describe("creating a task", () => {
  it("creates it in a column and refuses a missing title", async () => {
    const path = `/boards/${boardId["Alpha"]}/tasks`;
    const made = await api.call("alice", "post", path, {
      columnId: columnIds["Alpha"]?.[0],
      title: "First",
    });
    expect(made.status).toBe(201);
    taskIds["Alpha"] = z.object({ task: idOf }).parse(made.data).task.id;
    expect(
      (
        await api.call("alice", "post", path, {
          columnId: columnIds["Alpha"]?.[0],
        })
      ).status,
    ).toBe(422);
  });
});

describe("the activity feed limit", () => {
  const feed = z.object({ activities: z.array(z.unknown()) });

  it("returns no more than the limit asked for, and refuses a bad one", async () => {
    const path = `/boards/${boardId["Alpha"]}/activities`;
    const all = feed.parse((await api.call("alice", "get", path)).data);
    expect(all.activities.length).toBeGreaterThan(1);
    const one = feed.parse(
      (await api.call("alice", "get", `${path}?limit=1`)).data,
    );
    expect(one.activities).toHaveLength(1);
    expect((await api.call("alice", "get", `${path}?limit=0`)).status).toBe(
      422,
    );
    expect((await api.call("alice", "get", `${path}?limit=101`)).status).toBe(
      422,
    );
  });
});
