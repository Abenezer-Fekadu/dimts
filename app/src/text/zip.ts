/** A plain zip (nothing packed smaller: photos are already), for a table together with its pictures. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc(b: Uint8Array): number { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function zip(files: { name: string; data: Uint8Array }[], when = new Date()): Blob {
  const body: Uint8Array[] = [], list: Uint8Array[] = [], enc = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  let at = 0, size = 0;
  for (const f of files) {
    const name = enc.encode(f.name), h = new DataView(new ArrayBuffer(46)), sum = crc(f.data);
    // the same facts stand before each file and in the list at the end; 0x800: names are UTF-8
    h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x800, true); h.setUint16(12, time, true); h.setUint16(14, date, true);
    h.setUint32(16, sum, true); h.setUint32(20, f.data.length, true); h.setUint32(24, f.data.length, true); h.setUint16(28, name.length, true); h.setUint32(42, at, true);
    const local = new Uint8Array(30);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    local.set(new Uint8Array(h.buffer).subarray(6, 30), 4);
    body.push(local, name, f.data);
    list.push(new Uint8Array(h.buffer), name);
    at += 30 + name.length + f.data.length;
    size += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...body, ...list, end.buffer] as BlobPart[], { type: "application/zip" });
}
