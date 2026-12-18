// Texts of the legal pages /imprint, /privacy and /terms in English and German.
//
// THESE ARE DRAFTS, NOT LEGAL TEXTS. They describe what the software does (read from the code) and list what the
// operator has to add. Before real use a lawyer has to write or approve them; then set LEGAL_DRAFT to false, which
// removes the notice at the top of the pages. Square brackets mark what is missing.
import type { Locale } from "./messages";

export const LEGAL_DRAFT = true;

export const LEGAL_PAGES = ["imprint", "privacy", "terms"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

type LegalText = { title: string; intro: string; sections: { title: string; text?: string; items?: string[] }[] };
type LegalTexts = { draftTitle: string; draft: string } & Record<LegalPage, LegalText>;

export const legal: Record<Locale, LegalTexts> = {
  en: {
    draftTitle: "Draft – not legally reviewed",
    draft: "The operator adds the details in square brackets and has this text reviewed before the platform is used with real data.",
    imprint: {
      title: "Legal notice",
      intro: "Information about the operator of this platform.",
      sections: [
        { title: "Operator", items: ["[Company name and legal form]", "[Street, postal code, city]", "[Authorised representative]"] },
        { title: "Contact", items: ["Email: [address]", "Phone: [number]"] },
        { title: "Register and tax", items: ["[Register court and number]", "VAT ID: [number]"] },
        { title: "Responsible for the content", text: "[Name and address]" },
      ],
    },
    privacy: {
      title: "Privacy policy",
      intro: "Which data the platform processes, what for and how long.",
      sections: [
        { title: "Controller", text: "[Company name, address, email] · Data protection officer: [name or “not required”]" },
        {
          title: "Account and site",
          text: "To run your account we store:",
          items: ["Username, email address and password (as a hash, never in plain text)", "Company name, VAT ID, address of the site and material interest", "Contact person, email and phone for enquiries", "Result and note of the site verification"],
        },
        {
          title: "What others can see",
          items: ["The public: name and industrial park of a site, only if you allow it", "Verified sites: company, site, capabilities, offers and requests; contact details only if you allow it", "The other party of a deal: messages, terms, contract and payment status", "Never other sites: your street address, except in a contract with them"],
        },
        { title: "Cookies", text: "Only cookies the platform needs: your session after login, the chosen language and the light or dark appearance. No advertising, no tracking." },
        { title: "Map", text: "The map loads its images from OpenFreeMap (tiles.openfreemap.org). Your browser sends your IP address there. [Check the agreement with the provider or host the tiles yourself.]" },
        { title: "Email", text: "We send links to confirm your address and to reset your password. Mail provider: [name, location, processing agreement]" },
        { title: "Hosting and logs", text: "Server and database: [provider, location, processing agreement]. Sessions store the IP address and browser until they expire. Server logs: [content and storage time]." },
        {
          title: "Storage time",
          items: ["Account and site: until you close the account", "Records of deals: they stay for the other party and statutory retention periods [state the periods]", "Backups: [storage time]"],
        },
        { title: "Your rights", text: "Under “My account” you can download your data, correct your profile and close your account. You also have the right to restriction, objection and to complain to a supervisory authority: [authority]. Legal bases of the processing: [state them]." },
      ],
    },
    terms: {
      title: "Terms of use",
      intro: "Rules for using the platform.",
      sections: [
        { title: "Who can use it", text: "Businesses with a physical site. Each site is verified before it can publish or contact others. [Conditions and reasons for refusal]" },
        { title: "Role of the platform", text: "The platform brings sites together. It is not a party to their agreements and does not check the material. [Liability]" },
        { title: "Agreements on the platform", text: "Both sites confirm their terms on the platform. This is not a qualified electronic signature. [Legal effect to be defined]" },
        { title: "Duties of the sites", items: ["State quantity, quality and origin correctly", "Follow waste, chemicals and transport law", "Keep the login safe"] },
        { title: "Payment and fees", text: "Payments are simulated; no money moves. [Payment provider and fees before real use]" },
        { title: "End of use", text: "You can close your account at any time once signed contracts, planned exchanges and payments are finished. [Blocking by the operator, governing law, place of jurisdiction]" },
      ],
    },
  },
  de: {
    draftTitle: "Entwurf – nicht rechtlich geprüft",
    draft: "Der Betreiber ergänzt die Angaben in eckigen Klammern und lässt den Text prüfen, bevor die Plattform mit echten Daten genutzt wird.",
    imprint: {
      title: "Impressum",
      intro: "Angaben zum Betreiber dieser Plattform.",
      sections: [
        { title: "Betreiber", items: ["[Firma und Rechtsform]", "[Straße, Postleitzahl, Ort]", "[Vertretungsberechtigte Person]"] },
        { title: "Kontakt", items: ["E-Mail: [Adresse]", "Telefon: [Nummer]"] },
        { title: "Register und Steuer", items: ["[Registergericht und Nummer]", "USt-IdNr.: [Nummer]"] },
        { title: "Verantwortlich für den Inhalt", text: "[Name und Anschrift]" },
      ],
    },
    privacy: {
      title: "Datenschutzerklärung",
      intro: "Welche Daten die Plattform verarbeitet, wofür und wie lange.",
      sections: [
        { title: "Verantwortlicher", text: "[Firma, Anschrift, E-Mail] · Datenschutzbeauftragte Person: [Name oder „nicht erforderlich“]" },
        {
          title: "Konto und Standort",
          text: "Für Ihr Konto speichern wir:",
          items: ["Benutzername, E-Mail-Adresse und Passwort (als Hash, nie im Klartext)", "Firmenname, USt-IdNr., Adresse des Standorts und Materialinteresse", "Ansprechperson, E-Mail und Telefon für Anfragen", "Ergebnis und Hinweis der Standortprüfung"],
        },
        {
          title: "Was andere sehen",
          items: ["Öffentlich: Name und Gewerbegebiet eines Standorts, nur wenn Sie es erlauben", "Geprüfte Standorte: Unternehmen, Standort, Möglichkeiten, Angebote und Gesuche; Kontaktdaten nur, wenn Sie es erlauben", "Die andere Seite eines Geschäfts: Nachrichten, Bedingungen, Vertrag und Zahlungsstatus", "Nie andere Standorte: Ihre Straßenadresse, außer in einem Vertrag mit ihnen"],
        },
        { title: "Cookies", text: "Nur Cookies, die die Plattform braucht: Ihre Sitzung nach dem Login, die gewählte Sprache und die helle oder dunkle Darstellung. Keine Werbung, kein Tracking." },
        { title: "Karte", text: "Die Karte lädt ihre Bilder von OpenFreeMap (tiles.openfreemap.org). Ihr Browser übermittelt dabei Ihre IP-Adresse dorthin. [Vereinbarung mit dem Anbieter prüfen oder die Kacheln selbst betreiben.]" },
        { title: "E-Mail", text: "Wir senden Links zum Bestätigen Ihrer Adresse und zum Zurücksetzen Ihres Passworts. E-Mail-Dienst: [Name, Standort, Auftragsverarbeitung]" },
        { title: "Hosting und Protokolle", text: "Server und Datenbank: [Anbieter, Standort, Auftragsverarbeitung]. Sitzungen speichern IP-Adresse und Browser, bis sie ablaufen. Server-Protokolle: [Inhalt und Speicherdauer]." },
        {
          title: "Speicherdauer",
          items: ["Konto und Standort: bis Sie das Konto schließen", "Unterlagen zu Geschäften: bleiben für die andere Seite und gesetzliche Aufbewahrungsfristen erhalten [Fristen nennen]", "Sicherungskopien: [Speicherdauer]"],
        },
        { title: "Ihre Rechte", text: "Unter „Mein Konto“ können Sie Ihre Daten herunterladen, Ihr Profil berichtigen und Ihr Konto schließen. Sie haben außerdem das Recht auf Einschränkung, Widerspruch und Beschwerde bei einer Aufsichtsbehörde: [Behörde]. Rechtsgrundlagen der Verarbeitung: [nennen]." },
      ],
    },
    terms: {
      title: "Nutzungsbedingungen",
      intro: "Regeln für die Nutzung der Plattform.",
      sections: [
        { title: "Wer sie nutzen kann", text: "Betriebe mit einem Standort. Jeder Standort wird geprüft, bevor er veröffentlichen oder andere kontaktieren kann. [Voraussetzungen und Ablehnungsgründe]" },
        { title: "Rolle der Plattform", text: "Die Plattform bringt Standorte zusammen. Sie ist an deren Vereinbarungen nicht beteiligt und prüft das Material nicht. [Haftung]" },
        { title: "Vereinbarungen auf der Plattform", text: "Beide Standorte bestätigen ihre Bedingungen auf der Plattform. Das ist keine qualifizierte elektronische Signatur. [Rechtswirkung festlegen]" },
        { title: "Pflichten der Standorte", items: ["Menge, Qualität und Herkunft richtig angeben", "Abfall-, Chemikalien- und Transportrecht einhalten", "Den Login sicher aufbewahren"] },
        { title: "Zahlung und Gebühren", text: "Zahlungen sind simuliert, es fließt kein Geld. [Zahlungsdienst und Gebühren vor dem echten Betrieb]" },
        { title: "Ende der Nutzung", text: "Sie können Ihr Konto jederzeit schließen, sobald unterschriebene Verträge, geplante Übergaben und Zahlungen abgeschlossen sind. [Sperrung durch den Betreiber, anwendbares Recht, Gerichtsstand]" },
      ],
    },
  },
};
