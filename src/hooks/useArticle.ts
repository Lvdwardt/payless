import { useEffect, useRef, useState } from "react";
import { getArchiveLink } from "@/utils/getArchiveLink";
import getArticle from "@/utils/getArticle";
import getNativeArticle from "@/utils/getNativeArticle";
import { isNativeMigratedHost, isPublisherDataHost } from "@/data/nativeSites";
import { getPublisherArticle } from "@/utils/getPublisherArticle";
import {
  ARCHIVE_BASE,
  buildArchiveChallengeUrl,
} from "@/utils/archiveDetect";
import { trackEvent, websiteFromUrl } from "@/hooks/useUmami";
import type { ArticleState, CaptchaStage } from "@/types/article";
import type { ReaderExperience } from "@/types/reader-experience";

const RETRY_INTERVAL_MS = 4000;
const FAST_RETRY_INTERVAL_MS = 2000;
const FAST_RETRY_WINDOW_MS = 90_000;
/** After asking archive.today to save a page, check back this often… */
const REQUEST_POLL_INTERVAL_MS = 10_000;
/** …for this long. Archive usually finishes within a minute or two. */
const REQUEST_POLL_WINDOW_MS = 10 * 60_000;

/** archive.today's own submit form; `run=1` starts the save straight away. */
export function buildArchiveRequestUrl(url: string): string {
  return `https://archive.ph/?run=1&url=${encodeURIComponent(url)}`;
}

async function resolveArticle(
  url: string,
  experience: ReaderExperience
): Promise<ArticleState> {
  const host = new URL(url).hostname;

  if (experience === "native" && isPublisherDataHost(host)) {
    const article = await getPublisherArticle(url);
    if (article) {
      return {
        status: "ready",
        mode: "native",
        article,
        archiveLink: url,
        partial: false,
      };
    }
  }

  const archiveLink = await getArchiveLink(url);

  if (archiveLink.status === "captcha") {
    return {
      status: "captcha",
      challengeUrl: archiveLink.challengeUrl,
      stage: archiveLink.stage,
    };
  }

  if (archiveLink.status === "error") {
    return { status: "error", message: archiveLink.message };
  }

  if (archiveLink.status === "not_found") {
    return { status: "not_archived" };
  }

  const useNative = experience === "native" && isNativeMigratedHost(host);

  if (useNative) {
    const nativeResult = await getNativeArticle(archiveLink.link, ARCHIVE_BASE, url);

    if (nativeResult.status === "captcha") {
      return {
        status: "captcha",
        challengeUrl: nativeResult.challengeUrl,
        stage: nativeResult.stage,
      };
    }

    if (nativeResult.status === "ok" && nativeResult.mode === "native") {
      return {
        status: "ready",
        mode: "native",
        article: nativeResult.article,
        archiveLink: archiveLink.link,
        partial: nativeResult.partial,
      };
    }

    // Native extraction failed for a non-captcha reason — fall back to the
    // legacy pipeline below without flipping the user's stored toggle.
  }

  const article = await getArticle(archiveLink.link, ARCHIVE_BASE, url);

  if (article.status === "captcha") {
    return {
      status: "captcha",
      challengeUrl: article.challengeUrl,
      stage: article.stage,
    };
  }

  if (article.status === "error") {
    return { status: "error", message: article.message };
  }

  if (article.mode !== "legacy") {
    return { status: "error", message: "Unexpected article mode." };
  }

  return {
    status: "ready",
    mode: "legacy",
    html: article.html,
    archiveLink: archiveLink.link,
    partial: article.partial,
  };
}

function captchaVia(challengeUrl: string): "proxy" | "direct" {
  return challengeUrl.includes("/solve") ? "proxy" : "direct";
}

/**
 * Fetch article content from archive, staying in-app through CAPTCHA challenges.
 */
