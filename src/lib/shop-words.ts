/* Words for the shop's shelves and honeys that aren't kept in the admin: what a page is called in search results, a short
   introduction, and answers to what buyers ask. Say only what we can stand behind: no health benefits, no "best" or
   "purest", nothing about tests or places that hasn't been confirmed. Names, prices, sizes and stock come from the admin. */

export type Answer = [question: string, answer: string];
export type Shelf = { title: string; description: string; h1?: string; lead?: string; heading: string; text: string[]; faq: Answer[] };

export const SHELVES: Record<string, Shelf> = {
  honey: {
    title: "Buy Pure Raw Honey Online in India",
    description: "Four honeys to choose by taste: pale Kashmiri Acacia, dark Jamun, thick Sidr and wild Sundarban. 150 g to 1 kg, delivered across India.",
    heading: "Choosing a honey by taste",
    text: [
      "Honey takes its colour and flavour from the flowers the bees visited, so no two of these jars taste alike. If you like a mild honey that melts into tea, start with Kashmiri Acacia. If most honey is too sweet for you, try Jamun or Sundarban, which are darker and less sugary on the tongue. If you eat honey from the spoon, Sidr is the thick, buttery one.",
      "Not sure yet? The 150 g jars are made for trying, and The Big Basket holds one of each.",
    ],
    faq: [
      ["Which honey is best for tea?", "A light one, so you can still taste the tea. Kashmiri Acacia is the palest and mildest of our four. Let the cup cool a little before you stir it in."],
      ["Which honey is the least sweet?", "Jamun has a gentle bitterness at the end, and Sundarban has a faint savoury edge. Both suit people who find ordinary honey too sweet."],
      ["Why has my honey turned solid?", "Raw honey can crystallise with time and cool weather. It is natural and the honey is still good. Stand the closed jar in warm water and it will loosen."],
      ["Do you deliver across India?", "Yes, we deliver within India. The exact delivery cost, if there is any, is shown before you pay."],
    ],
  },
  monofloral: {
    title: "Monofloral Honey: Acacia, Jamun & Sidr",
    h1: "Monofloral Honey",
    lead: "Honey named after one flower: Kashmiri Acacia, Jamun and Sidr.",
    description: "Monofloral honey comes mostly from one kind of flower. Compare Kashmiri Acacia, Jamun and Sidr honey by colour, taste and use, and buy online in India.",
    heading: "What monofloral honey means",
    text: [
      "When one plant is in full bloom around the hive, most of the nectar comes from it, and the honey carries its character. That is monofloral honey. Multifloral honey comes from many flowers at once, and tastes of the mixture.",
      "The three here sit far apart: Acacia is pale and floral, Jamun is dark with caramel and a gentle bitterness, and Sidr is thick, golden and buttery.",
    ],
    faq: [
      ["Is monofloral honey better than multifloral?", "Not better, just more distinct. Choose monofloral when you want one clear flavour, and multifloral or forest honey when you like a more layered taste."],
      ["Does jamun honey taste of jamun?", "No. Bees make it from the flowers, not the fruit. Expect deep caramel, herbal notes and a gentle bitterness."],
    ],
  },
  "wild-forest": {
    title: "Wild Forest Honey from the Sundarbans",
    h1: "Wild Forest Honey",
    lead: "Dark honey from the mangrove forest of the Sundarbans.",
    description: "Wild forest honey from the Sundarbans: deep amber, thin to pour, with a faint savoury finish from mangrove nectar. Buy Sundarban honey online in India.",
    heading: "What makes forest honey different",
    text: [
      "Forest honey follows whatever is flowering in the wild that season. In the Sundarbans that means mangroves, which give a darker honey with a thinner pour and a slightly savoury end.",
      "It is good where a mild honey would get lost: with strong cheese, roasted nuts or black coffee.",
    ],
    faq: [
      ["Why is Sundarban honey thinner than other honey?", "A thin pour is part of its character. Honey from the humid mangrove forest is naturally looser than honey from dry places, so thinness alone doesn't tell you that something was added."],
      ["Is wild honey the same as raw honey?", "No. Wild tells you where the honey came from, and raw tells you how it was handled after harvest."],
    ],
  },
  combos: {
    title: "Honey Combos & Honey Gift Basket Online",
    description: "Honey combos that pair two of our raw honeys in 250 g or 500 g jars, and The Big Basket with all four. An easy honey gift, delivered across India.",
    heading: "Which pair to pick",
    text: [
      "Each pair puts two honeys side by side that taste nothing alike, so you learn quickly which one you reach for. Acacia and Sundarban are the furthest apart, light against wild. Sidr and Jamun are the richest together.",
      "Giving honey to someone whose taste you don't know? The Big Basket has a 150 g jar of all four.",
    ],
    faq: [
      ["Do combos cost less than separate jars?", "The price of each pack is shown beside the total of the same jars bought one by one, so you can see the difference before you add it."],
      ["What is a good honey gift?", "The Big Basket, because it holds all four honeys and nobody has to choose. For orders for an office or an event, write to us from the contact page."],
    ],
  },
  ghee: {
    title: "A2 Bilona Ghee & Pantry: Coming Soon",
    description: "A2 desi cow bilona ghee, wood-pressed mustard oil, jaggery and spices are on their way to MIDNATURE. See what is coming and ask to be told first.",
    heading: "What bilona ghee is",
    text: [
      "Most ghee is made by melting butter or cream. Bilona ghee takes the longer, older way: milk is set into curd, the curd is churned into butter, and the butter is then warmed slowly until it clears into ghee.",
      "None of our pantry is on sale yet. Press Notify me on anything below and we'll write to you once, when it arrives.",
    ],
    faq: [
      ["Can I buy MIDNATURE ghee now?", "Not yet. Leave your email under the ghee with Notify me, and we'll tell you when the first jars are ready."],
      ["What does A2 mean on a ghee label?", "It refers to A2 beta-casein, the type of milk protein associated with many Indian cow breeds. Ghee itself is almost all fat, so the word describes the milk it began with."],
    ],
  },
};

