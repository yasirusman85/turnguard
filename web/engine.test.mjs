// Runs the compiled WebAssembly engine: node --test web/engine.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadEngine, initialState, policy } from "./engine.js";

const step = await loadEngine(await readFile(new URL("./turnguard.wasm", import.meta.url)));

function call(guarded) {
  let state = initialState();
  return (event) => {
    const result = step(state, policy(guarded), event);
    state = result.state;
    return result.commands.map((c) => c.kind);
  };
}

test("guards on: yes before the read-back was heard does not book", () => {
  const send = call(true);
  send({ kind: "final", text: "tuesday at 3 pm" });
  assert.ok(!send({ kind: "final", text: "yes" }).includes("commit"));
  send({ kind: "done", gen: 1 });
  assert.ok(send({ kind: "final", text: "yes" }).includes("commit"));
});

test("guards off: the same call books unheard", () => {
  const send = call(false);
  send({ kind: "final", text: "tuesday at 3 pm" });
  assert.ok(send({ kind: "final", text: "yes" }).includes("commit"));
});

test("memory is reused across many events", () => {
  const send = call(true);
  for (let i = 0; i < 20000; i++) send({ kind: "partial", text: "mm hmm" });
});
