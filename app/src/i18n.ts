import { ethiopian, state } from "./state";
import { say } from "./text/markdown";
import om from "./lang/om.json";
import ti from "./lang/ti.json";

/** [Amharic, English]. Afaan Oromo and Tigrinya are in src/lang. */
const T = {
  home: ["ዋና", "Home"], library: ["ማህደር", "Library"], forms: ["ቅጾች", "Forms"], settings: ["ቅንብር", "Settings"],
  tagline: ["ይናገሩ፣ በፊደል ይጻፋል። ያለ ኢንተርኔት።", "Talk, and it is written down in Amharic or English. No internet, no account."],
  dictate: ["በድምፅ ጻፍ", "Dictate"], dictateSub: ["ተናግረው ጽሑፉን ይላኩ", "Talk, then send the text"],
  record: ["ቅዳ", "Record"], recordSub: ["ትምህርት፣ ስብሰባ፣ ስብከት", "Lectures, meetings, sermons"],
  import: ["የድምፅ መልእክት", "Voice note or video"], importSub: ["ከTelegram፣ WhatsApp ወይም ከስልክዎ", "From Telegram, WhatsApp or your phone"],
  captions: ["የቀጥታ ጽሑፍ", "Live captions"], captionsSub: ["ለመስማት ለተቸገሩ በትልቅ ፊደል", "Large text for deaf and hard-of-hearing people"],
  formsSub: ["የመስክ መረጃ በድምፅ ይሙሉ", "Fill in field surveys by voice"],
  recent: ["የቅርብ ጊዜ", "Recent"], all: ["ሁሉም", "All"],
  start: ["ጀምር", "Start"], stop: ["አቁም", "Stop"], pause: ["ለጊዜው አቁም", "Pause"], loading: ["በማዘጋጀት ላይ…", "Getting ready…"],
  listening: ["እያዳመጠ ነው", "Listening"], behind: ["ጽሑፉ {n} ሰከንድ ዘግይቷል፤ ምንም አይጠፋም", "Text is {n} s behind; nothing is lost"],
  finishing: ["የመጨረሻውን እየጻፈ ነው…", "Writing the last words…"],
  dictateHint: ["ይናገሩ ወይም ይጻፉ…", "Talk or type…"],
  recordHint: ["ድምፁም ጽሑፉም በዚህ መሣሪያ ላይ ብቻ ይቀመጣል", "The sound and the text stay on this device"],
  keepOpen: ["እየቀዳ ሳለ መተግበሪያውን ክፍት ያድርጉት።", "Keep the app open while it records."],
  captionsHint: ["ንግግሩ እዚህ በትልቁ ይታያል።", "What is said appears here in large text."],
  copy: ["ኮፒ አድርግ", "Copy"], copied: ["ኮፒ ተደርጓል", "Copied"], share: ["አጋራ", "Share"], save: ["አስቀምጥ", "Save"], saved: ["ተቀምጧል", "Saved"],
  clear: ["አጥፋ", "Clear"], delete: ["ሰርዝ", "Delete"], cancel: ["ተው", "Cancel"], done: ["ጨርስ", "Done"], back: ["ተመለስ", "Back"], edit: ["አስተካክል", "Edit"],
  sureDelete: ["ይሰረዝ?", "Delete this?"],
  search: ["በተነገረው ውስጥ ፈልግ", "Search everything said"], nothingFound: ["ምንም አልተገኘም", "Nothing found"],
  emptyLibrary: ["የሚቀዱትና የሚከፍቱት ሁሉ እዚህ ይቀመጣል፤ በተናገሩት ቃል ይፈልጉታል።", "Everything you record or open is kept here, and found again by what was said."],
  title: ["ርዕስ", "Title"], keyPoints: ["ዋና ዋና ዓረፍተ ነገሮች", "Key sentences"], keyNote: ["ከጽሑፉ የተመረጡ ናቸው፤ ይንኩና ያዳምጡ።", "Picked from the text as they were said. Tap one to hear it."],
  transcript: ["ጽሑፍ", "Text"], subtitles: ["የቪዲዮ ጽሑፍ", "Subtitles"], tapToHear: ["ለማዳመጥ ዓረፍተ ነገሩን ይንኩ፤ ለማረም እርሳሱን።", "Tap a sentence to hear it, the pencil to correct it."],
  withTimes: ["ጽሑፍ ከሰዓት ጋር", "Text with times"], plainText: ["ተራ ጽሑፍ", "Plain text"],
  tasks: ["የሚሠሩ", "To do"], taskHint: ["ለምሳሌ፦ “ነገ በሦስት ሰዓት ለአልማዝ መደወል”", "“Call Almaz tomorrow at 9”"], add: ["ጨምር", "Add"], tasksDone: ["ሁሉም ተሠርቷል።", "All done."],
  tasksSub: ["ከማስታወሻዎችዎ ውስጥ ያሉ የሚሠሩ ነገሮችም እዚህ ይታያሉ።", "Tasks from your notes show up here too."],
  myWeek: ["ይህ ሳምንት", "Your week"], weekWords: ["{n} ቃላት ተጽፈዋል", "{n} words written"], weekSaved: ["በስልክ ከመጻፍ ወደ {n} ደቂቃ ያህል ተርፏል", "About {n} minutes of typing saved"],
  weekEmpty: ["ሲናገሩ ሳምንትዎ እዚህ እንደ ጥበብ ይሸመናል።", "Your week is woven here as you talk."],
  d0: ["እሑ", "Sun"], d1: ["ሰኞ", "Mon"], d2: ["ማክ", "Tue"], d3: ["ረቡ", "Wed"], d4: ["ሐሙ", "Thu"], d5: ["ዓር", "Fri"], d6: ["ቅዳ", "Sat"],
  listenSong: ["ሙዚቃ ይመስላል፤ ለግጥሙ እንደገና እያዳመጠ ነው", "Sounds like music. Listening again for the words"],
  songNote: ["ዘፈን ነው፦ በሙዚቃ ውስጥ ስህተቶች ይበዛሉ።", "A song: expect more mistakes than in speech."],
  isSong: ["ዘፈን ነው", "This is a song"], isSongSub: ["ሙዚቃው ውስጥ ያለውን ግጥም ያዳምጣል፤ የአሁኑን ጽሑፍ ይተካል", "Listens through the music. Replaces the text there is now"], notSong: ["ዘፈን አይደለም", "This is not a song"],
  pressAgain: ["ለመዝጋት እንደገና ይጫኑ", "Press back again to close"],
  unfinished: ["ጽሑፉ አላለቀም።", "The text is not complete."], again: ["እንደገና ጻፍ", "Write it out again"], working: ["እየጻፈ ነው", "Writing it out"],
  noSpeech: ["ምንም ንግግር አልተሰማም።", "No speech was heard."],
  langs: ["ቋንቋዎች", "Languages"], installed: ["በስልኩ ላይ አለ", "On this device"], download: ["አውርድ", "Download"], resume: ["ቀጥል", "Continue"],
  remove: ["አስወግድ", "Remove"], shareFile: ["ፋይሉን ለሌላ ስልክ ስጥ", "Pass to another phone"], fromFile: ["ከፋይል ጫን", "Install from a file"],
  fromFileSub: ["ጓደኛ በTelegram ወይም በBluetooth የላከልዎት የቋንቋ ፋይል", "A language file a friend sent over Telegram or Bluetooth"],
  setupTitle: ["ቋንቋዎን ይምረጡ", "Choose your language"],
  setupText: ["አንድ ጊዜ ብቻ ያውርዱ፤ ከዚያ በኋላ ኢንተርኔት አያስፈልግም። ግንኙነቱ ቢቋረጥ ካቆመበት ይቀጥላል።", "Download it once. After that no internet is needed. If the connection drops, it continues where it stopped."],
  of: ["ከ", "of"], myWords: ["የእኔ ቃላት", "My words"],
  myWordsSub: ["ስሞች፣ ቦታዎች፣ የሙያ ቃላት፤ በየመስመሩ አንድ። መተግበሪያው በደንብ ይሰማቸዋል።", "Names, places, work terms, one per line. The app listens for them."],
  appLang: ["የመተግበሪያው ቋንቋ", "App language"], power: ["ለቆየ ስልክ", "Older phone"], powerSub: ["ባትሪና ኃይል ይቆጥባል፤ ጽሑፉ ትንሽ ይዘገያል", "Saves battery; text appears a little later"],
  auto: ["ራሱ ይምረጥ", "Automatic"], on: ["አብራ", "On"], off: ["አጥፋ", "Off"],
  privacy: ["ድምፅዎ ከዚህ መሣሪያ አይወጣም። ጽሑፍዎም የሚወጣው ሲተረጉሙት ወይም ሲያጋሩት ብቻ ነው። መለያም ማስታወቂያም የለም።", "Your voice never leaves this device. Text leaves it only when you translate or share it. No account, no ads."],
  newForm: ["አዲስ ቅጽ", "New form"], formName: ["የቅጹ ስም", "Form name"], fieldName: ["ጥያቄ", "Question"], addField: ["ጥያቄ ጨምር", "Add a question"],
  fText: ["ጽሑፍ", "Text"], fNumber: ["ቁጥር", "Number"], fChoice: ["ምርጫ", "Choice"], fDate: ["ቀን", "Date"],
  options: ["ምርጫዎች፣ በነጠላ ሰረዝ የተለዩ", "Choices, separated by commas"], hints: ["ሊነገሩ የሚችሉ ቃላት (አማራጭ)", "Words to expect (optional)"],
  emptyForms: ["ለጥናት፣ ለምዝገባ፣ ለግብርና ወይም ለጤና ሥራ ቅጽ ይሥሩ። መልሶቹን በድምፅ ይሙሉ።", "Make a form for a survey, registration, farm or health visit. Fill in the answers by voice."],
  entries: ["{n} መልሶች", "{n} entries"], saveNext: ["አስቀምጥና ቀጣዩ", "Save and next"], csv: ["ወደ Excel (.csv)", "For Excel (.csv)"],
  notANumber: ["ቁጥር አልተሰማም፦ “{t}”", "No number heard: “{t}”"], notAChoice: ["ከምርጫዎቹ ጋር አልተዛመደም፦ “{t}”", "Did not match a choice: “{t}”"],
  keyboard: ["የድምፅ ኪቦርድ", "Voice keyboard"], keyboardSub: ["በTelegram፣ WhatsApp፣ SMS እና በሌላ መተግበሪያ ሁሉ ውስጥ በድምፅ ይጻፉ።", "Type by voice inside Telegram, WhatsApp, SMS and every other app."],
  keyboardOn: ["አብራ", "Turn it on"], keyboardPick: ["ኪቦርድ ምረጥ", "Choose keyboard"],
  keyboardHome: ["በማንኛውም መተግበሪያ ይናገሩ", "Talk in any app"], keyboardHomeSub: ["Telegram፣ WhatsApp፣ SMS… አንዴ ያዘጋጁ።", "Telegram, WhatsApp, SMS… Set it up once."], kb1: ["ኪቦርዱን ይፍቀዱ", "Allow the keyboard"], kb1Sub: ["በስልኩ ቅንብር ውስጥ “Dimts ድምፅ” የሚለውን ያብሩ። አንድሮይድ ለሁሉም ኪቦርድ ማስጠንቀቂያ ያሳያል።", "Switch on “Dimts ድምፅ” in the phone's list. Android shows a warning there for every keyboard."], kb2: ["ወደ ድምፅ ይቀይሩ", "Switch to it"], kb2Sub: ["በሚጽፉበት ጊዜ በገጹ ግርጌ ያለውን የኪቦርድ ምልክት ይንኩ (ወይም የክፍተት ቁልፉን ይዘው ይቆዩ)፣ ከዚያ “Dimts ድምፅ” ይምረጡ።", "While typing, tap the small keyboard sign at the bottom of the screen, or hold the space bar. Then choose “Dimts ድምፅ”."], kb3: ["ይናገሩ", "Talk"], kb3Sub: ["ወዲያው ማዳመጥ ይጀምራል። ⌨ ABC ወደ ተለመደው ኪቦርድዎ ይመልሳል።", "It starts listening at once. ⌨ ABC goes back to your usual keyboard."], kbTry: ["እዚህ ይሞክሩት", "Try it here"], kbShow: ["እንዴት እንደሚሠራ", "How to use it"], keys: ["አቋራጭ ቁልፎች", "Keyboard shortcuts"], keyTalk: ["ተናገር / አቁም", "Talk / stop"], keyTabs: ["ክፍሎች", "Sections"],
  yourForms: ["የእርስዎ ቅጾች", "Your forms"], templatesSub: ["ለመጀመር አንዱን ይምረጡ። የራስዎ ቅጂ ይሆናል፤ ጥያቄዎቹንም መቀየር ይችላሉ።", "Examples to start from. Pick one and it becomes your own form, to change as you like."], useForm: ["ይህን ቅጽ ተጠቀም", "Use this form"], questions: ["{n} ጥያቄዎች", "{n} questions"], fillIn: ["ሙላ", "Fill in"], lastEntry: ["የመጨረሻው {t}", "last {t}"], results: ["ውጤት", "Results"], average: ["አማካይ", "Average"], total: ["ድምር", "Total"], duplicate: ["ቅጂ ሥራ", "Make a copy"], copyOf: ["{t} (ቅጂ)", "{t} (copy)"], dropEntries: ["መልሶቹን ሁሉ ሰርዝ", "Delete all entries"], sureEntries: ["{n} መልሶች ይሰረዙ?", "Delete all {n} entries?"], tSales: ["ንግድ", "Sales"], select: ["ምረጥ", "Select"], selected: ["{n} ተመርጠዋል", "{n} selected"], sureMany: ["የተመረጡት {n} ይሰረዙ?", "Delete these {n}?"], sureManySub: ["ድምፃቸውም ጽሑፋቸውም ከዚህ መሣሪያ ይጠፋል። መመለስ አይቻልም።", "Their sound and text leave this device. They cannot be brought back."], deletedN: ["{n} ተሰርዘዋል", "{n} deleted"], keepText: ["ጽሑፉ ይቀመጥ?", "Save this text?"], later: ["በኋላ እቀጥላለሁ", "Keep for later"], discard: ["አጥፋው", "Discard"], leftOff: ["ካቆሙበት ይቀጥሉ?", "Continue where you left off?"], goOn: ["ቀጥል", "Continue"], startNew: ["አዲስ ጀምር", "Start new"], startNewSub: ["“አዲስ ጀምር” ይህን ጽሑፍ በማህደር ያስቀምጠዋል።", "“Start new” puts this text in your library."],
  weekly: ["በየሳምንቱ", "Every week"], tomorrow: ["ነገ", "Tomorrow"], everyDay: ["በየቀኑ", "Every day"], everyWeek: ["በየሳምንቱ {d}", "Every {d}"], etMorning: ["ጠዋት", "in the morning"], etAfternoon: ["ከሰዓት", "in the afternoon"], etEvening: ["ማታ", "in the evening"], etNight: ["ሌሊት", "at night"], etClock: ["የኢትዮጵያ ቀንና ሰዓት", "Ethiopian calendar and clock"], etClockSub: ["አሁን፦ {t}", "Now: {t}"], reminder: ["ማስታወሻ ደወል", "Reminder"], remindMe: ["አስታውሰኝ", "Remind me"], remindSet: ["አስታውስዎታለሁ፦ {t}", "I will remind you: {t}"], remindAsk: ["ማስታወሻ ደወል ይያዝ?", "Set this reminder?"], remindSay: ["ጊዜውን ይናገሩ፦ “ነገ ጠዋት በሦስት ሰዓት”", "Say when: “tomorrow at 9 in the morning”"], remindNot: ["ጊዜውን አልሰማሁም፦ “{t}”", "No time heard in “{t}”"], remindOff: ["ደወሉን አስወግድ", "No reminder"], remindOnce: ["አንድ ጊዜ", "Once"], in1h: ["ከ1 ሰዓት በኋላ", "In 1 hour"], thisEvening: ["ዛሬ ማታ", "This evening"], tomorrowMorning: ["ነገ ጠዋት", "Tomorrow morning"], inAWeek: ["በሚቀጥለው ሳምንት", "In a week"], toCalendar: ["ወደ ስልኩ ቀን መቁጠሪያ", "To the calendar"], webRemind: ["በድረ ገጽ መተግበሪያው ክፍት ሲሆን ብቻ ነው የሚያስታውሰው። ሁልጊዜ እንዲጮህ ወደ ቀን መቁጠሪያ ይጨምሩት።", "The web app can only remind you while it is open. Put it in your calendar and it always rings."], noNotify: ["ስልኩ ማሳወቂያዎችን ከልክሏል። በስልኩ ቅንብር ውስጥ ለDimts ይፍቀዱ።", "The phone does not allow notifications. Allow them for Dimts in the phone's settings."], snooze: ["ከ10 ደቂቃ በኋላ", "In 10 minutes"], next1: ["ቀጣዩ፦ {t}", "Next: {t}"], learnAsk: ["ይህን ላስታውስ?", "Remember this?"], learnSub: ["ከአሁን በኋላ “{a}” ስሰማ “{b}” ብዬ እጽፋለሁ።", "From now on I write “{b}” when I hear “{a}”."], learnYes: ["አስታውስ", "Remember"], learnNo: ["አይ", "No"], learned: ["ከእርምቶችዎ የተማርኩት", "Learned from your corrections"],
  letters: ["ደብዳቤዎች", "Letters"], lettersSub: ["ጥያቄዎቹን በድምፅ ይመልሱ፤ ሙሉው ደብዳቤ ይጻፍልዎታል።", "Answer a few questions by voice and the whole letter is written."], letterIn: ["የደብዳቤው ቋንቋ", "Language of the letter"], letterMake: ["ደብዳቤውን ጻፍ", "Write the letter"], letterAfter: ["ከዚያ ማስተካከል፣ በPDF መላክ ወይም ማተም ይችላሉ።", "Then change it as you like, and send it as a PDF."], pdfSub: ["ለመላክና ለማተም", "To send or to print"], folderAll: ["ሁሉም አቃፊዎች", "All folders"], folderNew: ["አዲስ አቃፊ", "New folder"], folderName: ["የአቃፊው ስም", "Name of the folder"], folderHint: ["ለምሳሌ፦ ትምህርት", "For example: School"], folderMove: ["ወደ አቃፊ አስገባ", "Put in a folder"], folderNone: ["አቃፊ የለም", "No folder"], folderRemove: ["አቃፊውን አስወግድ", "Remove the folder"], folderDrop: ["“{t}” አቃፊ ይወገድ?", "Remove the folder “{t}”?"], folderDropSub: ["በውስጡ ያሉ ጽሑፎች አይጠፉም።", "The texts in it stay in the library."], private: ["የግል ጽሑፍ", "Private text"], privates: ["የግል", "Private"], privateSub: ["በPIN ብቻ ይከፈታል፤ በፍለጋም አይታይም።", "Opens only with your PIN, and does not show in searches."], privateOpen: ["የግል ጽሑፎችን ክፈት", "Open private texts"], privateMake: ["የግል አድርግ", "Make private"], privateUndo: ["የግል መሆኑ ይቅር", "No longer private"], privateOn: ["አሁን የግል ነው።", "Private now."], privateOff: ["ከእንግዲህ የግል አይደለም።", "No longer private."], pinAsk: ["PIN ያስገቡ", "Enter your PIN"], pinNew: ["ባለ 4 አሃዝ PIN ይምረጡ", "Choose a PIN of 4 digits"], pinAgain: ["እንደገና ያስገቡት", "Once more"], pinNewSub: ["ቢረሱት በስልኩ መክፈቻ መቀየር ይችላሉ።", "Should you forget it, whatever opens your phone lets you set a new one."], pinNewWeb: ["አይርሱት፦ ከረሱት የግል ጽሑፎቹን መመለስ አይቻልም።", "Do not forget it: without it, private texts cannot be opened again."], pinWrong: ["PIN ትክክል አይደለም።", "That is not the PIN."], pinDiffer: ["ሁለቱ አይመሳሰሉም። እንደገና ይጀምሩ።", "The two were not the same. Start again."], pinWait: ["ብዙ ጊዜ ተሳስቷል። ከ{n} ሰከንድ በኋላ ይሞክሩ።", "Too many wrong tries. Wait {n} s."], pinSet: ["PIN ተቀምጧል", "PIN saved"], pinForgot: ["PIN ረሳሁ", "I forgot the PIN"], pinUse: ["በPIN", "Use the PIN"], finger: ["በጣት አሻራ", "Fingerprint"], pinNoOwner: ["ስልኩ ማን እንደሆኑ ማረጋገጥ አልቻለም። መጀመሪያ ለስልኩ መቆለፊያ ያድርጉ።", "The phone could not confirm it is you. It needs a screen lock of its own."], pinReset: ["ያለ PIN እንደገና ይጀመር?", "Start over without the PIN?"], pinResetSub: ["የግል ጽሑፎችዎና የተቆለፈ የገንዘብ ደብተር በሙሉ ይሰረዛሉ፤ መመለስ አይቻልም።", "All private texts on this device, and the money notebook if it is locked, are deleted. They cannot be brought back."], pinResetYes: ["የግሎቹን ሰርዝ", "Delete private texts"], pinChange: ["PIN ቀይር", "Change the PIN"], lockNow: ["አሁን ቆልፍ", "Lock now"], backupPrivate: ["የግል ጽሑፎችም በፋይሉ ውስጥ ሳይቆለፉ ይገባሉ። በጥንቃቄ ያስቀምጡት።", "Private texts go into the file unlocked. Keep it somewhere safe."],
  study: ["ጥናት", "Study"], studySub: ["ከዋና ዋና ዓረፍተ ነገሮች የጥያቄ ካርዶች", "Question cards from the key sentences"], studyFew: ["ለካርዶች በቂ ጽሑፍ የለም", "Not enough text for cards"], studyFewSub: ["ረዘም ያለ ትምህርት ወይም ንግግር ይሞክሩ።", "Try a longer lecture or talk."], studyDone: ["{n} ካርዶችን ጨርሰዋል!", "All {n} cards done!"], studyNone: ["ለአሁኑ የቀረ ካርድ የለም", "Nothing to repeat right now"], studyNext: ["ቀጣይ ካርዶች፦ {t}", "The next cards come {t}"], studyAll: ["ሁሉንም ድገም", "Go through all"], studyLeft: ["የቀሩ ካርዶች፦ {n}", "Cards left: {n}"], studyGap: ["የጎደለ ቃል", "missing word"], studyShow: ["መልሱን አሳይ", "Show the answer"], studyHear: ["አዳምጥ", "Hear it"], studyAgain: ["ገና ነኝ", "Not yet"], studyKnew: ["አውቄዋለሁ", "I knew it"], marksPlay: ["ምልክት የተደረገባቸውን ብቻ አጫውት", "Play only the marked parts"], marksStop: ["አቁም", "Stop"], minutes: ["ቃለ ጉባኤ", "Meeting minutes"], minutesSub: ["እያንዳንዱን በድምፅ ይሙሉ፤ እያንዳንዱ ንግግር አዲስ መስመር ይሆናል።", "Fill in each part by voice. Everything you say becomes a new line."], minutesOf: ["ማን ነበር፣ ምን ተወሰነ፣ ማን ምን ይሠራል", "Who was there, what was decided, who does what"], minutesFound: ["እነዚህ ከቀረጻው የተገኙ ናቸው፦ በተባሉበት ቃል። ይፈትሹና ያስተካክሉ።", "These were found in the recording, in the words that were said. Check them, change what you like."], minutesNot: ["ግልጽ ውሳኔ አልተገኘም። በድምፅ ይሙሉ።", "No clear decisions were found in it. Fill in the rest by voice."], minutesMake: ["ቃለ ጉባኤውን ጻፍ", "Write the minutes"], mTitle: ["ስለ ምን ነበር?", "What was it about?"], mDay: ["ቀን", "Day"], mPlace: ["ቦታ", "Place"], mPresent: ["የተገኙ", "Who was there"], mTopics: ["የተወያዩባቸው", "What was talked about"], mDecided: ["ውሳኔዎች", "What was decided"], mTodo: ["ማን ምን ይሠራል?", "Who does what?"], mNext: ["ቀጣይ ስብሰባ", "Next meeting"], fPhoto: ["ፎቶ", "Photo"], fPlace: ["ቦታ (GPS)", "Place (GPS)"], photoTake: ["ፎቶ አንሳ", "Take a photo"], photoOther: ["ሌላ", "Another"], placeTake: ["አሁን ያለሁበት", "Where I am now"], placeAgain: ["እንደገና", "Again"], placeWait: ["በመፈለግ ላይ…", "Looking…"], ePhoto: ["ይህን ፎቶ መክፈት አልተቻለም።", "This photo could not be opened."], ePlace: ["ቦታው አልተገኘም። ወደ ውጭ ወጥተው GPS አብርተው ይሞክሩ።", "The place was not found. Turn on location and try outside."], ePlaceNo: ["Dimts ቦታዎን እንዲያይ አልተፈቀደም። በስልኩ ቅንብር ውስጥ ይፍቀዱ።", "Dimts may not see where you are. Allow it in the phone's settings."], eForm: ["ይህ የDimts ቅጽ ፋይል አይደለም።", "This is not a Dimts form file."], formAdd: ["ከሌላ ስልክ የመጣ ቅጽ ጨምር", "Add a form file from someone"], formAdded: ["{n} አዲስ መልሶች ተጨምረዋል", "New entries: {n}"], formReady: ["ቅጹ ዝግጁ ነው። አዲስ መልስ አልነበረም።", "The form is here. No new entries in the file."], together: ["አብሮ መሥራት", "Work together"], togetherSub: ["ከብዙ ስልኮች የተሰበሰበውን አዋህድ", "Bring together entries from several phones"], togetherHow: ["ፋይሎቹን በTelegram፣ በBluetooth ወይም በሚሞሪ ካርድ ይላኩ።", "Send the files by Telegram, Bluetooth or memory card."], together1: ["ባዶውን ቅጽ ለሚረዱዎት ሁሉ ይላኩ።", "Send the empty form to everyone who helps."], together2: ["እያንዳንዱ ሞልቶ ሲጨርስ የራሱን መልሶች ይልካል።", "When done, each person sends back their entries."], together3: ["የመጡትን ፋይሎች እዚህ ይጨምሩ። ሁለት ጊዜ ቢጨመርም አይደገምም።", "Add the files you get here. Adding one twice does no harm."], togetherEmpty: ["ባዶውን ቅጽ ላክ", "Send the empty form"], togetherSend: ["{n} መልሶችን ላክ", "Send {n} entries"], togetherName: ["ስምዎ", "Your name"],
  money: ["የገንዘብ ደብተር", "Money notebook"], moneySub: ["ሽያጭ፣ ወጪና ዱቤ በድምፅ ይመዝግቡ", "Sales, spending and debts, written by voice"], birr: ["{n} ብር", "{n} birr"], mnIn: ["ሽያጭ", "Sale"], mnOut: ["ወጪ", "Spent"], mnLend: ["ዱቤ ወሰደ", "Owes me"], mnBack: ["ዕዳ ከፈለ", "Paid me back"], mnBorrow: ["አለብኝ", "I owe"], mnRepay: ["ዕዳዬን ከፈልኩ", "I paid back"], mnNew: ["ምን ሆነ?", "What happened?"], mnChange: ["አስተካክል", "Change this line"], mnAmount: ["ብር", "Birr"], mnWho: ["ከማን ጋር", "With whom"], mnWhat: ["ዕቃ", "What"], mnQty: ["ብዛት", "How much"], mnDay: ["ቀን", "Day"], mnKind: ["ዓይነት", "Kind"], mnWeek: ["ሳምንት", "Week"], mnMonth: ["ወር", "Month"], mnLeft: ["በእጅ የቀረ", "Left in hand"], mnCame: ["የገባ", "Came in"], mnWent: ["የወጣ", "Went out"], mnSay: ["የሆነውን ይናገሩ ወይም ይጻፉ", "Say or type what happened"], mnWritten: ["ተመዝግቧል", "Written down"], mnUndo: ["መልስ", "Undo"], mnFix: ["ለማስተካከል ይንኩት።", "Tap a line to change it."], mnNoSum: ["ስንት ብር ነው?", "How many birr?"], mnNoWho: ["ከማን ጋር ነው?", "Who is it with?"], mnGone: ["ተሰርዟል", "Deleted"], mnOlder: ["የቆዩትን አሳይ", "Show older lines"], mnOwing: ["ዕዳዎች", "Who owes whom"], mnOwesYou: ["ለእርስዎ አለበት", "Owes you"], mnYouOwe: ["እርስዎ አለብዎት", "You owe"], mnEven: ["ዕዳ የለም", "Nothing owed"], mnToYou: ["{n} ለእርስዎ", "{n} to you"], mnByYou: ["{n} ከእርስዎ", "{n} from you"], mnGotIt: ["ከፈለኝ", "Paid me"], mnPaidIt: ["ከፈልኩ", "I paid"], mnRemind: ["አስታውስ", "Send a reminder"], mnMessage: ["ሰላም {who}፣ {n} ብር ቀሪ ሂሳብ እንዳለ ለማስታወስ ነው። አመሰግናለሁ።", "Hello {who}, a friendly reminder that {n} birr is still open between us. Thank you."], mnHow: ["እንዲህ ይበሉ", "Say it like this"], mnHowSub: ["ሁሉም በዚህ ስልክ ላይ ብቻ ይቀመጣል። የዱቤ ሽያጭ የሚቆጠረው ሲከፈል ነው።", "Everything stays on this device. What is sold on credit counts once it is paid."], mnByHand: ["በእጅ ጻፍ", "Write a line by hand"], mnLock: ["በPIN ቆልፍ", "Lock with the PIN"], mnUnlock: ["መቆለፍ አቁም", "Stop locking"], mnLockSub: ["ለመክፈት PIN ያስፈልጋል", "The notebook then opens only with your PIN"], mnDropAll: ["ደብተሩን ባዶ አድርግ", "Empty the notebook"], mnSureAll: ["{n} መስመሮች ይሰረዙ?", "Delete all {n} lines?"], tools: ["መሣሪያዎች", "Tools"],
  toolsWrite: ["ጻፍ", "Write"], toolsCount: ["መዝግብና ሰብስብ", "Keep count"], toolsListen: ["ከንግግር ተጠቀም", "From what was said"], formsOwn: ["የመስክ መረጃና ምዝገባ፣ በድምፅ", "Surveys and registrations, filled in by voice"], lettersShort: ["ማመልከቻ፣ ፈቃድ፣ ግብዣ", "Applications, leave, invitations"], minutesShort: ["የተወሰነውና የሚሠራው፣ ከስብሰባ ቅጂ", "What was decided and who does what"], whoSaid: ["ማን ምን አለ", "Who said what"], whoSub: ["የእያንዳንዱን ተናጋሪ ንግግር ለይ", "Tell the people in a recording apart"], studyShort: ["ከትምህርት ቅጂ የጥያቄ ካርዶች", "Question cards from a lecture"], pickOne: ["ቅጂ ይምረጡ", "Pick a recording"], pickNone: ["እስካሁን የሚሆን ቅጂ የለም", "No recording for this yet"], pickNoneSub: ["ስብሰባ ወይም ትምህርት ይቅዱ፣ ወይም የድምፅ ፋይል ይክፈቱ።", "Record a meeting or a lesson, or open a sound file."],
  whoText: ["ከሁለት ሰው በላይ የሚናገሩበትን ቅጂ ይምረጡ። የእያንዳንዱ ሰው ንግግር በቀለም ይለያል፤ ስም ይሰጡታል። ሁሉም በዚህ መሣሪያ ላይ ይሠራል።", "Pick a recording where two or more people talk. Each person gets a colour, and you give them a name. It all happens on this device."],
  person: ["ሰው {n}", "Person {n}"], voHow: ["ስንት ሰው ይናገራል?", "How many people talk?"], voAuto: ["ራሱ ይቁጠር", "Find out"], voWork: ["ድምፆቹን በመለየት ላይ…", "Listening to the voices…"], voStop: ["አቁም", "Stop"], voStart: ["ድምፆቹን ለይ", "Tell the voices apart"], voFound: ["{n} ሰዎች ተለይተዋል። ድምፃቸውን ሰምተው ስም ይስጧቸው።", "{n} people found. Hear each one and give them a name."], voOne: ["አንድ ሰው ብቻ ነው የተሰማው። ሁለት ከሆኑ ቁጥሩን ይምረጡ።", "Only one person was heard. If there are more, choose how many."], voName: ["ስም", "Name"], voHear: ["ድምፁን ስማ", "Hear this person"], voShare: ["ከንግግሩ {n}%", "{n}% of the talking"], voSee: ["ጽሑፉን አሳይ", "See the text"], voUndo: ["ስሞቹን አንሳ", "Take the names out"], voLimit: ["እየተደራረቡ ሲናገሩ፣ በጣም አጭር ቃል ሲሆን ወይም ድምፃቸው ሲመሳሰል ሊሳሳት ይችላል። በጽሑፉ ላይ ስሙን ነክተው ያስተካክሉ።", "It can be wrong when people talk over each other, say only a word, or sound alike. Tap a name in the text to put it right."], voWho: ["ይህን ማን ተናገረ?", "Who said this?"], voNew: ["ሌላ ሰው", "Someone else"], voRename: ["የዚህ ሰው ስም", "This person's name"], voNoSound: ["ድምፁ ስለሌለ መለየት አይቻልም።", "There is no sound kept, so the voices cannot be told apart."], nextStep: ["ቀጥሎ", "What next"],
  size: ["የፊደል መጠን", "Text size"],
  eMic: ["ማይክሮፎን አልተፈቀደም። በቅንብር ውስጥ ይፍቀዱለት።", "The microphone is not allowed. Allow it for this app in your browser or phone settings."],
  eNoMic: ["ማይክሮፎን አልተገኘም።", "No microphone was found."],
  eNet: ["ግንኙነት ተቋርጧል። የወረደው ተቀምጧል፤ ሲመለስ ይቀጥሉ።", "The connection dropped. What arrived is saved; continue when you are back online."],
  eDamaged: ["ፋይሉ ተበላሽቷል። እንደገና ይሞክሩ።", "The file is damaged. Please try again."], eUnknown: ["ይህ የድምፅ ቋንቋ ፋይል አይደለም፣ ወይም የሌላ ስሪት ነው።", "This is not a Dimts language file, or it is for another version."],
  eFormat: ["ይህን ፋይል መክፈት አልተቻለም። ድምፅ ወይም ቪዲዮ መሆኑን ያረጋግጡ።", "This file could not be opened. Check that it is a sound or video file."],
  eFull: ["በመሣሪያው ላይ ቦታ የለም። የቆዩ ቅጂዎችን ይሰርዙ።", "This device is out of space. Delete some old recordings."],
  eOther: ["አልተሳካም፦ {t}", "That did not work: {t}"],
  kDictation: ["በድምፅ የተጻፈ", "Dictation"], kRecording: ["ቅጂ", "Recording"], kImport: ["ፋይል", "File"], speech: ["የንግግር ቋንቋ", "Spoken language"],
  play: ["አጫውት", "Play"], version: ["ስሪት", "Version"],
  close: ["ዝጋ", "Close"], more: ["ተጨማሪ", "More"], sections: ["ክፍሎች", "Sections"], view: ["ዕይታ", "View"],
  morning: ["እንደምን አደሩ", "Good morning"], afternoon: ["እንደምን ዋሉ", "Good afternoon"], evening: ["እንደምን አመሹ", "Good evening"],
  slogan: ["ይናገሩ። ይጻፋል።", "Speak. It writes."], showTitle: ["በየቀኑ የሚጠቅሙ ስድስት ነገሮች", "Six things it does for you"],
  tapTalk: ["ነክተው ይናገሩ", "Tap and talk"], paused: ["ለጊዜው ቆሟል", "Paused"], recordReady: ["ለመቅዳት ዝግጁ", "Ready to record"],
  tipMark: ["አስፈላጊ ሲሆን ምልክት ያድርጉ", "Mark a moment that matters"], tipTap: ["በኋላ ዓረፍተ ነገሩን ነክተው ያዳምጡ", "Later, tap a sentence to hear it again"],
  mark: ["ምልክት", "Mark"], marked: ["{t} ላይ ምልክት ተደርጓል", "Marked at {t}"], marks: ["ምልክት የተደረገባቸው", "Marked moments"], savedLibrary: ["በማህደር ውስጥ ተቀምጧል", "Saved in the library"],
  sureClear: ["ገጹ ይጥፋ?", "Clear the page?"], sureDeleteSub: ["መመለስ አይቻልም።", "It cannot be brought back."], sureForm: ["ቅጹና {n} መልሶቹ ይሰረዙ?", "Delete the form and its {n} entries?"],
  colors: ["ቀለም", "Colours"], night: ["ነጭ በጥቁር", "White on black"], sun: ["ጥቁር በቢጫ", "Black on yellow"], paper: ["ጥቁር በነጭ", "Black on white"],
  note: ["ማስታወሻ", "Notes"], noteHint: ["እዚህ ይጻፉ…", "Write here…"], noteAgain: ["ማስታወሻው ከጽሑፉ እንደገና ይዘጋጅ?", "Make the notes again from the text?"], noteAgainSub: ["ያደረጓቸው ለውጦች ይጠፋሉ።", "Your changes to the notes will be lost."], noteAgainYes: ["እንደገና አዘጋጅ", "Make again"],
  mTools: ["ማስተካከያ", "Formatting"], mHead: ["ንዑስ ርዕስ", "Heading"], mBold: ["ደማቅ", "Bold"], mItalic: ["ያጋደለ", "Italic"], mMark: ["አቅልም", "Highlight"], mList: ["ዝርዝር", "List"], mTask: ["የሥራ ዝርዝር", "Checklist"], mQuote: ["ጥቅስ", "Quote"], mUndo: ["መልስ", "Undo"],
  pin: ["ከላይ አስቀምጥ", "Pin to the top"], unpin: ["ከላይ አንሳ", "Unpin"], pinned: ["ከላይ የተቀመጡ", "Pinned"], fRecordings: ["ቅጂዎች", "Recordings"], fFiles: ["ፋይሎች", "Files"], fNotes: ["ጽሑፎች", "Notes"],
  today: ["ዛሬ", "Today"], yesterday: ["ትናንት", "Yesterday"], week: ["በዚህ ሳምንት", "This week"],
  emptyTitle: ["ማህደርዎ ባዶ ነው", "Nothing here yet"], nothingFoundSub: ["ሌላ ቃል ይሞክሩ። የቃሉ መጀመሪያ ብቻም ይበቃል።", "Try another word. Just the start of it is enough."], nothingHere: ["እዚህ ምንም የለም", "Nothing of this kind"], nothingHereSub: ["ሌላ ክፍል ይምረጡ።", "Choose another filter above."],
  noSpeechSub: ["ማይክሮፎኑን ወደ ተናጋሪው ያቅርቡ፣ ወይም የንግግር ቋንቋውን ያረጋግጡ።", "Bring the microphone closer, or check the spoken language."],
  fixAll: ["በሌሎች {n} ቦታዎችም ይስተካከል?", "Fix it in {n} other places too?"], fixAllYes: ["ሁሉንም አስተካክል", "Fix all"],
  againIn: ["በ{n} እንደገና ጻፍ", "Write it out again in {n}"], againSub: ["የአሁኑን ጽሑፍ ይተካል", "Replaces the text there is now"],
  shareText: ["እንደ መልእክት ላክ", "Send as a message"], shareSub: ["ለTelegram፣ WhatsApp፣ SMS", "For Telegram, WhatsApp, SMS"], copySub: ["በWord ወይም በGoogle Docs ውስጥ ቅርጹን ይይዛል", "Keeps its formatting in Word and Google Docs"], asFile: ["እንደ ፋይል", "As a file"], fileMd: ["ማስታወሻ በMarkdown", "Notes as Markdown"], filePage: ["ለማተም ወይም ለWord", "To print or open in Word"],
  position: ["ቦታ", "Position"], back10: ["10 ሰከንድ ወደ ኋላ", "Back 10 seconds"], on10: ["10 ሰከንድ ወደ ፊት", "Forward 10 seconds"], speed: ["ፍጥነት", "Speed"], subsSub: ["ቪዲዮዎን በሚያርሙበት መተግበሪያ ወይም በYouTube ላይ የ.srt ፋይሉን ይጨምሩ።", "Add the .srt file in your video editor or on YouTube."],
  speechSub: ["መተግበሪያው የሚሰማው ቋንቋ", "The language the app listens for"], moreLangs: ["ተጨማሪ ቋንቋዎች", "More languages"], ready: ["{n} ዝግጁ ነው", "{n} is ready"], removeLang: ["{n} ይወገድ?", "Remove {n}?"], removeLangSub: ["እንደገና ለመጠቀም {n} ሜባ ማውረድ ያስፈልጋል።", "To use it again, {n} MB must be downloaded."],
  formsTitle: ["የመስክ ሥራ በድምፅ", "Field work by voice"], templates: ["ዝግጁ ቅጾች", "Ready-made forms"], tFarm: ["ግብርና", "Farming"], tHealth: ["ጤና", "Health"], tHouse: ["ጥናት", "Survey"], tAttend: ["ስብሰባ", "Meeting"], editForm: ["ቅጹን አስተካክል", "Edit the form"], editEntry: ["መልስ ማስተካከል", "Editing an entry"], moveUp: ["ወደ ላይ", "Move up"], moveDown: ["ወደ ታች", "Move down"],
  appearance: ["ገጽታ", "Appearance"], themeAuto: ["እንደ ስልኩ", "Like the device"], themeLight: ["ብሩህ", "Light"], themeDark: ["ጨለማ", "Dark"], myWordsHint: ["አልማዝ\nሆሳዕና\nፕሮጀክት", "Almaz\nHosaena\nIrrigation"],
  backup: ["ቅጂ ማስቀመጥ", "Backup"], backupSub: ["ሁሉንም በአንድ ፋይል፤ ስልክ ቢቀየር ወይም ቢጠፋ ይመለሳል።", "Everything in one file, for a new or a lost phone."], backupSound: ["ድምፁንም ጨምር", "Include the sound"], backupSoundSub: ["በሰዓት 29 ሜባ ያህል", "About 29 MB per hour"], backupSave: ["ቅጂ አስቀምጥ", "Save a backup"], backupRestore: ["ከቅጂ መልስ", "Restore"], restored: ["{n} ጽሑፎችና {f} ቅጾች ተመልሰዋል", "{n} texts and {f} forms are back"], space: ["{n} ጽሑፎች · መተግበሪያው {m} ሜባ ይዟል", "{n} texts · the app uses {m} MB"],
  updates: ["ዝማኔ", "Updates"], autoUpdate: ["ራሱን ያዘምን", "Update by itself"], autoUpdateSub: ["ሥራ ላይ በማይሆኑበት ጊዜ", "When you are not in the middle of something"], checkUpdate: ["አዲስ ስሪት", "New version"], check: ["ፈልግ", "Check"], checking: ["እየፈለገ ነው…", "Checking…"], checked: ["የተፈለገው {t}", "Checked {t}"], upToDate: ["አዲሱ ስሪት ነው ያለዎት።", "You have the newest version."],
  updateReady: ["አዲስ ስሪት ዝግጁ ነው", "A new version is ready"], updateNew: ["አዲስ ስሪት ወጥቷል", "There is a new version"], updateRestart: ["አሁን ጀምር", "Start it now"], updateGet: ["አዘምን (1.5 ሜባ)", "Update (1.5 MB)"], whatsNew: ["ምን አዲስ ነገር አለ", "What's new"],
  about: ["ስለ መተግበሪያው", "About"], tour: ["መተግበሪያው ምን ይሠራል?", "What it can do"], source: ["ምንጭ ኮድ", "Source code"],
  tourDictate: ["ይናገሩ፣ ያስተካክሉ፣ ይላኩ። በፊደል መጻፍ ሳያስቸግር።", "Talk, fix a word, send. No hunting for letters."], tourFile: ["ረጅም የድምፅ መልእክት በጽሑፍ ያንብቡ፣ ከወር በኋላም ይፈልጉት።", "Read a long voice message instead of playing it, and find it again next month."], tourRecord: ["ትምህርትን ወይም ስብከትን ይቅዱ፤ ዓረፍተ ነገር ሲነኩ ያንን ጊዜ ያሰማል።", "Record a lecture or a sermon. Tap a sentence to hear that moment."], tourSubs: ["ለቪዲዮዎ ጊዜውን የጠበቀ ጽሑፍ።", "Captions for your video, timed to the words."], tourForms: ["የዳሰሳ ቅጾችን በድምፅ ይሙሉ፤ ወደ Excel ያውጡ።", "Fill in surveys by speaking, then open them in Excel."], tourCaptions: ["ለመስማት ለተቸገሩ ንግግሩን በትልቅ ፊደል ያሳያል።", "Shows what is said in large letters, for people who are deaf or hard of hearing."],
  factNet: ["ኢንተርኔት ከወረደ በኋላ", "internet needed after the download"], factSent: ["ከመሣሪያዎ የሚወጣ ድምፅ", "seconds of your voice sent anywhere"], factSize: ["ሜባ፣ አንድ ጊዜ ብቻ", "MB, once"],
  eBusy: ["ሌላ ነገር እያዳመጠ ነው። መጀመሪያ ያንን ያቁሙ።", "The microphone is in use. Stop that first."], eLang: ["በሌላ ቋንቋ ፋይል እየተጻፈ ነው። ሲያልቅ ይሞክሩ።", "A file is being written out in another language. Try again when it is done."], eBackup: ["ይህ የDimts ቅጂ ፋይል አይደለም።", "This is not a Dimts backup file."],
  talk: ["ተናገር", "Talk"], translate: ["ተርጉም", "Translate"], translateTo: ["ወደ የትኛው ቋንቋ ይተርጎም?", "Translate into"], original: ["ዋናው ጽሑፍ", "Original"], translating: ["እየተረጎመ ነው…", "Translating…"], translation: ["ትርጉም", "Translation"],
  trOffline: ["ኢንተርኔት የለም። ለመተርጎም ግንኙነት ያስፈልጋል፤ ሲገናኙ ራሱ ይበራል።", "You are offline. Translating needs the internet, and turns on by itself when you are connected."],
  trBusy: ["የትርጉም አገልግሎቱ አሁን አይመልስም። ትንሽ ቆይተው ይሞክሩ።", "The translation service is not answering. Try again in a little while."],
  trNote: ["የሚተረጎመው ጽሑፍ ብቻ ወደ {n} ይላካል፤ ድምፁ አይላክም። ስሞችን፣ ቁጥሮችንና ሰዓቶችን ያረጋግጡ።", "Only this text is sent to {n}, never the sound. Check names, numbers and hours."],
  trStale: ["ከተተረጎመ በኋላ ጽሑፉ ተለውጧል።", "The text was changed after it was translated."], trAgain: ["እንደገና ተርጉም", "Translate again"], trRemove: ["ትርጉሙን አስወግድ", "Remove this translation"], trPut: ["ከጽሑፉ ሥር ጨምር", "Add below the text"], trSub: ["ወደ አማርኛ፣ ኦሮምኛ፣ ትግርኛ፣ እንግሊዝኛና ሌሎችም", "Into Amharic, Afaan Oromo, Tigrinya, English and more"],
} satisfies Record<string, [string, string]>;

