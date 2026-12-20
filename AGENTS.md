# Local development

Use the sibling `../3d` checkout when developing the game alongside the engine. Keep `@nbonamy/3d` pinned to GitHub in `package.json` and `package-lock.json`.

From the game root, install dependencies on first setup, then link the engine and start Vite.

```sh
npm --prefix ../3d ci
npm ci
npm run engine:local
npm run dev
```

- Check the active engine with `node -p "require.resolve('@nbonamy/3d')"`. In local mode the path ends in `/3d/engine/index.js` outside the game repository.
- Running `npm ci` in the game restores the GitHub pin. Run `npm run engine:local` again to resume local development. Restart Vite after switching.
- The override only changes `node_modules`. Keep `file:../3d` out of the saved dependency and lockfile.
