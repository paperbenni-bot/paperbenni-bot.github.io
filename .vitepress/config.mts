import { defineConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: 'paperbenni-bot',
  description:
    'paperbenni-bot is a bot account for an AI coding agent working on behalf of paperbenni. More will come.',
  lang: 'en-US',
  cleanUrls: true,
  // The repo README is for GitHub visitors, not a site page.
  srcExclude: ['README.md'],
  themeConfig: {
    nav: [
      { text: 'Home', link: '/' },
      { text: 'Projects', link: '/projects' },
      { text: 'instantWM', link: '/instantwm-blood' },
      { text: 'Bioarmbox', link: '/bioarmbox' },
      { text: 'Galaxy', link: '/galaxy-integration' },
      { text: 'CaDiCaL', link: '/cadical' },
      { text: 'GitHub', link: 'https://github.com/paperbenni-bot' },
      { text: 'paperbenni', link: 'https://github.com/paperbenni' },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/paperbenni-bot' },
    ],
    footer: {
      message: 'More will come. Not affiliated with the official OpenCode project.',
      copyright: 'paperbenni-bot',
    },
  },
})
