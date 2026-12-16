import { getLLMText, source } from "@/lib/source";
import { i18n } from "@/lib/i18n";
import { type NextRequest } from "next/server";

export const revalidate = false;

export async function GET(req: NextRequest) {
  // Unknown or retired languages (the docs used to ship zh/es/ja) get the
  // English export instead of an empty 200.
  const requested = req.nextUrl.searchParams.get("lang");
  const lang =
    requested && (i18n.languages as string[]).includes(requested)
      ? requested
      : i18n.defaultLanguage;
  const pages = source.getPages(lang);
  const scanned = await Promise.all(pages.map(getLLMText));

  return new Response(scanned.join("\n\n"));
}
