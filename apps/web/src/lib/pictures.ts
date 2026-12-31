/** The pictures a child chooses three of. The ids are what the server knows; never change one that is in use. */
export const PICTURES: readonly { id: string; emoji: string; sw: string }[] = [
  { id: "lion", emoji: "🦁", sw: "simba" },
  { id: "elephant", emoji: "🐘", sw: "tembo" },
  { id: "giraffe", emoji: "🦒", sw: "twiga" },
  { id: "zebra", emoji: "🦓", sw: "punda milia" },
  { id: "mango", emoji: "🥭", sw: "embe" },
  { id: "banana", emoji: "🍌", sw: "ndizi" },
  { id: "drum", emoji: "🥁", sw: "ngoma" },
  { id: "ball", emoji: "⚽", sw: "mpira" },
  { id: "sun", emoji: "☀️", sw: "jua" },
  { id: "moon", emoji: "🌙", sw: "mwezi" },
  { id: "fish", emoji: "🐟", sw: "samaki" },
  { id: "boat", emoji: "⛵", sw: "mashua" },
];
export const PICTURES_TO_CHOOSE = 3;
