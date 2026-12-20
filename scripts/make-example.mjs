// Writes the made-up chat that visitors can try. Aarav and Meera are invented, and the photos are drawings.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
let seed = 41; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), pick = (a) => a[Math.floor(rnd() * a.length)];
const A = 'Aarav Deshmukh', B = 'Meera Kulkarni';
const FOOD = ['poha', 'misal pav', 'masala dosa', 'pav bhaji', 'momos', 'rajma chawal', 'vada pav', 'biryani', 'sabudana khichdi', 'thalipeeth', 'cold coffee', 'mango ice cream'];
const PLACE = ['FC Road', 'Sinhagad', 'Koregaon Park', 'the old bookshop', 'Lonavala', 'that café near the station', 'Pashan lake', 'Shaniwar Wada', 'Mahabaleshwar', 'the terrace'];
const WHO = ['Aai', 'Baba', 'Riya', 'Kabir', 'Neha', 'your manager', 'the neighbour aunty', 'Dadi', 'Ishaan'];
const DAY = ['Friday', 'Saturday', 'Sunday', 'tomorrow', 'next week', 'this weekend'];
const fill = (s) => s.replace('{food}', () => pick(FOOD)).replace('{place}', () => pick(PLACE)).replace('{who}', () => pick(WHO)).replace('{day}', () => pick(DAY)).replace('{n}', () => 2 + Math.floor(rnd() * 8));
// Small conversations. A line that starts with > is the other person answering.
const TALKS = `Uth gayi?|>haan bas abhi|>{n} alarms ke baad 🙈|Proud of you 😂
Khaana kha liya?|>Abhi nahi, meeting chal rahi hai|{food} bhej du?|>You are the best person I know|I know 😌
Guess who called today|>{who}?|Exactly. {n} minutes of advice about life|>And did you listen?|I said "haan ji" {n} times
{place} chalein {day}?|>Yes!! I was about to ask you the same thing|Great minds|>Hungry minds 😄
I made {food}|>And?|Let us say the kitchen has seen better days|>Photo bhejo 😂|Never
पाऊस सुरू झाला ☔|>इथे पण! खिडकीत बसून चहा पितेय|मला पण पाहिजे|>ये ना मग
Reached?|>Yes, just now. The cab driver played the same song {n} times|Which one?|>Our one ❤️
Meeting khatam?|>Finally. {who} asked one last question. Then {n} more|Come, I am outside with {food}|>Running down the stairs 🏃🏽‍♀️
तुम्हें पता है आज क्या हुआ?|>बताओ|बस में एक छोटी बच्ची ने मुझे अपना बिस्कुट दे दिया|>तुम्हारी शक्ल पर लिखा था कि भूख लगी है 😂|सच में लगी थी
I found your blue scarf|>Where??|Behind the sofa. With {n} hair ties and one earring|>Treasure 😍
Sleep now|>You sleep first|We have been saying this for {n} minutes|>Goodnight ❤️|Goodnight 🌙
Can you pick up some milk?|>Already did. Also {food}|Who told you about the {food}?|>Your face. This morning|Marry me
Ticket book ho gayi! 🚆|>Window seat?|Obviously. And {food} for the way|>This is why I keep you
Bad day|>Call?|In {n} minutes|>I am here. Take your time
आज आई विचारत होती तुझ्याबद्दल|>काय म्हणाली?|"ती बरी आहे ना? नीट जेवते ना?"|>सांग, {food} पाठवा म्हणावं 😄
Look at the moon right now|>Where? Oh. Wow|Same moon, {n} km apart|>Very filmy. But okay, nice 🌕
Your plant is dying|>Did you water it?|I spoke to it|>AARAV|Watering it now 🪴
{who} thinks we should learn to dance|>Why?|For the wedding in December|>We have {n} weeks and no talent|Perfect
What are you reading?|>The one you gave me. I am on chapter {n}|And?|>I am not crying, you are crying 🥹
सुनो|>बोलो|कुछ नहीं, बस ऐसे ही|>मुझे भी याद आ रही है
Did you lock the door?|>Yes|Did you check twice?|>I checked {n} times because I knew you would ask
Landed! Delhi is {n} degrees 🥶|>Jacket pehna?|It is in the suitcase|>And the suitcase is?|...still coming|>😂😂
{place} was so crowded today|>You went without me?|I went to buy your gift, so act surprised {day}|>What gift 👀|Nothing. Forget I said it
I think the cat next door likes me|>The cat likes the {food}|Let me have this`.split('\n').map((t) => t.split('|'));
const BIG = [
  [20, B, 'So this is your number. Hello, umbrella person ☔'], [20, A, 'Hello! I was hoping you would write. Did you get home dry?'], [20, B, 'Half dry. You gave me the bigger half of the umbrella.'],
  [62, A, 'सच कहूँ तो उस दिन जब हम पहली बार मिले थे, मुझे लगा था कि तुम मुझसे बात ही नहीं करोगी। बारिश हो रही थी, छाता एक ही था, और तुमने बिना कुछ कहे आधा छाता मेरी तरफ़ कर दिया। तब से आज तक हर बारिश में वही दिन याद आता है।'],
  [62, B, 'For the record, it was MY umbrella. But yes. Same. Every time it rains ❤️'],
  [118, B, 'I GOT THE JOB!!! 🎉🎉🎉'], [118, A, 'I KNEW IT. I told everyone in the office and nobody here even knows you. So proud of you. Dinner is on me, and so is dessert.'],
  [160, A, 'Happy Diwali! 🪔 Aai has sent you a box of chakli. She has sent me nothing.'], [160, B, 'शुभ दीपावली! 🪔 सांग आईला, चकली एकदम मस्त झालीये. तुझ्यासाठी दोन ठेवल्या आहेत.'],
  [205, A, 'Happy birthday, Meera 🎂 I wanted to write something clever, but the truth is simple. My days are better because you are in them. Thank you for the tea, the bad jokes and the good silences. I will see you at seven. Wear comfortable shoes.'],
  [205, B, 'I am reading this in the middle of a meeting and smiling like a fool. Thank you. Why comfortable shoes?'],
  [262, B, 'I am sorry about last night. I was tired and I said it badly. You were right about the house. Can we talk when you are home?'], [262, A, 'I am sorry too. I should have called first. Coming home early, with ice cream. Both flavours.'],
  [300, A, 'We got the keys!!! 🗝️ Come quickly, I do not want to open the door without you.'], [300, B, 'Leaving now. Do NOT open it. Do not even look through the window.'],
  [352, B, 'One year of you 🥰 I went back and read our first messages. "Hello, umbrella person." We were so polite!'], [352, A, 'Happy anniversary ❤️ Someone should print these. Imagine reading them when we are seventy.'], [352, B, 'You will need bigger letters by then 😄'],
];
const CAPTION = ['', 'Look at this view!', 'हमारी वाली जगह 🌅', 'Wish you were here', '', 'From the terrace just now', 'सकाळची पहिली चहा इथेच ☕'];
const photos = readdirSync('samples/photos').filter((f) => f.endsWith('.jpg')).sort(), files = {}, lines = [], two = (x) => String(x).padStart(2, '0');
let t = 0, n = 0;
const stamp = () => { const d = new Date(t), h = d.getUTCHours(); return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${h % 12 || 12}:${two(d.getUTCMinutes())} ${h < 12 ? 'am' : 'pm'} - `; };
const say = (who, s) => { lines.push(`${stamp()}${who}: ${s}`); t += 1000 * (20 + rnd() * 150); };
let last = null; const recent = [];
for (let day = 20; day <= 352; day++) {
  t = Date.UTC(2024, 5, 1 + day, 8 + Math.floor(rnd() * 3), Math.floor(rnd() * 60));
  const big = BIG.filter(([d]) => d === day);
  for (const [, who, s] of big) say(who, s);
  if (!big.length && rnd() < 0.2) continue;
  for (let k = 0, many = 1 + Math.floor(rnd() * 2); k < many; k++) {
    do last = pick(TALKS); while (recent.includes(last)); recent.push(last); if (recent.length > 9) recent.shift();
    t += 3.6e6 * (1 + rnd() * 4); const starts = rnd() < 0.5 ? A : B;
    for (const line of last) say(line[0] === '>' ? (starts === A ? B : A) : starts, fill(line.replace(/^>/, '')));
  }
  if (day % 11 === 5) { const d = new Date(t), name = `IMG-${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}-WA${String(++n).padStart(4, '0')}.jpg`, c = CAPTION[n % CAPTION.length]; files[name] = [new Uint8Array(readFileSync(`samples/photos/${photos[n % photos.length]}`)), { level: 0 }]; say(rnd() < 0.5 ? A : B, `‎${name} (file attached)${c ? '\n' + c : ''}`); }
}
files[`WhatsApp Chat with ${B}.txt`] = strToU8(lines.join('\n'));
writeFileSync('public/example-chat.zip', zipSync(files)); console.log(lines.length, 'messages', n, 'photos');
