/* Understanding what someone wrote, in English, Hindi or Hinglish, with no AI service. Words map to ideas; ideas decide the answer. */
export type Lang = "en" | "hi" | "hl";

const IDEAS: Record<string, string> = {
  greet: "hi hello hey hii hlo helo namaste namaskar नमस्ते नमस्कार हैलो हेलो good_morning good_evening good_afternoon",
  thanks: "thanks thank thankyou thx ty shukriya dhanyavad dhanyawad धन्यवाद शुक्रिया",
  bye: "bye goodbye alvida अलविदा see_you",
  yes: "yes yeah yep yup sure haan han haa ji हाँ हां जी okay ok theek ठीक please_do go_ahead",
  no: "no nope nah nahi nahin नहीं not_really no_thanks",
  honey: "honey honeys shahad shehad shahed sehad madhu शहद मधु",
  ghee: "ghee ghi घी",
  combo: "combo combos combination combinations pair pairs bundle bundles कॉम्बो",
  pantry: "oil mustard jaggery gud गुड़ spices spice masala मसाले तेल",
  want: "buy purchase want need get looking chahiye chaiye चाहिए lena leni kharidna kharidni खरीदना लेना order_some mangwana मंगवाना",
  explore: "products product items catalogue catalog collection range everything dikhao dikhaiye dikha दिखाओ दिखाइए show browse explore what_do_you_sell what_do_you_have kya_kya क्या_क्या varieties types",
  choose: "choose suggest recommend recommendation suggestion best better confused which kaunsa konsa kaun_sa kaunsi कौनसा कौनसी कौन_सा कौन_सी sujhav सुझाव help_me_choose accha अच्छा sweet something kuch कुछ pick",
  compare: "compare comparison difference vs versus between farak fark antar फर्क अंतर तुलना",
  price: "price prices pricing cost costs rate rates how_much kitna kitne kitni कितना कितने कितनी daam दाम keemat kimat कीमत mrp मूल्य",
  cheap: "cheap cheapest cheaper affordable sasta saste sasti सस्ता सस्ती सस्ते lowest economical",
  premium: "premium costly expensive luxury rarest rare special",
  stock: "available availability stock uplabdh उपलब्ध milega मिलेगा in_stock restock",
  add: "add daalo dalo daal डालो जोड़ो jodo put",
  cart: "cart basket bag my_total total_amount कार्ट",
  checkout: "checkout check_out place_order how_to_order order_kaise ऑर्डर_कैसे kaise_order kaise_kharide buy_now",
  problem: "problem issue error failed failing stuck unable not_working cant can't dikkat दिक्कत समस्या nahi_ho_raha नहीं_हो_रहा",
  coupon: "coupon coupons offer offers discount discounts deal deals promo sale कूपन ऑफर छूट डिस्काउंट",
  track: "track tracking trace status whereabouts ट्रैक_करना ट्रैक where_is kahan kaha kidhar कहाँ कहां parcel package shipped dispatched",
  order: "order orders ऑर्डर आर्डर",
  mine: "my mine mera meri mere मेरा मेरी मेरे i_ordered",
  cancel: "cancel cancellation cancelled radd रद्द कैंसल कैंसिल",
  change: "change modify edit update badalna बदलना wrong_address",
  refund: "refund refunds money_back paisa_wapas पैसे_वापस रिफंड",
  returns: "return returns exchange replace replacement wapas वापस वापसी",
  damage: "broken damaged damage leaking leaked leak cracked crack missing tuta toota tooti टूटा टूटी टूट spilled wrong_item wrong_product",
  delivery: "deliver delivery delivered delivering shipping ship shipment डिलीवरी bhejte pincode pin_code courier",
  time: "long days day kab कब din दिन when fast quickly soon",
  pay: "payment payments pay paying upi card cards netbanking paytm gpay phonepe भुगतान पेमेंट",
  cod: "cod cash कैश cash_on_delivery",
  purity: "pure purity real asli fake lab labs test tested testing report reports adulterated adulteration शुद्ध shuddh shudh nakli नकली असली मिलावट milawat certified certificate certification organic nmr unheated raw_or",
  health: "health healthy benefits benefit cure cures cured treat treatment disease diabetes diabetic cough cold immunity cholesterol pregnancy pregnant allergy allergic fayda fayde फायदा फायदे बीमारी इलाज खांसी khansi sardi सर्दी मधुमेह doctor medicine acne fever infection sugar_patient sugar_patients blood_sugar sugar_level sugar_ke has_sugar skin hair acidity digestion weight_loss lose_weight wajan वजन bp ulcer asthma heart kidney cancer",
  baby: "baby babies infant infants toddler newborn bachcha baccha bacche bachche bacho बच्चा बच्चे बच्चों शिशु child children kid kids year_old month_old months_old",
  ingredients: "ingredients ingredient contains contain preservative preservatives additives सामग्री made_of sugar_added added_sugar",
  storage: "store storage fridge refrigerate refrigerator रखें rakhe rakhna rakhu रखना keep_it",
  crystal: "crystallise crystallize crystallised crystallized crystals solid hardened grainy jam_gaya जम जमा jamna जमना frozen",
  shelf: "shelf expiry expire expires expired best_before validity एक्सपायरी shelf_life",
  origin: "origin source sourced sourcing where_from comes_from kahan_se कहाँ_से कहां_से region",
  size: "size sizes packaging grams weight साइज quantity_options",
  gift: "gift gifts gifting present diwali rakhi wedding festive hamper birthday anniversary housewarming gift_box गिफ्ट तोहफा उपहार tohfa",
  bulk: "bulk wholesale corporate b2b distributor reseller dealership थोक thok",
  human: "human person agent representative executive someone insaan इंसान customer_care talk_to_support real_person call_me phone_number contact_number contact_you contact helpline whatsapp email_id baat_karni बात_करनी",
  club: "subscription subscribe membership member club monthly_plan",
  recipe: "recipe recipes रेसिपी dish dishes",
  invoice: "invoice bill gst बिल receipt",
  tea: "tea chai चाय coffee कॉफी", milk: "milk doodh dudh दूध", cook: "cook cooking khana खाना baking bake marinade dessert desserts salad kitchen", bread: "toast bread roti paratha breakfast nashta नाश्ता spread curd dahi दही yogurt pancakes", daily: "daily everyday regular roz rozana रोज़ रोज family general",
  light: "light mild halka halki हल्का हल्की floral delicate subtle pale", dark: "dark strong bold intense gehra गहरा rich thick gadha caramel herbal robust deep",
  bot: "bot robot chatbot mihi are_you_human are_you_real who_are_you kaun_ho कौन_हो an_ai are_you_ai",
  secret: "otp password cvv pin_number upi_pin पासवर्ड ओटीपी",
  angry: "worst terrible useless fraud cheated scam angry pathetic bakwas धोखा ठगी complaint complain शिकायत shikayat",
};
export type Idea = string;
/** Meanings that sit in the shape of a sentence rather than in one word. */
const SHAPES: [RegExp, Idea][] = [
  [/\bwhere\b.*\bfrom\b|\bcomes? from\b|kahan? (se|ka|ki)\b|कहा[ँं] (से|का|की)/, "origin"],
  [/how long .*(last|keep|stay|good)|go(es)? bad|spoil|kitne din (chal|tik)|kharab ho|कितने दिन (चल|टिक)/, "shelf"],
  [/how .*(place|make|do|can|to).*\border\b|order (kaise|kese) |ऑर्डर कैसे/, "checkout"],
  [/(paise|paisa|money|amount|पैसे).*(kat|cut|debit|deduct|कट)/, "pay"], [/(paise|paisa|money|amount|पैसे).*(kat|cut|debit|deduct|कट)/, "problem"],
  [/(parcel|order|delivery).*(kab|when|late|delay|nahi aaya|not (come|arrived|received|delivered))|not (yet )?(been )?delivered/, "track"],
  [/\b(a|any|your|offline|physical|nearest|retail) (store|shop|outlet|showroom)\b|\b(store|shop|outlet) (in|near|address|location)\b|dukaan|dukan|दुकान/, "place"],
];

