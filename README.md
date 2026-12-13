# SVG Spirit

SVG Spirit combines individual SVG icons into a reusable SVG spritesheet. You can preview your icons, apply edits across the project, and keep a separate project file for future changes. Processing happens in your browser.

- [Add and manage sprites](docs/gallery.md)
- [Open, save, and restore projects](docs/projects.md)
- [Edit sprites and export an SVG](docs/editing-and-export.md)

To open a local checkout, serve the repository with any static HTTP server. For example, run the following from the repository root and open [SVG Spirit](http://localhost:8000/) in your browser.

```sh
python3 -m http.server 8000
```

## End-to-end tests

With Node.js 20 or newer and Python 3 installed, run the following from the repository root.

```sh
npm ci
npx playwright install --with-deps chromium firefox webkit
npm test
```

Playwright starts a local server and runs the user workflows in desktop Chromium and Firefox, Android-emulated Chromium, and iPhone-emulated WebKit. To run one browser, use a project name such as `npm test -- --project=iphone-webkit`. Failure traces are written to `test-results/`.

- [Gallery scenarios](tests/gallery.spec.js)
- [Project scenarios](tests/projects.spec.js)
- [Editor scenarios](tests/editors.spec.js)
- [SVG export scenarios](tests/export.spec.js)
- [Phone scenarios](tests/phone.spec.js)
