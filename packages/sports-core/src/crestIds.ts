// Keep the original eight choices first. The order follows each league theme.
export const crests = [
  "Peaks",
  "Bolt",
  "Star",
  "Wing",
  "Crown",
  "Wave",
  "Moon",
  "Pine",
  "Wolf",
  "Forge",
  "Arrow",
  "Steam",
  "Osprey",
  "Otter",
  "Lights",
  "Falcon",
  "Pulsar",
  "Quasar",
  "Nova",
  "Orbit",
  "Droid",
  "Vector",
  "Lunar",
  "Horizon",
  "Jet",
  "Relay",
  "Zenith",
  "Voyager",
  "Photon",
  "Ion",
  "Galaxy",
  "Laser",
  "Mitten",
  "Waffle",
  "Sprinkle",
  "Puffin",
  "Jam",
  "Bubbles",
  "Noodles",
  "Gnome",
  "Raccoon",
  "Pickle",
  "Moose",
  "Pretzel",
  "Pancake",
  "Cactus",
  "Turnip",
  "Slipper",
] as const;
export type CrestId = (typeof crests)[number];
export const trims = {
  Sticks: "sticks stick slapshot shooters shooting snipers",
  Rush: "rush rushing racing racers speedy zoomers fast swift speed",
  Royal: "royal crowned kings queens regal",
  Blaze: "blazing fire burning flaming flames inferno hot",
  Flight: "flying flight soaring airborne winged",
  Ice: "frozen freezing frosty snow snowy arctic chilly icy frost",
  Storm: "storm stormy thunder lightning electric charged",
  Puck: "puck pucks pucksters",
  Shield: "guard guards knights armored defenders shield",
  Stars: "starry cosmic stellar allstars superstar superstars",
  Skate: "skate skates skating skaters blades",
  Champion: "champions champs golden winners trophy cup",
};
export type Trim = keyof typeof trims;
export function validCrest(id: unknown) {
  if (typeof id !== "string") return false;
  const [base, style, ...extra] = id.split("/");
  return (
    crests.some((id) => id === base) &&
    !extra.length &&
    (style === undefined || Object.hasOwn(trims, style))
  );
}
