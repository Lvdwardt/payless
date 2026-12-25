import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/hooks/useUmami";

const COPIED_RESET_MS = 2000;

type ShareButtonProps = {
  articleUrl: string;
  title?: string;
};

export function ShareButton({ articleUrl, title }: ShareButtonProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeoutId = window.setTimeout(() => setCopied(false), COPIED_RESET_MS);
    return () => window.clearTimeout(timeoutId);
  }, [copied]);

  const handleShare = async () => {
    const url = `${window.location.origin}/?url=${encodeURIComponent(articleUrl)}`;
    trackEvent("share", { articleLink: articleUrl });

    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (error) {
      console.error("Could not copy share link:", error);
    }
  };

  return (
    <Button type="button" size="sm" variant="ghost" onClick={handleShare}>
      {copied ? <Check aria-hidden /> : <Share2 aria-hidden />}
      {copied ? t("reader.shareCopied") : t("reader.share")}
    </Button>
  );
}
