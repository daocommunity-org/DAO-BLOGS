import { useEffect, useState } from "react";

type Cooldown = { deadline: number; seconds: number };

function readCooldown(response: Response): Cooldown {
  const retryAfter = response.headers.get("Retry-After")?.trim();
  const now = Date.now();
  const deadline = retryAfter && /^\d+$/.test(retryAfter)
    ? now + Number(retryAfter) * 1000
    : Date.parse(retryAfter ?? "");

  if (!Number.isSafeInteger(deadline) || deadline <= now) return { deadline: 0, seconds: 0 };
  return { deadline, seconds: Math.ceil((deadline - now) / 1000) };
}

export function useRateLimitCooldown() {
  const [cooldown, setCooldown] = useState<Cooldown | null>(null);
  const deadline = cooldown?.deadline ?? 0;

  useEffect(() => {
    if (!deadline) return;
    let timer: number;
    function tick() {
      const remaining = deadline - Date.now();
      setCooldown((current) => current?.deadline === deadline
        ? (remaining > 0 ? { deadline, seconds: Math.ceil(remaining / 1000) } : null)
        : current);
      if (remaining > 0) timer = window.setTimeout(tick, Math.min(remaining, 1000));
    }
    timer = window.setTimeout(tick, Math.min(Math.max(0, deadline - Date.now()), 1000));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  return {
    limited: cooldown !== null,
    seconds: cooldown?.seconds ?? 0,
    clear: () => setCooldown(null),
    apply(response: Response) {
      if (response.status !== 429) return false;
      setCooldown(readCooldown(response));
      return true;
    },
  };
}

export function RateLimitNotice({
  id,
  limited,
  seconds,
  message,
}: {
  id: string;
  limited: boolean;
  seconds: number;
  message: string;
}) {
  return (
    <p id={id} role="status" className={limited ? "mt-2 text-xs text-muted-foreground" : undefined}>
      {limited && (
        <>
          {message}{" "}
          {seconds > 0 ? (
            <>
              <span className="sr-only">Try again shortly.</span>
              <span aria-hidden="true">Try again in {seconds}s.</span>
            </>
          ) : "Try again shortly."}
        </>
      )}
    </p>
  );
}
