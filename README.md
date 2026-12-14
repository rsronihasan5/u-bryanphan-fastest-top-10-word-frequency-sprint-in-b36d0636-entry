# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rsronihasan5/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636-entry/rank.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rsronihasan5/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636-entry/reward.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun competition:
https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636

`main.ts` (plain JavaScript, Node 22, standard library only) reads the sole
file in `$MAKEFUN_INPUT_DIR` (fallback `/input`) and writes the ten most
frequent lowercase words with their counts to `<id>.out` in
`$MAKEFUN_OUTPUT_DIR` (fallback `/output`), ordered by count descending and
then lexicographically ascending.

## Approach

- One scan over the input `Buffer`; no string is allocated per word
  occurrence.
- A custom open-addressing hash table in typed arrays stores each distinct
  word's start offset, length, count and a packed key of its first six
  letters (5 bits per letter, left-aligned, so numeric key order is
  lexicographic order for short words).
- Words longer than six letters are confirmed by comparing the actual bytes
  backwards, so long shared prefixes mismatch immediately and planted hash
  collisions can never merge distinct words.
- The hash is a polynomial tail hash with an avalanche final mix, not a
  textbook hash whose collision sets are known.
- Top 10 is selected by insertion into a 10-slot ranking; most distinct
  words are rejected by a single count comparison, and lexicographic
  comparison happens only on exact count ties.

## Run

```sh
MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=/output node main.ts
```
