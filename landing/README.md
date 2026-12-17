# Clipdesk landing page

This Next.js project builds independently of the Windows app. From this directory, run `npm ci` with Node.js 22 or newer and `npm run dev` to preview it on [localhost:3080](http://localhost:3080).

Run `npm run build` and `npm start` for the production Next.js server. Leave `STATIC_EXPORT` unset for deployments serving sponsor API routes.

## Sponsor logo uploads

Use an [R2 token](https://developers.cloudflare.com/r2/api/tokens/) with **Object Read & Write** scoped to the bucket in `R2_BUCKET_NAME`. Set the matching `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` as server-only variables. Check that `R2_ACCOUNT_ID` is the account ID and `R2_PUBLIC_BASE_URL` is the public HTTPS origin for that bucket. Update the production environment separately and redeploy after changing credentials.

Run `npm run check:logo` from this directory to test the credentials in the shell or `.env.local`. It sends a conditional PutObject to a fresh key with a deliberately unmatched ETag. HTTP 412 is expected and no object is saved. A 403 AccessDenied means the write was refused. Check the token permissions and bucket scope. The check does not start checkout or test public image delivery.

## Content

- Edit the demo captions, tour, feature list, FAQ and repository links in `pages/index.jsx`. Download links open the latest Clipdesk release on GitHub.
- Both previews share `public/meadow.webp` and the same ten chapters. The wallpaper fills each screen behind the transparent notch captures.
- The PNGs in `public/shots/` are transparent captures from the Clipdesk Windows renderer with sample data. Keep the top edge aligned and the transparent shoulders intact when replacing them. No desktop services or live sessions are connected on this site.
- Appearance and responsive layouts live in `styles.css`. Inter, Inter Tight and Shadows Into Light Two are hosted locally via Fontsource.
- [Blobi](https://blobi.space/) was the layout reference. The product images, name and features belong to Clipdesk.
