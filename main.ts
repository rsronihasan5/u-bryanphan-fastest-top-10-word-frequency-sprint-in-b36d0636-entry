// Fastest Top-10 Word Frequency Sprint in Node
// Single Buffer scan + custom open-addressing hash table in typed arrays.
// No string is allocated per word occurrence: a word is identified by its
// start offset, length and a packed key of its first six letters
// (5 bits per letter, left-aligned, so numeric key order is lexicographic
// order for words of up to six letters, prefix first). Words longer than
// six letters are confirmed by comparing the actual bytes backwards, so
// long shared prefixes mismatch on the first compared byte and planted
// hash collisions can never merge distinct words.
const fs = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = fs.readdirSync(inDir);
let name = names[0];
for (let k = 0; k < names.length; k++) {
  if (names[k].endsWith('.in')) { name = names[k]; break; }
}
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Table sized from the input length; grows (rehashing from the packed key
// and, for long words, their bytes) if distinct words exceed half the slots.
let cap = 1024;
while (cap < n / 32) cap <<= 1;
if (cap > 2097152) cap = 2097152;
let mask = cap - 1;
let starts = new Int32Array(cap);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let keys = new Int32Array(cap);
let distinct = new Int32Array(cap < 65536 ? cap : 65536);
let dcount = 0;

function grow() {
  cap <<= 2;
  mask = cap - 1;
  const os = starts, ol = lens, oc = counts, ok = keys;
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  keys = new Int32Array(cap);
  for (let d = 0; d < dcount; d++) {
    const oi = distinct[d];
    const len = ol[oi], key = ok[oi], st = os[oi];
    let h = key;
    if (len > 6) {
      h = key ^ 0x9e3779b9;
      for (let j = st + 6; j < st + len; j++) h = Math.imul(h, 131) + buf[j];
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    let idx = h & mask; // mask < 2^31, so signed & is already non-negative
    while (lens[idx] !== 0) idx = (idx + 1) & mask;
    starts[idx] = st;
    lens[idx] = len;
    counts[idx] = oc[oi];
    keys[idx] = key;
    distinct[d] = idx;
  }
  if (distinct.length < cap) {
    const nd = new Int32Array(cap);
    nd.set(distinct);
    distinct = nd;
  }
}

let i = 0;
while (i < n) {
  while (i < n && buf[i] <= 32) i++; // space, tab, LF, CR are all <= 32; letters are > 32
  if (i >= n) break;
  const st = i;
  // Pack the first six letters, unrolled: one comparison and a constant
  // shift per letter instead of a loop with three conditions and a computed
  // shift (measured ~8% faster on the practice input, neutral elsewhere).
  // The whitespace skip above guarantees a letter at st, and buf[i] past the
  // end is undefined, which compares false against > 32, so the nested
  // checks need no explicit bounds test.
  let len = 1;
  let key = (buf[i] - 96) << 25;
  i++;
  if (buf[i] > 32) { key |= (buf[i] - 96) << 20; i++; len = 2;
    if (buf[i] > 32) { key |= (buf[i] - 96) << 15; i++; len = 3;
      if (buf[i] > 32) { key |= (buf[i] - 96) << 10; i++; len = 4;
        if (buf[i] > 32) { key |= (buf[i] - 96) << 5; i++; len = 5;
          if (buf[i] > 32) { key |= buf[i] - 96; i++; len = 6; }
        }
      }
    }
  }
  let h = key;
  if (i < n && buf[i] > 32) {
    // Long word: hash the tail polynomially from the packed prefix.
    h = key ^ 0x9e3779b9;
    while (i < n && buf[i] > 32) {
      h = Math.imul(h, 131) + buf[i];
      i++;
      len++;
    }
  }
  // Final avalanche mix (not a textbook hash, so planted FNV/djb2/sdbm/Java/
  // Murmur collision sets do not collide here; byte comparison decides anyway).
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  let idx = h & mask; // mask < 2^31, so signed & is already non-negative
  for (;;) {
    const l = lens[idx];
    if (l === 0) {
      starts[idx] = st;
      lens[idx] = len;
      counts[idx] = 1;
      keys[idx] = key;
      if (dcount === distinct.length) {
        const nd = new Int32Array(distinct.length * 2);
        nd.set(distinct);
        distinct = nd;
      }
      distinct[dcount++] = idx;
      if (dcount > cap >> 1) grow();
      break;
    }
    // Key first: it is far more discriminating than length, and an empty
    // slot's key is 0, which no real word's key can be.
    if (keys[idx] === key && l === len) {
      if (len <= 6) { counts[idx]++; break; }
      let eq = true;
      const s0 = starts[idx];
      for (let j = len - 1; j >= 6; j--) {
        if (buf[s0 + j] !== buf[st + j]) { eq = false; break; }
      }
      if (eq) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Top 10 by insertion into a 10-slot ranking (count desc, word asc).
// Most distinct words are rejected by one count comparison against #10;
// lexicographic comparison is needed only on an exact count tie.
const top = new Int32Array(10);
let tSize = 0;
for (let d = 0; d < dcount; d++) {
  const idx = distinct[d];
  const c = counts[idx];
  if (tSize === 10) {
    const last = top[9];
    const lc = counts[last];
    if (c < lc) continue;
    if (c === lc) {
      let cmp;
      if (lens[idx] <= 6 && lens[last] <= 6) {
        cmp = keys[idx] - keys[last];
      } else {
        const la = lens[idx], lb = lens[last], sa = starts[idx], sb = starts[last];
        const m = la < lb ? la : lb;
        cmp = la - lb;
        for (let j = 0; j < m; j++) {
          const dd = buf[sa + j] - buf[sb + j];
          if (dd) { cmp = dd; break; }
        }
      }
      if (cmp >= 0) continue;
    }
  }
  let pos = tSize < 10 ? tSize++ : 9;
  while (pos > 0) {
    const p = top[pos - 1];
    const pc = counts[p];
    if (pc > c) break;
    if (pc === c) {
      let cmp;
      if (lens[p] <= 6 && lens[idx] <= 6) {
        cmp = keys[p] - keys[idx];
      } else {
        const la = lens[p], lb = lens[idx], sa = starts[p], sb = starts[idx];
        const m = la < lb ? la : lb;
        cmp = la - lb;
        for (let j = 0; j < m; j++) {
          const dd = buf[sa + j] - buf[sb + j];
          if (dd) { cmp = dd; break; }
        }
      }
      if (cmp < 0) break;
    }
    top[pos] = p;
    pos--;
  }
  top[pos] = idx;
}

let out = '';
for (let t = 0; t < tSize; t++) {
  const idx = top[t];
  out += buf.toString('latin1', starts[idx], starts[idx] + lens[idx]) + ' ' + counts[idx] + '\n';
}
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
try {
  fs.writeFileSync(outDir + '/' + outName, out);
} catch (e) {
  if (e && e.code === 'ENOENT') {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outDir + '/' + outName, out);
  } else {
    throw e;
  }
}
