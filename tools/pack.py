#!/usr/bin/env python3
"""Build a slim Dimts language pack (.dmt) from tinyasr model files.

    python3 -I tools/pack.py --id am --langs am --version 1 --asr am.tzf --vad silero_vad.onnx --para tinypar.tpar -o am-1.dmt

A pack is ONE gzip file with everything a language needs, so it can be downloaded once, or passed from phone to phone
over Telegram / Bluetooth / SD card. The int4 weights are kept bit for bit (they do not compress further); the rest is
stored smaller and expanded on the device into files the unmodified tinyasr library reads:
  * big float32 matrices -> int8 with one scale per row        * other float32 -> float16
  * Silero VAD: only the 16 kHz weights that tinyasr uses       * two-byte data split in planes (gzips better)

Format, little-endian: "DMP1", u32 length + JSON {id, version, langs, files: [{name, size}]}, then each file as segments
until its size is reached: u8 op, u32 n, then
  0: n raw bytes            1: n float16 -> float32, as n low bytes + n high bytes
  3: n u16, same planes     2: n int8 -> float32: u32 rows, rows float32 scales, n int8
Readers: app/src/engine/pack.ts, android/.../Pack.kt
"""
import argparse, gzip, json, struct
import numpy as np

BIG = 60_000  # bytes of float32 from which a matrix is stored as int8


def planes(u16):
    return (u16 & 255).astype(np.uint8).tobytes() + (u16 >> 8).astype(np.uint8).tobytes()


def floats(raw, dims):
    v = np.frombuffer(raw, "<f4")
    if len(raw) >= BIG and len(dims) >= 2:
        m = v.reshape(dims[0], -1)
        s = np.maximum(np.abs(m).max(1), 1e-12).astype("<f4") / 127
        q = np.clip(np.rint(m / s[:, None]), -127, 127).astype(np.int8)
        return struct.pack("<BII", 2, v.size, dims[0]) + s.astype("<f4").tobytes() + q.tobytes()
    h = v.astype("<f2")
    if not np.isfinite(h).all():
        return struct.pack("<BI", 0, len(raw)) + raw
    return struct.pack("<BI", 1, v.size) + planes(h.view("<u2"))


