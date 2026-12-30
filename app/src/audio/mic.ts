import { Resampler } from "./resample";

const TAP = `registerProcessor("tap",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}
process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice());this.n=0}}return true}})`;

export interface Mic { stop(): void }

/** 16 kHz mono sound from the microphone, and its loudness (0..1) for the meter. */
export async function openMic(onSound: (x: Float32Array) => void, onLevel?: (v: number) => void): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotSupportedError");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const ctx = new AudioContext();
  try {
    const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    if (ctx.state === "suspended") await ctx.resume();
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    ctx.close();
    throw e;
  }
  const rs = new Resampler(ctx.sampleRate), tap = new AudioWorkletNode(ctx, "tap");
  tap.port.onmessage = (ev) => {
    const x = rs.push(ev.data);
    onSound(x);
    if (onLevel) {
      let s = 0;
      for (const v of x) s += v * v;
      onLevel(Math.min(1, Math.sqrt(s / (x.length || 1)) * 6));
    }
  };
  ctx.createMediaStreamSource(stream).connect(tap);
  let lock: WakeLockSentinel | undefined;
  const wake = () => document.visibilityState === "visible" && navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
  wake();
  document.addEventListener("visibilitychange", wake);
  return {
    stop() {
      document.removeEventListener("visibilitychange", wake);
      lock?.release();
      tap.port.onmessage = null;
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
    },
  };
}
