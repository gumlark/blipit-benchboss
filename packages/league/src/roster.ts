import { faceOptions } from "./faces";
import { fnv1a } from "@blipit/sports-core/hash";
import { skills, type Skill, type Position, type Player, type Team, type Units } from "./types";
export const positions: Position[] = ["C", "LW", "RW", "D", "G"];
export const crests = ["Peaks", "Bolt", "Star", "Wing", "Crown", "Wave", "Moon", "Pine"];
export const budget = 320,
  cap = 96;
export const coreSkills = (p: Pick<Player, "position">): Skill[] =>
  p.position === "G"
    ? ["reflexes", "awareness", "passing", "skating"]
    : ["skating", "shot", "passing", "awareness"];
export const defaultUnits = (): Units => ({
  pp: [0, 1, 2, 12, 13],
  pk: [3, 4, 14, 15],
  ot: [0, 1, 12],
  so: [0, 1, 2, 3, 4],
});
export const role = (i: number): Position =>
  i < 12 ? positions[i % 3] : i < 18 ? "D" : i < 20 ? "G" : i === 20 ? "C" : i === 21 ? "LW" : "D";
const cities =
  "Stonehaven Frostport Ironwood Whitewater Briar Baycrest Redmont Northbank Highbridge Wildmere Lakeside Riverton Portage Eversnow Pinegate Windfall".split(
    " ",
  );
export const nicknames = [
  "Summit Bolts Comets Talons Monarchs Breakers Eclipse Spruce Wolves Forge Arrows Steam Ospreys Otters Lights Falcons",
  "Pulsars Quasars Novas Orbits Droids Vectors Moons Horizons Jetsites Relays Zenith Voyagers Photons Ionics Galaxies Lasers",
  "Mittens Waffles Sprinkles Puffins Marmalade Bubbles Noodles Gnomes Raccoons Pickles Moose Pretzels Pancakes Cacti Turnips Slippers",
].map((s) => s.split(" "));
const palette = [
  "037eac",
  "b52741",
  "e87924",
  "6941ac",
  "2455c2",
  "137e66",
  "323452",
  "156241",
  "a12684",
  "814631",
  "1b697a",
  "576f86",
  "6c2554",
  "2b3e92",
  "a67109",
  "a33c1a",
];
const first =
  "Arlo Avery Casey Jules Drew Emery Finn Grey Hayden Izzy Jae Kai Lou Miles Nico Owen Parker Quinn René Sasha Tate Val Wesley Yuri Zeke Eli Marco Kellan Billie Matias Ilya Jan Alex Oskar Luka Kian Kit Micah Teo Andy Rory Niko Ryan Aaron Cody Remy Max Theo Frank Robin".split(
    " ",
  );
export const last =
  "Ashby Berg Chen Dube Eriksen Fontaine Grant Hall Ivers Jost Kim Lorne Martel Nowak Orris Pavlov Qadir Ross Singh Tremblay Ulrich Vega Wells Xu Yates Zoric Roux McNeil Han Koivu Inoue Silva Sund Danner Roy Anand Otis Kaur Duran Flores Price Ramos Dubois Havel Jensen West Rios Peltier Toma Sharp Knox Burke Ryder Wolf Blanc".split(
    " ",
  );
const draw = (seed: string, key: string) =>
  parseInt(fnv1a(key + "|" + seed + "|" + key), 16) / 4294967296;
