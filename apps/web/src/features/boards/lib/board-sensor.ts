import { KeyboardSensor, type KeyboardSensorProps } from "@dnd-kit/core";

/**
 * The library's keyboard sensor starts listening for keys one timer tick after the pick-up, and the
 * browser serves a key press before a pending timer, so an arrow pressed right after the pick-up
 * reached no handler and was lost. This one listens from the pick-up on, and skips the key press
 * that started the drag, which is still travelling up to the document. The library's own late
 * registration adds the same function, which the browser then ignores.
 */
export class BoardKeyboardSensor extends KeyboardSensor {
  static override activators = KeyboardSensor.activators;

  constructor(props: KeyboardSensorProps) {
    super(props);
    const start = props.event;
    const handle: unknown = Reflect.get(this, "handleKeyDown");
    const listeners: unknown = Reflect.get(this, "listeners");
    const add: unknown = Reflect.get(Object(listeners), "add");
    if (typeof handle !== "function" || typeof add !== "function")
      throw new Error(
        "BoardKeyboardSensor: @dnd-kit/core no longer has handleKeyDown or listeners.add",
      );
    const guarded = (event: Event) => {
      if (event !== start) Reflect.apply(handle, this, [event]);
    };
    Reflect.set(this, "handleKeyDown", guarded);
    Reflect.apply(add, listeners, ["keydown", guarded]);
  }
}
