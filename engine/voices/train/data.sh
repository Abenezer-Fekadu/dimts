#!/bin/bash
# The recordings the voice model learns from: Speech Commands and thirteen languages of the Multilingual Spoken Words
# Corpus, both CC BY 4.0. The archives are streamed, only the clips that are used are kept (about 6 GB). Arabic is for checking only.
# Then: python train.py 6000 voices.pt; python export.py voices.pt ../voices.bin; ../build.sh
set -e
mkdir -p sc set splits
curl -s https://storage.googleapis.com/download.tensorflow.org/data/speech_commands_v0.02.tar.gz | tar xz -C sc
python commands.py
for l in ar cs cy et eu id it mn nl pl pt tr uk; do
  mkdir -p splits/$l
  curl -s https://storage.googleapis.com/public-datasets-mswc/splits/$l.tar.gz | tar xz -C splits/$l
  python words.py $l 24
done
