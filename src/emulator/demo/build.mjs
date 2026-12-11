// Small two-pass 6502 assembler for the instructions used by these original
// NROM / UxROM examples. Labels resolve against each PRG bank's CPU address.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const output = fileURLToPath(
  new URL("../../../public/games/", import.meta.url),
);
await mkdir(output, { recursive: true });
const op = {
  SEI: 0x78,
  CLD: 0xd8,
  TXS: 0x9a,
  INX: 0xe8,
  INY: 0xc8,
  DEX: 0xca,
  DEY: 0x88,
  CLC: 0x18,
  SEC: 0x38,
  TAX: 0xaa,
  RTS: 0x60,
  RTI: 0x40,
  "LDA#": 0xa9,
  "LDX#": 0xa2,
  "LDY#": 0xa0,
  "AND#": 0x29,
  "ADC#": 0x69,
  "SBC#": 0xe9,
  "CMP#": 0xc9,
  "CPX#": 0xe0,
  "ADC@": 0x6d,
  "LDA@": 0xad,
  "STA@": 0x8d,
  "STX@": 0x8e,
  "BIT@": 0x2c,
  "LDX@": 0xae,
  "CMP@": 0xcd,
  "SBC@": 0xed,
  "INC@": 0xee,
  "DEC@": 0xce,
  "ROL@": 0x2e,
  "LDA,X": 0xbd,
  "STA,X": 0x9d,
  JMP: 0x4c,
  JSR: 0x20,
  BNE: 0xd0,
  BEQ: 0xf0,
  BCC: 0x90,
  BCS: 0xb0,
  BPL: 0x10,
  BMI: 0x30,
};
const branches = new Set(["BNE", "BEQ", "BCC", "BCS", "BPL", "BMI"]);
function assemble(source, origin) {
  const labels = new Map(),
    commands = [];
  let pc = origin;
  for (let line of source.split("\n")) {
    line = line.split(";")[0].trim();
    if (!line) continue;
    if (line.endsWith(":")) {
      labels.set(line.slice(0, -1), pc);
      continue;
    }
    const [name, arg] = line.split(/\s+/);
    if (name === ".bytes") {
      const data = arg.split(",").map(Number);
      commands.push({ data });
      pc += data.length;
      continue;
    }
    const mode =
      !arg || branches.has(name) || ["JMP", "JSR"].includes(name)
        ? name
        : arg.startsWith("#")
          ? name + "#"
          : arg.endsWith(",X")
            ? name + ",X"
            : name + "@";
    if (!(mode in op)) throw Error("Unknown instruction " + line);
    const size = !arg ? 1 : arg.startsWith("#") || branches.has(name) ? 2 : 3;
    commands.push({ address: pc, mode, arg, size });
    pc += size;
  }
  const bytes = [];
  for (const c of commands) {
    if (c.data) {
      bytes.push(...c.data);
      continue;
    }
    bytes.push(op[c.mode]);
    if (c.size === 1) continue;
    const key = c.arg.replace(/^#/, "").replace(/,X$/, "");
    let value = labels.has(key)
      ? labels.get(key)
      : Number(key.replace("$", "0x"));
    if (!Number.isFinite(value)) throw Error("Unknown label " + key);
    if (branches.has(c.mode)) {
      value -= c.address + 2;
      if (value < -128 || value > 127) throw Error("Long branch " + key);
    }
    bytes.push(value & 255);
    if (c.size === 3) bytes.push(value >> 8);
  }
  const bank = Buffer.alloc(16384, 255);
  bank.set(bytes);
  for (const [offset, key] of [
    [0x3ffa, "idle"],
    [0x3ffc, "reset"],
    [0x3ffe, "idle"],
  ])
    bank.writeUInt16LE(labels.get(key), offset);
  return bank;
}
// Original five-column glyphs, ship, collectible, asteroid and backdrop tiles.
const letters = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 19, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 14],
};
const chr = Buffer.alloc(8192);
for (const [letter, rows] of Object.entries(letters))
  chr.set(
    rows.map((n) => n << 2),
    letter.charCodeAt(0) * 16,
  );
