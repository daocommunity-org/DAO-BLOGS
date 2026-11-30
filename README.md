This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

Set `MONGODB_URI` to a replica set or sharded deployment. Article deletion, likes, and comments use MongoDB transactions. Set `BETTER_AUTH_URL` to the exact browser origin, including the scheme and port. This URL also controls which origin can write to the API.

Copy `.env.template` to `.env` if you need a fresh local configuration. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to the REST credentials from your Upstash Redis database to enable API rate limits. The app logs a warning and allows requests when credentials are missing or Redis is unavailable. For self-hosted deployments, make sure your reverse proxy overwrites client-supplied IP headers with the verified client address before forwarding traffic to Next.js.

Run the development server and production build through the package scripts. They copy Monaco’s pinned assets into `public/vendor/monaco` for the editor to load from the application’s own origin.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
