// Writes invented chats for testing. Nobody in them is real.
// Usage: node scripts/make-sample.mjs <messages> <android|iphone> <out.zip> [photoFolder]
import { writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';

const [count, system, out, photoDir] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5]];
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), pick = (a) => a[Math.floor(rnd() * a.length)];
const A = 'Aarav Deshmukh', B = 'Meera Kulkarni';

export const HARD = [
  [A, 'श्रीमती जी, आपका स्वागत है! क्या हाल-चाल हैं? 😄'],
  [B, 'बहुत अच्छे! आज ऑफ़िस में प्रस्तुति थी, सबको पसंद आई। मैंने कहा था ना, उज्ज्वल भविष्य है मेरा 😎✨'],
  [A, 'विद्यार्थी, क्षत्रिय, ज्ञान, त्रिशूल, शृंगार, ह्रदय, ब्रह्मा, चिह्न, रुपया, रूप, द्वंद्व, पद्म, लक्ष्मी, कर्त्तव्य, र्‍हास'],
  [B, 'आई म्हणाली की दिवाळीला ये. तुझ्यासाठी पुरणपोळी करणार आहे! कुठल्या गाडीने येणार? सगळ्यांना भेटायचंय 🪔🥳'],
  [A, 'Haan yaar, ticket book kar diya. *Friday* raat ki train hai, _platform 4_ se. ₹1,240 lage 🚆'],
  [B, '👨‍👩‍👧‍👦👩🏽‍❤️‍👨🏻🇮🇳'],
  [B, '❤️'],
  [A, 'Family emoji 👨‍👩‍👧, flag 🇮🇳, skin tones 👍🏽 👋🏿 🙏🏼, hearts ❤️‍🔥 💕, keycap 1️⃣, and a technologist 👩🏽‍💻 in one line.'],
  [B, 'The map link: https://maps.example.com/place/Deccan+Gymkhana/@18.5167,73.8413,15z/data=averyveryverylongpartthatdoesnotbreakanywhereatall'],
  [A, 'सच कहूँ तो उस दिन जब हम पहली बार मिले थे, मुझे लगा था कि तुम मुझसे बात ही नहीं करोगी। बारिश हो रही थी, छाता एक ही था, और तुमने बिना कुछ कहे आधा छाता मेरी तरफ़ कर दिया। तब से आज तक हर बारिश में वही दिन याद आता है। शायद प्यार ऐसे ही शुरू होता है, बिना किसी बड़ी बात के, बस आधे छाते से। ☔'],
  [B, 'Café, naïve, Zürich, señorita, Łódź, Привет, Ελλάδα, © 2024, ™, 50 °C, ½, → ✓ ★'],
  [B, 'Okay now some it should admit it cannot print: வணக்கம் 你好 مرحبا'],
];
const LONG = Array.from({ length: 14 }, (_, i) => `${i + 1}. ${pick(['Remember the tiny tea stall near the station where we waited two hours for the rain to stop?', 'वो शाम जब हम बिना किसी प्लान के निकल गए थे और रास्ता ही भूल गए।', 'You laughed so much that the uncle at the next table started laughing too 😂', 'तू म्हणालास, "थोडं थांब, पाऊस थांबेल," आणि पाऊस थांबलाच नाही.'])}`).join('\n');
const CHAT = ['Good morning ☀️', 'Uth gayi?', 'haan bas abhi', 'chai pi li?', 'कहाँ हो?', 'On my way', '5 min 🙏', 'घर पहुँच गई', 'Miss you', 'मला पण 😊', 'hahaha 😂😂', 'Kal milte hain', 'Did you eat?', 'खाना खा लिया क्या?', 'Not yet, meeting chal rahi hai 😩', 'Okay call me when you are free', 'बस दो मिनट', 'Look at this', 'So pretty 😍', 'तुम भी ना 🙈', 'Goodnight ❤️', 'शुभ रात्रि 🌙', 'Reached home safely?', 'Yes yes, just now', 'मैं सोच रही थी कि इस बार छुट्टियों में पहाड़ों पर चलें, भीड़ से दूर, बस हम दोनों और ढेर सारी चाय।', 'That sounds perfect. Let me check the leave calendar tomorrow and we can book the tickets this weekend.', 'उद्या सकाळी लवकर उठायचं आहे, विसरू नकोस', '👍', '❤️', '😂', 'Haan', 'ok', 'Accha sun', 'bolo', 'kuch nahi', 'arre batao na', 'Happy birthday my love! 🎂🎉 आज का दिन तुम्हारा है'];

const photos = photoDir ? readdirSync(photoDir).filter((f) => /\.jpg$/.test(f)).sort() : [], files = {};
let t = Date.UTC(2023, 5, 17, 10, 4, 12); const lines = [], two = (x) => String(x).padStart(2, '0');
const put = (who, text, marks = '') => {
  const d = new Date(t), h = d.getUTCHours(), h12 = h % 12 || 12;
  lines.push(system === 'iphone'
    ? `${marks}[${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${two(d.getUTCFullYear() % 100)}, ${h12}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} ${h < 12 ? 'AM' : 'PM'}] ${who}: ${text}`
    : `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${h12}:${two(d.getUTCMinutes())} ${h < 12 ? 'am' : 'pm'} - ${who ? who + ': ' : ''}${text}`);
};
if (system === 'iphone') put(B, '‎Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.');
else put('', 'Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them. Learn more.');
let p = 0; const every = photos.length ? Math.max(3, Math.floor(count / Math.max(photos.length, +(process.argv[6] ?? photos.length)))) : 0, total = +(process.argv[6] ?? photos.length);
const photo = (who, caption) => {
  const d = new Date(t), src = photos[p % photos.length], stamp = `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}`;
  const name = system === 'iphone' ? `${String(p + 1).padStart(8, '0')}-PHOTO-${stamp}.jpg` : `IMG-${stamp}-WA${String(p + 1).padStart(4, '0')}.jpg`;
  files[name] = [new Uint8Array(readFileSync(`${photoDir}/${src}`)), { level: 0 }]; p++;
  if (system === 'iphone') put(who, `${caption ? caption + ' ' : ''}‎<attached: ${name}>`, '‎'); else put(who, `‎${name} (file attached)${caption ? '\n' + caption : ''}`);
};
for (let i = 0, who = A; i < count; i++) {
  t += rnd() < 0.06 ? 3.6e6 * (5 + rnd() * 30) : 1000 * (5 + rnd() * 200);
  if (rnd() < 0.55) who = who === A ? B : A;
  if (i < HARD.length) put(...HARD[i]);
  else if (i === HARD.length) put(B, LONG);
  else if (every && i % every === 2 && p < total) photo(who, pick(['', '', 'हमारी वाली जगह 🌅', 'Look at this view!']));
  else if (i % 211 === 60) put(who, system === 'iphone' ? '‎image omitted' : '<Media omitted>');
  else if (i % 307 === 25) put(who, system === 'iphone' ? '‎audio omitted' : 'PTT-20230617-WA0099.opus (file attached)');
  else if (i % 401 === 30) put(who, 'This message was deleted');
  else put(who, pick(CHAT));
}
files[system === 'iphone' ? '_chat.txt' : `WhatsApp Chat with ${B}.txt`] = strToU8(lines.join('\n'));
writeFileSync(out, zipSync(files));
console.log(out, count, 'messages', p, 'photos');
