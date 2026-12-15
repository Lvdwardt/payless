import { useTranslation } from "react-i18next";
import { Archive, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type RequestArchiveCardProps = {
  status: "idle" | "waiting" | "timed_out";
  onRequest: () => void;
  onCheckAgain: () => void;
};

/**
 * Shown when archive.today has no copy of the article yet. The visitor asks
 * archive to save it in a new tab (archive's own form, so any CAPTCHA there is
 * theirs to solve); meanwhile Payless keeps checking and opens the article as
 * soon as the snapshot exists.
 */
export function RequestArchiveCard({
  status,
  onRequest,
  onCheckAgain,
}: RequestArchiveCardProps) {
  const { t } = useTranslation();

  return (
    <section className="w-full max-w-md px-2 text-center">
      <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Archive className="size-7" aria-hidden />
      </div>
      <h1 className="font-serif text-2xl tracking-tight text-foreground">
        {t("request.title")}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {t("request.description")}
      </p>

      {status === "idle" && (
        <div className="mt-8 flex flex-col gap-3">
          <Button type="button" size="lg" onClick={onRequest}>
            {t("request.button")}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("request.hint")}
          </p>
        </div>
      )}

      {status === "waiting" && (
        <div className="mt-8 flex flex-col gap-3">
          <p
            className="flex items-center justify-center gap-2 text-sm font-medium text-foreground"
            role="status"
          >
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {t("request.waiting")}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("request.waitingHint")}
          </p>
          <Button type="button" variant="outline" size="lg" onClick={onCheckAgain}>
            {t("request.checkAgain")}
          </Button>
          <Button type="button" variant="ghost" size="lg" onClick={onRequest}>
            {t("request.reopen")}
          </Button>
        </div>
      )}

      {status === "timed_out" && (
        <div className="mt-8 flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-foreground" role="status">
            {t("request.timedOut")}
          </p>
          <Button type="button" size="lg" onClick={onCheckAgain}>
            {t("request.checkAgain")}
          </Button>
          <Button type="button" variant="ghost" size="lg" onClick={onRequest}>
            {t("request.again")}
          </Button>
        </div>
      )}
    </section>
  );
}