function tile(index, pixels) {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const color = Number(pixels[y][x]),
        bit = 1 << (7 - x);
      if (color & 1) chr[index * 16 + y] |= bit;
      if (color & 2) chr[index * 16 + y + 8] |= bit;
    }
}
tile(1, [
  "00011000",
  "00011000",
  "00122100",
  "00122100",
  "01222210",
  "11233211",
  "11011011",
  "00033000",
]);
tile(2, [
  "00011000",
  "00022000",
  "00122100",
  "12233221",
  "12233221",
  "00122100",
  "00022000",
  "00011000",
]);
tile(3, [
  "00000000",
  "00000000",
  "00000000",
  "00020000",
  "00000000",
  "00000000",
  "00000000",
  "00000000",
]);
tile(4, [
  "00000000",
  "00000000",
  "00010000",
  "00121000",
  "00010000",
  "00000000",
  "00000000",
  "00000000",
]);
tile(5, [
  "00000000",
  "00000000",
  "00000000",
  "22222222",
  "00000000",
  "00000000",
  "00000000",
  "00000000",
]);
tile(6, [
  "00111100",
  "01222110",
  "12221221",
  "12212221",
  "12222211",
  "11221121",
  "01122210",
  "00111000",
]);
tile(7, [
  "01000000",
  "01100000",
  "01110000",
  "01111000",
  "01110000",
  "01100000",
  "01000000",
  "00000000",
]);
const palette = [
  15, 48, 17, 39, 15, 48, 17, 39, 15, 48, 17, 39, 15, 48, 17, 39, 15, 48, 44,
  22, 15, 39, 40, 48, 15, 23, 7, 38, 15, 48, 44, 39,
];
const bytes = (a) => ".bytes " + a.join(",");
function screen(lines) {
  const field = Array(1024).fill(0);
  let seed = 973;
  for (let i = 0; i < 130; i++) {
    seed = (seed * 16807) % 2147483647;
    field[128 + (seed % 704)] = i % 13 === 0 ? 4 : 3;
  }
  for (const [y, text] of lines) {
    const start = y * 32 + Math.floor((32 - text.length) / 2);
    for (let i = 0; i < text.length; i++) field[start + i] = text.charCodeAt(i);
  }
  for (const y of [5, 25]) field.fill(5, y * 32 + 2, y * 32 + 30);
  return field;
}
const bootstrap = await readFile(
  new URL("startup.asm", import.meta.url),
  "utf8",
);
const gameplay = await readFile(new URL("game.asm", import.meta.url), "utf8");
const menu = await readFile(new URL("menu.asm", import.meta.url), "utf8");
function program(body, lines, origin, mode) {
  const map = screen(lines);
  const data = ["palette:", bytes(palette)];
  for (let i = 0; i < 4; i++)
    data.push("map" + i + ":", bytes(map.slice(i * 256, (i + 1) * 256)));
  return assemble(
    [bootstrap, body, ...data]
      .join("\n")
      .replaceAll("MODE_VALUE", String(mode)),
    origin,
  );
}
const star = program(
  gameplay,
  [
    [3, "STAR FORAGER"],
    [26, "COLLECT THE STARS"],
    [28, "D PAD TO FLY"],
  ],
  0x8000,
  0,
);
const meteor = program(
  gameplay,
  [
    [3, "METEOR WATCH"],
    [26, "DODGE THE METEORS"],
    [28, "D PAD TO FLY"],
  ],
  0x8000,
  1,
);
const selector = program(
  menu,
  [
    [3, "RETRO64"],
    [9, "ORBIT DUO"],
    [14, "STAR FORAGER"],
    [17, "METEOR WATCH"],
    [23, "UP DOWN AND START"],
  ],
  0xc000,
  0,
);
function rom(banks, mapper) {
  return Buffer.concat([
    Buffer.from([
      78,
      69,
      83,
      26,
      banks.length,
      1,
      mapper << 4,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    ]),
    ...banks,
    chr,
  ]);
}
await writeFile(output + "star-forager.nes", rom([star], 0));
await writeFile(
  output + "orbit-duo.nes",
  rom([star, meteor, Buffer.alloc(16384, 255), selector], 2),
);