/** What people ask before they buy each honey. */
export const ASKED: Record<string, Answer[]> = {
  "kashmiri-acacia-raw-honey": [
    ["What does acacia honey taste like?", "Light, floral and delicately sweet. It is the mildest of our honeys, so it sweetens without taking over."],
    ["Why is acacia honey so pale?", "The nectar itself is light, so the honey stays pale and clear. Acacia honey is also slow to crystallise, which keeps it pourable for longer."],
    ["What is acacia honey best with?", "Tea, curd, warm toast and fruit: anything with a flavour you don't want to cover."],
  ],
  "sundarban-wild-forest-honey": [
    ["What does Sundarban honey taste like?", "Dark and less sugary than most, with a faint savoury finish from mangrove nectar."],
    ["Why is it thinner than other honey?", "Honey from the humid mangrove forest is naturally loose. A thin pour is part of its character and doesn't by itself mean anything was added."],
    ["What should I eat it with?", "Strong cheese, roasted nuts and black coffee."],
  ],
  "jamun-monofloral-raw-honey": [
    ["Does jamun honey taste like the fruit?", "No. The bees visit the flowers, long before the fruit. The honey is dark, with deep caramel, herbal notes and a gentle bitterness."],
    ["Is jamun honey suitable for people with diabetes?", "Honey is still sugar, whichever flower it comes from, and we make no medical claims for ours. Please ask your doctor before adding any honey to your diet."],
    ["How do I use jamun honey?", "In warm milk, marinades and dressings, where its bitterness balances the sweet."],
    ["Where is it from?", "We are still confirming the region and will publish it here once we are certain."],
  ],
  "sidr-reserve-raw-honey": [
    ["What is Sidr honey?", "Honey from the blossom of the Sidr tree, an old tree of the jujube family and a relative of the ber."],
    ["Why is Sidr honey so thick?", "It is naturally dense and buttery, and holds its shape on the spoon. Warmth loosens it."],
    ["How should I eat it?", "Plainly: on bread, with dates, or on its own. Its flavour is easy to lose in cooking."],
    ["Where is it from?", "We are still confirming the country and region and will publish them here once we are certain."],
  ],
};

/** The honey each recipe is written for, by its taste. */
export const RECIPE_HONEY: Record<string, string> = {
  "honey-glazed-dry-fruits": "sidr-reserve-raw-honey", "oat-pancakes-honey-drizzle": "kashmiri-acacia-raw-honey", "iced-honey-mint-green-tea": "kashmiri-acacia-raw-honey", "yogurt-wild-honey-parfait": "sundarban-wild-forest-honey",
  "haldi-honey-milk": "jamun-monofloral-raw-honey", "honey-lemon-dressing": "jamun-monofloral-raw-honey", "honey-chilli-paneer": "jamun-monofloral-raw-honey", "honey-ghee-toast": "kashmiri-acacia-raw-honey",
};

/** Our own photographs that carry meaning on a honey's page. */
export const PHOTO_ALT: Record<string, string> = {
  "/images/mangrove-dawn.jpg": "Mangrove forest at dawn, with roots standing in the tide",
  "/images/jamun-tree.jpg": "A leafy jamun tree in a dry field under a blue sky",
  "/images/jujube-branch.jpg": "Round fruit on a thorny jujube branch",
};
