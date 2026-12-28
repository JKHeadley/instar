// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  site: 'https://instar.sh',
  // The old comparison guide was retired (topic 145295); old links land on the introduction.
  redirects: {
    '/guides/vs-openclaw': '/introduction/',
  },
  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [
    starlight({
      title: 'Instar',
      logo: {
        src: './public/logo.png',
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/JKHeadley/instar' },
      ],
      customCss: [
        './src/styles/starlight-custom.css',
      ],
      // Force dark mode to match landing page — no light/dark toggle
      expressiveCode: {
        themes: ['github-dark'],
      },
      head: [
        {
          tag: 'script',
          content: `
            // Force dark mode — Instar is always dark
            document.documentElement.dataset.theme = 'dark';
            localStorage.setItem('starlight-theme', 'dark');
          `,
        },
      ],
      components: {
        // Hide the theme toggle by overriding with empty component
        ThemeSelect: './src/components/EmptyThemeSelect.astro',
      },
      sidebar: [
        {
          label: 'Getting Started',
          items: [
            { label: 'Introduction', slug: 'introduction' },
            { label: 'Installation', slug: 'installation' },
            { label: 'Quick Start', slug: 'quickstart' },
          ],
        },
        {
          label: 'Core Concepts',
          items: [
            { label: 'The Coherence Problem', slug: 'concepts/coherence' },
            { label: 'Values & Identity', slug: 'concepts/values' },
            { label: 'Coherence Is Safety', slug: 'concepts/safety' },
            { label: 'Philosophy', slug: 'concepts/philosophy' },
          ],
        },
        {
          label: 'Foundations',
          items: [
            { label: 'Standards Registry (Living Constitution)', slug: 'foundations/standards-registry' },
            { label: 'North Star — Continuous Working Awareness', slug: 'foundations/north-star' },
          ],
        },
        {
          label: 'EXO 3.0',
          items: [
            { label: 'EXO 3.0 Alignment', slug: 'features/exo3' },
            { label: 'Case Study: Governed vs Ungoverned (the control)', slug: 'features/exo3-case-study-meridian' },
            { label: 'Case Study: Unorthodox Values (Ironwood)', slug: 'features/exo3-case-study-ironwood' },
          ],
        },
        {
          label: 'Features',
          items: [
            { label: 'The Instar Apps', slug: 'features/apps' },
            { label: 'The Work Page', slug: 'features/work-page' },
            { label: 'Promises', slug: 'features/promises' },
            { label: 'Job Scheduler', slug: 'features/scheduler' },
            { label: 'Telegram Integration', slug: 'features/telegram' },
            { label: 'Tunnels', slug: 'features/tunnel' },
            { label: 'WhatsApp Integration', slug: 'features/whatsapp' },
            { label: 'Slack Integration', slug: 'features/slack' },
            { label: 'Lifeline', slug: 'features/lifeline' },
            { label: 'Conversational Memory', slug: 'features/memory' },
            { label: 'Memory Privacy', slug: 'features/memory-privacy' },
            { label: 'Evolution System', slug: 'features/evolution' },
            { label: 'Relationships', slug: 'features/relationships' },
            { label: 'Safety Gates', slug: 'features/safety-gates' },
            { label: 'Coherence Gate', slug: 'features/coherence-gate' },
            { label: 'Design Policy Inspection', slug: 'features/design-policy-inspection' },
            { label: 'Intent Alignment', slug: 'features/intent' },
            { label: 'Multi-Machine', slug: 'features/multi-machine' },
            { label: 'Machine Care', slug: 'features/machine-care' },
            { label: 'Serendipity Protocol', slug: 'features/serendipity' },
            { label: 'Threadline Protocol', slug: 'features/threadline' },
            { label: 'Agent Skills', slug: 'features/skills' },
            { label: 'Self-Healing', slug: 'features/self-healing' },
            { label: 'AutoUpdater', slug: 'features/autoupdater' },
            { label: 'Observability', slug: 'features/observability' },
            { label: 'Disk Steward', slug: 'features/disk-steward' },
            { label: 'Resource Ledger (CPU + Memory)', slug: 'features/resource-ledger' },
            { label: 'Cross-Framework Portability', slug: 'features/portability' },
            { label: 'Paste Handling', slug: 'features/paste-handling' },
            { label: 'Privacy Routing', slug: 'features/privacy-routing' },
            { label: 'Self-Healing Remediator', slug: 'features/remediator' },
            { label: 'Task Flows', slug: 'features/task-flows' },
            { label: 'Correction & Preference Learning', slug: 'features/correction-preference-learning' },
            { label: 'Scope-Accretion Completion Discipline', slug: 'features/scope-accretion' },
          ],
        },
        {
          label: 'Architecture',
          items: [
            { label: 'Under the Hood', slug: 'architecture/under-the-hood' },
            { label: 'The Living System', slug: 'architecture/the-living-system' },
            { label: 'Conversations: Custody and Writes', slug: 'architecture/conversations-custody' },
            { label: 'Conversations: Recovery and Privacy', slug: 'architecture/conversations-recovery-privacy' },
          ],
        },
        {
          label: 'Reference',
          items: [
            { label: 'CLI Commands', slug: 'reference/cli' },
            { label: 'API Endpoints', slug: 'reference/api' },
            { label: 'Blocker, Authorization, Failure & Framework-Issue Routes', slug: 'reference/ledger-and-request-routes' },
            { label: 'Configuration', slug: 'reference/configuration' },
            { label: 'File Structure', slug: 'reference/file-structure' },
            { label: 'Hooks', slug: 'reference/hooks' },
            { label: 'Default Jobs', slug: 'reference/default-jobs' },
            { label: 'Threadline Protocol', slug: 'reference/threadline-protocol' },
            { label: 'Threadline Module Reference', slug: 'reference/threadline-internals' },
          ],
        },
        {
          label: 'Guides',
          items: [
            { label: 'Instar in Your Organization', slug: 'guides/organizations' },
            { label: 'Agent Communication', slug: 'guides/agent-communication' },
            { label: 'Security Model', slug: 'guides/security' },
            { label: 'Contributor Checks', slug: 'guides/contributor-checks' },
          ],
        },
      ],
    }),
  ],

  adapter: vercel()
});
