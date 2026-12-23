// Pictures come in steps. The first file has each one small, the next ones only what is missing for the larger sizes.
// This puts them together again: a Basis ETC1S picture (.ktx2) keeps every size as a piece of its own.
export const HEAD = 80, ENTRY = 24, IMAGE = 20, INFO = 20 // bytes: the header, a size in the index, a size in the code book, the code book's own header

// The whole file, from its header, its descriptions and its sizes (largest first): [entry in the index, entry in the code book, data].
export function build(head, about, sizes) {
  const count = sizes.length, {dfd, kvd, sgd} = about, books = sgd.length - INFO - about.had * IMAGE
  const at = (o, n) => Math.ceil(o / n) * n, book = INFO + count * IMAGE + books
  const oDfd = at(HEAD + count * ENTRY, 4), oKvd = kvd.length ? at(oDfd + dfd.length, 4) : 0, oSgd = at(kvd.length ? oKvd + kvd.length : oDfd + dfd.length, 8)
  const out = new Uint8Array(sizes.reduce((n, s) => n + s[2].length, oSgd + book)), v = new DataView(out.buffer)
  out.set(head); v.setUint32(40, count, true); v.setUint32(48, oDfd, true); v.setUint32(56, oKvd, true); v.setBigUint64(64, BigInt(oSgd), true); v.setBigUint64(72, BigInt(book), true)
  out.set(dfd, oDfd); if (kvd.length) out.set(kvd, oKvd)
  out.set(sgd.subarray(0, INFO), oSgd); out.set(sgd.subarray(INFO + about.had * IMAGE), oSgd + INFO + count * IMAGE)
  let o = oSgd + book // the smallest size lies first
  for (let i = count; i--;) { const [entry, image, data] = sizes[i]; out.set(entry, HEAD + i * ENTRY); v.setBigUint64(HEAD + i * ENTRY, BigInt(o), true); out.set(image, oSgd + INFO + i * IMAGE); out.set(data, o); o += data.length }
  return out
}
export function open(file) {
  const b = new Uint8Array(file.buffer ?? file, file.byteOffset ?? 0, file.byteLength), v = new DataView(b.buffer, b.byteOffset, b.byteLength), u64 = o => Number(v.getBigUint64(o, true)), part = (o, n) => b.subarray(o, o + n), had = v.getUint32(40, true)
  const about = {had, dfd: part(v.getUint32(48, true), v.getUint32(52, true)), kvd: part(v.getUint32(56, true), v.getUint32(60, true)), sgd: part(u64(64), u64(72))}
  return {head: part(0, HEAD), about, sizes: Array.from({length: had}, (_, i) => { const e = HEAD + i * ENTRY; return [part(e, ENTRY), about.sgd.subarray(INFO + i * IMAGE, INFO + (i + 1) * IMAGE), part(u64(e), u64(e + 8))] })}
}
const scaled = (head, by) => { const out = head.slice(), v = new DataView(out.buffer); for (const o of [20, 24]) v.setUint32(o, by > 0 ? v.getUint32(o, true) << by : v.getUint32(o, true) >> -by, true); return out }

// The same picture without its `drop` largest sizes, and those sizes as one piece that goes back on top.
export function smaller(file, drop) { const {head, about, sizes} = open(file); return drop > 0 ? build(scaled(head, -drop), about, sizes.slice(drop)) : file }
export function rest(file, from, to) { // the sizes `from` up to `to`, counted from the largest
  const sizes = open(file).sizes.slice(from, to), out = new Uint8Array(sizes.reduce((n, s) => n + ENTRY + IMAGE + s[2].length, 0)); let o = 0
  for (const s of sizes) for (const p of s) { out.set(p, o); o += p.length }
  return out
}
export function taller(file, piece) {
  const {head, about, sizes} = open(file), more = [], b = new Uint8Array(piece), v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  for (let o = 0; o < b.length;) { const n = Number(v.getBigUint64(o + 8, true)), data = o + ENTRY + IMAGE; more.push([b.subarray(o, o + ENTRY), b.subarray(o + ENTRY, data), b.subarray(data, data + n)]); o = data + n }
  return more.length ? build(scaled(head, more.length), about, [...more, ...sizes]) : file
}

// Many pieces in one file: how many there are, how long each one is, then all of them.
export function pack(pieces) {
  const out = new Uint8Array(pieces.reduce((n, p) => n + p.length, 4 + 4 * pieces.length)), v = new DataView(out.buffer); let o = 4 + 4 * pieces.length
  v.setUint32(0, pieces.length, true); pieces.forEach((p, i) => { v.setUint32(4 + 4 * i, p.length, true); out.set(p, o); o += p.length }); return out
}
export function where(buffer) { const v = new DataView(buffer), n = v.getUint32(0, true); let o = 4 + 4 * n; return Array.from({length: n}, (_, i) => { const from = o; o += v.getUint32(4 + 4 * i, true); return [from, o] }) }
