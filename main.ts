// Top-10 word frequency, tuned for CPU time (Node 22, stdlib only).
//
// Approach in one pass over the raw bytes:
//   * A word of at most twelve letters fits exactly in a pair of
//     integers, five bits per letter, six letters per integer. The
//     pair identifies the word uniquely, so the hot loop allocates
//     no strings and never compares words character by character.
//   * Counts live in an open-addressing table stored as one flat
//     Int32Array with three cells per slot: first key, second key,
//     count. Fibonacci hashing spreads the packed pair; the table
//     doubles once it is half full. A side list of occupied slots
//     means the ranking phase visits distinct words only.
//   * Words longer than twelve letters are rare by design here, so
//     they take an exact string-Map path instead. Very long words
//     find their end with the buffer's native search over whichever
//     whitespace bytes actually occur in this file, guarded so a
//     pathological layout falls back to plain scanning.
const fs = require('fs');

const inputName = fs.readdirSync('/input')[0];
const data = fs.readFileSync('/input/' + inputName);
const size = data.length;
const multiply = Math.imul;

let capacity = size < 65536 ? 8192 : 65536;
let wrapMask = capacity - 1;
let hashShift = 32 - Math.log2(capacity);
let growAt = capacity >> 1;
let cells = new Int32Array(capacity * 3);
let occupied = new Int32Array(capacity);
let distinctCount = 0;
let overflowWords = null; // string Map, allocated only if a >12-letter word appears
let separatorsPresent = null; // whitespace byte values occurring in this file
let nativeSkipAllowed = true; // revoked after one implausibly long native skip

let pos = 0;
while (pos < size) {
  let byte = data[pos];
  if (byte < 97 || byte > 122) { pos++; continue; }
  const wordStart = pos;
  let firstKey = 0, secondKey = 0, letters = 0;
  // Phase one: pack up to six letters into the first key.
  while (letters < 6) {
    byte = data[pos];
    if (!(byte >= 97 && byte <= 122)) break;
    firstKey = (firstKey << 5) | (byte - 96);
    letters++; pos++;
  }
  if (letters === 6) {
    // Phase two: pack letters seven through twelve into the second key.
    while (letters < 12) {
      byte = data[pos];
      if (!(byte >= 97 && byte <= 122)) break;
      secondKey = (secondKey << 5) | (byte - 96);
      letters++; pos++;
    }
    if (letters === 12) {
      byte = data[pos];
      if (byte >= 97 && byte <= 122) {
        // Thirteenth letter present: this word leaves the packed path.
        // Scan manually to 24 letters first; beyond that, native search
        // for the next separator is far cheaper than a JS byte loop.
        while (letters < 24) {
          byte = data[pos];
          if (!(byte >= 97 && byte <= 122)) break;
          letters++; pos++;
        }
        if (letters === 24 && data[pos] >= 97 && data[pos] <= 122) {
          if (nativeSkipAllowed) {
            if (!separatorsPresent) {
              separatorsPresent = [];
              for (const sep of [32, 10, 9, 13]) {
                if (data.includes(sep)) separatorsPresent.push(sep);
              }
            }
            let wordEnd = size;
            for (let t = separatorsPresent.length - 1; t >= 0; t--) {
              const found = data.indexOf(separatorsPresent[t], pos);
              if (found < 0) {
                // This separator never occurs again; stop searching for it.
                separatorsPresent.splice(t, 1);
              } else {
                if (found < wordEnd) wordEnd = found;
                // A skip this long signals a layout native search handles
                // badly (e.g. no newline at all); do not use it again.
                if (found - pos > 32768) nativeSkipAllowed = false;
              }
            }
            pos = wordEnd;
          } else {
            while (true) {
              byte = data[pos];
              if (!(byte >= 97 && byte <= 122)) break;
              pos++;
            }
          }
        }
        if (!overflowWords) overflowWords = new Map();
        const longWord = data.toString('latin1', wordStart, pos);
        overflowWords.set(longWord, (overflowWords.get(longWord) || 0) + 1);
        pos++; // step over the separator (harmless past the end)
        continue;
      }
    }
  }
  pos++; // consume one separator, or step past the final byte
  let slot = multiply(firstKey ^ secondKey, 2654435761) >>> hashShift;
  let cell = slot * 3;
  let storedFirst = cells[cell];
  if (storedFirst === firstKey && cells[cell + 1] === secondKey) {
    cells[cell + 2]++;
    continue;
  }
  if (storedFirst !== 0) {
    // Linear probing until the word or an empty slot turns up.
    do {
      slot = (slot + 1) & wrapMask;
      cell = slot * 3;
      storedFirst = cells[cell];
      if (storedFirst === firstKey && cells[cell + 1] === secondKey) {
        cells[cell + 2]++;
        storedFirst = -1;
        break;
      }
    } while (storedFirst !== 0);
    if (storedFirst === -1) continue;
  }
  cells[cell] = firstKey;
  cells[cell + 1] = secondKey;
  cells[cell + 2] = 1;
  occupied[distinctCount++] = slot;
  if (distinctCount > growAt) {
    // Rehash every occupied slot into a table twice the size.
    const previousCapacity = capacity, previousCells = cells;
    capacity *= 2;
    wrapMask = capacity - 1;
    hashShift--;
    growAt = capacity >> 1;
    cells = new Int32Array(capacity * 3);
    occupied = new Int32Array(capacity);
    let rebuilt = 0;
    for (let s = 0; s < previousCapacity; s++) {
      const oldFirst = previousCells[s * 3];
      if (!oldFirst) continue;
      const oldSecond = previousCells[s * 3 + 1];
      let freshSlot = multiply(oldFirst ^ oldSecond, 2654435761) >>> hashShift;
      while (cells[freshSlot * 3]) freshSlot = (freshSlot + 1) & wrapMask;
      cells[freshSlot * 3] = oldFirst;
      cells[freshSlot * 3 + 1] = oldSecond;
      cells[freshSlot * 3 + 2] = previousCells[s * 3 + 2];
      occupied[rebuilt++] = freshSlot;
    }
  }
}

