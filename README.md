# Notes

A mobile-first notes app for text notes and checklists. It is a static site you can install on a phone and also open in a desktop browser.

All data stays on the user's device in IndexedDB. There is no account, no server, and no tracking.

## Features

- Masonry grid of note cards, with a single-column list
- Text notes and checklists, with autosave
- Check, drag-reorder, and collapse checklist items
- Convert a note between text and a checklist
- Pin, colors, and labels (create, rename, delete, filter)
- Archive and trash, restore, empty trash, and automatic deletion after 30 days
- Search across titles and note content
- Drag notes to reorder the grid
- Import a Google Keep Takeout folder (JSON files or a `.zip`). Images in that export are skipped
- JSON export and import for backups
- Installable offline PWA
- Light, dark, and system appearance

## Build and run locally

```bash
npm ci
npm run build
npm run preview
```

The dev server is `npm run dev` at `http://127.0.0.1:41784/notes/`. Preview serves the production build at `http://127.0.0.1:41783/notes/`.

`npm test` runs the unit tests. `npm run samples` rewrites the generic sample Keep export in `samples/`.

## Deploy your own copy on GitHub Pages

This build uses Vite `base` `/notes/` and registers its service worker with that same scope. Other apps can share the origin as long as each one keeps its own scope.

1. Create a repository whose Pages URL ends in `/notes/`, or change `base` in `vite.config.ts` to your repository path (for example `/my-notes/`).
2. Use the same path in the manifest `id`, `start_url`, and `scope`, the icon URLs, and the service worker scope. The service worker file must stay inside that path so it does not control the rest of the origin.
3. Run `npm ci && npm run build`.
4. Publish the generated `site/` folder. For GitHub Pages, deploy from the branch folder that contains that build, and add an empty `.nojekyll` file (the build already includes one).

If you change the base path, rebuild before publishing. The IndexedDB database name is `notes`. Keep that name if you want this copy to open notes already stored by the same app on that origin.

## Sample Keep export

`samples/keep-takeout.zip` is a small, generic Takeout-shaped fixture for trying import. It is not anyone's notes.

## Notice

This project is provided as-is, without warranty, and is not maintained. Issues and pull requests are not monitored. You are welcome to fork it and make your own changes under the MIT license.
