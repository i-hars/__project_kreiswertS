// The catalogue uses the same attribute key for different materials.
const en = {
  explain: "Explain",
  close: "Close explanation",
  category: "A broad group of materials, such as plastics, metals, wood or paper. Your selection determines which material types, forms and technical properties are available.",
  categoryOverview: "A material category groups similar materials together. Examples include plastics, metals, wood and paper.",
  categorySearch: "Select a material category to narrow your search to a particular group of materials, such as plastics, metals, wood or paper.",
  grade: "A grade identifies a specific version of a plastic material. It helps buyers understand its properties and decide whether it suits their intended use. For example, HDPE 5502.",
  contamination: "The percentage of unwanted material mixed into the plastic, such as dirt, metal or other plastics. Higher contamination can make recycling more difficult.",
  additives: "Substances intentionally added to plastic to change its properties, such as colour, flexibility or resistance to sunlight.",
  alloy: "Identifies the metal or alloy and its specific material designation. This helps buyers determine its composition and suitability for their intended use. For example, EN AW-5754.",
  foreignMaterial: "The percentage of unwanted material mixed with the metal, such as plastic, rubber, dirt or other unwanted metals.",
  paperGrade: "A standardised classification for paper and cardboard intended for recycling. The grade helps identify the type and composition of the recovered material.",
  nonPaper: "The percentage of material other than paper or cardboard, such as plastic, metal or glass.",
  plasticLimit: "The amount of unwanted material you can accept in the plastic. Enter a maximum percentage if you need to set an upper limit.",
  metalLimit: "The percentage of foreign material, such as plastic or rubber, you can accept in the metal. Enter a maximum to set an upper limit.",
  paperLimit: "The percentage of non-paper components, such as plastic or glass, you can accept. Enter a maximum to set an upper limit.",
  compatibility: "Shows how well an offer meets the requirements of a material request. The result indicates whether the material matches, needs processing, requires more information or is unsuitable based on the stated requirements.",
};

const de: typeof en = {
  explain: "Erklärung für",
  close: "Erklärung schließen",
  category: "Eine übergeordnete Materialgruppe, zum Beispiel Kunststoffe, Metalle, Holz oder Papier. Ihre Auswahl bestimmt, welche Materialarten, Formen und technischen Eigenschaften verfügbar sind.",
  categoryOverview: "Eine Materialkategorie fasst ähnliche Materialien zusammen. Beispiele sind Kunststoffe, Metalle, Holz und Papier.",
  categorySearch: "Wählen Sie eine Materialkategorie, um Ihre Suche auf eine bestimmte Materialgruppe wie Kunststoffe, Metalle, Holz oder Papier einzugrenzen.",
  grade: "Die Type oder Sorte bezeichnet eine bestimmte Variante eines Kunststoffs. Sie hilft dabei, seine Eigenschaften und die Eignung für den gewünschten Einsatz einzuschätzen. Beispiel: HDPE 5502.",
  contamination: "Der prozentuale Anteil unerwünschter Bestandteile im Kunststoff, zum Beispiel Schmutz, Metall oder andere Kunststoffe. Ein höherer Anteil kann das Recycling erschweren.",
  additives: "Stoffe, die einem Kunststoff gezielt zugesetzt werden, um seine Eigenschaften zu verändern, zum Beispiel Farbe, Flexibilität oder Beständigkeit gegen Sonnenlicht.",
  alloy: "Bezeichnet das Metall oder die Legierung und die genaue Werkstoffbezeichnung. Sie hilft dabei, die Zusammensetzung und Eignung für den gewünschten Einsatz einzuschätzen. Beispiel: EN AW-5754.",
  foreignMaterial: "Der prozentuale Anteil unerwünschter Bestandteile im Metall, zum Beispiel Kunststoff, Gummi, Schmutz oder andere unerwünschte Metalle.",
  paperGrade: "Eine genormte Einteilung von Papier und Pappe für das Recycling. Die Sorte hilft dabei, die Art und Zusammensetzung des Altpapiers zu bestimmen.",
  nonPaper: "Der prozentuale Anteil von Bestandteilen, die kein Papier oder keine Pappe sind, zum Beispiel Kunststoff, Metall oder Glas.",
  plasticLimit: "Der Anteil unerwünschter Bestandteile, den Sie im Kunststoff akzeptieren können. Geben Sie einen maximalen Prozentsatz an, wenn Sie eine Obergrenze festlegen möchten.",
  metalLimit: "Der prozentuale Anteil an Fremdmaterial wie Kunststoff oder Gummi, den Sie im Metall akzeptieren können. Geben Sie bei Bedarf eine Obergrenze an.",
  paperLimit: "Der prozentuale Anteil an Fremdstoffen wie Kunststoff oder Glas, den Sie im Altpapier akzeptieren können. Geben Sie bei Bedarf eine Obergrenze an.",
  compatibility: "Zeigt, wie gut ein Angebot die Anforderungen eines Materialgesuchs erfüllt. Das Ergebnis gibt an, ob das Material passt, eine Aufbereitung benötigt, weitere Informationen erforderlich sind oder die angegebenen Anforderungen nicht erfüllt werden.",
};

export const termHelp = { en, de };
export type Term = Exclude<keyof typeof en, "explain" | "close">;

export function attributeTerm(category: string | undefined, key: string, context: "specification" | "request" = "specification"): Term | undefined {
  const request = context === "request";
  if (category === "plastics") {
    if (key === "grade" || key === "additives") return key;
    if (key === "contamination") return request ? "plasticLimit" : "contamination";
  }
  if (category === "metals") {
    if (key === "alloy") return "alloy";
    if (key === "contamination") return request ? "metalLimit" : "foreignMaterial";
  }
  if (category === "paper") {
    if (key === "en643_grade") return "paperGrade";
    if (key === "contamination") return request ? "paperLimit" : "nonPaper";
  }
}