export const normal = (t: string) => t.normalize("NFKC").toLowerCase().replace(/\u093c/g, "").replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/[’`]/g, "'").replace(/(\d)\s*(gms?|grams?|g|ग्राम)\b/g, "$1g").replace(/(\d)\s*(kgs?|kilos?|किलो)(?=\s|$|[^\p{L}])/gu, "$1kg").replace(/[^\p{L}\p{M}\p{N}'₹+.%-]+/gu, " ").replace(/(?<!\d)[.%-]|[.%-](?!\d)/g, " ").replace(/\s+/g, " ").trim();

const WORD = new Map<string, string[]>();
const PHRASES: [string, string][] = [];
for (const [idea, list] of Object.entries(IDEAS)) {
  for (const raw of list.split(/\s+/)) {
    const w = raw.replace(/_/g, " ").replace(/\u093c/g, "");
    if (w.includes(" ")) PHRASES.push([w, idea]);
    else WORD.set(w, [...(WORD.get(w) ?? []), idea]);
  }
}
const LATIN = [...WORD.keys()].filter((w) => /^[a-z]{5,}$/.test(w));

/** How many single-letter slips apart two words are, giving up past `max`. */
export function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), before: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = prev; prev = row;
  }
  return prev[b.length];
}
// Everyday words that sit one slip from a keyword and must not be "corrected" into it.
const LEAVE = new Set("there their these those other after where would could should about money every great please today small large again still never under being thing think which while order older place plate pages trace truck share shape store story stock price prize basic crack track".split(" "));

export type Heard = { text: string; raw: string; words: string[]; ideas: Set<Idea>; lang: Lang; budget: number | null; size: string | null; quantity: number | null; orderNumber: string | null; phone: string | null; code: string | null; digits6: boolean };

/** Words that carry meaning we have no idea for. */
export const unknown = (h: Heard) => h.words.filter((w) => w.length > 2 && !/^\d/.test(w) && !WORD.has(w) && !DULL.has(w) && !HL.has(w) && !LATIN.some((k) => k[0] === w[0] && slips(w, k, 1) <= 1));

const HL = new Set("hai hain kya mujhe muje chahiye chaiye kaunsa konsa kitna kitne kitni mera meri mere aap ka ki ke ko se nahi nahin haan accha acha hoga karna karo dikhao batao bhai kaise kab kahan kaha lena leni mein liye wala wali sakta sakte raha rahi tak andar gaya gayi par ho hua hui ji paisa paise dete batao bhejo milta milega chalega yeh ye wo shahad sasta".split(" "));
const NUM: Record<string, number> = { one: 1, a: 1, ek: 1, एक: 1, two: 2, do: 2, दो: 2, three: 3, teen: 3, तीन: 3, four: 4, char: 4, चार: 4, five: 5, paanch: 5, पांच: 5, पाँच: 5 };

export function hear(raw: string, previous: Lang = "en"): Heard {
  const text = normal(raw.replace(/\S+@\S+|https?:\/\/\S+/g, " ")), words = text.split(" ").filter(Boolean), padded = ` ${text} `;
  const ideas = new Set<Idea>();
  for (const [p, idea] of PHRASES) if (padded.includes(` ${p} `)) ideas.add(idea);
  for (const w of words) {
    const hit = WORD.get(w) ?? WORD.get(w.replace(/'s$/, ""));
    if (hit) hit.forEach((i) => ideas.add(i));
    else if (/^[a-z]{5,}$/.test(w) && !LEAVE.has(w)) {
      const max = w.length >= 8 ? 2 : 1;
      const near = LATIN.find((k) => k[0] === w[0] && slips(w, k, max) <= max);
      if (near) WORD.get(near)!.forEach((i) => ideas.add(i));
    }
  }
  for (const [r, idea] of SHAPES) if (r.test(text)) ideas.add(idea);
  if (ideas.has("place")) ideas.delete("storage");
  if (/^(i |please )?(need |want )?(some )?help( me| please)?$|^madad( chahiye)?$|^मदद( चाहिए)?$/.test(text)) { ideas.clear(); ideas.add("greet"); }
  const deva = (raw.match(/[\u0900-\u097F]/g) ?? []).length;
  const hinglish = words.filter((w) => HL.has(w)).length;
  const lang: Lang = deva > 2 ? "hi" : hinglish >= 2 || (hinglish === 1 && words.length <= 4) ? "hl" : words.length <= 2 && previous !== "en" && !/^(hi|hello|hey)$/.test(text) ? previous : "en";

  const orderNumber = raw.toUpperCase().match(/\bMN\d{6}-[A-Z0-9]{6}\b/)?.[0] ?? null;
  const rest = orderNumber ? raw.toUpperCase().replace(orderNumber, " ") : raw;
  const phone = rest.replace(/(?<=\d)[\s-](?=\d)/g, "").match(/(?:\+?91|0)?([6-9]\d{9})\b/)?.[1] ?? null;
  const size = text.match(/\b(\d{2,4})g\b/)?.[0] ?? text.match(/\b(\d(?:\.\d)?)kg\b/)?.[0] ?? null;
  const money = text.replace(/,/g, "").match(/(?:₹|rs\.?|inr|rupees?|under|below|within|upto|up to|less than|max|budget(?: is| of)?|around)\s*(?:₹|rs\.?)?\s*(\d{2,6})(?!g|kg|\d)/) ?? text.match(/(\d{2,6})\s*(?:₹|rs|rupees?|rupaye|rupay|रुपये|रुपए|रूपये|रु|tak|तक|ke andar|के अंदर|se kam|से कम|bucks)/);
  const q = text.match(/\b(\d{1,2})\s*(?:x|jars?|bottles?|pcs|pieces?|packs?|units?|जार|डिब्बे|bottle)(?=\s|$)/) ?? (ideas.has("add") || ideas.has("want") ? text.match(/(?:^|\s)(\d{1,2})(?=\s|$)/) : null);
  const wordNumber = ideas.has("add") || ideas.has("want") || /\bjars?\b|जार/.test(text) ? words.map((w) => (w === "a" || w === "do" ? 0 : NUM[w] ?? 0)).find((n) => n > 0) : undefined;
  const doJar = /\bdo (jar|bottle|pack|chahiye|dabba)/.test(text) ? 2 : undefined;
  const code = raw.toUpperCase().match(/\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{4,24}\b/g)?.find((c) => c !== orderNumber && !/^MN\d{6}$/.test(c) && !/^\d+(G|GM|KG|ML|GMS|GRAMS)$/.test(c)) ?? (ideas.has("coupon") || /\bcode\b/.test(text) ? raw.match(/\b[A-Z][A-Z0-9]{3,23}\b/)?.[0] ?? null : null);
  return { text, raw, words, ideas, lang, budget: money ? Number(money[1]) * 100 : null, size, quantity: q ? Number(q[1]) : doJar ?? wordNumber ?? null, orderNumber, phone, code, digits6: /^\D*\d{6}\D*$/.test(raw) };
}

/** Compares two questions by the ideas and uncommon words they share: 0 is nothing, 1 is the same question. */
const DULL = new Set("a an the is are was do does did you your i we us our it this that of to in on for and or with have has can could would will be me my any please tell about how what when kya hai hain ka ki ke ko se mein aap mujhe any you there some all get got give very good really also just one ones let know want than then more most use used using क्या है हैं का की के को से में आप मुझे".split(" "));
const keys = (t: string) => { const h = hear(t); return new Set([...[...h.ideas].filter((i) => !["want", "greet", "yes", "no", "explore"].includes(i)).map((i) => "#" + i), ...h.words.filter((w) => !DULL.has(w) && !WORD.has(w) && w.length > 2).map((w) => w.replace(/(ing|ed|es|s)$/, ""))]); };
export function similar(question: string, known: string): number {
  const a = keys(question), b = keys(known);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const k of a) if (b.has(k) || (k[0] !== "#" && k.length > 4 && [...b].some((x) => x[0] !== "#" && slips(k, x, 1) <= 1))) shared++;
  return (2 * shared) / (a.size + b.size);
}
