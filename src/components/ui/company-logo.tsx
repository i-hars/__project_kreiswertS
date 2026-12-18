import Image from "next/image";
import type { CompanyLogo } from "@/lib/company-logos";

/** Mark + wordmark of a demo company (company-logos.ts); decorative – the full name stands next to it. */
export function CompanyLockup({ logo }: { logo: CompanyLogo }) {
  return (
    <span className="flex items-center gap-2.5" aria-hidden="true">
      <Image src={logo.src} alt="" width={40} height={40} unoptimized className="size-10 flex-none" />
      <span className="grid leading-[1.05]">
        <span className="text-[19px] font-extrabold tracking-[-0.03em] text-ink">
          {logo.short.toLocaleLowerCase("de")}
          <span style={{ color: `light-dark(${logo.ink}, ${logo.accent})` }}>.</span>
        </span>
        <span className="mt-0.5 text-[11.5px] font-bold tracking-[0.12em] uppercase" style={{ color: `light-dark(${logo.ink}, ${logo.accent})` }}>
          {logo.trade}
        </span>
      </span>
    </span>
  );
}
