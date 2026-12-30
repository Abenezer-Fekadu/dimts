import { native } from "./engine/native";
/** A photo small enough to keep hundreds and to send over a weak connection: 1024 dots, about 100 KB. */
export async function shrink(file: Blob, max = 1024): Promise<string> {
  const u = URL.createObjectURL(file), i = new Image();
  try {
    i.src = u;
    try { await i.decode(); } catch { throw new Error("photo"); }
    const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72);
  } finally { URL.revokeObjectURL(u); }
}
export const bytes = (data: string) => Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (c) => c.charCodeAt(0));
/** Where the phone is now: works from satellites, without internet. */
export const here = () => new Promise<string>((ok, no) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(({ coords: c }) => ok(`${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)} (±${Math.round(c.accuracy)} m)`), (e) => no(new Error(e.code === 1 ? "placeNo" : "placeNone")), { enableHighAccuracy: true, timeout: 45000, maximumAge: 20000 })
  : no(new Error("placeNone")));
export const mapOf = (s: string) => { const m = s.match(/^(-?[\d.]+), (-?[\d.]+)/); /* the phone's own map app has maps without internet */ return m ? native ? `geo:${m[1]},${m[2]}?q=${m[1]},${m[2]}` : `https://www.openstreetmap.org/?mlat=${m[1]}&mlon=${m[2]}#map=17/${m[1]}/${m[2]}` : undefined; };
