# Clipdesk landing page

This Next.js project builds independently of the Windows app. From this directory, run `npm ci` with Node.js 22 or newer and `npm run dev` to preview it on [localhost:3080](http://localhost:3080).

Run `npm run build` to generate the static site in `out/`. Serve the contents at the root of a web host. To preview the export locally, run `python -m http.server 3080 --bind 127.0.0.1 --directory out`.

## Content

- Edit the demo captions, tour, feature list, FAQ and repository links in `pages/index.jsx`. Download links open the latest Clipdesk release on GitHub.
- Both previews share `public/meadow.webp` and the same ten chapters. The wallpaper fills each screen behind the transparent notch captures.
- The PNGs in `public/shots/` are transparent captures from the Clipdesk Windows renderer with sample data. Keep the top edge aligned and the transparent shoulders intact when replacing them. No desktop services or live sessions are connected on this site.
- Appearance and responsive layouts live in `styles.css`. Inter, Inter Tight and Shadows Into Light Two are hosted locally via Fontsource.
- [Blobi](https://blobi.space/) was the layout reference. The product images, name and features belong to Clipdesk.
