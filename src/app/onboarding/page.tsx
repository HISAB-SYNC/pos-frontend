"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import {
  Building2,
  Coins,
  Languages,
  Loader2,
  MapPin,
  Sparkles,
  Store,
} from "lucide-react";

import { LanguageSwitch } from "@/components/layout/language-switch";
import { useT } from "@/lib/i18n/use-t";
import { createShop, getDefaultPriceOverride } from "@/lib/api/shops";
import type { ApiError } from "@/lib/api/types";
import type { MessageKey } from "@/lib/i18n/messages";
import { useAuthStore } from "@/stores/auth-store";
import { useShopStore } from "@/stores/shop-store";

// `value` is what is sent to the API; `labelKey` is the text shown.
const BUSINESS_TYPES: Array<{ value: string; labelKey: MessageKey }> = [
  { value: "Retail & Boutique", labelKey: "settings.onbType1" },
  { value: "Supermarket & Grocery", labelKey: "settings.onbType2" },
  { value: "Electronics & Gadgets", labelKey: "settings.onbType3" },
  { value: "Pharmacy & Health", labelKey: "settings.onbType4" },
  { value: "Cafe & Restaurant", labelKey: "settings.onbType5" },
  { value: "Hardware & Tools", labelKey: "settings.onbType6" },
  { value: "Wholesale & Distribution", labelKey: "settings.onbType7" },
  { value: "Other", labelKey: "settings.onbType8" },
];

const CURRENCIES: Array<{ code: string; labelKey: MessageKey }> = [
  { code: "ETB", labelKey: "settings.curEtb" },
  { code: "USD", labelKey: "settings.curUsd" },
  { code: "EUR", labelKey: "settings.curEur" },
  { code: "GBP", labelKey: "settings.curGbp" },
];

const LANGUAGES: Array<{ code: string; labelKey: MessageKey }> = [
  { code: "en", labelKey: "settings.langEnglish" },
  { code: "am", labelKey: "settings.langAmharic" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const setActiveShop = useShopStore((state) => state.setActiveShop);

  const [name, setName] = useState("");
  const [businessType, setBusinessType] = useState(BUSINESS_TYPES[0].value);
  const [address, setAddress] = useState("");
  const [currency, setCurrency] = useState("ETB");
  const [language, setLanguage] = useState("en");

  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    // If user is not authenticated, redirect to login
    if (!isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");

    if (!name.trim()) {
      setErrorMessage(t("settings.needStoreName"));
      setStatus("error");
      return;
    }

    if (!address.trim()) {
      setErrorMessage(t("settings.needStoreAddress"));
      setStatus("error");
      return;
    }

    setStatus("loading");

    try {
      const createdShop = await createShop({
        name: name.trim(),
        businessType,
        address: address.trim(),
        currency,
        language,
        allowPriceOverride: getDefaultPriceOverride(businessType),
      });

      // Update active shop in store
      setActiveShop({
        id: createdShop.id,
        name: createdShop.name,
      });

      // Navigate to dashboard
      router.push("/dashboard");
    } catch (error) {
      const apiError = error as ApiError;
      setErrorMessage(apiError.message ?? t("settings.initFailed"));
      setStatus("error");
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f8fafc] via-[#f1f5f9] to-[#e2e8f0] px-4 py-12">
      <div className="fixed right-4 top-4 z-40">
        <LanguageSwitch className="bg-white shadow-2xs" />
      </div>
      <div className="mx-auto max-w-2xl">
        {/* Brand Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-[#111827] text-white shadow-xl shadow-black/10">
            <Store className="size-7" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <Sparkles className="size-3.5" />
            <span>{t("settings.wizardBadge")}</span>
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#0f172a]">
            {user?.name ? t("settings.welcomeNamed", { name: user.name }) : t("settings.welcomeAnon")}
          </h1>
          <p className="mt-2 text-sm text-[#64748b]">
            {t("settings.onbSubtitle")}
          </p>
        </div>

        {/* Wizard Card */}
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 sm:p-8 shadow-xl shadow-slate-200/50">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Store Name */}
            <div>
              <label htmlFor="shopName" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                <Store className="size-4 text-[#64748b]" />
                {t("settings.storeNameRequired")}
              </label>
              <input
                id="shopName"
                type="text"
                required
                placeholder={t("settings.storeNamePh")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={status === "loading"}
                className="w-full rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm font-medium text-[#0f172a] placeholder-[#94a3b8] transition-all focus:border-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0f172a]/10 disabled:bg-[#f8fafc]"
              />
            </div>

            {/* Business Type */}
            <div>
              <label htmlFor="businessType" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                <Building2 className="size-4 text-[#64748b]" />
                {t("settings.businessType")}
              </label>
              <select
                id="businessType"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                disabled={status === "loading"}
                className="w-full rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-medium text-[#0f172a] transition-all focus:border-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0f172a]/10 disabled:bg-[#f8fafc]"
              >
                {BUSINESS_TYPES.map((bt) => (
                  <option key={bt.value} value={bt.value}>
                    {t(bt.labelKey)}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-[#64748b]">
                {getDefaultPriceOverride(businessType)
                  ? t("settings.onbFlexPricingHint")
                  : t("settings.onbFixedPricingHint")}
              </p>
            </div>

            {/* Store Address / Location */}
            <div>
              <label htmlFor="address" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                <MapPin className="size-4 text-[#64748b]" />
                {t("settings.addressRequired")}
              </label>
              <input
                id="address"
                type="text"
                required
                placeholder={t("settings.addressPh")}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={status === "loading"}
                className="w-full rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm font-medium text-[#0f172a] placeholder-[#94a3b8] transition-all focus:border-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0f172a]/10 disabled:bg-[#f8fafc]"
              />
            </div>

            {/* Currency */}
            <div className="grid grid-cols-1 gap-4">
              {/* Currency */}
              <div>
                <label htmlFor="currency" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                  <Coins className="size-4 text-[#64748b]" />
                  {t("settings.operatingCurrency")}
                </label>
                <select
                  id="currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  disabled={status === "loading"}
                  className="w-full rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-medium text-[#0f172a] transition-all focus:border-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0f172a]/10 disabled:bg-[#f8fafc]"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {t(c.labelKey)}
                    </option>
                  ))}
                </select>
              </div>

            </div>

            {/* Language */}
            <div>
              <label htmlFor="language" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                <Languages className="size-4 text-[#64748b]" />
                {t("settings.primaryLanguage")}
              </label>
              <select
                id="language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={status === "loading"}
                className="w-full rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-medium text-[#0f172a] transition-all focus:border-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#0f172a]/10 disabled:bg-[#f8fafc]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {t(l.labelKey)}
                  </option>
                ))}
              </select>
            </div>

            {/* Error banner */}
            {status === "error" && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
                {errorMessage}
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={status === "loading"}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f172a] py-3.5 text-sm font-semibold text-white shadow-lg shadow-black/10 transition-all hover:bg-[#1e293b] active:scale-[0.99] disabled:opacity-70"
              >
                {status === "loading" ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>{t("settings.settingUp")}</span>
                  </>
                ) : (
                  <>
                    <Store className="size-4" />
                    <span>{t("settings.launch")}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Footer info */}
        <p className="mt-6 text-center text-xs text-[#94a3b8]">
          {t("settings.onbFooter")}
        </p>
      </div>
    </div>
  );
}