export type Key = keyof typeof T;
/** What a language has no words for yet is shown in English. */
const MORE: Record<"om" | "ti", Partial<Record<Key, string>>> = { om, ti };
export const UI = [["en", "English"], ["am", "አማርኛ"], ["om", "Afaan Oromoo"], ["ti", "ትግርኛ"]] as const;
/** For texts that come with content (release notes, forms): the app's language, or English. */
export const pick = <V>(o: { en: V } & Partial<Record<"am" | "om" | "ti", V>>): V => o[state.prefs.ui] ?? o.en;
export function t(k: Key, v: Record<string, string | number> = {}): string {
  const ui = state.prefs.ui, s: string = (ui === "om" || ui === "ti" ? MORE[ui][k] : undefined) ?? T[k][ui === "am" ? 0 : 1];
  return s.replace(/\{(\w)\}/g, (_, n) => String(v[n] ?? ""));
}
export function explain(e: unknown): string {
  const x = e as Error, m = x?.message || String(e);
  if (x?.name === "NotAllowedError" || x?.name === "SecurityError") return t("eMic");
  if (x?.name === "NotFoundError" || x?.name === "NotSupportedError" || x?.name === "NotReadableError") return t("eNoMic");
  if (m === "network" || m === "Failed to fetch" || m === "Load failed" || /network|NetworkError/i.test(m)) return t("eNet");
  if (m === "damaged") return t("eDamaged");
  if (m === "unknown pack") return t("eUnknown");
  if (m === "offline") return t("trOffline");
  if (m === "service") return t("trBusy");
  if (m === "busy") return t("eLang");
  if (m === "backup") return t("eBackup");
  if (m === "formfile") return t("eForm");
  if (m === "photo") return t("ePhoto");
  if (m === "placeNo") return t("ePlaceNo");
  if (m === "placeNone") return t("ePlace");
  if (m === "format") return t("eFormat");
  if (m === "full") return t("eFull");
  return t("eOther", { t: m });
}
const place = (et = ethiopian()) => ({ en: "en-GB", am: "am-ET", om: "om-ET", ti: "ti-ET" })[state.prefs.ui] + (et ? "-u-ca-ethiopic" : "-u-ca-gregory");
/** 9:00 is three in the morning: the hours of Ethiopia begin at sunrise and at sunset. */
export function clock(ms: number, et = ethiopian()): string {
  const d = new Date(ms), h = d.getHours(), min = String(d.getMinutes()).padStart(2, "0");
  return et ? `${(h + 5) % 12 + 1}:${min} ${t(h < 6 ? "etNight" : h < 12 ? "etMorning" : h < 18 ? "etAfternoon" : "etEvening")}` : `${h}:${min}`;
}
export function day(ms: number, time = true, et = ethiopian()): string {
  return new Date(ms).toLocaleDateString(place(et), { day: "numeric", month: "short" }) + (time ? ", " + clock(ms, et) : "");
}
/** Time of a reminder: today, tomorrow, a weekday, then the date. */
export function whenText(ms: number, repeat = "", et = ethiopian()): string {
  const d = new Date(ms), n = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 864e5);
  const name = d.toLocaleDateString(place(et), { weekday: "long" });
  if (repeat) return (repeat === "daily" ? t("everyDay") : t("everyWeek", { d: name })) + ", " + clock(ms, et);
  return (days === 0 ? t("today") : days === 1 ? t("tomorrow") : days > 1 && days < 7 ? name : day(ms, false, et)) + ", " + clock(ms, et);
}
say.when = (at, repeat) => whenText(at, repeat);
/** Heading for things of the same time: today, yesterday, this week, then the month. */
export function group(ms: number): string {
  const d = new Date(ms), n = new Date(), days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 864e5);
  return days <= 0 ? t("today") : days === 1 ? t("yesterday") : days < 7 ? t("week") : d.toLocaleString(place(), { month: "long", year: "numeric" });
}
