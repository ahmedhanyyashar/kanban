import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BoardDetail } from "@/features/boards/api/boards";

const mocks = vi.hoisted(() => ({
  getBoard: vi.fn(),
  deleteBoard: vi.fn(),
  leaveBoard: vi.fn(),
  createTask: vi.fn(),
}));

vi.mock("@/features/tasks/api/tasks", () => ({
  createTask: mocks.createTask,
  updateTask: vi.fn(),
  moveTask: vi.fn(),
  deleteTask: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/features/boards/api/boards", () => ({
  getBoard: mocks.getBoard,
  deleteBoard: mocks.deleteBoard,
  leaveBoard: mocks.leaveBoard,
  getActivities: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/features/boards/hooks/use-board-realtime", () => ({
  useBoardRealtime: () => ({ others: [], online: true }),
}));

import { BoardPage } from "./board";

const detail = (role: "owner" | "admin" | "member"): BoardDetail => ({
  board: {
    id: "b1",
    title: "Launch",
    description: null,
    color: "#3b82f6",
    ownerId: "u1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  columns: [
    {
      id: "c1",
      title: "To do",
      position: 1000,
      isDone: false,
      boardId: "b1",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  tasks: [
    {
      id: "t1",
      title: "Write docs",
      description: null,
      position: 1000,
      priority: "high",
      dueDate: null,
      assigneeId: null,
      assignee: null,
      boardId: "b1",
      columnId: "c1",
      createdBy: "u1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  members: [
    {
      id: "u1",
      name: "Grace Hopper",
      email: "grace@example.com",
      image: null,
      role: "owner",
    },
  ],
  role,
});

function open(role: "owner" | "admin" | "member", search = "") {
  mocks.getBoard.mockResolvedValue(detail(role));
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <NuqsTestingAdapter searchParams={search}>
        <MemoryRouter initialEntries={["/boards/b1"]}>
          <Routes>
            <Route path="/boards/:boardId" element={<BoardPage />} />
            <Route path="/dashboard" element={<p>Dashboard page</p>} />
          </Routes>
        </MemoryRouter>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.deleteBoard.mockResolvedValue({});
  mocks.leaveBoard.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("deleting the board", () => {
  it("is offered to the owner only", async () => {
    open("admin");
    await screen.findByRole("button", { name: /Edit board/ });
    expect(screen.queryByRole("button", { name: /Delete board/ })).toBeNull();
  });

  it("asks first, then deletes and goes to the dashboard", async () => {
    open("owner");
    fireEvent.click(
      await screen.findByRole("button", { name: /Delete board/ }),
    );
    expect(mocks.deleteBoard).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete board" }),
    );
    expect(await screen.findByText("Dashboard page")).toBeTruthy();
    expect(mocks.deleteBoard).toHaveBeenCalledWith("b1");
  });
});

describe("leaving the board", () => {
  it("is offered to someone who does not own it, asks first, then goes to the dashboard", async () => {
    open("member");
    expect(screen.queryByRole("button", { name: /Delete board/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /Leave board/ }));
    expect(mocks.leaveBoard).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Leave board" }));
    expect(await screen.findByText("Dashboard page")).toBeTruthy();
    expect(mocks.leaveBoard).toHaveBeenCalledWith("b1");
  });

  it("is not offered to the owner", async () => {
    open("owner");
    await screen.findByRole("button", { name: /Delete board/ });
    expect(screen.queryByRole("button", { name: /Leave board/ })).toBeNull();
  });
});

describe("adding a task to the last column", () => {
  it("creates it in that column and shows it there", async () => {
    const base = detail("owner");
    const [firstColumn] = base.columns;
    const [firstTask] = base.tasks;
    if (!firstColumn || !firstTask)
      throw new Error("fixture has no column or task");
    const column = (id: string, title: string, position: number) => ({
      ...firstColumn,
      id,
      title,
      position,
    });
    mocks.getBoard.mockResolvedValue({
      ...base,
      columns: [
        column("c1", "To do", 1000),
        column("c2", "Doing", 2000),
        column("c3", "Done", 3000),
      ],
    });
    mocks.createTask.mockImplementation((_board: string, body: object) =>
      Promise.resolve({
        ...firstTask,
        id: "t2",
        position: 2000,
        ...body,
      }),
    );
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <NuqsTestingAdapter>
          <MemoryRouter initialEntries={["/boards/b1"]}>
            <Routes>
              <Route path="/boards/:boardId" element={<BoardPage />} />
            </Routes>
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Add task to Done" }),
    );
    fireEvent.change(await screen.findByLabelText("Title"), {
      target: { value: "Ship it" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(mocks.createTask).toHaveBeenCalled());
    expect((mocks.createTask.mock.calls[0] ?? [])[1]).toMatchObject({
      columnId: "c3",
    });
    const card = await screen.findByText("Ship it");
    const done = screen.getByRole("region", { name: "Done" });
    expect(done.contains(card)).toBe(true);
  });
});

describe("a link to a task", () => {
  it("opens the task named by ?task in the address", async () => {
    open("owner", "?task=t1");
    expect(await screen.findByText("Edit task")).toBeTruthy();
    expect(screen.getByDisplayValue("Write docs")).toBeTruthy();
  });

  it("opens no task when the address names none", async () => {
    open("owner");
    await screen.findByRole("button", { name: /Delete board/ });
    expect(screen.queryByText("Edit task")).toBeNull();
  });

  it("opens no task when the one named is not on the board", async () => {
    open("owner", "?task=gone");
    await screen.findByRole("button", { name: /Delete board/ });
    expect(screen.queryByText("Edit task")).toBeNull();
  });
});
