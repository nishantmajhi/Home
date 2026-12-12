# Home

The personal site at <https://manishmajhi.com.np>. Two pages, no build step, no
dependencies, no framework: HTML, CSS, and a little JavaScript, served as files.

| | |
| --- | --- |
| `index.html` | A poem on non-duality. Clicking the heading opens the second page. |
| `devi/index.html` | The Kalika Yantra, drawn in 3D with plain WebGL, with a 2D version of the same page underneath it. |

## Running it

Open `index.html` in a browser. Everything resolves relatively, so the file
works from disk as well as from a server. If you would rather serve it:

```
python -m http.server 8000     # or any other static server
```

Both pages use one typeface, Newsreader, served from this site (`fonts/`), and
fall back to Georgia or the system serif without it. Nothing comes from
another host: the 3D page is plain WebGL with no library, so the site works
offline, Newsreader included.

## The two pages

### `index.html`

The poem, four links in the footer, and one piece of behaviour: clicking the
heading opens `devi/` in a new tab. The target is a relative URL, deliberately.
An earlier version built it from `window.location.origin`, which is a scheme
and a host with no path in it, so the link always pointed at the root of the
server — right only for as long as this page was the root as well. Opened from
disk it was wrong outright, because a `file:` URL's origin is `"file://"` in
Chrome and `"null"` in Firefox.

### `devi/index.html`

One page in three states.

**3D.** A canvas, a `<h1>` with the mantra, and a button that toggles
auto-rotation. The yantra is drawn with plain WebGL, no library — a bindu, five
nested downward triangles, circles, an eight-petal lotus, and the square
Bhupura, each at its own depth so that tilting the model separates them. Every
measurement in the model was taken from `img/yantra.webp`, so seen from the
front the model is the picture. Drag to rotate, wheel to zoom, double-click to
reset.

**2D.** The whole of the page again, written out inside a `<noscript>` block:
the mantra, a drawing of the yantra in inline SVG, and an accordion of questions and
answers. A browser with JavaScript switched off renders it and ignores the rest.

**2D, reached from the 3D page.** JavaScript being switched off is not the only
way the 3D page can fail to work, and it is the least likely one. WebGL may be
switched off, there may be no context to be had, or the driver may refuse to
compile a shader — and the engine used to throw on its first line and leave a
black page, with the scroll locked, showing a heading and a button that did
nothing. The bootstrap at the bottom of the page runs the engine inside a
`try`, locks the scroll only once it has started, and on failure calls
`showFallback()`, which unlocks the scroll and re-parses the `<noscript>` block
into the body. The visitor gets the 2D page instead of a black rectangle.

`tests/browser/run.js` exercises all three states in a real browser, with
WebGL refused and with every shader rejected.

## `js/age.js`

**No page in this project loads it, and there is no element with `id="age"` for
it to write to.** It is a live age counter, it works, and it is wired to
nothing.

It is kept because the intent is clear and the arithmetic is worth keeping: it
gives whole years, months and days between the author's date of birth and
today, counting months first and then measuring the days from the resulting
anniversary. That ordering matters — subtracting day numbers and borrowing the
length of the previous month, which is the obvious way and the way this file
used to do it, gives a *negative* number of days whenever the deficit is larger
than the month it borrows from. From 31 January to 1 March it borrows
February's 28 against a shortfall of 30.

To put it on a page, add an element with `id="age"` and a
`<script src="js/age.js"></script>` tag. `tests/markup.test.js` will tell you
if you add one without the other.

Note before you do: the file contains a full date of birth in plaintext. It is
not deployed today (`js/` is not in `.assetsignore`'s allowlist), so wiring it
up also means adding `!/js/` there, which publishes the date of birth with it.
See `review.md`.

## Tests

```
node tests/run.js                        # everything
node --test "tests/*.test.js"            # the half that needs no browser
node tests/browser/run.js                # the half that does
```

No npm, no `package.json`, no dependencies. Node 22 or later, because the test
runner is given a glob rather than a directory — Node 26 resolves a bare
directory argument as a module specifier and dies before running anything. Run
here against Node 26.4. The browser half finds Chrome or Edge itself and skips
cleanly if there is none.

| | |
| --- | --- |
| `tests/harness.js` | Loads `js/age.js` into a `node:vm` context with a fake document and a clock pinned to a chosen day. |
| `tests/age.test.js` | The age arithmetic, including every day between 2000 and 2100 checked against a reconstruction and against a slower reference. |
| `tests/markup.test.js` | The two pages as documents: link targets that exist with the case they are written in, ids the scripts look up, JSON-LD identity, Open Graph agreeing with the canonical URL, declared image dimensions matching the file's own bytes. |
| `tests/seo.test.js` | `robots.txt`, `sitemap.xml` against the pages' canonical URLs, and each page's social card. |
| `tests/deploy.test.js` | What a deploy would upload: nothing private, nothing a page does not use, and nothing a page uses left out. |
| `tests/browser/` | The real pages in headless Chrome, in all three of the states above. |

The tests assert the fixed behaviour only and read nothing from git history,
so a clone with a single commit runs them the same as one with the full log.

## Deploying

Cloudflare Workers Builds watches this repository on GitHub and deploys
`main` to `manishmajhi.com.np` on every push. There is no build step.

`wrangler.jsonc` is the configuration Workers Builds uses. Its assets directory
is the whole checkout, so `.assetsignore` decides what is published. It is an
allowlist: the two pages, `favicon.ico`, `robots.txt`, `sitemap.xml`, `css/`
and `devi/`. Anything else, including this README, `review.md`, the tests and
`js/age.js`, stays in the repository and off the site. A new top-level file or
folder is private until it is named in `.assetsignore`.
`tests/deploy.test.js` fails if a deploy would publish something no page uses,
or leave out something a page needs.

The Worker in the Cloudflare dashboard is called `home`, and the `name` in
`wrangler.jsonc` must match it, or the build fails.

## Fonts

Newsreader is self-hosted (the author's choice, 2026-12-12), so no visitor's
address reaches Google. `fonts/newsreader.css` holds the same faces Google
Fonts serves for `Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800`
(v26): variable weight and optical size, roman and italic, each in latin,
latin-ext and vietnamese subsets with Google's unicode ranges, so a browser
fetches only the subsets a page uses. The latin roman file is preloaded. The
font is under the SIL Open Font License 1.1 (`OFL-Newsreader.txt`, kept in the repository, not uploaded).

## Layout

```
index.html            the poem
css/theme.css         shared: colours, type, spacing
css/index.css         the poem page only
fonts/                Newsreader (newsreader.css, six woff2 files)
js/age.js             the age counter, loaded by nothing
favicon.ico
devi/index.html       the yantra, 3D and 2D, styles inline
devi/img/yantra.webp  3604x3604, the social card and the model's reference
devi/favicon.ico
tests/                see above
review.md             what was wrong, what was fixed, what was left
wrangler.jsonc        the Cloudflare deploy configuration
.assetsignore         what the deploy publishes (an allowlist)
```

## Licence

Free for personal, non-commercial use. You may use, study and modify this
software for yourself, but you may not use it commercially, and you may not
share or publish it, in its original form or modified. See [LICENSE](LICENSE)
for the full terms.

That covers the poem and the yantra page, which are the author's own writing.
