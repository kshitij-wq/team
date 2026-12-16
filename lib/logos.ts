// Client logos in public/logos, cut from CompUp's customer page. File names are the client
// name in lowercase with dashes (e.g. "Canara HSBC Life Insurance" → canara-hsbc-life-insurance.png).
// To add one: drop a PNG with that name into public/logos and add its name here.
const LOGOS = new Set([
  "acko",
  "altius",
  "angel-one",
  "apna",
  "canara-hsbc-life-insurance",
  "ceat",
  "cfc",
  "cipla",
  "cred",
  "digit",
  "expleo",
  "future-pipe-industries",
  "gokwik",
  "hcc",
  "hfcl",
  "iifl-finance",
  "iifl-home-loan",
  "kec-international",
  "latentview",
  "lighthouse-canton",
  "moengage",
  "moneyview",
  "navi",
  "oxane-partners",
  "pgp-glass",
  "porter",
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
  "vfs-global",
  "zeomega",
])

export function logoKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The bundled logo for a client name, if there is one. */
export function bundledLogo(name: string | null | undefined): string | null {
  const key = logoKey(String(name || ""));
  return LOGOS.has(key) ? `/logos/${key}.png` : null;
}
