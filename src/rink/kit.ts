/**
 * What we take from the Legends broadcast meshes, and what we leave.
 * Those files are Rocketbox bodies (see assets/LICENSE-rocketbox.txt).
 * The bat, the glove and the cap are baseball. They are not worn here.
 * The helmet stays. A hockey player does not skate bare-headed.
 */

export const WORN = ["jersey", "pants", "belt", "shoe", "sock", "collar", "arm", "hand", "wrist", "face", "helmet"] as const;

export const LEFT_ON_THE_BENCH = ["bat", "glove", "mitt", "cap", "catcher_helmet", "mask", "chest_protector", "shin_guard"] as const;

export const wears = (name: string) => (WORN as readonly string[]).includes(name);
