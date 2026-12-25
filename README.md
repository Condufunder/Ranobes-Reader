# Ranobes Reader for Paperback 0.8

[Install and preview the four themes](https://condufunder.github.io/Ranobes-Reader/)

This independent English source turns public Ranobes chapter text into PNG pages on your device. It works with the Paperback 0.8 image reader interface. It is separate from ComixTo Plus.

**Version 1.1.1** reads the new Ranobes chapter index and removes duplicate synopses. Refresh the existing repository and update Ranobes Reader. Reopen the book and choose **Refresh Chapters**.

## Install

1. Open the [install page](https://condufunder.github.io/Ranobes-Reader/) in Safari on your iPhone.
2. Tap **Add to Paperback** and confirm. For a manual installation, add this external source repository in Paperback settings.

       https://condufunder.github.io/Ranobes-Reader

3. Open the new repository and install **Ranobes Reader**. The source has a Mature rating and follows the app’s content visibility rules.
4. Select the source in Search and search for **Reader Preview**. Open **The Last Lantern** to test rendering without requesting any novel. Then search by title or paste a Ranobes novel URL.

## Browse and sort

Open **Discover → Ranobes Reader** and tap a row to see more.

- **Latest Updates** follows [new chapter releases](https://ranobes.net/updates/) in order. When several chapters appear for one book, the list shows its newest one.
- **Most Popular** follows the [catalog sorted by views](https://ranobes.net/f/sort=news_read/order=desc/). It includes books across the full catalog. Ratings and seasonal rankings are separate measures.
- **All Novels** keeps the regular Ranobes catalog order.

Set **Browse order** in the source settings to choose which row appears first. It also sets the default for an empty search. Refresh Discover after changing it.

For a title search, open Ranobes Reader’s search filters and select one **Sort by** option. Most Popular uses the site’s view order. Latest Updates sorts matches by the latest chapter timestamp in batches of up to five result pages. A very broad title query can therefore show a newer result in a later batch. For a chronological list across the site, open Latest Updates in Discover. With no filter, title searches keep the site’s order.

## Long chapter lists

For books with more than 12 index pages, the extension checks the first, second and last pages and uses the site’s chapter count to map reading positions. Each end of the list can have a different number of entries. It loads other pages when you open a chapter. The reader shows the title from the site at the start of the text.

Entries marked **Reading order** show a position in the book. This can differ from the printed chapter number for extras and split chapters. A new release at the newest end leaves existing position IDs unchanged. Adding or removing older entries can shift positions. Existing read markers and downloads from older versions may remain attached to URL-based IDs. Books with up to 12 pages keep their URL-based IDs.

## Reading

Use **Settings → Sources → Ranobes Reader** to change the page theme, typeface, text size or line spacing. For **Custom colors**, enter a six-digit hex value in each color field. Reopen a chapter to see changes. Already downloaded pages retain their colors. For English books, try left-to-right or vertical reading with width fitting.

The presets match the chapter surface and paragraph text measured on Ranobes. Dark Amoled is the initial selection.

| Theme | Page | Text |
| --- | --- | --- |
| Green | #FFFFFF | #1A1A1A |
| Dark Green | #474747 | #CCCCCC |
| Dark Blue | #2D3649 | #BEC3CE |
| Dark Amoled | #19191A | #CCCCCC |

Choose Noto Sans or Noto Serif and a size from 14 through 24. Sizes are approximate at a 390-point page width. A font or size change can move a passage to a different page.

## Compatibility and troubleshooting

- This is an experimental 0.8 release. Native iPhone rendering and downloads still need confirmation. Try the included sample first.
- If the same fallback image appears on every page, try **Page delivery → Inline PNG** and reopen a fresh chapter. Some app versions may reject data URLs. Large chapters need more memory in inline mode.
- If the site asks for verification, use Paperback’s built-in website viewer for Ranobes. Complete the check there, then retry. The extension does not solve challenges.
- If a new release changes the chapter index while you are reading, refresh chapters and reopen the entry. Refresh also resumes interrupted short lists.
- The image reader does not offer selectable text, native text search or text-to-speech for rendered pages. The renderer targets English prose. Rare symbols may appear as a replacement glyph. Inline illustrations are represented by their alternative text when provided. Site comments and reader tools are omitted.

## Privacy

Search, book details, covers, chapter lists and chapter content come directly from Ranobes. The extension includes no analytics or diagnostic upload. The repository does not contain novels.

**Standard** mode keeps the latest eight rendered chapter layouts (including their text) and one recent chapter index in local extension storage. This lets Paperback request individual pages. For each page the app fetches a static PNG template of 128, 192 or 320 KiB from this repository’s GitHub Pages site. Its URL contains a size class, local slot, random token and page number. The extension writes the rendered image into the existing native buffer on your device. These requests do not include the title, chapter URL or text. As with any web request, GitHub can see the IP address and request timing.

**Inline PNG** mode generates the full set of pages locally, without a placeholder request or a new chapter layout in extension storage. The app may still cache images, downloads and reading history. Use **Clear local page and list cache** in the source settings to clear the extension’s cache. Close open chapters first. This leaves Paperback’s own downloads and history alone.

## Development

Use Node 20 or newer, then run the following commands from the project root.

~~~sh
npm install
npm run build
npm test
~~~

The build expects NotoSans-Regular.ttf and NotoSerif-Regular.ttf in /usr/share/fonts/truetype/noto or a directory named by the NOTO_DIR environment variable. A build creates the installable source, its icons and fallback page, and versioning.json. The hand-built bundle targets the Paperback 0.8.7 API and has no external runtime script dependencies. Paperback supplies its own Cheerio and App bridge. The test suite runs the published bundle in a JavaScript sandbox with a mock 0.8 bridge, HTML fixtures and PNG decoding.

- reader.js handles website parsing, the native settings form, and the local chapter cache.
- renderer.js wraps text, paginates, blends glyph masks and encodes indexed PNG images.
- build.cjs produces the glyph masks from local fonts and bundles pako with the runtime.
- test.cjs covers search, chapter listing and resumption, long-book position resolution, rendering, settings and page delivery.
- index.html previews the same renderer with original sample text.

For background on 0.8 image handling, see the [PopMango 0.8 conversion notes](https://github.com/PoppingMangoSources/popmango-paperback-sources/blob/3d79ec4631c121a9b35a034dd3337b522192b568/docs/CONVERSION.md). The renderer keeps the response length fixed using a private ancillary PNG chunk before IEND. A regression test simulates a failed raw data constructor and verifies the original buffer and decoded pixels.

The site schema and parser behavior were informed by [Inkdex’s Ranobes extension for 0.9](https://github.com/PoppingMangoSources/general-extensions-mangago/tree/ffc30b9fc037238cd2df856763dd1aace418cdbb/src/Ranobes). This project is licensed under GPL-3.0-or-later. See [LICENSE](LICENSE), [NOTICES.txt](NOTICES.txt) and the embedded third-party licenses in the bundle.
