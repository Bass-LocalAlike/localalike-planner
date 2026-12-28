# Third-party material in this folder

## Thai word list — `words-data.ts`

- **Source:** PyThaiNLP, `pythainlp/corpus/words_th.txt`
  <https://github.com/PyThaiNLP/pythainlp>
- **Version:** v5.4.1, commit `f655ae7fd1fe8031420f36256597bc79062a4820` (downloaded 29/12/2026)
- **Licence:** Creative Commons Zero 1.0 Universal Public Domain Dedication (CC0-1.0)
  <https://creativecommons.org/publicdomain/zero/1.0/>
- **Where the licence is stated:** `pythainlp/corpus/corpus_license.md` in the same commit, section
  "Dictionaries and Word Lists": "The following word lists are created by the PyThaiNLP project and released
  under Creative Commons Zero 1.0 Universal Public Domain Dedication License", with `words_th.txt` ("List of Thai
  words") in the table. The project README says the same: code under Apache-2.0, data and models under CC0-1.0.
- **Changes:** entries that contain anything but Thai letters, vowels and marks (abbreviations with full stops,
  entries with spaces or digits; 1,143 of 62,107 lines) are left out; the remaining 60,963 words are sorted and
  stored front-coded in one string. No word was altered or added: our own words are in `extra-words.ts`.

CC0 asks for no attribution; this notice is kept so the origin and version of the data stay known.
Only this one file of the corpus is used. The name lists, the ICU dictionary, Thai WordNet, the Wikipedia titles
and Volubilis, which carry other licences, are not included.

## Word cutting — `words.ts`

`words.ts` is a TypeScript port of two PyThaiNLP modules of the same commit:

- `pythainlp/tokenize/newmm.py` — dictionary-based maximal matching constrained by Thai Character Cluster
  boundaries (based on notebooks by Korakot Chaovavanich)
- `pythainlp/tokenize/tcc_p.py` — the Thai Character Cluster rules (TCC: Jakkrit TeCho; grammar: Wittawat
  Jitkrittum; Python code: Korakot Chaovavanich; rules after Theeramunkong et al. 2000)

Copyright 2016-2026 PyThaiNLP Project. Licensed under the Apache License, Version 2.0
<https://www.apache.org/licenses/LICENSE-2.0>. Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF
ANY KIND, either express or implied.

**Changes from the original:** rewritten in TypeScript; the dictionary is a flat-array trie built on first use;
only runs of Thai letters are cut (other text is passed through whole); where two readings have equally few
words the longer word is taken first, where newmm takes the shorter; no "safe mode" chunking.
