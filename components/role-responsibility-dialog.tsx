"use client";

import { BookOpenCheck, X } from "lucide-react";
import { getRoleResponsibility } from "@/lib/role-responsibilities";

export function RoleResponsibilityDialog({
  position,
  onClose,
}: {
  position: string;
  onClose: () => void;
}) {
  const role = getRoleResponsibility(position);
  if (!role) return null;
  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-responsibility-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <header className="sticky top-0 flex items-start justify-between gap-4 border-b bg-white p-5">
          <div className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-primary">
              <BookOpenCheck size={20} />
            </span>
            <div>
              <h2
                id="role-responsibility-title"
                className="text-lg font-bold text-slate-950"
              >
                {role.position}
              </h2>
              <p className="mt-1 text-sm font-medium text-primary">
                {role.definition}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close responsibilities"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </header>
        <div className="space-y-5 p-5">
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
            <strong>Basis:</strong> {role.basis}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Responsibilities
            </h3>
            <ol className="mt-3 space-y-2 pl-5 text-sm leading-6 text-slate-600">
              {role.responsibilities.map((item) => (
                <li key={item} className="list-decimal pl-1">
                  {item}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
            <h3 className="text-sm font-bold text-amber-900">Role boundary</h3>
            <p className="mt-1 text-sm leading-6 text-amber-800">
              {role.boundary}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
            <p>
              <strong>
                Leadership flows downward; accountability flows upward.
              </strong>
            </p>
            <p className="mt-2">
              Delegation gives responsibility to perform a task; it does not
              automatically transfer the authority of the position that
              delegated it.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
