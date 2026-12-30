# ድምፅ · Dimts

![Dimts: Amharic and English voice to text, on the phone and without internet](docs/images/banner.png)

**[Open the web app](https://dimts-voice.vercel.app)** · **[Download for Android](https://github.com/Abenezer-Fekadu/dimts/releases/latest)**

Amharic and English voice to text that works without internet. Speech recognition is [tinyasr](https://github.com/dkaraush/tinyasr),
running on the user's own device: no server, no account, no cost per minute.

| | Runs as | Size |
|---|---|---|
| Android 7+ | app, with a voice keyboard for every other app | 35 MB with Amharic inside, or 1.9 MB "lite" |
| iPhone (iOS 16.4+), Windows, Linux, Mac, Chromebook, Android | web app, installed from the browser | 0.5 MB + 34 MB for each language, once |

- **Dictate** into a page with headings, lists, tasks and highlights (Markdown underneath), then send or copy it.
- **Record** lectures and meetings with live text, pause, and marks for the moments that matter. Tap a sentence to hear it.
- **Voice notes and videos** shared from Telegram or WhatsApp become text, notes and SRT/VTT subtitles.
- **Translate** a text into 17 languages, Afaan Oromo, Tigrinya and Somali among them, when there is internet.
- **Live captions** in large letters, **forms** filled in by voice with results at a glance and Excel export, search across everything said.
- **Money notebook**: say "sold 3 kilos of coffee, 900 birr" or "Dawit owes me 200" (or the same in Amharic), and see the day's totals and who owes whom.
- **Who said what**: the people in a recording are told apart on the device, and named in the text, subtitles and minutes.
- **Songs**: music is noticed, and listened to again for the words.
- **Reminders** set by voice, in the Ethiopian or the international calendar and clock; they ring with the app closed on Android.
- **Learns** the names and places you correct.
- **Letters** in Amharic or English from a few spoken answers, and any text as a PDF, made on the device.
- **Folders**, and **private** texts behind a PIN or fingerprint (hidden, not encrypted).
- **Study cards** from the key sentences of a lecture, and playback of only the parts you marked.
- **Meeting minutes**: decisions and tasks found in the recording, for you to check.
- **Forms with photos and places** that several phones fill in and bring together by file, without a server.
- **To do** list filled by voice, gathering the tasks of all notes, and the week woven as a tibeb border.
- **Backup** in one file, light and dark themes, text sizes, updates that install themselves, with release notes.
- **Voice keyboard** on Android: switch to it in Telegram, WhatsApp or any app, and it listens at once.
- **Shortcut keys** on a computer: F2 talks and stops, 1–4 open the sections, / searches, Esc goes back.
- The app itself is in English, Amharic, Afaan Oromo and Tigrinya.

| Home | Dictate | A recording as text |
|:---:|:---:|:---:|
| <img src="docs/images/home.png" width="240" alt="Home page: record, voice notes, money notebook, live captions and a to-do list"> | <img src="docs/images/dictate.png" width="240" alt="Dictating: settled text in black, the words just heard in green"> | <img src="docs/images/recording.png" width="240" alt="An Amharic recording playing, the word being said lit up in gold, with the woven player below"> |
| **Live captions** | **Forms** | **What the answers say** |
| <img src="docs/images/captions.png" width="240" alt="Live captions in large Amharic letters on black"> | <img src="docs/images/forms.png" width="240" alt="Your own forms on top, ready-made forms to start from below"> | <img src="docs/images/results.png" width="240" alt="Results of a form: counts for each choice, average and total of numbers, and the entries"> |
| **To do and your week** | **Voice keyboard, set up in three steps** | **Dark** |
| <img src="docs/images/todo.png" width="240" alt="To-do list, recent texts and the week as a woven border"> | <img src="docs/images/keyboard.png" width="240" alt="The three steps to turn on the voice keyboard"> | <img src="docs/images/dark.png" width="240" alt="Home page in dark colours"> |
| **Reminders** | **Letters** | **Study cards** |
| <img src="docs/images/remind.png" width="240" alt="Setting a reminder: tomorrow at 9:00, also shown as 3:00 in the morning on the Ethiopian clock"> | <img src="docs/images/letter.png" width="240" alt="A job application in Amharic written from a few answers, with the Ethiopian date"> | <img src="docs/images/study.png" width="240" alt="A study card: a sentence from a lecture with the missing word shown"> |
| **Tools** | **Money notebook** | **Who said what** |
| <img src="docs/images/tools.png" width="240" alt="Every tool on one page, each with a line that says what it is for"> | <img src="docs/images/money.png" width="240" alt="Money left today, who owes whom, and the entries"> | <img src="docs/images/voices.png" width="240" alt="Two people told apart, each with a name and a share of the talking"> |

<sub>Real screens. The speech in the recording and captions is from [FLEURS](https://huggingface.co/datasets/google/fleurs) (CC BY 4.0), written by the app itself.</sub>

## Run it

```bash
cd app
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # -> app/dist, a static site
```

Host `app/dist` on any static host over HTTPS (browsers require it for the microphone). On Vercel, import this
repository and press Deploy: `vercel.json` has the settings, and every push to `main` updates the site. The service worker adds the headers engine threads need if the host can't.

### Android

Needs JDK 17+, the Android SDK with an NDK, and Rust.

```bash
cd app && npm run build && cd ..
export ANDROID_HOME=...
engine/jni/build.sh                       # native engine, 64- and 32-bit
cd android && gradle assembleFullRelease  # or assembleLiteRelease
```

- Without your own key the APK is signed with the machine's debug key. That is fine for trying it, but **an update must be
  signed with the same key**, so make your own before giving the app to people: `-PstoreFile= -PstorePassword= -PkeyAlias= -PkeyPassword=`.
- Language packs and `releases.json` come from `app/public/` of this repository, or from `-PpackHost=https://your-site/`.

## How it fits together

```
app/                 the interface, one code base for every platform (Preact, TypeScript)
  src/engine/        engine.ts picks a backend: worker.ts (WebAssembly) or native.ts (Android)
  src/store/         catalog.ts (languages), packs.ts (download, resume, install from file), db.ts (IndexedDB)
  src/text/          Amharic search, numbers and key sentences; subtitles; Markdown notes
  src/voices/        who said what: listens, groups, puts the people on the words
  src/lang/          Afaan Oromo and Tigrinya; English and Amharic are in i18n.ts
  public/sw.js       offline use, receiving shared files
android/             Android shell: pages, share sheet, VoiceKeyboard.kt
engine/tinyasr/      the library, unmodified, from commit c2e03f2
engine/jni/          its Android binding
engine/web/          its browser build (build.sh, needs nightly Rust)
engine/voices/       the small voice model (weights inside, trained here) and how it was made
tools/pack.py        makes language packs; make-pack.sh rebuilds both from upstream
```

### Adding a spoken language

1. Build its pack with `tools/make-pack.sh` and put it in `app/public/packs/`.
2. Add it to `app/public/packs/catalog.json`. Installed apps read that list too, so it appears without an app update.

Download, resume, switching and passing the pack on as a file follow from the list. A pack can hold several languages.

### Releasing

1. Raise `version` in `app/package.json` and add an entry on top of `app/public/releases.json`.
2. On GitHub: Actions, **Release**, Run workflow. It builds, signs and publishes both APKs (`.github/workflows/release.yml`).
   Once, before the first time, add the repository secrets `DIMTS_KEYSTORE_BASE64` (the key file as base64) and `DIMTS_KEYSTORE_PASSWORD`.

The web app notices a new version by itself and starts it when nobody is in the middle of something. The Android app shows
the notes and offers the 1.9 MB APK; downloaded languages stay.

### Translation

The only part that needs internet (`app/src/translate.ts`). Text goes to Google's free translate endpoint, and to
[MyMemory](https://mymemory.translated.net/doc/spec.php) if that refuses. Neither needs a key. The Google endpoint is
undocumented and could be limited or closed; for an app with many users, plan on the paid Cloud Translation API or a server
of your own. A service is one function, so swapping it is a small change. Sound is never sent.

## Accuracy

Measured here on FLEURS (read sentences) with the slim packs and beam search 4, as the app uses:

| | Clips | Word error | Character error |
|---|---|---|---|
| Amharic | 120 | 17.3% (14.5% with ሀ/ሐ/ኀ, ሰ/ሠ, አ/ዐ, ጸ/ፀ counted as the same) | 4.4% |
| English | 100 | 7.7% | |

English is the best of the four tinyasr models with English that were compared (7.8% to 10.4%). For Amharic tinyasr has one.
On older phones live text uses a faster search with slightly more mistakes.

**Songs.** The voice detector (Silero) takes singing over instruments for noise, so most words were never recognized. For a
file with far fewer words than talk has, the app listens a second time without it (`tinyasr_file_set_song`, added here to
tinyasr). There were no songs with known words to measure, so 14 FLEURS clips were turned into singing (held notes, vibrato,
longer vowels) over louder instruments: 73.7% word error before, 31.9% after. Real songs vary, and will often be worse.

This is read speech. Expect more mistakes with noise, distance from the microphone, dialects and several people talking.

**Who said what.** Tested on voices the model never learned from: 97.7% of the talking went to the right person for a man and
a woman taking turns in Amharic, 99.4% for 2 to 4 people in Arabic, when the number of people is given. These talks were put
together from separate recordings. In 30-second excerpts of real English meetings with people talking over each other it was
77.6%, no better than giving everything to one person. All results: [engine/voices](engine/voices/README.md).

## Licences

tinyasr and its models: Apache-2.0 (`engine/tinyasr/LICENSE`), trained mainly on YODAS v3 (CC BY 3.0). Silero VAD: MIT.
mediabunny: MPL-2.0. Preact: MIT.
The voice model was trained here on the Multilingual Spoken Words Corpus and Speech Commands (both CC BY 4.0).
