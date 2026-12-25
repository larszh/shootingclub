import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "./fonts";
import "./globals.css";
import { ErrorReporter } from "@/components/error-reporter";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { Toaster } from "@/components/ui/toaster";
import { DialogHost } from "@/components/ui/dialog";
import { getCurrentUser } from "@/lib/auth";
import { DEFAULT_THEME_COLORS } from "@/lib/brand";
import { unstable_rethrow } from "next/navigation";
import { DEFAULT_LOCALE, INTL_LOCALE, getRequestLocale, getT, type Locale } from "@/lib/i18n";
import { LocaleProvider } from "@/components/locale";
import { ensureOverridesLoaded } from "@/lib/i18n/overrides";
import { I18nOverrides } from "@/lib/i18n/overrides-client";
import { Dictionaries } from "@/lib/i18n/dictionaries";
import { dictUrls } from "@/lib/i18n/dict-files";
import type { OverrideMap } from "@/lib/i18n/core";

/** Übersteuerte Übersetzungen (Admin → Übersetzungen); bei Fehlern keine. */
async function translationOverrides(): Promise<OverrideMap> {
  try {
    return await ensureOverridesLoaded();
  } catch (e) {
    unstable_rethrow(e);
    return {};
  }
}

/** Sprache des Requests; Next-interne Signale (dynamisches Rendering) nicht verschlucken. */
async function requestLocale(): Promise<Locale> {
  try {
    return await getRequestLocale();
  } catch (e) {
    unstable_rethrow(e);
    return DEFAULT_LOCALE;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const [locale] = await Promise.all([requestLocale(), translationOverrides()]);
  const t = getT(locale);
  return {
    title: { default: "Standchef", template: "%s · Standchef" },
    description: t("shell.meta.description"),
    applicationName: "Standchef",
    appleWebApp: { capable: true, title: "Standchef", statusBarStyle: "default" },
    icons: {
      icon: [
        { url: "/icons/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
  };
}

/** Gewählte Darstellung des angemeldeten Benutzers; «system» bzw. abgemeldet → null. */
async function forcedTheme(): Promise<"light" | "dark" | null> {
  try {
    const user = await getCurrentUser();
    return user?.themePref === "light" || user?.themePref === "dark" ? user.themePref : null;
  } catch (e) {
    // Next-interne Signale (dynamisches Rendering, Redirects) nicht verschlucken.
    unstable_rethrow(e);
    return null;
  }
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await forcedTheme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: theme
      ? DEFAULT_THEME_COLORS[theme]
      : [
          { media: "(prefers-color-scheme: light)", color: DEFAULT_THEME_COLORS.light },
          { media: "(prefers-color-scheme: dark)", color: DEFAULT_THEME_COLORS.dark },
        ],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [theme, locale, overrides] = await Promise.all([forcedTheme(), requestLocale(), translationOverrides()]);
  const urls = dictUrls();
  return (
    <html lang={INTL_LOCALE[locale]} className={`${GeistSans.variable} ${GeistMono.variable}`} data-theme={theme ?? undefined} suppressHydrationWarning>
      <head>
        {/* Texte gleichzeitig mit den Skripten laden, nicht erst wenn diese laufen */}
        <link rel="preload" as="fetch" href={urls[locale]} crossOrigin="anonymous" />
      </head>
      <body>
        <I18nOverrides overrides={overrides}>
          <Dictionaries locale={locale} urls={urls}>
            <LocaleProvider locale={locale}>
              {children}
              <Toaster />
              <DialogHost />
              <ServiceWorkerRegister />
              <ErrorReporter />
            </LocaleProvider>
          </Dictionaries>
        </I18nOverrides>
      </body>
    </html>
  );
}
