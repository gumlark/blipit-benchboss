// Original cut-paper shapes in a 100-unit square. The face sits above the club trim.
export type Design = {
  outline: string;
  accent: string;
  cut: string;
  detail: string;
  small?: string;
  ink?: string;
};
export const oval = (x: number, y: number, r: number, h = r) =>
  `M${x - r} ${y}a${r} ${h} 0 1 0 ${2 * r} 0a${r} ${h} 0 1 0 ${-2 * r} 0Z`;
export function figure(
  outline: string,
  accent: string,
  cut: string,
  detail: string,
  ink?: string,
): Design {
  return { outline, accent, cut, detail, ink };
}
function eyes(y: number, fierce = false) {
  return fierce
    ? `M26 ${y - 9}l21 8q-17 15-21-8M74 ${y - 9}l-21 8q17 15 21-8`
    : oval(38, y, 9, 11) + oval(62, y, 9, 11);
}
function pal(outline: string, accent: string, y: number, detail: string, fierce = false): Design {
  const gaze = fierce
    ? oval(39, y, 3) + oval(61, y, 3)
    : oval(41, y + 1, 4, 6) + oval(59, y + 1, 4, 6);
  return figure(
    outline,
    accent,
    eyes(y, fierce),
    detail,
    gaze + `M39 ${y + 14}q10 4 23-2q-11 15-23 2Z`,
  );
}
export const whimsical = {
  Mitten: pal(
    "M25 71L10 49Q5 32 21 35L28 42V24Q29 6 52 7Q78 7 78 32L73 71L78 89H24Z",
    "M24 73H75V84H27Z M34 30Q37 10 59 15L64 22Q46 18 34 30",
    44,
    "M33 76H39V84H33ZM46 76H52V84H46ZM59 76H65V84H59Z",
  ),
  Waffle: pal(
    "M14 22L27 10H73L87 23V75L73 89H27L13 75Z",
    "M21 25H78V31H21ZM21 66H78V72H21ZM29 17H35V82H29ZM65 17H71V82H65ZM47 16H53V82H47Z",
    46,
    "M35 18L54 12L62 23L43 30Z",
  ),
  Sprinkle: pal(
    "M28 51Q9 47 19 31Q25 24 35 24Q31 14 49 7Q47 18 68 20Q88 22 81 40L88 51L72 90H28L13 51Z",
    "M20 48Q23 34 39 35Q43 19 63 27Q79 28 79 48Z M27 71H74L69 84H32Z",
    53,
    "M30 38L34 34L41 39L37 43ZM52 29H57V38H52ZM63 36L71 32L73 37L65 41ZM43 74H48V83H43Z",
  ),
  Puffin: figure(
    "M17 83L21 57Q6 15 45 9Q71 5 77 33L94 56L69 63L77 87Z",
    "M56 42Q75 25 88 54L60 58ZM26 77L38 60L63 66L69 81Z",
    "M29 50Q16 23 44 17Q65 14 69 32L52 42L57 54L39 61Z",
    "M69 39L75 42L78 53L73 54Z",
    oval(45, 34, 7) + "M58 50L83 52L61 55Z",
  ),
  Jam: pal(
    "M25 27L20 23V10H80V23L75 27L86 39V78L76 89H24L14 78V39Z",
    "M25 15H75V23H25ZM20 41H80V73H20Z",
    52,
    "M24 31H59L33 37H24ZM24 78H49L29 82Z",
  ),
  Bubbles: pal(
    oval(47, 55, 35) + oval(76, 23, 14) + oval(21, 18, 9),
    oval(76, 23, 10) + oval(21, 18, 5) + "M18 59Q25 83 57 82Q28 94 18 59",
    51,
    "M23 46Q29 26 50 27Q34 33 23 46" + oval(73, 20, 4),
  ),
  Noodles: pal(
    "M9 44H22Q15 21 39 26L70 7L74 12L54 29L86 16L89 22L65 35Q80 33 79 44H91Q89 73 66 80V89H34V80Q11 73 9 44Z",
    "M14 48H86L84 55H16ZM36 80H64V85H36ZM26 40Q25 26 39 35Q50 23 60 37L70 40Z",
    57,
    "M29 43Q36 29 42 43Q52 29 60 43H55Q51 37 47 43Z",
  ),
  Gnome: figure(
    "M15 43L30 17L73 7L60 24L81 44L88 65L73 62L76 76L50 93L24 76L27 62L12 65Z",
    "M20 43L34 21L60 14L49 24L72 43Z" + oval(50, 55, 12, 9),
    "M24 55Q37 68 50 63Q63 68 76 55L68 70L50 86L32 70Z",
    "M29 36L36 24L44 22Z" + oval(46, 52, 4, 2),
    oval(32, 49, 4) + oval(68, 49, 4) + "M39 69H61L50 76Z",
  ),
  Raccoon: figure(
    "M13 36Q3 2 36 18Q50 13 64 18Q97 2 87 36L94 59L72 74L50 87L28 74L6 59Z",
    "M13 57L31 32L50 44L69 32L87 57L67 63L50 56L33 63Z M16 21L29 24L19 32ZM84 21L71 24L81 32Z",
    eyes(50, true) + "M30 69L50 55L70 69L50 80Z",
    "M44 23H56L50 37Z",
    oval(50, 66, 8, 5) + oval(39, 50, 3) + oval(61, 50, 3),
  ),
  Pickle: pal(
    "M26 20Q48 1 68 14Q86 24 72 46Q59 60 68 76Q69 95 43 90Q17 85 22 64Q32 50 23 41Q16 33 26 20Z",
    "M32 22Q46 10 61 18Q37 18 30 38ZM30 65Q29 84 59 83Q40 92 30 79Z",
    43,
    oval(54, 25, 4) + oval(43, 73, 4) + oval(56, 66, 2),
  ),
  Moose: pal(
    "M31 39L13 33L7 13L18 23L21 9L28 26L37 17L39 34H61L63 17L72 26L79 9L82 23L93 13L87 33L69 39L86 43L73 52L70 63Q81 90 50 90Q19 90 30 63L27 52L14 43Z",
    "M11 21L22 29L23 19L29 32L34 26V37L17 30ZM89 21L78 29L77 19L71 32L66 26V37L83 30Z" +
      oval(50, 73, 20, 12),
    54,
    oval(39, 73, 3, 4) + oval(61, 73, 3, 4),
    true,
  ),
  Pretzel: pal(
    "M50 19C10 -9 -9 57 24 70L19 80L32 87L39 78H61L68 87L81 80L76 70C109 57 90 -9 50 19Z M32 52Q15 31 34 32L43 42Z M68 52Q85 31 66 32L57 42Z",
    "M15 44Q8 7 48 25L78 77L69 81L41 31Q23 15 15 44ZM52 25Q89 5 85 44Q77 13 57 31L28 80L22 76Z",
    58,
    oval(29, 22, 3) + oval(65, 27, 3) + oval(52, 37, 3),
  ),
  Pancake: pal(
    "M15 41Q1 17 50 13Q99 17 85 41Q96 48 86 60Q103 82 50 87Q-3 82 14 60Q4 48 15 41Z",
    "M14 31Q50 11 86 31Q82 40 56 40V60Q47 65 47 41Q18 42 14 31ZM14 67Q50 85 86 67Q73 89 26 78Z",
    54,
    "M36 27L54 21L66 29L47 35Z",
  ),
  Cactus: pal(
    "M33 89V68Q8 66 8 47V35Q15 25 22 35V47L31 49V25Q32 9 50 9Q68 9 69 25V40H77V27Q85 18 92 27V43Q92 60 68 61V89Z",
    "M15 38Q12 61 34 61L40 81H35V64Q9 62 15 38M51 13Q70 17 64 45L59 25Z",
    45,
    "M46 19L51 25L56 19L51 33ZM48 72L52 77L56 72L52 84Z",
  ),
  Turnip: pal(
    "M40 32L21 11L42 18L51 7L58 21L79 12L61 32Q96 32 79 68L50 93L21 68Q4 32 40 32Z",
    "M31 18L45 25L51 14L56 28L69 21L56 37H44ZM24 65L50 82L76 65L50 88Z",
    50,
    "M23 47L27 39L38 38Z",
  ),
  Slipper: pal(
    "M18 55L13 29Q22 10 37 35Q37 2 52 13L54 34Q68 31 77 51L91 64Q96 83 68 83H18Q2 78 10 63Z",
    "M17 36L20 24L30 39ZM43 32L46 18L51 31ZM12 70Q52 80 87 70L78 78H19Z",
    52,
    oval(50, 61, 5, 3),
  ),
};
