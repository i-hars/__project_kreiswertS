"use client";
// Create / edit a material offer (PG-08, wireframes "create offer"): numbered sections that open and close – the four
// with required fields first, the optional ones below under their own heading and closed on a new offer (user
// 2026-12-10, "so schnell wie möglich ausfüllen") –, technical fields that follow category and form, a live preview
// next to the form on wide screens, "Save as draft" and "Preview offer". The browser checks with the same schema and rules as the server – the server checks again.
// The cover photo is chosen in the live preview and sent after the offer itself is saved (it needs the offer's id).
import { attributeTerm } from "@/i18n/term-help";
import { TermHelp } from "@/components/ui/term-help";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { incompatibleKeys, type AttributeValues } from "@/server/domain/attributes";
import { MAX_OTHER_NAME, OTHER_KEY, nameOf, type AttributeDefinition, type Catalogue } from "@/server/domain/catalogue";
import { applicableAttributes } from "@/server/domain/attributes";
import { TERM_RULES, deliveryMode, termsOfGroup } from "@/server/domain/delivery";
import {
  COMPARATORS,
  DELIVERY_PRICING,
  DELIVERY_TERMS,
  DOCUMENT_ACCESS,
  EVIDENCE_STATUSES,
  FREQUENCIES,
  LEGAL_STATUSES,
  LOADING_EQUIPMENT,
  MAX_DAYS_AHEAD,
  MAX_VALIDITY_DAYS,
  ORIGINS,
  PACKAGING,
  PRICE_MODES,
  RECURRENCE_PERIODS,
  SAMPLE_AVAILABILITY,
  VAT_BASES,
  type DeliveryTerm,
  type PriceMode,
} from "@/server/domain/listing";
import { photoFileProblem } from "@/server/domain/photo";
import { addDays } from "@/server/domain/dates";
import { amountRule } from "@/server/domain/price";
import type { OfferDisplayStatus } from "@/server/domain/status";
import type { OfferInput } from "@/server/validation/offers";
import { apiErrorText, apiRequest, fieldErrorText, problemsByField } from "@/lib/api-client";
import { Badge, Notice, buttonPrimary, buttonSecondary, grid12 } from "@/components/ui/elements";
import { compactListingForm, FormSection, FormSectionList, OptionalPartHeading, sectionId } from "@/components/ui/form-sections";
import { Choice, Field, FieldGroup, Select, TextArea, TextInput } from "@/components/ui/form";
import { OfferFeedbackNotice, useOfferFeedback } from "./offer-feedback";
import { savedFeedback } from "./offer-feedback-state";
import { makeFormatters } from "./format";
import { attributesOf, checkForm, emptyAttribute, fromInput, type AttributeState, type FormState } from "./offer-form-state";
import { OfferLivePreview, type CoverPhotoState } from "./offer-live-preview";

/** Sections with required fields, then the optional ones. */
const REQUIRED_SECTIONS = ["material", "quantity", "terms", "delivery"] as const;
const OPTIONAL_SECTIONS = ["specs", "timing", "extras"] as const;
type SectionKey = (typeof REQUIRED_SECTIONS)[number] | (typeof OPTIONAL_SECTIONS)[number];

/** Which section a field belongs to – a problem opens its section so the field can take the focus. */
function sectionOf(field: string): SectionKey {
  const name = field.split(".")[0];
  if (["title", "categoryId", "typeId", "formId", "typeOther", "formOther"].includes(name)) return "material";
  if (["quantity", "unitKey", "frequency", "recurrencePeriod", "availableFrom"].includes(name)) return "quantity";
  if (["origin", "legalStatus", "evidenceStatus", "priceMode", "priceAmount", "priceUnitKey"].includes(name)) return "terms";
  if (["deliveryOptions", "deliveryPricing"].includes(name)) return "delivery";
  if (["description", "attributes"].includes(name)) return "specs";
  if (["minLot", "recurrenceQuantity", "collectionUntil", "validityDays"].includes(name)) return "timing";
  return "extras";
}

type Props = {
  mode: "create" | "edit";
  offerId?: number;
  revision?: number;
  status?: OfferDisplayStatus;
  initial: OfferInput;
  template?: boolean;
  /** URL of the stored cover photo (edit), null/absent = none yet. */
  photo?: string | null;
  catalogue: Catalogue;
  site: { name: string; parkName: string | null; city: string };
  t: PlatformMessages;
  locale: Locale;
  /** Calendar day of the server (YYYY-MM-DD): the same "today" for rendering and for the date rules. */
  today: string;
};

/** The cover photo between two saves: stored on the server, a newly chosen file, or the stored one marked for removal. */
type PhotoDraft = { stored: string | null; chosen: { file: File; url: string } | null; remove: boolean; error: string | null };