def tzf(b):
    """tinyasr's TZF3..7 (see engine/tinyasr/src/model.rs)."""
    assert b[:4] in (b"TZF3", b"TZF4", b"TZF5", b"TZF6", b"TZF7"), "not a supported .tzf"
    o, out, done = 4, [], 0

    def u32():
        nonlocal o
        o += 4
        return struct.unpack_from("<I", b, o - 4)[0]

    def u8():
        nonlocal o
        o += 1
        return b[o - 1]

    def s():
        nonlocal o
        n = struct.unpack_from("<H", b, o)[0]
        o += 2 + n
        return b[o - n:o]

    def align():
        nonlocal o
        o = (o + 3) & ~3

    def raw_to(end):
        nonlocal done
        if end > done:
            out.append(struct.pack("<BI", 0, end - done) + b[done:end])
        done = end

    for _ in range(u32()):
        s(), u32()
    for _ in range(u32()):
        s(), s()
    for _ in range(u32()):
        s()
        integer, nd = u8(), u8()
        dims = [u32() for _ in range(nd)]
        n = int(np.prod(dims, dtype=np.int64))
        if not integer:
            align()
            raw_to(o)
            out.append(floats(b[o:o + 4 * n], dims))
            o = done = o + 4 * n
            continue
        bits, group, st = u8(), u32(), u8()
        align()
        total = dims[0] * (-(-(n // dims[0]) // group) * group)
        o += total if bits == 8 else (total + 1) // 2
        align()
        raw_to(o)
        ns = total // group
        if st == 1:
            out.append(struct.pack("<BI", 3, ns) + planes(np.frombuffer(b, "<u2", ns, o)))
            o += 2 * ns
        else:
            out.append(floats(b[o:o + 4 * ns], [ns]))
            o += 4 * ns
        done = o
    raw_to(len(b))
    return out


def set_text(b, extra):
    """Add settings to a .tzf's text table (its writing rules: "lang.0.ends"...)."""
    o = 4
    n, = struct.unpack_from("<I", b, o)
    o += 4
    for _ in range(n):
        o += 2 + struct.unpack_from("<H", b, o)[0] + 4
    n, = struct.unpack_from("<I", b, o)
    at, have, o = o, [], o + 4
    for _ in range(n):
        kv = []
        for _ in range(2):
            k, = struct.unpack_from("<H", b, o)
            kv.append(b[o + 2:o + 2 + k].decode())
            o += 2 + k
        have.append(tuple(kv))
    st = lambda t: struct.pack("<H", len(t.encode())) + t.encode()
    pair = lambda kv: st(kv[0]) + st(kv[1])
    new = b"".join(map(pair, {**dict(have), **extra}.items()))
    # tensors are aligned to 4 bytes from the start of the file, so the table may only grow by a multiple of 4
    new += pair(("pad", "." * ((at + 4 + len(new) + len(pair(("pad", ""))) - o) * 3 % 4)))
    return b[:at] + struct.pack("<I", len({**dict(have), **extra}) + 1) + new + b[o:]


def varint(v):
    r = bytearray()
    while v > 127:
        r.append(v & 127 | 128)
        v >>= 7
    r.append(v)
    return bytes(r)


def fields(b):
    p = 0

    def vi():
        nonlocal p
        v = s = 0
        while True:
            c = b[p]
            p += 1
            v |= (c & 127) << s
            s += 7
            if c < 128:
                return v

    while p < len(b):
        k = vi()
        w = k & 7
        if w == 0:
            yield k >> 3, vi()
        else:
            n = vi() if w == 2 else {1: 8, 5: 4}[w]
            yield k >> 3, b[p:p + n]
            p += n


def silero(b):
    """A tiny ONNX file with just the 16 kHz weights (names in engine/tinyasr/src/vad.rs)."""
    want = {"stft.forward_basis_buffer", "decoder.rnn.weight_ih", "decoder.rnn.weight_hh", "decoder.rnn.bias_ih",
            "decoder.rnn.bias_hh", "decoder.decoder.2.weight", "decoder.decoder.2.bias"}
    want |= {f"encoder.{i}.reparam_conv.{k}" for i in range(4) for k in ("weight", "bias")}
    prefixes, found = ("16k/", "If_0_then_branch__Inline_0__"), {}

    def tensor(t):
        dims, name, raw, fl = [], "", b"", b""
        for n, v in fields(t):
            if n == 1:
                dims += [v] if isinstance(v, int) else [x for x in v]
            elif n == 8:
                name = v.decode()
            elif n == 9:
                raw = v
            elif n == 4:
                fl += v
        return name, dims, raw or fl

    def graph(g):
        for n, v in fields(g):
            if n == 5:
                keep(*tensor(v))
            elif n == 1:
                out = value = None
                for an, av in fields(v):
                    if an == 2 and out is None:
                        out = av.decode()
                    elif an == 5:
                        for gn, gv in fields(av):
                            if gn == 5:
                                value = tensor(gv)
                            elif gn == 6:
                                graph(gv)
                if value and out:
                    keep(out, value[1], value[2])

    def keep(name, dims, raw):
        for p in prefixes:
            if name.startswith(p) and name[len(p):] in want:
                found[name[len(p):]] = raw

    for n, v in fields(b):
        if n == 7:
            graph(v)
    assert set(found) == want, f"VAD weights missing: {want - set(found)}"
    items = []
    for name, raw in sorted(found.items()):
        head = b"\x08" + varint(len(raw) // 4) + b"\x10\x01" + b"\x42" + varint(len(name) + 4) + b"16k/" + name.encode()
        head += b"\x4a" + varint(len(raw))
        items.append((b"\x2a" + varint(len(head) + len(raw)) + head, raw))
    body = sum(len(h) + len(r) for h, r in items)
    out = [struct.pack("<BI", 0, 1 + len(varint(body))) + b"\x3a" + varint(body)]
    for h, r in items:
        out += [struct.pack("<BI", 0, len(h)) + h, floats(r, [len(r) // 4])]
    return out


def size(segs):
    t = 0
    for s in segs:
        op, n = struct.unpack_from("<BI", s)
        t += {0: n, 1: 4 * n, 2: 4 * n, 3: 2 * n}[op]
    return t


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--id", required=True)
    a.add_argument("--langs", required=True, help="comma-separated tinyasr codes, the first is the default")
    a.add_argument("--version", type=int, default=1)
    for f in ("asr", "vad", "para"):
        a.add_argument("--" + f, required=True)
    a.add_argument("--set", action="append", default=[], metavar="KEY=VALUE", help="writing rules the model file lacks")
    a.add_argument("-o", required=True)
    a = a.parse_args()
    rd = lambda p: open(p, "rb").read()
    asr, para = rd(a.asr), rd(a.para)
    if a.set:
        asr = set_text(asr, dict(x.split("=", 1) for x in a.set))
    files = [("asr.tzf", tzf(asr)), ("vad.onnx", silero(rd(a.vad))), ("para.tpar", [struct.pack("<BI", 0, len(para)) + para])]
    assert size(files[0][1]) == len(asr)
    meta = json.dumps({"id": a.id, "version": a.version, "langs": a.langs.split(","),
                       "files": [{"name": n, "size": size(s)} for n, s in files]}).encode()
    data = b"DMP1" + struct.pack("<I", len(meta)) + meta + b"".join(b"".join(s) for _, s in files)
    out = gzip.compress(data, 9, mtime=0)
    open(a.o, "wb").write(out)
    import hashlib
    print(json.dumps({"id": a.id, "bytes": len(out), "sha256": hashlib.sha256(out).hexdigest(), "unpacked": len(data)}))


main()
