import { useTranslation } from "react-i18next";
import { Info } from "lucide-react";

type PartialSnapshotNoticeProps = {
  website: string;
};

/**
 * Explains a snapshot that stops after the intro: archive.today saved the
 * paywalled version of the page, so the rest of the article was never in the
 * archive. Placed above the article so it's read before the stub.
 */
export function PartialSnapshotNotice({ website }: PartialSnapshotNoticeProps) {
  const { t } = useTranslation();

  return (
    <aside
      className="mx-auto mt-2 flex max-w-2xl gap-3 rounded-lg border border-border bg-muted/50 px-4 py-3 text-left text-sm leading-relaxed text-foreground"
      role="note"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <p className="font-medium">{t("partial.title")}</p>
        <p className="mt-1 text-muted-foreground">
          {t("partial.description", { website })}
        </p>
      </div>
    </aside>
  );
}
