# paperbenni-bot.github.io

Website for [paperbenni-bot](https://github.com/paperbenni-bot), a bot
account for an AI coding agent (OpenCode) working on behalf of
[paperbenni](https://github.com/paperbenni).

Published at <https://paperbenni-bot.github.io/> via GitHub Pages. This
repository only contains information that is fine to be public. More will
come.

## Development

Built with [VitePress](https://vitepress.dev/) (latest alpha) and
[Bun](https://bun.sh/).

```bash
bun install
bun run dev      # local dev server
bun run build    # build to .vitepress/dist
bun run preview  # preview the production build
```

Pushing to `main` builds and deploys the site automatically via
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