export function useArticle(url: string, experience: ReaderExperience) {
  const [state, setState] = useState<ArticleState>({ status: "idle" });
  const captchaWindowRef = useRef<Window | null>(null);
  const inFlightRef = useRef(false);
  const stateRef = useRef(state);
  const captchaOpenedAtRef = useRef<number | null>(null);
  const captchaSeenAtRef = useRef<number | null>(null);
  const captchaStageRef = useRef<CaptchaStage | null>(null);
  const experienceRef = useRef(experience);
  const requestWindowRef = useRef<Window | null>(null);
  const [requestedAt, setRequestedAt] = useState<number | null>(null);
  const [requestTimedOut, setRequestTimedOut] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    experienceRef.current = experience;
  }, [experience]);

  function applyState(next: ArticleState) {
    const prev = stateRef.current;
    const domain = url ? websiteFromUrl(url) : "unknown";

    if (next.status === "captcha" && prev.status !== "captcha") {
      captchaSeenAtRef.current = Date.now();
      captchaStageRef.current = next.stage;
      trackEvent("captcha hit", {
        website: domain,
        stage: next.stage,
        via: captchaVia(next.challengeUrl),
      });
    }

    // Fire even if we briefly went through `loading` (manual retry).
    if (
      captchaSeenAtRef.current !== null &&
      (next.status === "ready" || next.status === "error")
    ) {
      const seenAt = captchaSeenAtRef.current;
      const stage =
        captchaStageRef.current ||
        (prev.status === "captcha" ? prev.stage : undefined);
      const via =
        prev.status === "captcha"
          ? captchaVia(prev.challengeUrl)
          : undefined;
      trackEvent(
        next.status === "ready" ? "captcha cleared" : "captcha failed",
        {
          website: domain,
          stage,
          via,
          ms: Date.now() - seenAt,
          opened: captchaOpenedAtRef.current !== null,
        }
      );
      captchaSeenAtRef.current = null;
      captchaStageRef.current = null;
    }

    if (requestedAt !== null && next.status !== "not_archived") {
      trackEvent(
        next.status === "ready" ? "archive request found" : "archive request ended",
        { website: domain, status: next.status, ms: Date.now() - requestedAt }
      );
      setRequestedAt(null);
      if (next.status === "ready") {
        requestWindowRef.current?.close();
        requestWindowRef.current = null;
      }
    }

    if (next.status === "ready" && next.partial) {
      trackEvent("partial snapshot", { website: domain, mode: next.mode });
    }

    if (next.status === "ready") {
      captchaWindowRef.current?.close();
      captchaWindowRef.current = null;
      captchaOpenedAtRef.current = null;
      trackEvent("reader mode", {
        website: domain,
        mode: next.mode,
        experience: experienceRef.current,
      });
    }

    setState(next);
  }

  useEffect(() => {
    setRequestedAt(null);
    setRequestTimedOut(false);

    if (!url) {
      setState({ status: "idle" });
      captchaSeenAtRef.current = null;
      captchaStageRef.current = null;
      captchaOpenedAtRef.current = null;
      return;
    }

    let cancelled = false;
    captchaOpenedAtRef.current = null;
    captchaSeenAtRef.current = null;
    captchaStageRef.current = null;

    async function load() {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setState({ status: "loading" });

      try {
        const next = await resolveArticle(url, experienceRef.current);
        if (!cancelled) {
          applyState(next);
        }
      } finally {
        inFlightRef.current = false;
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
    // applyState closes over url; reload when url or experience changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, experience]);

  // After CAPTCHA, archive often clears access for this device/IP — retry
  // silently while the challenge UI stays visible.
  useEffect(() => {
    if (state.status !== "captcha" || !url) return;

    let cancelled = false;

    async function silentRetry() {
      if (cancelled || inFlightRef.current) return;
      if (stateRef.current.status !== "captcha") return;
      if (document.visibilityState !== "visible") return;

      inFlightRef.current = true;
      try {
        const next = await resolveArticle(url, experienceRef.current);
        if (cancelled || stateRef.current.status !== "captcha") return;

        if (next.status === "captcha") {
          return;
        }

        applyState(next);
      } finally {
        inFlightRef.current = false;
      }
    }

    const onFocus = () => {
      void silentRetry();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void silentRetry();
      }
    };
    // iOS/Android often restore Payless from BFCache when leaving the solve
    // tab — effects don't remount, so retry explicitly on pageshow.
    const onPageShow = () => {
      void silentRetry();
    };
    const onSolveMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string } | null;
      if (data?.type === "payless-captcha-done") {
        void silentRetry();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("message", onSolveMessage);

    const tick = () => {
      const openedAt = captchaOpenedAtRef.current;
      const fast =
        openedAt !== null && Date.now() - openedAt < FAST_RETRY_WINDOW_MS;
      void silentRetry();
      intervalId = window.setTimeout(
        tick,
        fast ? FAST_RETRY_INTERVAL_MS : RETRY_INTERVAL_MS
      );
    };
    let intervalId = window.setTimeout(tick, FAST_RETRY_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("message", onSolveMessage);
      window.clearTimeout(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, url]);

  // After the visitor asks archive.today to save the page, check back until the
  // snapshot shows up, and right away whenever they return from archive's tab.
  useEffect(() => {
    if (state.status !== "not_archived" || requestedAt === null || !url) return;

    let cancelled = false;

    async function check() {
      if (cancelled || inFlightRef.current) return;
      if (document.visibilityState !== "visible") return;
      if (Date.now() - (requestedAt ?? 0) > REQUEST_POLL_WINDOW_MS) {
        setRequestTimedOut(true);
        return;
      }

      inFlightRef.current = true;
      try {
        const next = await resolveArticle(url, experienceRef.current);
        if (cancelled || next.status === "not_archived") return;
        applyState(next);
      } finally {
        inFlightRef.current = false;
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    const intervalId = window.setInterval(() => {
      void check();
    }, REQUEST_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.clearInterval(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, requestedAt, url]);

  function requestArchive() {
    if (!url) return;
    trackEvent("archive request", {
      website: websiteFromUrl(url),
      again: requestedAt !== null,
    });
    setRequestedAt(Date.now());
    setRequestTimedOut(false);
    requestWindowRef.current = window.open(
      buildArchiveRequestUrl(url),
      "payless-archive-request"
    );
  }

  function openCaptcha() {
    if (state.status !== "captcha" || !url) return;

    captchaOpenedAtRef.current = Date.now();
    trackEvent("captcha open", {
      website: websiteFromUrl(url),
      stage: state.stage,
      via: captchaVia(state.challengeUrl),
    });
    captchaWindowRef.current?.close();
    captchaWindowRef.current = window.open(
      state.challengeUrl || buildArchiveChallengeUrl(url),
      "payless-archive-captcha"
    );
  }

  function openArchive() {
    if (!url) return;
    trackEvent("captcha fallback", {
      website: websiteFromUrl(url),
      stage: state.status === "captcha" ? state.stage : undefined,
    });
    window.open(
      `https://archive.ph/${url}`,
      "payless-archive-read",
      "noopener,noreferrer"
    );
  }

  function retry() {
    if (!url || inFlightRef.current) return;

    trackEvent("captcha retry", {
      website: websiteFromUrl(url),
      stage: state.status === "captcha" ? state.stage : undefined,
    });

    void (async () => {
      inFlightRef.current = true;
      setState({ status: "loading" });
      try {
        const next = await resolveArticle(url, experienceRef.current);
        applyState(next);
      } finally {
        inFlightRef.current = false;
      }
    })();
  }

  return {
    state,
    isLoading: state.status === "loading",
    mode: state.status === "ready" ? state.mode : null,
    articleHtml: state.status === "ready" && state.mode === "legacy" ? state.html : "",
    nativeArticle:
      state.status === "ready" && state.mode === "native" ? state.article : null,
    articleLink: state.status === "ready" ? state.archiveLink : "",
    captchaUrl: state.status === "captcha" ? state.challengeUrl : null,
    isPartial: state.status === "ready" && state.partial,
    notArchived: state.status === "not_archived",
    archiveRequest:
      requestedAt === null
        ? ("idle" as const)
        : requestTimedOut
          ? ("timed_out" as const)
          : ("waiting" as const),
    requestArchive,
    error: state.status === "error" ? state.message : null,
    openCaptcha,
    openArchive,
    retry,
  };
}
