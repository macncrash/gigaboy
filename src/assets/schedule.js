// A macrotask boundary for long loading work: lets the page paint and take
// input between slices. Unlike setTimeout, neither scheduler.yield nor a
// MessageChannel hop is throttled to 1/s in a background tab.
export function yieldTask() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(0);
  });
}
