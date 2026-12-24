import { crc32, deflateRawSync } from 'node:zlib'

export interface ZipFile {
  name: string
  data: Uint8Array
}

/** Names are UTF-8. */
const UTF8 = 0x0800
const DEFLATE = 8

/** MS-DOS time and date of "2026-12-24 15:00": a zip keeps the clock on the wall, with no zone. */
function dosTime(at: string): [time: number, date: number] {
  const [year, month, day, hour, minute] = at.split(/\D/).map(Number)
  return [
    (hour << 11) | (minute << 5),
    ((year - 1980) << 9) | (month << 5) | day,
  ]
}

/** A .zip of a few files. `at`: "2026-12-24 15:00", when they were made, by the page's clock. */
export function zip(files: ZipFile[], at: string): Buffer<ArrayBuffer> {
  const [time, date] = dosTime(at)
  const body: Buffer[] = []
  const directory: Buffer[] = []
  let offset = 0
  for (const { data, name } of files) {
    const packed = deflateRawSync(data)
    // A font or a photo is packed already, and would come out larger.
    const smaller = packed.length < data.length
    const kept = smaller ? packed : Buffer.from(data)
    const title = Buffer.from(name)
    // What the header before a file and its line in the directory both say.
    const about = Buffer.alloc(26)
    about.writeUInt16LE(20, 0)
    about.writeUInt16LE(UTF8, 2)
    about.writeUInt16LE(smaller ? DEFLATE : 0, 4)
    about.writeUInt16LE(time, 6)
    about.writeUInt16LE(date, 8)
    about.writeUInt32LE(crc32(data), 10)
    about.writeUInt32LE(kept.length, 14)
    about.writeUInt32LE(data.length, 18)
    about.writeUInt16LE(title.length, 22)
    body.push(Buffer.from('PK\x03\x04'), about, title, kept)
    const where = Buffer.alloc(14)
    where.writeUInt32LE(offset, 10)
    directory.push(Buffer.from('PK\x01\x02\x14\x00'), about, where, title)
    offset += 30 + title.length + kept.length
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(18)
  end.writeUInt16LE(files.length, 4)
  end.writeUInt16LE(files.length, 6)
  end.writeUInt32LE(size, 8)
  end.writeUInt32LE(offset, 12)
  return Buffer.concat([...body, ...directory, Buffer.from('PK\x05\x06'), end])
}
