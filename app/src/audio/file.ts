import { Resampler } from "./resample";

function mono(b: AudioBuffer): Float32Array {
  const a = b.getChannelData(0).slice();
  for (let c = 1; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] += d[i]; }
  if (b.numberOfChannels > 1) for (let i = 0; i < a.length; i++) a[i] /= b.numberOfChannels;
  return a;
}

/**
 * The sound of any audio or video file as 16 kHz mono, piece by piece, so a two-hour lecture fits an old phone.
 * Where the browser can't decode piece by piece, it decodes the file whole.
 */
export async function openSound(file: Blob): Promise<{ dur: number; sound: AsyncGenerator<Float32Array> }> {
  try {
    const { ADTS, AudioBufferSink, BlobSource, FLAC, Input, MATROSKA, MP3, MP4, OGG, QTFF, WAVE, WEBM } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(file), formats: [OGG, MP4, QTFF, WEBM, MATROSKA, MP3, ADTS, WAVE, FLAC] }), track = await input.getPrimaryAudioTrack();
    if (track && await track.canDecode()) {
      const dur = await track.computeDuration(), sink = new AudioBufferSink(track);
      return {
        dur,
        sound: (async function* () {
          let rs: Resampler | undefined;
          for await (const { buffer } of sink.buffers()) yield (rs ??= new Resampler(buffer.sampleRate)).push(mono(buffer));
        })(),
      };
    }
  } catch (e) { console.warn("Decoding the file whole", e); }
  const data = await file.arrayBuffer();
  let b: AudioBuffer;
  try { b = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(data); } catch { throw new Error("format"); }
  return { dur: b.duration, sound: (async function* () { yield mono(b); })() };
}