export function makePlayer(seed: string, slot: number, bonus = 0): Player {
  const id = "p" + fnv1a(seed + "/" + slot),
    roll = (key: string, n: number) => Math.floor(draw(id, key) * n),
    rating = (key: string) => Math.max(38, Math.min(cap, 55 + roll(key, 32) + bonus));
  const p: Player = {
    id,
    name: first[roll("first", first.length)] + " " + last[roll("last", last.length)],
    number: slot + 1,
    position: role(slot),
    hand: roll("hand", 10) < 6 ? "L" : "R",
    skin: ["#edbd98", "#d59771", "#935c43", "#6d4233", "#f4ccb1", "#b87951"][roll("skin", 6)],
    hair: ["#402c23", "#1d1815", "#714431", "#c89858"][roll("hair", 4)],
    height: 68 + roll("height", 11),
    build: 1 + roll("build", 5),
    muscle: 1 + roll("muscle", 5),
    face: roll("face", faceOptions.length),
    visor: true,
    tape: roll("tape", 2) ? "#151a25" : "#f5f5ef",
    locked: false,
    aggression: 20 + roll("temper", 76),
    creativity: 20 + roll("flair", 76),
    skating: rating("stride"),
    shot: rating("shoot"),
    passing: rating("pass"),
    defense: rating("gap"),
    awareness: rating("reads"),
    stamina: rating("tank"),
    reflexes: rating("save"),
    discipline: rating("calm"),
  };
  const attrs = coreSkills(p);
  while (attrs.reduce((n, k) => n + p[k], 0) > budget) for (const k of attrs) p[k]--;
  return p;
}
// Select from the least represented faces. Only a newly generated player can be changed.
function variety(p: Player, roster: Player[]) {
  const count: number[] = faceOptions.map(() => 0);
  for (const q of roster) count[q.face]++;
  const minimum = Math.min(...count);
  if (count[p.face] > minimum) {
    const choices = count.flatMap((v, i) => (v === minimum ? [i] : []));
    p.face = choices[Math.floor(draw(p.id, "portrait") * choices.length)];
  }
  return p;
}
export const signature = (p: Player) =>
  fnv1a(
    JSON.stringify([p.name, p.position === "G" ? "G" : "S", ...coreSkills(p).map((k) => p[k])]),
  );
export const fingerprint = (t: Team) =>
  fnv1a(t.id + t.name.toLowerCase() + "|" + t.abbr.toLowerCase());
export function makeTeam(seed: string, index = 0, theme = "Classic", parity = 80): Team {
  const i = index % 16,
    id = "t" + fnv1a(seed + "/" + index),
    style =
      theme === "Mix"
        ? Math.floor(draw(id, "theme") * 3)
        : Math.max(0, ["Classic", "Sci-fi", "Whimsical"].indexOf(theme)),
    name = nicknames[style][i],
    primary = "#" + palette[i],
    city = cities[i];
  const bonus = Math.round((draw(id, "advantage") - 0.5) * (100 - parity) * 0.4);
  const players = Array.from({ length: 23 }, (_, n) =>
    makePlayer(id, n, bonus + (n < 3 || n === 12 || n === 18 ? 5 : 0)),
  );
  players.forEach((p, i) => variety(p, players.slice(0, i)));
  return {
    id,
    city,
    name,
    abbr: (city.slice(0, 2) + name[0]).toUpperCase(),
    crest: crests[i % 8],
    primary,
    secondary: ["#fbd460", "#a7ebfc", "#f5eee2", "#63ecd0"][i % 4],
    home: primary,
    away: "#f4f8fb",
    stripes: "Double",
    starter: 18,
    units: defaultUnits(),
    revision: "",
    players,
  };
}
export const makeLeague = (seed = "ice", n = 2, theme = "Classic", parity = 80) =>
  Array.from({ length: n }, (_, i) => lock(makeTeam(seed, i, theme, parity)));
