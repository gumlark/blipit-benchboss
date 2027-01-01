import { crests, trims, type CrestId } from "@blipit/sports-core/crestIds";
// Match a whole word, preferring the subject at the end of a nickname
// ("Ice Wolves") over a modifier or a city with a mascot of its own.
const aliases: Record<CrestId, string> = {
  Peaks: "summit mount mountain mountains peak rocks rock ice",
  Bolt: "bolts lightning thunder shock",
  Star: "stars comet comets spark",
  Wing: "bird birds wings hawk hawks eagle eagles talons talon",
  Crown: "king queen royal regal monarch monarchs lion lions crowns",
  Wave: "waves sea tide shark sharks orca orcas whale whales breakers water",
  Moon: "night eclipse moon",
  Pine: "pines wood forest spruce",
  Wolf: "wolves husky huskies coyote coyotes fox foxes wolf",
  Forge: "forges anvil steel smiths blacksmiths",
  Arrow: "arrows archers",
  Steam: "engines trains",
  Osprey: "ospreys",
  Otter: "otters",
  Lights: "aurora light",
  Falcon: "falcons",
  Pulsar: "pulsars",
  Quasar: "quasars",
  Nova: "novas",
  Orbit: "orbits",
  Droid: "robots robot bots droids",
  Vector: "vectors",
  Lunar: "moons",
  Horizon: "horizons",
  Jet: "jets jetsites",
  Relay: "relays satellite satellites",
  Zenith: "apex",
  Voyager: "voyagers rocket rockets",
  Photon: "photons",
  Ion: "ionics ions",
  Galaxy: "galaxies",
  Laser: "lasers",
  Mitten: "mittens gloves glove",
  Waffle: "waffles",
  Sprinkle: "sprinkles cupcake cupcakes",
  Puffin: "puffins penguins",
  Jam: "marmalade jelly preserves",
  Bubbles: "bubble suds",
  Noodles: "noodle ramen pasta",
  Gnome: "gnomes goblins",
  Raccoon: "raccoons bandits",
  Pickle: "pickles cucumber cucumbers",
  Moose: "elk antlers",
  Pretzel: "pretzels",
  Pancake: "pancakes flapjacks",
  Cactus: "cacti",
  Turnip: "turnips beets",
  Slipper: "slippers bunny bunnies rabbits",
};
const names = new Map<string, string>();
for (const id of crests) {
  for (const word of [id.toLowerCase(), ...aliases[id].split(" ")]) names.set(word, id);
}
const words = (name: string): string[] =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/[a-z]+/g) ?? [];
function subject(tokens: string[]) {
  for (const word of [...tokens].reverse()) {
    const id = names.get(word);
    if (id) return id;
  }
}
export function crestFor(name: string, city = "") {
  const tokens = words(name);
  const base = subject(tokens) ?? subject(words(city)) ?? "Peaks";
  const trim = Object.entries(trims).find(([, list]) =>
    list
      .split(" ")
      .some((word) => tokens.includes(word) && (tokens.length > 1 || names.get(word) !== base)),
  );
  return trim ? base + "/" + trim[0] : base;
}
