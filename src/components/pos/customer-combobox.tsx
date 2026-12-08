"use client";

import { Check, ChevronDown, Search, UserPlus, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { Customer } from "@/lib/api/types";
import { useT } from "@/lib/i18n/use-t";

/**
 * Searchable customer selector for the POS checkout sidebar.
 * Defaults to Walk-in Customer (empty selection) and lets cashiers type
 * a name or phone number instead of scrolling a long dropdown.
 */
export function CustomerCombobox({
  customers,
  selectedCustomerId,
  onSelect,
  onAddNew,
}: {
  customers: Customer[];
  selectedCustomerId: string;
  onSelect: (customerId: string) => void;
  onAddNew: () => void;
}) {
  const t = useT();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId],
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hasTyped, setHasTyped] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (!open) {
      setQuery(selectedCustomer ? selectedCustomer.name : "");
      setHasTyped(false);
    }
  }, [selectedCustomer, open]);

  const matches = useMemo(() => {
    const q = hasTyped ? query.trim().toLowerCase() : "";
    if (!q) return customers;
    const startsWith: Customer[] = [];
    const contains: Customer[] = [];
    for (const c of customers) {
      const name = c.name.toLowerCase();
      const phone = (c.phone || "").toLowerCase();
      if (name.startsWith(q) || phone.startsWith(q)) {
        startsWith.push(c);
      } else if (name.includes(q) || phone.includes(q)) {
        contains.push(c);
      }
    }
    return [...startsWith, ...contains];
  }, [customers, query, hasTyped]);

  // Include the Walk-in option at index 0 when not actively filtering.
  const showWalkInOption = !hasTyped || query.trim() === "";
  const optionCount = (showWalkInOption ? 1 : 0) + matches.length;

  function pickCustomer(id: string) {
    onSelect(id);
    setOpen(false);
    setHasTyped(false);
    setActive(-1);
    inputRef.current?.blur();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (optionCount === 0 ? -1 : (i + 1) % optionCount));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (optionCount === 0 ? -1 : i <= 0 ? optionCount - 1 : i - 1));
    } else if (e.key === "Enter") {
      if (open && active >= 0) {
        e.preventDefault();
        if (showWalkInOption && active === 0) {
          pickCustomer("");
        } else {
          const idx = showWalkInOption ? active - 1 : active;
          if (matches[idx]) pickCustomer(matches[idx].id);
        }
      }
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      setHasTyped(false);
      setQuery(selectedCustomer ? selectedCustomer.name : "");
      inputRef.current?.blur();
    }
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={query}
        placeholder={t("pos.customerSearchPh")}
        onFocus={(e) => {
          setOpen(true);
          setHasTyped(false);
          setActive(-1);
          if (selectedCustomer) e.currentTarget.select();
        }}
        onBlur={() => {
          setOpen(false);
          setHasTyped(false);
          setQuery(selectedCustomer ? selectedCustomer.name : "");
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setHasTyped(true);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        className="h-8 w-full rounded-md border border-zinc-200 bg-white pl-8 pr-8 text-xs text-zinc-900 placeholder:text-zinc-500 focus:border-[#5B4FE9] focus:ring-1 focus:ring-[#5B4FE9] focus:outline-none"
      />

      {selectedCustomerId ? (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect("");
            setQuery("");
            setHasTyped(false);
            setActive(-1);
          }}
          aria-label={t("pos.clearCustomer")}
          title={t("pos.clearCustomer")}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
      )}

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-9 z-30 max-h-56 overflow-y-auto rounded-lg border border-zinc-200 bg-white py-1 text-xs shadow-xl"
        >
          {showWalkInOption && (
            <li
              id={`${listId}-0`}
              role="option"
              aria-selected={selectedCustomerId === ""}
              onMouseDown={(e) => {
                e.preventDefault();
                pickCustomer("");
              }}
              onMouseEnter={() => setActive(0)}
              className={`flex cursor-pointer items-center justify-between px-3 py-2 ${
                active === 0 ? "bg-indigo-50" : "hover:bg-zinc-50"
              }`}
            >
              <span className="font-medium text-zinc-700">{t("pos.walkIn")}</span>
              {selectedCustomerId === "" && <Check className="size-3.5 text-[#5B4FE9]" />}
            </li>
          )}

          {matches.map((c, idx) => {
            const optIndex = showWalkInOption ? idx + 1 : idx;
            const debt = parseFloat(c.debtBalance || "0");
            const isSelected = c.id === selectedCustomerId;

            return (
              <li
                key={c.id}
                id={`${listId}-${optIndex}`}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickCustomer(c.id);
                }}
                onMouseEnter={() => setActive(optIndex)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 ${
                  active === optIndex ? "bg-indigo-50" : "hover:bg-zinc-50"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium text-zinc-900">{c.name}</span>
                    {isSelected && <Check className="size-3 shrink-0 text-[#5B4FE9]" />}
                  </div>
                  {c.phone && (
                    <span className="block font-mono text-[10px] text-zinc-400">{c.phone}</span>
                  )}
                </div>
                {debt > 0 && (
                  <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-600 tabular-nums">
                    {t("pos.money", { amount: debt.toLocaleString() })}
                  </span>
                )}
              </li>
            );
          })}

          {matches.length === 0 && (
            <li className="px-3 py-2 text-zinc-500 space-y-1.5">
              <p>{t("pos.noCustomerMatch")}</p>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setOpen(false);
                  onAddNew();
                }}
                className="flex w-full items-center gap-1.5 rounded-md bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#5B4FE9] hover:bg-indigo-100"
              >
                <UserPlus className="size-3.5" />
                <span>{t("pos.newCustomer")}</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
