/// <reference lib="webworker" />
/** A helper thread: the engine's module on the shared memory with its own stack, doing its share of each step. */
onmessage = async (ev: MessageEvent) => {
  const { mod, memory, top, tls, spin } = ev.data, ctl: Int32Array = ev.data.ctl;
  const env = { memory, now: () => performance.now() / 1000, parallel_for: () => { throw new Error("nested step"); } };
  const ex = (await WebAssembly.instantiate(mod as WebAssembly.Module, { env })).exports as any;
  ex.__stack_pointer.value = top;
  ex.__wasm_init_tls(tls);
  let seen = 0;
  postMessage("up");
  for (;;) {
    for (let k = 0; Atomics.load(ctl, 0) === seen; k++) if (k > spin) Atomics.wait(ctl, 0, seen);
    seen = Atomics.load(ctl, 0);
    const n = ctl[1], task = ctl[4], ctx = ctl[5];
    for (let i; (i = Atomics.add(ctl, 2, 1)) < n;) ex.tinyasr_web_task(task, ctx, i);
    Atomics.add(ctl, 3, 1);
    Atomics.notify(ctl, 3);
  }
};
