// Thin bridge to the Blood engine compiled to WebAssembly: JSON in, JSON out.
const OUT_CAP = 16 * 1024;

export async function loadEngine(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports;
  wasm.__wasm_call_ctors();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  return function step(state, policy, event) {
    const input = encoder.encode(
      JSON.stringify({ state, policy, event: { text: "", gen: 0, at: 0, ...event } }),
    );
    const inPtr = wasm.blood_alloc(input.length, 16) >>> 0;
    const outPtr = wasm.blood_alloc(OUT_CAP, 16) >>> 0;
    if (!inPtr || !outPtr) throw new Error("engine out of memory");
    new Uint8Array(wasm.memory.buffer, inPtr, input.length).set(input);
    const length = wasm.tg_step(inPtr, input.length, outPtr, OUT_CAP);
    if (length < 0) throw new Error(`engine rejected the event (${length})`);
    const result = JSON.parse(decoder.decode(new Uint8Array(wasm.memory.buffer, outPtr, length)));
    wasm.blood_free(inPtr, input.length);
    wasm.blood_free(outPtr, OUT_CAP);
    return result;
  };
}

export const initialState = () => ({
  gen: 0, speaking: false, reply: "", heard: 0, details_end: 0,
  reading: 0, armed: 0, day: 0, hour: 0, booked: 0,
});

export const policy = (guarded) => ({
  backchannel: guarded, drop_stale: guarded, commit_gate: guarded, echo_filter: guarded,
});
