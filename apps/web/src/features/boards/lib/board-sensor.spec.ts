import { KeyboardSensor } from "@dnd-kit/core";
import { describe, expect, it, vi } from "vitest";

import { BoardKeyboardSensor } from "./board-sensor";

function build(coordinateGetter: () => undefined) {
  const target = document.createElement("button");
  document.body.append(target);
  const props = {
    active: "t1",
    activeNode: { id: "t1", node: { current: null }, data: { current: {} } },
    event: new KeyboardEvent("keydown", { code: "Space" }),
    context: { current: { collisionRect: null } },
    options: { coordinateGetter },
    onStart: vi.fn(),
    onMove: vi.fn(),
    onEnd: vi.fn(),
    onCancel: vi.fn(),
    onAbort: vi.fn(),
  };
  Object.defineProperty(props.event, "target", { value: target });
  // The props are a test double of the library's internal shape.
  const sensor: unknown = Reflect.construct(BoardKeyboardSensor, [props]);
  return { sensor, props };
}

describe("BoardKeyboardSensor", () => {
  it("handles a key pressed right after construction", () => {
    const getter = vi.fn(() => undefined);
    build(getter);
    document.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowDown" }));
    expect(getter).toHaveBeenCalledTimes(1);
  });

  it("ignores the key press that started the drag", () => {
    const getter = vi.fn(() => undefined);
    const { props } = build(getter);
    document.dispatchEvent(props.event);
    expect(getter).not.toHaveBeenCalled();
  });

  it("fails loudly when the library members are gone", () => {
    const proto = KeyboardSensor.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, "handleKeyDown");
    if (!original)
      throw new Error("handleKeyDown is not on the library sensor");
    Reflect.deleteProperty(proto, "handleKeyDown");
    try {
      expect(() => build(() => undefined)).toThrow();
    } finally {
      Object.defineProperty(proto, "handleKeyDown", original);
    }
  });
});