// Unpack a key pair back into its word. Only ranking candidates pay
// for this; ordinary occurrences never materialise as strings.
function unpack(firstKey, secondKey) {
  let word = '';
  for (const key of [firstKey, secondKey]) {
    if (!key) continue;
    let chunk = '', remaining = key;
    while (remaining) {
      chunk = String.fromCharCode(96 + (remaining & 31)) + chunk;
      remaining >>= 5;
    }
    word += chunk;
  }
  return word;
}

// Ranking list of [word, count], kept sorted by count descending and
// then word ascending, trimmed to ten entries after each insertion.
const ranking = [];
function offerCandidate(word, count) {
  if (ranking.length === 10) {
    const tenth = ranking[9];
    if (count < tenth[1] || (count === tenth[1] && word >= tenth[0])) return;
  }
  let insertAt = ranking.length;
  ranking.push([word, count]);
  while (insertAt > 0) {
    const above = ranking[insertAt - 1];
    if (!(above[1] < count || (above[1] === count && above[0] > word))) break;
    ranking[insertAt] = above;
    insertAt--;
  }
  ranking[insertAt] = [word, count];
  if (ranking.length > 10) ranking.length = 10;
}

for (let s = 0; s < distinctCount; s++) {
  const cell = occupied[s] * 3;
  const count = cells[cell + 2];
  // Below the current tenth count, decoding would be wasted work.
  if (ranking.length === 10 && count < ranking[9][1]) continue;
  offerCandidate(unpack(cells[cell], cells[cell + 1]), count);
}
if (overflowWords) {
  for (const [word, count] of overflowWords) offerCandidate(word, count);
}

let output = '';
for (const [word, count] of ranking) output += word + ' ' + count + '\n';
fs.writeFileSync('/output/' + inputName.replace(/\.in$/, '.out'), output);
