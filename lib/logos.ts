// Client logos, cut from CompUp's customer page. public/logos has the full logos and
// public/logos/icon the square app-icon versions shown in the UI (symbol only where the logo has one), as 128 px WebP.
// File names are the client name in lowercase with dashes (e.g. canara-hsbc-life-insurance.webp).
// To add one: save a square 128 px WebP (quality ~90) with that name into public/logos/icon and add its name here.
const LOGOS = new Set([
  "acko",
  "altius",
  "angel-one",
  "canara-hsbc-life-insurance",
  "ceat",
  "cfc",
  "cipla",
  "cred",
  "digit",
  "expleo",
  "future-pipe-industries",
  "hfcl",
  "iifl-finance",
  "iifl-home-loan",
  "ionic",
  "kec-international",
  "kuvera",
  "latentview",
  "lighthouse-canton",
  "moengage",
  "moneyview",
  "navi",
  "new-tap",
  "nsdl",
  "oxane-partners",
  "pgp-glass",
  "porter",
  "prefr",
  "pw",
  "pwc",
  "raychem",
  "redbus",
  "rpg",
  "rpg-life-sciences",
  "sharechat",
  "simpplr",
  "spark-minda",
  "sprinto",
  "tata-hitachi",
  "tavant",
  "va-tech",
  "vfs-global",
  "zeomega",
])

function logoKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The bundled logo for a client name, if there is one. */
export function bundledLogo(name: string | null | undefined): string | null {
  const key = logoKey(String(name || ""));
  return LOGOS.has(key) ? `/logos/icon/${key}.webp` : null;
}