function serial(t: Team) {
  const n = t.playerSerial === undefined ? 0 : t.playerSerial;
  if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid player serial.");
  return n;
}
function order(t: Team, fillMissing: boolean) {
  const pool = t.players.slice(),
    players: Player[] = [];
  let last = serial(t);
  const replacement = (slot: number) => {
    if (last === Number.MAX_SAFE_INTEGER) throw Error("No player serials left for this club.");
    const p = makePlayer(t.id + "/replacement/" + ++last, slot);
    // A club can return to exactly the same short roster after every season.
    // A revision hash or slot alone would link a new signing to an old career.
    p.id += "-r" + last;
    return p;
  };
  for (let i = 0; i < (fillMissing ? 23 : 20); i++) {
    const j = pool.findIndex((p) => p.position === role(i));
    if (j >= 0) players.push(pool.splice(j, 1)[0]);
    else if (fillMissing && (i < 20 || pool.length + players.length < 23)) {
      const existing = [...players, ...pool];
      let seq = i;
      let p = t.revision || last ? replacement(i) : makePlayer(t.id, i);
      while (existing.some((q) => q.id === p.id))
        p = t.revision || last ? replacement(i) : makePlayer(t.id + "-" + ++seq, i);
      while (existing.some((q) => q.number === p.number)) p.number = (p.number % 98) + 1;
      players.push(variety(p, existing));
    }
  }
  return { ...t, ...(last ? { playerSerial: last } : {}), players: [...players, ...pool] };
}
export const arrange = (t: Team) => order(t, false);
export const fill = (t: Team) => order(t, true);
export function swap(t: Team, from: number, to: number) {
  const players = t.players.slice(),
    a = players[from],
    b = players[to];
  if (!a || !b) throw Error("Choose two players.");
  if ((a.position === "G") !== (b.position === "G"))
    throw Error("Goalies can only trade places with goalies.");
  if (from < 20 && to < 20 && (a.position === "D") !== (b.position === "D"))
    throw Error("Swap a defender with another defender or a scratch.");
  players[from] = { ...b, position: from < 20 ? role(from) : b.position };
  players[to] = { ...a, position: to < 20 ? role(to) : a.position };
  return { ...t, players };
}
export function validate(t: Team, teams: Team[] = []): string[] {
  const errors: string[] = [];
  if (
    !t.name.trim() ||
    teams.some((x) => x.id !== t.id && x.name.trim().toLowerCase() === t.name.trim().toLowerCase())
  )
    errors.push("Choose a unique team name.");
  if (!/^[A-Z]{2,3}$/.test(t.abbr)) errors.push("Use two or three letters for the abbreviation.");
  if (t.players.length < 20 || t.players.slice(0, 20).some((p, i) => p.position !== role(i)))
    errors.push("Dress four C–LW–RW lines, three defense pairs and two goalies.");
  if (new Set(t.players.map((p) => p.number)).size < t.players.length)
    errors.push("Shirt numbers must be unique.");
  if (new Set(t.players.map((p) => p.id)).size < t.players.length)
    errors.push("A player cannot occupy two slots.");
  for (const p of t.players) {
    if (!p.name.trim() || !Number.isInteger(p.number) || p.number < 0 || p.number > 99)
      errors.push("Give each player a name and number from 0 to 99.");
    if (
      skills.some((k) => !Number.isInteger(p[k]) || p[k] < 1 || p[k] > cap) ||
      coreSkills(p).reduce((n, k) => n + p[k], 0) > budget
    )
      errors.push(p.name + " exceeds the rating budget or cap.");
  }
  if (![18, 19].includes(t.starter)) errors.push("Select a starting goalie.");
  for (const [k, a] of Object.entries(t.units))
    if (
      a.length !== defaultUnits()[k as keyof Units].length ||
      new Set(a).size !== a.length ||
      a.some((i: number) => !Number.isInteger(i) || i < 0 || i >= 18)
    )
      errors.push(k.toUpperCase() + " requires distinct dressed skaters.");
  return [...new Set(errors)];
}
export function lock(t: Team, previous?: Team) {
  const errors = validate(t);
  if (errors.length) throw Error(errors[0]);
  const players = t.players.map((p) => {
    const old = previous?.players.find((q) => q.id === p.id);
    if (
      old?.locked &&
      ((old.position === "G") !== (p.position === "G") ||
        coreSkills(old).some((k) => old[k] !== p[k]))
    )
      throw Error("Saved core ratings are locked.");
    return { ...p, locked: true };
  });
  const last = Math.max(serial(t), previous ? serial(previous) : 0);
  const team = { ...t, ...(last ? { playerSerial: last } : {}), players, revision: "" };
  team.revision = fnv1a(JSON.stringify(team));
  return team;
}
