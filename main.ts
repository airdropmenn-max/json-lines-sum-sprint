// JSON Lines Sum Sprint — fastest Node 22 program.
//
// Reads one JSON Lines file from /input/<id>.in and writes "SUM COUNT" to
// /output/<id>.out, where SUM is the exact sum of every line whose "amount"
// field is a JSON integer and COUNT is how many such lines there are.
//
// Design: a byte-scanning parser over the whole file Buffer, no JSON.parse.
//   - Buffer.indexOf jumps straight to the next double-quote, so bytes that
//     are not part of any string are never examined one by one.
//   - Every string is parsed to its real closing quote: a quote preceded by
//     an odd run of backslashes is escaped, an even run (including zero)
//     ends the string. This is what keeps the text "amount": 5 inside a
//     string, and keys such as "x\"amount" or "a\": 1, \"amount", from ever
//     looking like the amount field.
//   - A string is the amount key only when its content is exactly the six
//     bytes `amount` AND the next non-space byte is `:`. A value string
//     "amount" is followed by `,` or `}`, never `:`, so it can never match.
//   - After the colon, an optional minus followed by digits is an integer
//     amount (rejected when a `.`, `e` or `E` follows, so fractions and
//     exponents never count). Anything else — string, true, false, null —
//     counts for nothing and the scan simply moves on.
//   - Amounts are added with BigInt: individual amounts fit in 2^53 - 1 but
//     the total can pass 10^19, where a JS number would lose digits.
//   - The whole file is scanned in one pass, so a key or a number split at
//     a 64 KiB boundary is never a problem, and a last line without LF and
//     a doubled trailing newline need no special casing.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const QUOTE = 34; // "
const BACKSLASH = 92; // \
const SPACE = 32; // space
const COLON = 58; // :
const MINUS = 45; // -
const ZERO = 48; // 0
const NINE = 57; // 9
const DOT = 46; // .
const E_LOWER = 101; // e
const E_UPPER = 69; // E

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// The grader's container mounts the case at /input and the answer at
// /output; the process driver (local grading) hands the same directories
// through these environment variables instead, so both paths are honored.

// The only file in /input is the case file, named <id>.in.
const inputName = readdirSync(inputDir).find((name) => name.endsWith('.in'));
if (inputName === undefined) {
  throw new Error('no .in file in /input');
}
const id = inputName.slice(0, -3);

const buf = readFileSync(`${inputDir}/${inputName}`);
const n = buf.length;

let sum = 0n;
let count = 0;

// findStringEnd(buf, start) -> index of the closing quote of the string
// that opens at `start` (buf[start] === '"'), or -1 if none.
function findStringEnd(start) {
  let q = buf.indexOf(QUOTE, start + 1);
  while (q !== -1) {
    // Count the run of backslashes directly before this quote.
    let backslashes = 0;
    let k = q - 1;
    while (k > start && buf[k] === BACKSLASH) {
      backslashes++;
      k--;
    }
    // Odd run: the quote is escaped, keep looking. Even run (or none):
    // this quote closes the string.
    if ((backslashes & 1) === 0) return q;
    q = buf.indexOf(QUOTE, q + 1);
  }
  return -1;
}

let i = 0;
while (i < n) {
  const open = buf.indexOf(QUOTE, i);
  if (open === -1) break;
  const close = findStringEnd(open);
  if (close === -1) break;

  // Is this string exactly the key "amount"? Content is buf[open+1..close-1].
  if (
    close - open === 7 &&
    buf[open + 1] === 97 && // a
    buf[open + 2] === 109 && // m
    buf[open + 3] === 111 && // o
    buf[open + 4] === 117 && // u
    buf[open + 5] === 110 && // n
    buf[open + 6] === 116 // t
  ) {
    // Skip spaces; a real key is followed by ':'.
    let j = close + 1;
    while (j < n && buf[j] === SPACE) j++;
    if (j < n && buf[j] === COLON) {
      j++;
      while (j < n && buf[j] === SPACE) j++;
      // Parse the value: an integer is an optional minus then digits.
      let v = j;
      if (v < n && buf[v] === MINUS) v++;
      const digitsStart = v;
      while (v < n && buf[v] >= ZERO && buf[v] <= NINE) v++;
      if (v > digitsStart) {
        // A fraction or exponent after the digits means not an integer.
        const next = v < n ? buf[v] : 0;
        if (next !== DOT && next !== E_LOWER && next !== E_UPPER) {
          sum += BigInt(buf.toString('ascii', j, v));
          count++;
        }
        i = v;
        continue;
      }
      // Value is a string, true, false or null: not counted. Resume the
      // scan after the colon; the outer loop parses any string value.
      i = j;
      continue;
    }
  }

  i = close + 1;
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(`${outputDir}/${id}.out`, `${sum.toString()} ${count}\n`);
