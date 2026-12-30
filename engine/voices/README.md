# The voice model behind "Who said what"

Turns 1.6 seconds of speech into 96 numbers that are close together for the same person. The app groups them
(`app/src/voices/group.ts`). It is small (586 thousand weights, 0.6 MB), runs on the device and keeps no voice profiles.

Trained in 5,000 steps (see below) and part of the app since 0.6.0.

| | |
|---|---|
| `model/voices.pt` | the trained weights (PyTorch) |
| `voices.bin` | the weights as the app reads them, 8 bits each, made by `train/export.py` |
| `src/` | the Rust code that runs them, built for the browser by `build.sh` |
| `train/` | everything to train and test it again: `data.sh`, `train.py`, `eval.py`, `score.mjs` |
| `results/` | the full output of every test, and the training log |

## Results

The part of the talking that is given to the right person. No voice in these tests was used in training.

| Step | Number of people | Arabic, 2–4 people | Amharic, a man and a woman | Amharic, one person | Real English meetings |
|---|---|---|---|---|---|
| 1,000 | given | 95.8% | 94.0% | 100% | 77.6% |
| 1,000 | found by the app (0.25) | 92.6% | 84.7% | 90.3% | 79.2% |
| 2,200 | given | 98.4% | 92.4% | 100% | 76.9% |
| 2,200 | found by the app (0.25) | 94.5% | 88.5% | 88.1% | 82.0% |
| 3,000 | given | 98.7% | 90.8% | 100% | 78.2% |
| 3,000 | found by the app (0.25) | 95.5% | 87.7% | 88.8% | 82.0% |
| 3,000, new grouping | given | 99.4% | 97.9% | 100% | 77.5% |
| 3,000, new grouping | found by the app (0.35) | 94.5% | 91.4% | 87.5% | 84.0% |
| **5,000, in the app** | given | **99.4%** | **97.7%** | **100%** | **77.6%** |
| **5,000, in the app** | found by the app (0.3) | **96.2%** | **90.8%** | **88.7%** | **82.6%** |
| | everything given to one person | 42.2% | 58.1% | 100% | 78.0% |

How to read them:

- **Real meetings are not solved.** With the number given, the result is no better than giving everything to one person.
  These are 14 excerpts of 30 seconds, with people talking over each other.
- The Arabic and Amharic talks are put together from separate recordings (90 and 60 talks). Real conversations are harder.
- A man and a woman are the easiest pair. FLEURS does not say who reads, so there is no Amharic test of two people of the
  same sex. An earlier test took two readings of a sentence for two people; that was wrong, and its numbers were dropped.
- The way of grouping (smoothing over neighbours, then k-means) and the setting for finding the number of people were
  chosen on these same tests, so expect a little less on new recordings.
- Finding the number of people is the weak part: right for 82% of the Arabic talks, 67% of the Amharic pairs, 65% of the single
  readers and 14% of the meeting excerpts. Choosing the number helps.
- Not tested: Afaan Oromo, Tigrinya, real Amharic conversations.

Up to step 3,000 the voices were joined pair by pair; the new grouping is what the app does now.

Each line in `results/` that starts with `alike` is one setting of how alike two voices must be to count as one person;
`number` is how often the right number of people was found.

## Data

Training: [Multilingual Spoken Words Corpus](https://mlcommons.org/datasets/multilingual-spoken-words/) (13 languages) and
Speech Commands v0.02, both CC BY 4.0: 14,852 speakers, 286,755 clips. Testing: Arabic of the same corpus, Amharic of
FLEURS (CC BY 4.0), and AMI meeting excerpts from the test files of pyannote-audio. The recordings are not in this repository.
