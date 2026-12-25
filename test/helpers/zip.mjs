// Writes small zip files for the tests and the simulated player, packed as most programs do (deflate), from the zip format.
import { deflateRawSync, crc32 } from "node:zlib";

/** `files`: { name: text or bytes }. A name that ends with "/" is a folder. */
export function zipFile(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const raw = Buffer.from(body), packed = deflateRawSync(raw), id = Buffer.from(name), extra = Buffer.from([0x55, 0x58, 2, 0, 1, 1]);
    const facts = Buffer.alloc(26);
    facts.writeUInt16LE(20, 0); facts.writeUInt16LE(8, 4); facts.writeUInt32LE(crc32(raw), 10);
    facts.writeUInt32LE(packed.length, 14); facts.writeUInt32LE(raw.length, 18); facts.writeUInt16LE(id.length, 22);
    const local = Buffer.from(facts); local.writeUInt16LE(extra.length, 24); // an extra field that the directory does not have
    const end = Buffer.alloc(14); end.writeUInt32LE(at, 10);
    parts.push(Buffer.from("PK\x03\x04"), local, id, extra, packed);
    dir.push(Buffer.from("PK\x01\x02\x14\x00"), facts, end, id);
    at += 30 + id.length + extra.length + packed.length;
  }
  const list = Buffer.concat(dir), tail = Buffer.alloc(22), n = Object.keys(files).length;
  tail.write("PK\x05\x06"); tail.writeUInt16LE(n, 8); tail.writeUInt16LE(n, 10); tail.writeUInt32LE(list.length, 12); tail.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, tail]);
}
