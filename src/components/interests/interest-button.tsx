"use client";

import { createContext, useContext, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import type { Catalogue } from "@/server/domain/catalogue";
import { apiErrorText, apiRequest } from "@/lib/api-client";
import { CheckIcon, HandshakeIcon, SendIcon, XIcon } from "@/components/ui/icons";
import { buttonPrimary, buttonQuiet } from "@/components/ui/elements";
import { Field, Select, TextInput } from "@/components/ui/form";

type Context = { siteId: number | null; locale: Locale; labels: PlatformMessages["interests"]; errors: PlatformMessages["errors"] };
const InterestContext = createContext<Context | null>(null);

export function InterestProvider({ children, siteId, locale, labels, errors }: Context & { children: ReactNode }) {
  return <InterestContext.Provider value={{ siteId, locale, labels, errors }}>{children}</InterestContext.Provider>;
}

export function InterestButton({ kind, id, ownerId, categoryId, status, otherId }: { kind: "offer" | "request"; id: number; ownerId: number; categoryId: number | null; status: string; otherId?: number }) {
  const context = useContext(InterestContext);
  const dialog = useRef<HTMLDialogElement>(null);
  const fieldId = useId();
  const router = useRouter();
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [unit, setUnit] = useState("");
  const [free, setFree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  if (!context?.siteId || context.siteId === ownerId || status !== "active" || categoryId === null) return null;
  const { labels, errors, locale } = context;
  const availableUnits = catalogue?.units.filter((item) => catalogue.categories.find((category) => category.id === categoryId)?.unitKeys.includes(item.key)) ?? [];

  async function open() {
    setMessage("");
    dialog.current?.showModal();
    if (catalogue) return;
    const result = await apiRequest<Catalogue>("GET", "/api/catalogue");
    if (!result.ok) return setMessage(apiErrorText(result.error, errors));
    setCatalogue(result.data);
    setUnit(result.data.categories.find((category) => category.id === categoryId)?.unitKeys[0] ?? "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    const result = await apiRequest("POST", "/api/my/interests", {
      targetKind: kind,
      offerId: kind === "offer" ? id : otherId ?? null,
      requestId: kind === "request" ? id : otherId ?? null,
      quantity: Number(values.get("quantity")),
      unitKey: unit,
      priceAmount: kind === "request" ? free ? 0 : Number(values.get("price")) : null,
    });
    setBusy(false);
    if (!result.ok) return setMessage(apiErrorText(result.error, errors));
    setSent(true);
    setMessage(labels.sent);
    router.refresh();
  }

  return (
    <>
      <button type="button" title={labels.title} aria-label={labels.title} onClick={open} className="group grid size-11 place-items-center rounded-full border-2 border-brand bg-brand text-white shadow-[0_6px_18px_rgb(25_55_43/0.22)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-brand-hover hover:bg-brand-hover hover:shadow-[0_10px_24px_rgb(25_55_43/0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight motion-reduce:transition-none">
        <HandshakeIcon size={21} className="transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none" />
      </button>
      <dialog ref={dialog} aria-labelledby={`${fieldId}-title`} className="m-auto w-[min(32rem,calc(100%-2rem))] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-[0_24px_70px_rgb(16_32_24/0.28)] backdrop:bg-[#17221d]/60">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 bg-brand px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-white/12">
              {sent ? <CheckIcon size={20} /> : <HandshakeIcon size={20} />}
            </span>
            <h2 id={`${fieldId}-title`} className="text-lg font-semibold">{labels.title}</h2>
          </div>
          <button type="button" aria-label={labels.close} onClick={() => dialog.current?.close()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-danger/60 bg-danger-soft px-3 text-[13px] font-semibold text-danger shadow-sm transition-[transform,background-color] hover:-translate-y-px hover:bg-danger hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger motion-reduce:transition-none">
            <XIcon size={17} />
            <span>{labels.close}</span>
          </button>
        </div>
        <p className="mx-5 mt-4 rounded-lg border border-amber/30 bg-amber-soft px-4 py-3 text-[13px] leading-relaxed text-notice">{labels.nonBinding}</p>
        {!sent && <form onSubmit={submit} className="grid gap-4 p-5">
          <Field id={`${fieldId}-quantity`} label={labels.quantity} required>
            <TextInput id={`${fieldId}-quantity`} name="quantity" type="number" min="0.001" max="1000000000" step="0.001" required />
          </Field>
          <Field id={`${fieldId}-unit`} label={labels.unit} required>
            <Select id={`${fieldId}-unit`} value={unit} onChange={(event) => setUnit(event.target.value)} required disabled={!catalogue}>
              {!catalogue && <option value="">{labels.loading}</option>}
              {availableUnits.map((item) => <option key={item.key} value={item.key}>{locale === "de" ? item.nameDe : item.nameEn}</option>)}
            </Select>
          </Field>
          {kind === "request" && <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={free} onChange={(event) => setFree(event.target.checked)} />{labels.free}</label>
            {!free && <Field id={`${fieldId}-price`} label={labels.price} required><TextInput id={`${fieldId}-price`} name="price" type="number" min="0" max="100000000" step="0.01" required /></Field>}
          </>}
          <button type="submit" disabled={busy || !unit} className={`${buttonPrimary} w-full`}>
            {busy ? <span className="size-4 animate-pulse rounded-full bg-white/70" /> : <SendIcon size={17} />}
            {busy ? labels.sending : labels.submit}
          </button>
        </form>}
        {message && <div role={sent ? "status" : "alert"} className={`mx-5 mb-5 mt-1 flex items-start gap-3 rounded-lg border px-4 py-3 text-[14px] font-semibold ${sent ? "border-map-park/40 bg-mint text-brand" : "border-danger/40 bg-danger-soft text-danger"}`}>
          <span className={`grid size-8 flex-none place-items-center rounded-full ${sent ? "bg-map-park text-white" : "bg-danger text-white"}`}>
            {sent ? <CheckIcon size={17} /> : <XIcon size={17} />}
          </span>
          <span className="pt-1.5">{message}</span>
        </div>}
      </dialog>
    </>
  );
}