import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const CONTENT = new URL('../content/writing/', import.meta.url);
const TEMPLATE = new URL('./writing/article.html', import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const WORDS_A_MINUTE = 225;

const escape = (text) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

/** The `key: value` lines between the file's first two `---`, and the rest. */
function split(file, source) {
  const parts = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(source);
  if (!parts) throw new Error(`${file}: no front matter`);
  const about = {};
  for (const line of parts[1].split(/\r?\n/)) {
    const [, key, value] = /^(\w+):\s*(.*?)\s*$/.exec(line) ?? [];
    if (key) about[key] = /^".*"$/.test(value) ? JSON.parse(value) : value;
  }
  for (const key of ['title', 'author', 'slug'])
    if (!about[key]) throw new Error(`${file}: no ${key}`);
  if (!/^[a-z0-9-]+$/.test(about.slug)) throw new Error(`${file}: bad slug`);
  return { about, body: parts[2] };
}

const idOf = (text) =>
  text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** (Author, 2020), (Author & Author, n.d.) and the like. */
const CITATION = /\([^()<>]*,\s(?:\d{4}|n\.d\.)\)/g;

function render(body) {
  const sections = [];
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth, text }) {
        const id = idOf(text);
        if (depth === 2) sections.push({ id, text });
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      link({ href, tokens }) {
        return `<a href="${escape(href)}" target="_blank" rel="noopener">${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });
  const [text, cited] = marked.parse(body).split(/(?=<h2 id="works-cited">)/);
  const words = body.split(/^## Works Cited/m)[0].match(/\S+/g).length;
  return {
    sections,
    minutes: Math.max(1, Math.round(words / WORDS_A_MINUTE)),
    html:
      text.replace(CITATION, '<span class="citation">$&</span>') +
      (cited ? `<section class="works-cited">\n${cited}</section>\n` : ''),
  };
}

const dateOf = (date) =>
  `<time datetime="${date}">${new Date(`${date}T00:00:00Z`).toLocaleDateString(
    'en-US',
    { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' },
  )}</time>`;

/**
 * Every article in `content/writing/`: first those named in its `list.json`,
 * in that order, then any others, newest first.
 */
function readArticles(drafts) {
  const list = JSON.parse(readFileSync(new URL('list.json', CONTENT), 'utf8'));
  const place = (slug) => {
    const at = list.findIndex((entry) => entry.slug === slug);
    return at < 0 ? list.length : at;
  };
  return readdirSync(CONTENT)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const { about, body } = split(
        file,
        readFileSync(new URL(file, CONTENT), 'utf8'),
      );
      const listed = list[place(about.slug)];
      return {
        ...about,
        body,
        draft: about.draft === 'true',
        listTitle: listed?.title ?? about.title,
        tag: listed?.tag,
      };
    })
    .filter((article) => drafts || !article.draft)
    .sort(
      (a, b) =>
        place(a.slug) - place(b.slug) ||
        (b.date ?? '').localeCompare(a.date ?? ''),
    );
}

const DRAFT = '<span class="draft">Draft</span>';

const listOf = (articles) =>
  articles
    .map(
      ({ slug, listTitle, date, draft }) =>
        `<li><a href="/writing/${slug}/"><span>${escape(listTitle)}${draft ? ` ${DRAFT}` : ''}</span>${date ? dateOf(date) : ''}</a></li>`,
    )
    .join('\n      ');

function pageOf(article) {
  const { title, author, date, excerpt, tag, draft } = article;
  const { html, sections, minutes } = render(article.body);
  const parts = {
    title: escape(title),
    description: escape(excerpt ?? title),
    labels: [tag && `<span class="tag">${escape(tag)}</span>`, draft && DRAFT]
      .filter(Boolean)
      .join(' '),
    byline: [escape(author), date && dateOf(date), `${minutes} min read`]
      .filter(Boolean)
      .map((part) => `<span>${part}</span>`)
      .join(''),
    excerpt: excerpt ? `<p class="excerpt">${escape(excerpt)}</p>` : '',
    contents: sections.length
      ? `<nav class="contents" aria-label="Contents"><ol>${sections
          .map(
            ({ id, text }) => `<li><a href="#${id}">${escape(text)}</a></li>`,
          )
          .join('')}</ol></nav>`
      : '',
    body: html,
  };
  return readFileSync(TEMPLATE, 'utf8').replace(
    /<!--(\w+)-->/g,
    (_, name) => parts[name],
  );
}

/**
 * Turns `content/writing/*.md` into the list at `/writing/` and a page each at
 * `/writing/<slug>/`. Drafts are left out of every build except Vercel's
 * previews; they also show while developing.
 */
export function articles({ command }) {
  const drafts = command === 'serve' || process.env.VERCEL_ENV === 'preview';
  const pages = new Map(
    readArticles(drafts).map(({ slug }) => [
      path(`./writing/${slug}/index.html`),
      slug,
    ]),
  );
  const pageFor = (slug) =>
    pageOf(readArticles(drafts).find((article) => article.slug === slug));
  return {
    inputs: [...pages.keys()],
    plugin: {
      name: 'articles',
      enforce: 'pre',
      resolveId: (id) => (pages.has(id) ? id : null),
      load: (id) => (pages.has(id) ? pageFor(pages.get(id)) : null),
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html.replace('<!--articles-->', () => listOf(readArticles(drafts))),
      },
      configureServer(server) {
        server.middlewares.use(async (request, response, next) => {
          const slug = /^\/writing\/([a-z0-9-]+)\/?(?:\?|$)/.exec(
            request.url,
          )?.[1];
          if (![...pages.values()].includes(slug)) return next();
          response.setHeader('Content-Type', 'text/html');
          response.end(
            await server.transformIndexHtml(request.url, pageFor(slug)),
          );
        });
      },
    },
  };
}