/** The file as base64 (without the "data:…;base64," prefix) for the JSON body of the upload. */
function base64Of(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function OfferForm({ mode, offerId, revision: initialRevision, status = "draft", initial, template = false, photo: storedPhoto = null, catalogue, site, t, locale, today }: Props) {
  const router = useRouter();
  const { setFeedback } = useOfferFeedback();
  const f = t.offerForm;
  const formRef = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<FormState>(() => fromInput(initial, mode === "create" && !template));
  const [revision, setRevision] = useState(initialRevision ?? 1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"draft" | "preview" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [photo, setPhoto] = useState<PhotoDraft>({ stored: storedPhoto, chosen: null, remove: false, error: null });
  // required sections open; the optional ones closed on a new offer, open when editing (they may hold values)
  const [open, setOpen] = useState<Record<SectionKey, boolean>>({ material: true, quantity: true, terms: true, delivery: true, specs: mode === "edit", timing: mode === "edit", extras: mode === "edit" });
  const [focusErrors, setFocusErrors] = useState(0);
  /** The section the user is in: the one chosen in the list of sections or holding the focus. */
  const [current, setCurrent] = useState<SectionKey>("material");
  /** A section chosen in the list of sections (a new object per click, so the same one can be chosen again). */
  const [jump, setJump] = useState<{ key: SectionKey } | null>(null);
  const format = useMemo(() => makeFormatters(locale, t, catalogue.units), [locale, t, catalogue.units]);
  // A published listing must stay complete; a draft only needs to be valid as far as it is filled in.
  const published = status === "active" || status === "expired";

  function markDirty() {
    setFeedback(null);
    setDirty(true);
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setState((current) => ({ ...current, [key]: value }));
    markDirty();
  };
  const setDelivery = (term: DeliveryTerm, change: Partial<FormState["delivery"][DeliveryTerm]>) => set("delivery", { ...state.delivery, [term]: { ...state.delivery[term], ...change } });
  const setAttribute = (key: string, change: Partial<AttributeState>) => set("attributes", { ...state.attributes, [key]: { ...(state.attributes[key] ?? emptyAttribute), ...change } });
  const error = (field: string) => (errors[field] ? fieldErrorText(errors[field], t.errors) : undefined);

  // A chosen file is shown through a blob: URL – release it when it is replaced or the form goes.
  const chosenUrl = photo.chosen?.url;
  useEffect(() => (chosenUrl ? () => URL.revokeObjectURL(chosenUrl) : undefined), [chosenUrl]);

  const choosePhoto = (file: File) => {
    setFeedback(null);
    const problem = photoFileProblem(file);
    if (problem) return setPhoto((current) => ({ ...current, error: fieldErrorText(problem, t.errors) }));
    setPhoto((current) => ({ ...current, chosen: { file, url: URL.createObjectURL(file) }, remove: false, error: null }));
    markDirty();
  };
  const removePhoto = () => {
    setPhoto((current) => ({ ...current, chosen: null, remove: current.stored !== null, error: null }));
    markDirty();
  };
  const photoView: CoverPhotoState = {
    url: photo.chosen?.url ?? (photo.remove ? null : photo.stored),
    unsaved: photo.chosen ? "added" : photo.remove ? "removed" : null,
    error: photo.error,
  };

  /** Sends a chosen photo or the removal once the offer has its id; true = nothing left to send. */
  async function savePhoto(id: number): Promise<boolean> {
    if (photo.chosen) {
      let data: string;
      try {
        data = await base64Of(photo.chosen.file);
      } catch {
        setPhoto((current) => ({ ...current, error: fieldErrorText("PHOTO_UNREADABLE", t.errors) }));
        return false;
      }
      const result = await apiRequest<{ photo: string }>("PUT", `/api/my/offers/${id}/photo`, { data });
      if (!result.ok) {
        const code = result.error.fields[0]?.code;
        setPhoto((current) => ({ ...current, error: code ? fieldErrorText(code, t.errors) : apiErrorText(result.error, t.errors) }));
        return false;
      }
      setPhoto({ stored: result.data.photo, chosen: null, remove: false, error: null });
    } else if (photo.remove) {
      const result = await apiRequest<{ photo: null }>("DELETE", `/api/my/offers/${id}/photo`);
      if (!result.ok) {
        setPhoto((current) => ({ ...current, error: apiErrorText(result.error, t.errors) }));
        return false;
      }
      setPhoto({ stored: null, chosen: null, remove: false, error: null });
    }
    return true;
  }

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // After a failed check: move the focus to the first marked field (its section was opened in the same update).
  useEffect(() => {
    if (focusErrors === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusErrors]);

  // After a click in the list of sections: scroll once the section is open (its height is part of the page then,
  // otherwise the page could be too short to bring it to the top) and put the focus on its heading row.
  useEffect(() => {
    if (!jump) return;
    const target = document.getElementById(sectionId(jump.key));
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    target?.querySelector("summary")?.focus({ preventScroll: true });
  }, [jump]);

  const category = catalogue.categories.find((candidate) => String(candidate.id) === state.categoryId) ?? null;
  const types = catalogue.types.filter((type) => String(type.categoryId) === state.categoryId);
  const forms = catalogue.forms.filter((form) => String(form.categoryId) === state.categoryId);
  const selectedForm = forms.find((form) => String(form.id) === state.formId) ?? null;
  const selectedType = types.find((type) => String(type.id) === state.typeId) ?? null;
  /** Name field under a list whose "other" entry is chosen (user 2026-12-06, "Sonst:B"). */
  const otherField = (field: "typeOther" | "formOther" | "loadingEquipmentOther", label: string) => (
    <Field id={field} label={label} required hint={f.otherHint.replace("{name}", state[field].trim() || "…")} error={error(field)}>
      <TextInput id={field} name={field} value={state[field]} onChange={(event) => set(field, event.target.value)} maxLength={MAX_OTHER_NAME} autoComplete="off" hasHint error={errors[field]} />
    </Field>
  );
  const definitions = attributesOf(state, catalogue);
  const units = catalogue.units.filter((unit) => category?.unitKeys.includes(unit.key));
  const priceRule = state.priceMode ? amountRule(state.priceMode as PriceMode) : "none";
  /** Last day a date field accepts (MAX_DAYS_AHEAD, the same rule the server applies). */
  const latestDay = addDays(today, MAX_DAYS_AHEAD);
  /** One accepted arrangement: checkbox plus the named place (formal term) or the description (custom). */
  const deliveryChoice = (term: DeliveryTerm) => {
    const entry = state.delivery[term];
    const placeField = `deliveryOptions.${term}.namedPlace`;
    return (
      <div key={term} className="grid gap-2 border-b border-line py-2 last:border-b-0">
        <Choice id={`delivery-${term}`} checked={entry.on} onChange={(event) => toggleDelivery(term, event.target.checked)} label={t.labels.deliveryTerm[term].name} hint={t.labels.deliveryTerm[term].text} />
        {entry.on && term !== "custom" && (
          <Field
            id={`place-${term}`}
            label={t.labels.placeKind[TERM_RULES[term].place ?? "delivery_place"]}
            required
            hint={f.namedPlaceHint}
            error={error(placeField)}
            className="ml-8"
          >
            <TextInput id={`place-${term}`} value={entry.namedPlace} onChange={(event) => setDelivery(term, { namedPlace: event.target.value })} maxLength={200} autoComplete="off" hasHint error={errors[placeField]} />
          </Field>
        )}
        {entry.on && term === "custom" && (
          <Field id="custom-note" label={f.customNote} required error={error("deliveryOptions.custom.customNote")} className="ml-8">
            <TextArea id="custom-note" value={entry.customNote} onChange={(event) => setDelivery(term, { customNote: event.target.value })} maxLength={500} rows={3} autoComplete="off" error={errors["deliveryOptions.custom.customNote"]} />
          </Field>
        )}
      </div>
    );
  };
  const delivers = DELIVERY_TERMS.some((term) => state.delivery[term].on && deliveryMode(term) === "delivered");

  function changeCategory(value: string) {
    const next = catalogue.categories.find((candidate) => String(candidate.id) === value);
    setState((current) => ({
      ...current,
      categoryId: value,
      typeId: "",
      formId: "",
      unitKey: next?.unitKeys.includes(current.unitKey) ? current.unitKey : "",
      priceUnitKey: next?.unitKeys.includes(current.priceUnitKey) ? current.priceUnitKey : "",
    }));
    markDirty();
  }

  /** Changing the form drops values that no longer apply – after asking (L1-006). */
  function changeForm(value: string) {
    const nextForm = forms.find((form) => String(form.id) === value);
    const next = applicableAttributes(catalogue.attributes, category?.id ?? null, nextForm?.key ?? null);
    const entered: AttributeValues = Object.fromEntries(
      Object.entries(state.attributes).map(([key, entry]) => [key, { valueMin: entry.min === "" ? null : 1, valueMax: entry.max === "" ? null : 1, comparator: null, valueText: entry.text }]),
    );
    const dropped = incompatibleKeys(next, entered);
    if (dropped.length > 0) {
      const names = dropped.map((key) => {
        const definition = catalogue.attributes.find((candidate) => candidate.key === key && candidate.categoryId === category?.id);
        return definition ? nameOf(definition, locale) : key;
      });
      if (!window.confirm(`${f.confirmDrop}\n\n${names.join(", ")}`)) return;
    }
    const kept = Object.fromEntries(Object.entries(state.attributes).filter(([key]) => !dropped.includes(key)));
    setState((current) => ({ ...current, formId: value, attributes: kept }));
    markDirty();
  }

  function toggleDelivery(term: DeliveryTerm, on: boolean) {
    // EXW and FCA hand over at the own site: suggest it as the named place.
    const suggestion = on && (term === "exw" || term === "fca") && state.delivery[term].namedPlace === "" ? `${site.name}, ${site.city}` : state.delivery[term].namedPlace;
    setDelivery(term, { on, namedPlace: suggestion });
  }

  /** List of sections: open the chosen one; the effect above then brings it into view. */
  function goTo(key: SectionKey) {
    setOpen((sections) => (sections[key] ? sections : { ...sections, [key]: true }));
    setCurrent(key);
    setJump({ key });
  }

  function showProblems(problems: { field: string; code: string }[]) {
    setErrors(problemsByField(problems));
    setOpen((current) => {
      const next = { ...current };
      for (const problem of problems) next[sectionOf(problem.field)] = true;
      return next;
    });
    setMessage(t.errors.summary);
    setFocusErrors((count) => count + 1);
  }

  async function save(target: "draft" | "preview") {
    if (busy) return;
    setFeedback(null);
    setMessage("");
    // "Preview offer" checks everything that publishing needs (user 2026-12-06, "Pflicht:A"): missing fields are marked
    // here, with the focus in the first one, instead of a list on the preview page. A draft may stay incomplete.
    const checked = checkForm(state, catalogue, published || target === "preview" ? "publish" : "draft", today);
    if (!checked.ok) return showProblems(checked.problems);
    setErrors({});
    setBusy(target);
    const result =
      mode === "create" || offerId === undefined
        ? await apiRequest<{ id: number; revision: number }>("POST", "/api/my/offers", checked.body)
        : await apiRequest<{ id: number; revision: number }>("PUT", `/api/my/offers/${offerId}`, { ...checked.body, expectedRevision: revision });
    if (!result.ok) {
      setBusy(null);
      if (result.error.fields.length > 0) return showProblems(result.error.fields);
      return setMessage(apiErrorText(result.error, t.errors));
    }
    setRevision(result.data.revision);
    const photoSaved = await savePhoto(result.data.id);
    const feedback = savedFeedback({
      id: result.data.id, mode, target, status,
      photoFailure: photoSaved ? undefined : photo.remove ? "remove" : "upload",
    });
    setFeedback(feedback);
    if (photoSaved) setDirty(false);
    if (photoSaved && target === "preview") return router.push(feedback.path);
    if (mode === "create") return router.replace(feedback.path);
    setBusy(null);
    if (!photoSaved) return; // Keep the selected file and new revision available for retry.
    router.refresh();
  }

  const options = <T extends string>(values: readonly T[], labels: Record<T, string>, placeholder = true) => (
    <>
      {placeholder && <option value="">{f.choose}</option>}
      {values.map((value) => (
        <option key={value} value={value}>
          {labels[value]}
        </option>
      ))}
    </>
  );

  const section = (key: SectionKey, number: number, title: string, children: ReactNode) => (
    <FormSection
      id={key}
      number={number}
      title={title}
      open={open[key]}
      onOpenChange={(isOpen) => setOpen((current) => ({ ...current, [key]: isOpen }))}
      onFocus={() => setCurrent(key)}
    >
      {children}
    </FormSection>
  );

  // short names for the list of sections (the heading of the third one also names the chosen material form)
  const sectionTitles: Record<SectionKey, string> = { material: f.material, quantity: f.quantitySection, terms: f.termsSection, delivery: f.deliverySection, specs: f.specsSection, timing: f.timingSection, extras: f.extrasSection };
  const sectionItems = (keys: readonly SectionKey[]) => keys.map((key) => ({ key, label: sectionTitles[key] }));

  return (
    // Layout "Form:A" (user, 2026-11-28) on the shared 12-column grid: from 1280 px the list of sections (3 columns),
    // the fields (6) and the live preview (3); from 1024 px fields (8) + preview (4) with the sections as a row
    // above; below that one column.
    <div className={grid12}>
      <FormSectionList
        title={f.sections}
        groups={[
          { title: t.common.requiredPart, items: sectionItems(REQUIRED_SECTIONS) },
          { title: t.common.optionalPart, items: sectionItems(OPTIONAL_SECTIONS) },
        ]}
        current={current}
        onGo={goTo}
      />

      <form
        ref={formRef}
        noValidate
        className={`grid min-w-0 gap-4 lg:col-span-8 xl:col-span-6 ${mode === "create" ? compactListingForm : ""}`}
        onSubmit={(event) => {
          event.preventDefault();
          void save("preview");
        }}
      >
        {published && <Notice>{f.activeNote}</Notice>}

        {section(
          "material",
          1,
          f.material,
          <>
            <Field id="title" label={f.title} required hint={f.titleHint} error={error("title")}>
              <TextInput id="title" name="title" value={state.title} onChange={(event) => set("title", event.target.value)} maxLength={200} required autoComplete="off" hasHint error={errors.title} />
            </Field>
            <Field id="categoryId" label={f.category} help={<TermHelp term="category" label={f.category} locale={locale} />} required error={error("categoryId")}>
              <Select id="categoryId" name="categoryId" value={state.categoryId} onChange={(event) => changeCategory(event.target.value)} error={errors.categoryId}>
                <option value="">{f.choose}</option>
                {catalogue.categories.map((candidate) => (
                  <option key={candidate.id} value={candidate.id} disabled={!candidate.enabled}>
                    {nameOf(candidate, locale)}
                    {candidate.enabled ? "" : ` (${f.categoryLater})`}
                  </option>
                ))}
              </Select>
            </Field>
            {/* one column per list, so a name field stays under its own list */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="grid min-w-0 content-start gap-5">
                <Field id="typeId" label={f.type} required error={error("typeId")}>
                  <Select id="typeId" name="typeId" value={state.typeId} onChange={(event) => set("typeId", event.target.value)} disabled={!category} error={errors.typeId}>
                    <option value="">{f.choose}</option>
                    {types.map((type) => (
                      <option key={type.id} value={type.id}>
                        {nameOf(type, locale)}
                      </option>
                    ))}
                  </Select>
                </Field>
                {selectedType?.key === OTHER_KEY && otherField("typeOther", f.typeOther)}
              </div>
              <div className="grid min-w-0 content-start gap-5">
                <Field id="formId" label={f.form} required error={error("formId")}>
                  <Select id="formId" name="formId" value={state.formId} onChange={(event) => changeForm(event.target.value)} disabled={!category} error={errors.formId}>
                    <option value="">{f.choose}</option>
                    {forms.map((form) => (
                      <option key={form.id} value={form.id}>
                        {nameOf(form, locale)}
                      </option>
                    ))}
                  </Select>
                </Field>
                {selectedForm?.key === OTHER_KEY && otherField("formOther", f.formOther)}
              </div>
            </div>
          </>,
        )}

        {section(
          "quantity",
          2,
          f.quantitySection,
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="quantity" label={f.quantity} required hint={f.quantityHint} error={error("quantity")}>
                <TextInput id="quantity" name="quantity" inputMode="decimal" value={state.quantity} onChange={(event) => set("quantity", event.target.value)} autoComplete="off" hasHint error={errors.quantity} />
              </Field>
              <Field id="unitKey" label={f.unit} required error={error("unitKey")}>
                <Select id="unitKey" name="unitKey" value={state.unitKey} onChange={(event) => set("unitKey", event.target.value)} disabled={!category} error={errors.unitKey}>
                  <option value="">{f.choose}</option>
                  {units.map((unit) => (
                    <option key={unit.key} value={unit.key}>
                      {nameOf(unit, locale)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="frequency" label={f.frequency} required error={error("frequency")}>
                <Select id="frequency" name="frequency" value={state.frequency} onChange={(event) => set("frequency", event.target.value)} error={errors.frequency}>
                  {options(FREQUENCIES, t.labels.frequency)}
                </Select>
              </Field>
              {state.frequency === "recurring" && (
                <Field id="recurrencePeriod" label={f.period} required error={error("recurrencePeriod")}>
                  <Select id="recurrencePeriod" name="recurrencePeriod" value={state.recurrencePeriod} onChange={(event) => set("recurrencePeriod", event.target.value)} error={errors.recurrencePeriod}>
                    {options(RECURRENCE_PERIODS, t.labels.period)}
                  </Select>
                </Field>
              )}
              <Field id="availableFrom" label={f.availableFrom} required error={error("availableFrom")}>
                <TextInput id="availableFrom" name="availableFrom" type="date" min={today} max={latestDay} value={state.availableFrom} onChange={(event) => set("availableFrom", event.target.value)} error={errors.availableFrom} />
              </Field>
            </div>
          </>,
        )}

        {section(
          "terms",
          3,
          f.termsSection,
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="origin" label={f.origin} required error={error("origin")}>
                <Select id="origin" name="origin" value={state.origin} onChange={(event) => set("origin", event.target.value)} error={errors.origin}>
                  {options(ORIGINS, t.labels.origin)}
                </Select>
              </Field>
              <Field id="legalStatus" label={f.legalStatus} required hint={f.legalHint} error={error("legalStatus")}>
                <Select id="legalStatus" name="legalStatus" value={state.legalStatus} onChange={(event) => set("legalStatus", event.target.value)} hasHint error={errors.legalStatus}>
                  {options(LEGAL_STATUSES, t.labels.legalStatus)}
                </Select>
              </Field>
              <Field id="evidenceStatus" label={f.evidenceStatus} required hint={f.evidenceHint} error={error("evidenceStatus")}>
                <Select id="evidenceStatus" name="evidenceStatus" value={state.evidenceStatus} onChange={(event) => set("evidenceStatus", event.target.value)} hasHint error={errors.evidenceStatus}>
                  {options(EVIDENCE_STATUSES, t.labels.evidence)}
                </Select>
              </Field>
              <Field id="priceMode" label={f.priceMode} required error={error("priceMode")}>
                <Select id="priceMode" name="priceMode" value={state.priceMode} onChange={(event) => set("priceMode", event.target.value)} error={errors.priceMode}>
                  {options(PRICE_MODES, t.labels.priceMode)}
                </Select>
              </Field>
            </div>
            {priceRule !== "none" && (
              <div className="grid gap-5 rounded-xl bg-canvas p-4 sm:grid-cols-2">
                <Field
                  id="priceAmount"
                  label={`${state.priceMode === "paid_recovery" ? f.recoveryFee : f.priceAmount} (€)${priceRule === "optional" ? ` (${t.common.optional})` : ""}`}
                  required={priceRule === "required"}
                  hint={state.priceMode === "paid_recovery" ? f.payerOfferer : undefined}
                  error={error("priceAmount")}
                >
                  <TextInput id="priceAmount" name="priceAmount" inputMode="decimal" value={state.priceAmount} onChange={(event) => set("priceAmount", event.target.value)} autoComplete="off" hasHint={state.priceMode === "paid_recovery"} error={errors.priceAmount} />
                </Field>
                <Field id="priceUnitKey" label={f.priceUnit} required={priceRule === "required" || state.priceAmount.trim() !== ""} error={error("priceUnitKey")}>
                  <Select id="priceUnitKey" name="priceUnitKey" value={state.priceUnitKey} onChange={(event) => set("priceUnitKey", event.target.value)} disabled={!category} error={errors.priceUnitKey}>
                    <option value="">{f.choose}</option>
                    {units.map((unit) => (
                      <option key={unit.key} value={unit.key}>
                        {nameOf(unit, locale)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
            <p className="text-[13px] leading-normal text-muted">{f.priceHint}</p>
          </>,
        )}

        {section(
          "delivery",
          4,
          f.deliverySection,
          <>
            <FieldGroup legend={`${f.deliveryOptions} *`} hint={f.deliveryHint} error={error("deliveryOptions")}>
              {(["any_mode", "sea"] as const).map((group) => (
                <div key={group} className="grid border-b border-line pb-2 last:border-b-0">
                  <h3 className="pt-3 pb-1 text-[17px] leading-tight font-semibold">{t.labels.termGroup[group]}</h3>
                  {termsOfGroup(group).map(deliveryChoice)}
                </div>
              ))}
              {deliveryChoice("custom")}
            </FieldGroup>
            {delivers && (
              <Field id="deliveryPricing" label={f.deliveryPricing} required error={error("deliveryPricing")} className="sm:max-w-[calc(50%-0.625rem)]">
                <Select id="deliveryPricing" name="deliveryPricing" value={state.deliveryPricing} onChange={(event) => set("deliveryPricing", event.target.value)} error={errors.deliveryPricing}>
                  {options(DELIVERY_PRICING, t.labels.deliveryPricing)}
                </Select>
              </Field>
            )}
            <p className="text-[13px] leading-normal text-muted">
              {f.collectionLocation}: {f.collectionAuto} ({site.name}, {site.city})
            </p>
          </>,
        )}

        <OptionalPartHeading title={t.common.optionalPart} text={f.optionalPartText} />

        {section(
          "specs",
          5,
          f.specsSection,
          <>
            <Field id="description" label={`${f.description} (${t.common.optional})`} hint={f.descriptionHint} error={error("description")}>
              <TextArea id="description" name="description" value={state.description} onChange={(event) => set("description", event.target.value)} maxLength={2000} rows={4} hasHint error={errors.description} autoComplete="off" />
            </Field>
            <h3 className="pt-2 text-[17px] leading-tight font-semibold text-balance">{selectedForm ? `${f.specsFor} (${nameOf(selectedForm, locale)})` : f.specs}</h3>
            {definitions.length === 0 ? (
              <p className="text-[15px] text-pretty">{f.specsChoose}</p>
            ) : (
              <>
                <p className="text-[13px] leading-normal text-pretty text-muted">{f.specsHint}</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  {definitions.map((definition) => (
                    <AttributeField
                      key={definition.key}
                      categoryKey={category?.key}
                      definition={definition}
                      value={state.attributes[definition.key] ?? emptyAttribute}
                      onChange={(change) => setAttribute(definition.key, change)}
                      error={error(`attributes.${definition.key}`)}
                      t={t}
                      locale={locale}
                    />
                  ))}
                </div>
              </>
            )}
          </>,
        )}

        {section(
          "timing",
          6,
          f.timingSection,
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="minLot" label={`${f.minLot} (${t.common.optional})`} error={error("minLot")}>
                <TextInput id="minLot" name="minLot" inputMode="decimal" value={state.minLot} onChange={(event) => set("minLot", event.target.value)} autoComplete="off" error={errors.minLot} />
              </Field>
              {state.frequency === "recurring" && (
                <Field id="recurrenceQuantity" label={`${f.recurrenceQuantity} (${t.common.optional})`} hint={f.recurrenceHint} error={error("recurrenceQuantity")}>
                  <TextInput id="recurrenceQuantity" name="recurrenceQuantity" inputMode="decimal" value={state.recurrenceQuantity} onChange={(event) => set("recurrenceQuantity", event.target.value)} autoComplete="off" hasHint error={errors.recurrenceQuantity} />
                </Field>
              )}
              <Field id="collectionUntil" label={`${f.collectionUntil} (${t.common.optional})`} hint={f.collectionUntilHint} error={error("collectionUntil")}>
                <TextInput id="collectionUntil" name="collectionUntil" type="date" min={state.availableFrom || today} max={latestDay} value={state.collectionUntil} onChange={(event) => set("collectionUntil", event.target.value)} hasHint error={errors.collectionUntil} />
              </Field>
              <Field id="validityDays" label={`${f.validity} (${f.validityDays})`} hint={f.validityHint} error={error("validityDays")}>
                <TextInput id="validityDays" name="validityDays" type="number" inputMode="numeric" min={1} max={MAX_VALIDITY_DAYS} value={state.validityDays} onChange={(event) => set("validityDays", event.target.value)} hasHint error={errors.validityDays} />
              </Field>
            </div>
          </>,
        )}

        {section(
          "extras",
          7,
          f.extrasSection,
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              {delivers && (
                <Field id="maxDeliveryDistanceKm" label={`${f.maxDistance} (km, ${t.common.optional})`} error={error("maxDeliveryDistanceKm")}>
                  <TextInput id="maxDeliveryDistanceKm" name="maxDeliveryDistanceKm" inputMode="numeric" value={state.maxDeliveryDistanceKm} onChange={(event) => set("maxDeliveryDistanceKm", event.target.value)} autoComplete="off" error={errors.maxDeliveryDistanceKm} />
                </Field>
              )}
              <Field id="packaging" label={`${f.packaging} (${t.common.optional})`}>
                <Select id="packaging" name="packaging" value={state.packaging} onChange={(event) => set("packaging", event.target.value)}>
                  {options(PACKAGING, t.labels.packaging)}
                </Select>
              </Field>
              <div className="grid min-w-0 content-start gap-5">
                <Field id="loadingEquipment" label={`${f.loadingEquipment} (${t.common.optional})`}>
                  <Select id="loadingEquipment" name="loadingEquipment" value={state.loadingEquipment} onChange={(event) => set("loadingEquipment", event.target.value)}>
                    {options(LOADING_EQUIPMENT, t.labels.loadingEquipment)}
                  </Select>
                </Field>
                {state.loadingEquipment === OTHER_KEY && otherField("loadingEquipmentOther", f.loadingEquipmentOther)}
              </div>
              <Field id="wasteCode" label={`${f.wasteCode} (${t.common.optional})`} hint={f.wasteCodeHint} error={error("wasteCode")}>
                <TextInput id="wasteCode" name="wasteCode" value={state.wasteCode} onChange={(event) => set("wasteCode", event.target.value)} maxLength={20} autoComplete="off" spellCheck={false} hasHint error={errors.wasteCode} />
              </Field>
              {priceRule !== "none" && (
                <Field id="vatBasis" label={f.vatBasis}>
                  <Select id="vatBasis" name="vatBasis" value={state.vatBasis} onChange={(event) => set("vatBasis", event.target.value)}>
                    {options(VAT_BASES, t.labels.vatBasis, false)}
                  </Select>
                </Field>
              )}
              <Field id="sampleAvailable" label={f.sample}>
                <Select id="sampleAvailable" name="sampleAvailable" value={state.sampleAvailable} onChange={(event) => set("sampleAvailable", event.target.value)}>
                  {options(SAMPLE_AVAILABILITY, t.labels.sample, false)}
                </Select>
              </Field>
            </div>
            <div className="grid gap-1">
              <Choice id="datasheetAvailable" checked={state.datasheetAvailable} onChange={(event) => set("datasheetAvailable", event.target.checked)} label={f.datasheet} />
              {state.datasheetAvailable && (
                <Field id="datasheetAccess" label={f.datasheetAccess} className="ml-8 max-w-sm">
                  <Select id="datasheetAccess" name="datasheetAccess" value={state.datasheetAccess} onChange={(event) => set("datasheetAccess", event.target.value)}>
                    {options(DOCUMENT_ACCESS, t.labels.documentAccess, false)}
                  </Select>
                </Field>
              )}
              <Choice id="photosAvailable" checked={state.photosAvailable} onChange={(event) => set("photosAvailable", event.target.checked)} label={f.photos} />
            </div>
            <p className="text-[13px] leading-normal text-muted">{f.noUpload}</p>
          </>,
        )}

        <OfferFeedbackNotice placement="controls" />
        {message && (
          <Notice tone="error" live>
            {message}
          </Notice>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void save("draft")} disabled={busy !== null} className={buttonSecondary}>
            {busy === "draft" ? t.common.saving : published ? f.saveChanges : f.saveDraft}
          </button>
          <button type="submit" disabled={busy !== null} className={buttonPrimary}>
            {busy === "preview" ? t.common.saving : f.previewOffer}
          </button>
          {dirty && <Badge tone="attention">{f.unsaved}</Badge>}
        </div>
      </form>

      <OfferLivePreview state={state} catalogue={catalogue} site={site} t={t} locale={locale} format={format} photo={photoView} onPhotoChoose={choosePhoto} onPhotoRemove={removePhoto} />
    </div>
  );
}

/** One technical attribute: the control follows the data type of its definition. */
function AttributeField({
  categoryKey,
  definition,
  value,
  onChange,
  error,
  t,
  locale,
}: {
  categoryKey?: string;
  definition: AttributeDefinition;
  value: AttributeState;
  onChange: (change: Partial<AttributeState>) => void;
  error?: string;
  t: PlatformMessages;
  locale: Locale;
}) {
  const id = `attr-${definition.key}`;
  const f = t.offerForm;
  const label = `${nameOf(definition, locale)}${definition.unit ? ` (${definition.unit.replaceAll(" ", "\u00a0")})` : "" /* "g/10 min" never breaks */}`;
  const hint = definition.critical ? f.critical : undefined;
  const term = attributeTerm(categoryKey, definition.key);
  const help = term && <TermHelp term={term} label={label} locale={locale} />;
  const invalid = error ? "x" : undefined;

  if (definition.dataType === "enum") {
    return (
      <Field id={id} label={label} help={help} hint={hint} error={error}>
        <Select id={id} value={value.text} onChange={(event) => onChange({ text: event.target.value })} hasHint={Boolean(hint)} error={invalid}>
          <option value="">{t.common.unknown}</option>
          {definition.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option[locale]}
            </option>
          ))}
        </Select>
      </Field>
    );
  }
  if (definition.dataType === "text") {
    return (
      <Field id={id} label={label} help={help} hint={hint} error={error}>
        <TextInput id={id} value={value.text} onChange={(event) => onChange({ text: event.target.value })} maxLength={300} autoComplete="off" hasHint={Boolean(hint)} error={invalid} />
      </Field>
    );
  }
  if (definition.dataType === "range") {
    return (
      <Field id={id} label={label} help={help} hint={hint} error={error}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <TextInput id={id} inputMode="decimal" placeholder={f.rangeFrom} value={value.min} onChange={(event) => onChange({ min: event.target.value })} autoComplete="off" hasHint={Boolean(hint)} error={invalid} />
          <span aria-hidden="true">–</span>
          <TextInput id={`${id}-max`} inputMode="decimal" placeholder={f.rangeTo} aria-label={`${nameOf(definition, locale)} ${f.rangeTo}`} value={value.max} onChange={(event) => onChange({ max: event.target.value })} autoComplete="off" />
        </div>
      </Field>
    );
  }
  if (definition.dataType === "number") {
    return (
      <Field id={id} label={label} help={help} hint={hint} error={error}>
        <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2">
          <Select id={`${id}-comparator`} aria-label={`${nameOf(definition, locale)}: ${f.comparator}`} value={value.comparator} onChange={(event) => onChange({ comparator: event.target.value })}>
            <option value="">{t.labels.comparator.eq}</option>
            {COMPARATORS.map((comparator) => (
              <option key={comparator} value={comparator}>
                {t.labels.comparator[comparator]}
              </option>
            ))}
          </Select>
          <TextInput id={id} inputMode="decimal" value={value.min} onChange={(event) => onChange({ min: event.target.value })} autoComplete="off" hasHint={Boolean(hint)} error={invalid} />
        </div>
      </Field>
    );
  }
  return (
    <Field id={id} label={label} help={help} hint={hint} error={error}>
      <TextInput id={id} inputMode="numeric" value={value.min} onChange={(event) => onChange({ min: event.target.value })} autoComplete="off" hasHint={Boolean(hint)} error={invalid} />
    </Field>
  );
}
