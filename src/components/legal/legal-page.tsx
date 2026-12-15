// One layout for the three legal pages; the texts are drafts (src/i18n/legal.ts).
import { headers } from "next/headers";
import { getLocale } from "@/i18n/locale";
import { LEGAL_DRAFT, legal, type LegalPage } from "@/i18n/legal";
import { messages } from "@/i18n/messages";
import { getViewerOrGuest } from "@/server/viewer";
import { Notice, PageHeader, cardClass } from "@/components/ui/elements";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export async function LegalPageView({ page }: { page: LegalPage }) {
  const locale = await getLocale();
  const t = messages[locale];
  const texts = legal[locale];
  const { title, intro, sections } = texts[page];
  const viewer = await getViewerOrGuest(await headers());
  return (
    <>
      <SiteHeader t={t} locale={locale} variant="public" isMember={viewer.role !== "guest"} />
      <main id="content" className="app-area mx-auto grid w-full max-w-[860px] grid-cols-[minmax(0,1fr)] content-start gap-8 px-5 py-8 sm:px-8 lg:py-10">
        <PageHeader title={title} intro={intro} />
        {LEGAL_DRAFT && (
          <Notice tone="attention" title={texts.draftTitle}>
            {texts.draft}
          </Notice>
        )}
        <div className={`${cardClass} grid gap-8`}>
          {sections.map((section) => (
            <section key={section.title} className="grid max-w-[68ch] min-w-0 gap-2 text-[15px] leading-relaxed">
              <h2 className="text-[1.375rem] leading-tight font-semibold text-balance break-words hyphens-auto">{section.title}</h2>
              {section.text && <p className="text-pretty">{section.text}</p>}
              {section.items && (
                <ul className="grid list-disc gap-1.5 pl-5">
                  {section.items.map((item) => (
                    <li key={item} className="text-pretty">
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
