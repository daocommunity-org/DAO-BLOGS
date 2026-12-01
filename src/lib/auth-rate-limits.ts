export const authRateLimits = [
  { path: "/get-session", tier: "authSession", max: 300, window: 60 },
  { path: "/sign-in/social", tier: "authSignIn", max: 120, window: 60 },
  { path: "/callback/google", tier: "authCallback", max: 240, window: 60 },
] as const;
