"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { SecureImage } from "@/components/secure-image";

type StudentPhotoProps = {
  name: string;
  photoUrl?: string;
  sizeClassName?: string;
  className?: string;
};

export function StudentPhoto({ name, photoUrl, sizeClassName = "h-9 w-9", className = "" }: StudentPhotoProps) {
  const [open, setOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const hasPhoto = Boolean(photoUrl && !imageFailed);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return <>
    <button
      type="button"
      onClick={() => hasPhoto && setOpen(true)}
      disabled={!hasPhoto}
      aria-label={hasPhoto ? `View ${name}'s photo` : undefined}
      className={`relative grid ${sizeClassName} shrink-0 place-items-center overflow-hidden rounded-full bg-blue-50 text-[10px] font-bold text-primary ring-1 ring-slate-200 ${hasPhoto ? "cursor-zoom-in" : "cursor-default"} ${className}`}
    >
      {name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("")}
      {hasPhoto && <SecureImage src={photoUrl} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={() => setImageFailed(true)} onAccessError={() => setImageFailed(true)} />}
    </button>
    {open && photoUrl && typeof document !== "undefined" && createPortal(
      <div className="fixed inset-0 z-[300] grid place-items-center bg-slate-950/75 p-4" onClick={() => setOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label={`${name} photo`} className="relative max-h-[90vh] max-w-[min(92vw,42rem)]" onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close photo" className="absolute -right-3 -top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-slate-700 shadow-lg"><X size={18} /></button>
          <SecureImage src={photoUrl} alt={name} className="max-h-[85vh] max-w-full rounded-xl bg-white object-contain shadow-2xl" />
          <p className="mt-2 text-center text-sm font-semibold text-white">{name}</p>
        </div>
      </div>,
      document.body,
    )}
  </>;
}
