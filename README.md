[![competition](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/vickyair1/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/vickyair1/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

# Fastest Top-10 Word Frequency Sprint

Top-10 word frequencies for [make.fun's bounty](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
`u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636`. Least CPU wins;
every answer is exact.

## Approach

`main.ts` (Node standard library only, no network) reads the only file in
`/input/` and writes the top 10 `<word> <count>` lines to `/output/<id>.out`,
count descending, then word lexicographically ascending.

- One byte pass over the read buffer; words up to 12 letters packed exactly
  into two 5-bit-per-letter integer keys — the packed pair is the word, so no
  per-occurrence string allocation and hash-collision families are exact.
- Open-addressing table in one interleaved `Int32Array` (key1, key2, count),
  Fibonacci hash, slot list so top-10 selection touches only distinct words.
- Words over 12 letters counted exactly in a string `Map`, with a guarded
  native-`indexOf` skip for very long words.

## Files

- `main.ts` — the entry program.
