/** Full-size and compact pixel glyphs. The same silhouettes work on the grayscale rear display. */
function glyph(color: string, rows: string[], compact: string[]) {
  return { rows, compact, colors: { a: color, w: "#FFF3D6", k: "#454956" } };
}

export const EMOJI = {
  briefcase: glyph("#DB975A",
    ["  aaaa  ", "  a  a  ", "aaaaaaaa", "awwwwwwa", "aaawwaaa", "aaakkaaa", "aaaaaaaa", " aaaaaa "],
    [" aa ", "aaaa", "awwa", "aaaa"]),
  house: glyph("#F48C64",
    ["   aa   ", "  aaaa  ", " aaaaaa ", "aaaaaaaa", " wwwwww ", " wkwkkw ", " wwwkkw ", " wwwkkw "],
    [" aa ", "aaaa", " wkw", " wkw"]),
  heart: glyph("#FF6580",
    [" aa  aa ", "awwawaaa", "awaaaaaa", "aaaaaaaa", " aaaaaa ", "  aaaa  ", "   aa   ", "        "],
    ["a  a", "aaaa", "aaaa", " aa "]),
  cap: glyph("#8099E8",
    ["        ", "   ww   ", " awwwwa ", "aaaaaaaa", " aaaaaka", "  kaak a", "  aaaa w", "       w"],
    [" aa ", "aaaa", " aa ", "   w"]),
  plane: glyph("#9FDFFF",
    ["      aa", "     awa", " a  awa ", "aawawa  ", " awwa   ", "  awa   ", " waa a  ", "aa    a "],
    ["   w", "a wa", " wa ", "aa a"]),
  music: glyph("#CBA4FF",
    ["   aaaaa", "   awwwa", "   a   a", "   a   a", "   a aaa", " aaa awa", " awa aa ", " aa     "],
    [" aaa", " a a", "aa a", "a aa"]),
  soccer: glyph("#DFE6EB",
    ["  aaaa  ", " akkawa ", "akkawwwa", "awaakkwa", "awakkwaa", "aawwaaka", " akkkwa ", "  aaaa  "],
    [" aw ", "wkaw", "wakw", " wa "]),
  star: glyph("#FFD45A",
    ["   a    ", "   aw   ", "aaaaawaa", " awwaaa ", "  aaaa  ", "  aaaa  ", " aa  aa ", " a    a "],
    ["  a ", "aaaa", " aa ", "a  a"]),
  cake: glyph("#EF94AA",
    ["  a  a  ", "  w  w  ", "  a  a  ", " wwwwww ", "wwawwwaw", "aaaaaaaa", "wwwwwwww", " aaaaaa "],
    [" w w", " a a", "wwww", "aaaa"]),
  car: glyph("#64BAEA",
    ["        ", "  aaaa  ", " awwawa ", "awwwawwa", "aaaaaaaa", "waaaaaaw", " akkkka ", " kk  kk "],
    [" aa ", "awwa", "aaaa", "w  w"]),
  tree: glyph("#78D38B",
    ["   aa   ", "  aawa  ", " aaaaaa ", "aaawaaaa", " aaaaaa ", "   kk   ", "   kk   ", "  kkkk  "],
    [" aa ", "aaaa", " aa ", " kk "]),
  paw: glyph("#E9AC78",
    ["  aa aa ", "a wa aw ", "aa    aa", " a aa wa", "  aaaa  ", " aawaaa ", " aaaaaa ", "  aa aa "],
    ["a  a", " aa ", " aa ", "aaaa"]),
};

export type Emoji = keyof typeof EMOJI;
export function isEmoji(value: unknown): value is Emoji {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(EMOJI, value);
}

/** Privacy uses one neutral lock regardless of provider or assigned emoji. */
export const LOCK = glyph("#AFB5BE",
  ["  aaaa  ", " aw  wa ", " a    a ", " aaaaaa ", " aawwaa ", " aaakka ", " aaakaa ", " aaaaaa "],
  [" aa ", "a  a", "aaaa", "akka"]);
