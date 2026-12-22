// Собирает список глав и ZIP-архивы для скачивания
const fs = require('fs');
const sort = (a, b) => a.localeCompare(b, 'ru', { numeric: true });

const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = buf => {
  let c = 0xffffffff;
  for (const x of buf) c = table[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

// ZIP без сжатия: картинки и так сжаты
function zip(files) {
  const parts = [], dir = [];
  let offset = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6);
    h.writeUInt16LE(33, 12); h.writeUInt32LE(crc32(data), 14);
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4);
    h.copy(d, 6, 4, 30);
    d.writeUInt32LE(offset, 42);
    parts.push(h, n, data);
    dir.push(d, n);
    offset += 30 + n.length + data.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...dir, end]);
}

const dirs = fs.existsSync('chapters')
  ? fs.readdirSync('chapters', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(sort)
  : [];
fs.mkdirSync('downloads', { recursive: true });

const chapters = dirs.map(name => ({
  name,
  pages: fs.readdirSync('chapters/' + name).filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f)).sort(sort)
})).filter(c => c.pages.length);

chapters.forEach((c, i) => {
  c.zip = `downloads/chapter-${(c.name.match(/\d+/) || [i + 1])[0]}.zip`;
  fs.writeFileSync(c.zip, zip(c.pages.map(p => [p, fs.readFileSync(`chapters/${c.name}/${p}`)])));
});

fs.writeFileSync('chapters.json', JSON.stringify(chapters));
console.log('Глав: ' + chapters.length);
