"use client";

import { Heart } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { SignInDialog } from "@/features/auth/sign-in-dialog";
import { useSession } from "@/lib/auth-client";
import { useBlogEngagement } from "./blog-engagement";
import { RateLimitNotice, useRateLimitCooldown } from "./rate-limit-notice";

export function LikeButton({ blogId }: { blogId: string }) {
  const { data: session, isPending } = useSession();
  const { data, setLike } = useBlogEngagement();
  const [signInOpen, setSignInOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const retry = useRateLimitCooldown();
  const retryNoticeId = useId();
  const inFlight = useRef(false);
  const hasLiked = data?.hasLiked ?? false;

  async function toggleLike() {
    if (isPending || inFlight.current || retry.seconds) return;
    if (!session?.user) {
      setSignInOpen(true);
      return;
    }
    if (!data) return;

    const previousLiked = data.hasLiked;
    const previousCount = data.likesCount;
    inFlight.current = true;
    retry.clear();
    setSaving(true);
    setLike(!previousLiked, Math.max(0, previousCount + (previousLiked ? -1 : 1)));

    try {
      const response = await fetch(`/api/blogs/${blogId}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liked: !previousLiked }),
      });
      if (retry.apply(response)) {
        setLike(previousLiked, previousCount);
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success ||
          typeof result.liked !== "boolean" || typeof result.likesCount !== "number") {
        throw new Error(response.status < 500 && typeof result.error === "string" ? result.error : "");
      }
      setLike(result.liked, result.likesCount);
    } catch (error) {
      setLike(previousLiked, previousCount);
      const fallback = previousLiked ? "Couldn’t remove your like. Try again." : "Couldn’t like this post. Try again.";
      toast.error(error instanceof Error && error.message && error.name !== "SyntaxError" ? error.message : fallback);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={toggleLike}
        disabled={saving || isPending || retry.seconds > 0 || (!!session?.user && !data)}
        aria-label={hasLiked ? "Unlike post" : "Like post"}
        aria-describedby={retry.limited ? retryNoticeId : undefined}
        aria-pressed={hasLiked}
        aria-busy={saving}
        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-primary/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default aria-pressed:border-primary/50 aria-pressed:bg-primary/10 aria-pressed:text-primary motion-reduce:transition-none"
      >
        <Heart aria-hidden="true" className={hasLiked ? "size-4 fill-current" : "size-4"} />
        {hasLiked ? "Liked" : "Like"}
        <span aria-hidden="true" className="min-w-7 border-l border-current/20 pl-2 text-center text-xs tabular-nums">
          {data?.likesCount ?? "–"}
        </span>
      </button>
      <RateLimitNotice id={retryNoticeId} limited={retry.limited} seconds={retry.seconds} message="Too many like requests." />
      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} />
    </div>
  );
}
