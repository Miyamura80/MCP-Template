import { createI18nMiddleware } from "fumadocs-core/i18n/middleware";
import { type NextFetchEvent, type NextRequest, NextResponse } from "next/server";
import { i18n } from "@/lib/i18n";

const localeMiddleware = createI18nMiddleware(i18n);

// The docs used to ship zh/es/ja pages. Send old links to the same page in
// English instead of letting the locale middleware turn them into /en/ja/...
const RETIRED_LOCALE = /^\/(zh|es|ja)(?=\/|$)/;

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  if (RETIRED_LOCALE.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(RETIRED_LOCALE, `/${i18n.defaultLanguage}`);
    return NextResponse.redirect(url, 308);
  }
  return localeMiddleware(request, event);
}

export const config = {
  // Exclude machine-facing endpoints from the i18n locale redirect. Without
  // this, `/llms-full.txt` is rewritten to `/en/llms-full.txt`, which has no
  // route and 404s; the LLM-text routes carry their own `lang` instead.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon-light.png|icon-dark.png|og/|llms-full.txt|llms.txt|llms.mdx/).*)"],
};
