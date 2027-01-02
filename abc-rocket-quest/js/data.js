(function (global) {
  const LETTERS = [
    { letter: "A", phonics: "Ah-ah-ah", word: "Apple", emoji: "🍎", color: "#FF4D6D", belly: "#FFE3EA", accent: "#FFD166" },
    { letter: "B", phonics: "Buh-buh-buh", word: "Ball", emoji: "⚽", color: "#FF8A3D", belly: "#FFE8D6", accent: "#FFE08A" },
    { letter: "C", phonics: "Cuh-cuh-cuh", word: "Cat", emoji: "🐱", color: "#FFD23F", belly: "#FFF6CC", accent: "#FF9F1C" },
    { letter: "D", phonics: "Duh-duh-duh", word: "Dog", emoji: "🐶", color: "#7ED957", belly: "#E9FFD8", accent: "#C8F59A" },
    { letter: "E", phonics: "Eh-eh-eh", word: "Elephant", emoji: "🐘", color: "#2EC4B6", belly: "#D9FFFB", accent: "#B8FFF6" },
    { letter: "F", phonics: "Fff-fff-fff", word: "Fish", emoji: "🐟", color: "#3D8BFF", belly: "#DCEBFF", accent: "#A9D0FF" },
    { letter: "G", phonics: "Guh-guh-guh", word: "Grapes", emoji: "🍇", color: "#7B61FF", belly: "#EEE9FF", accent: "#D4CBFF" },
    { letter: "H", phonics: "Huh-huh-huh", word: "Hat", emoji: "🎩", color: "#FF6BCB", belly: "#FFE6F6", accent: "#FFD0EE" },
    { letter: "I", phonics: "Ih-ih-ih", word: "Igloo", emoji: "🧊", color: "#FF5A36", belly: "#FFE6DF", accent: "#FFD0C4" },
    { letter: "J", phonics: "Juh-juh-juh", word: "Juice", emoji: "🧃", color: "#F4A261", belly: "#FFF0DC", accent: "#FFE0B8" },
    { letter: "K", phonics: "Kuh-kuh-kuh", word: "Kite", emoji: "🪁", color: "#2A9D8F", belly: "#D9F7F3", accent: "#B7F3EA" },
    { letter: "L", phonics: "Lll-lll-lll", word: "Lion", emoji: "🦁", color: "#4361EE", belly: "#E4E9FF", accent: "#C5D0FF" },
    { letter: "M", phonics: "Mmm-mmm-mmm", word: "Moon", emoji: "🌙", color: "#9B5DE5", belly: "#F3E8FF", accent: "#E4CCFF" },
    { letter: "N", phonics: "Nnn-nnn-nnn", word: "Nest", emoji: "🪺", color: "#00BBF9", belly: "#DDF7FF", accent: "#B8F0FF" },
    { letter: "O", phonics: "Oh-oh-oh", word: "Orange", emoji: "🍊", color: "#F15BB5", belly: "#FFE4F3", accent: "#FFD0EA" },
    { letter: "P", phonics: "Puh-puh-puh", word: "Pig", emoji: "🐷", color: "#F9C74F", belly: "#FFF8DC", accent: "#FFF1B8" },
    { letter: "Q", phonics: "Kwuh-kwuh-kwuh", word: "Queen", emoji: "👑", color: "#00C2A8", belly: "#D9FFF8", accent: "#B6FFF3" },
    { letter: "R", phonics: "Rrr-rrr-rrr", word: "Rainbow", emoji: "🌈", color: "#F72585", belly: "#FFE0EE", accent: "#FFC2DE" },
    { letter: "S", phonics: "Sss-sss-sss", word: "Sun", emoji: "☀️", color: "#4CC9F0", belly: "#E3F8FF", accent: "#C8F3FF" },
    { letter: "T", phonics: "Tuh-tuh-tuh", word: "Tree", emoji: "🌳", color: "#52B788", belly: "#E3F8EC", accent: "#C7F5DC" },
    { letter: "U", phonics: "Uh-uh-uh", word: "Umbrella", emoji: "☂️", color: "#FF9F1C", belly: "#FFF1D6", accent: "#FFE0A8" },
    { letter: "V", phonics: "Vvv-vvv-vvv", word: "Van", emoji: "🚐", color: "#B5179E", belly: "#FBE0F6", accent: "#F5C2EC" },
    { letter: "W", phonics: "Wuh-wuh-wuh", word: "Whale", emoji: "🐋", color: "#4895EF", belly: "#E4F1FF", accent: "#C5E0FF" },
    { letter: "X", phonics: "Ks-ks-ks", word: "Fox", emoji: "🦊", color: "#EF476F", belly: "#FFE3EA", accent: "#FFC9D6" },
    { letter: "Y", phonics: "Yuh-yuh-yuh", word: "Yo-yo", emoji: "🪀", color: "#80B918", belly: "#F1FAD4", accent: "#E0F5A8" },
    { letter: "Z", phonics: "Zzz-zzz-zzz", word: "Zebra", emoji: "🦓", color: "#C77DFF", belly: "#F6EAFF", accent: "#EED6FF" }
  ];

  const NUMBERS = [
    { letter: "1", phonics: "One", word: "One star", emoji: "⭐", color: "#FF4D6D", belly: "#FFE3EA", accent: "#FFD166" },
    { letter: "2", phonics: "Two", word: "Two ducks", emoji: "🦆", color: "#FF8A3D", belly: "#FFE8D6", accent: "#FFE08A" },
    { letter: "3", phonics: "Three", word: "Three cats", emoji: "🐱", color: "#FFD23F", belly: "#FFF6CC", accent: "#FF9F1C" },
    { letter: "4", phonics: "Four", word: "Four fish", emoji: "🐟", color: "#3D8BFF", belly: "#DCEBFF", accent: "#A9D0FF" },
    { letter: "5", phonics: "Five", word: "Five apples", emoji: "🍎", color: "#7ED957", belly: "#E9FFD8", accent: "#C8F59A" },
    { letter: "6", phonics: "Six", word: "Six bees", emoji: "🐝", color: "#F4A261", belly: "#FFF0DC", accent: "#FFE0B8" },
    { letter: "7", phonics: "Seven", word: "Seven flowers", emoji: "🌸", color: "#F15BB5", belly: "#FFE4F3", accent: "#FFD0EA" },
    { letter: "8", phonics: "Eight", word: "Eight cupcakes", emoji: "🧁", color: "#9B5DE5", belly: "#F3E8FF", accent: "#E4CCFF" },
    { letter: "9", phonics: "Nine", word: "Nine kites", emoji: "🪁", color: "#2A9D8F", belly: "#D9F7F3", accent: "#B7F3EA" },
    { letter: "10", phonics: "Ten", word: "Ten balloons", emoji: "🎈", color: "#4895EF", belly: "#E4F1FF", accent: "#C5E0FF" },
    { letter: "11", phonics: "Eleven", word: "Eleven moons", emoji: "🌙", color: "#5C4DFF", belly: "#ECEBFF", accent: "#D4D0FF" },
    { letter: "12", phonics: "Twelve", word: "Twelve grapes", emoji: "🍇", color: "#7B2CBF", belly: "#F3E8FF", accent: "#E0AAFF" },
    { letter: "13", phonics: "Thirteen", word: "Thirteen nests", emoji: "🪺", color: "#BC6C25", belly: "#FBE8D0", accent: "#F4E1C1" },
    { letter: "14", phonics: "Fourteen", word: "Fourteen oranges", emoji: "🍊", color: "#FB8500", belly: "#FFF0D2", accent: "#FFE08A" },
    { letter: "15", phonics: "Fifteen", word: "Fifteen rainbows", emoji: "🌈", color: "#00B4D8", belly: "#E0F7FC", accent: "#CAF0F8" },
    { letter: "16", phonics: "Sixteen", word: "Sixteen suns", emoji: "☀️", color: "#E9C46A", belly: "#FFF8DC", accent: "#FFF3BF" },
    { letter: "17", phonics: "Seventeen", word: "Seventeen trees", emoji: "🌳", color: "#2D6A4F", belly: "#D8F3DC", accent: "#B7E4C7" },
    { letter: "18", phonics: "Eighteen", word: "Eighteen umbrellas", emoji: "☂️", color: "#E63946", belly: "#FFE8EB", accent: "#FFD6DE" },
    { letter: "19", phonics: "Nineteen", word: "Nineteen whales", emoji: "🐋", color: "#118AB2", belly: "#D7F1FA", accent: "#BDE0FE" },
    { letter: "20", phonics: "Twenty", word: "Twenty yo-yos", emoji: "🪀", color: "#D0006F", belly: "#FFE0F0", accent: "#FFC2E2" }
  ];

  const WORDS = [
    { word: "CAT", emoji: "🐱" }, { word: "DOG", emoji: "🐶" }, { word: "SUN", emoji: "☀️" },
    { word: "HAT", emoji: "🎩" }, { word: "BUS", emoji: "🚌" }, { word: "PIG", emoji: "🐷" },
    { word: "CUP", emoji: "🥤" }, { word: "BED", emoji: "🛏️" }, { word: "FOX", emoji: "🦊" },
    { word: "BUG", emoji: "🐛" }, { word: "FISH", emoji: "🐟" }, { word: "FROG", emoji: "🐸" },
    { word: "DUCK", emoji: "🦆" }, { word: "BALL", emoji: "⚽" }, { word: "CAKE", emoji: "🎂" },
    { word: "TREE", emoji: "🌳" }, { word: "STAR", emoji: "⭐" }, { word: "BIRD", emoji: "🐦" },
    { word: "PEN", emoji: "🖊️" }, { word: "CAR", emoji: "🚗" }, { word: "MOON", emoji: "🌙" },
    { word: "BEAR", emoji: "🐻" }, { word: "BOAT", emoji: "⛵" }, { word: "MAP", emoji: "🗺️" },
    { word: "JAM", emoji: "🍇" }, { word: "LOG", emoji: "🪵" }, { word: "NEST", emoji: "🪺" },
    { word: "VAN", emoji: "🚐" }, { word: "KITE", emoji: "🪁" }, { word: "HEN", emoji: "🐔" },
    { word: "RAT", emoji: "🐀" }, { word: "MOP", emoji: "🧹" }, { word: "JET", emoji: "✈️" },
    { word: "WEB", emoji: "🕸️" }, { word: "ANT", emoji: "🐜" }, { word: "OWL", emoji: "🦉" },
    { word: "BOX", emoji: "📦" }, { word: "FAN", emoji: "🪭" }
  ].map((item) => ({ ...item, letters: item.word.split("") }));

  const ROCKET_PARTS = {
    nose: [
      { id: "nose-round", name: "Round Nose", cost: 0, emoji: "🔴" },
      { id: "nose-star", name: "Star Nose", cost: 3, emoji: "⭐" },
      { id: "nose-moon", name: "Moon Nose", cost: 6, emoji: "🌙" }
    ],
    window: [
      { id: "win-round", name: "Round Window", cost: 0, emoji: "⚪" },
      { id: "win-heart", name: "Heart Window", cost: 4, emoji: "💛" },
      { id: "win-star", name: "Star Window", cost: 7, emoji: "🌟" }
    ],
    fins: [
      { id: "fin-blue", name: "Blue Fins", cost: 0, emoji: "🔹" },
      { id: "fin-gold", name: "Gold Fins", cost: 5, emoji: "🔸" },
      { id: "fin-rainbow", name: "Rainbow Fins", cost: 8, emoji: "🌈" }
    ],
    body: [
      { id: "body-coral", name: "Coral Body", cost: 0, color: "#ff4d6d" },
      { id: "body-sky", name: "Sky Body", cost: 2, color: "#3d8bff" },
      { id: "body-mint", name: "Mint Body", cost: 5, color: "#2ec4b6" },
      { id: "body-grape", name: "Grape Body", cost: 8, color: "#9b5de5" }
    ],
    flame: [
      { id: "flame-sun", name: "Sunny Flame", cost: 0, color: "#ffb703" },
      { id: "flame-pink", name: "Pink Flame", cost: 4, color: "#ff6bcb" },
      { id: "flame-blue", name: "Blue Flame", cost: 7, color: "#4cc9f0" }
    ]
  };

  const STORAGE_PREFIX = "letterBuddies";
  const PARADE_PAUSE_MS = 1800;
  const WIN_AUTO_MS = 2800;
  const LINKS = {
    site: "https://delavidolabs.com",
    privacy: "https://delavidolabs.com/privacy/",
    support: "https://delavidolabs.com/support.html"
  };

  global.ABC_DATA = {
    LETTERS, NUMBERS, WORDS, ROCKET_PARTS, STORAGE_PREFIX, PARADE_PAUSE_MS, WIN_AUTO_MS, LINKS
  };
})(window);
