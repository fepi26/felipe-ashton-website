import { CLOSE_ICON } from './shell.js';

const element = (tag, className, text) => {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
};

/** "4 min ago", or the date when it is older than a day. */
function ago(time) {
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} hr ago`;
  return new Date(time).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function newTabLink(url, className) {
  const link = element('a', className);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

/** The card over the globe: the latest news, or the marker clicked last. */
export function createCard(card, { onClose }) {
  const close = element('button', 'icon-button close');
  close.type = 'button';
  close.ariaLabel = 'Close card';
  close.innerHTML = CLOSE_ICON;
  close.addEventListener('click', onClose);

  return {
    hide: () => (card.hidden = true),
    show(record) {
      const parts = [close];
      if (record.image) {
        const link = newTabLink(record.link.url, 'card-image');
        const image = element('img');
        image.src = record.image;
        image.alt = `Camera picture: ${record.title}`;
        // A picture that does not load leaves a card of text.
        image.addEventListener('error', () => link.remove());
        link.append(image);
        parts.push(link);
      }
      const meta = element('p', 'card-meta');
      meta.append(element('span', 'tag', record.tag), record.source);
      if (Number.isFinite(record.time))
        meta.append(
          ` · ${record.timeLabel ? `${record.timeLabel} ` : ''}${ago(record.time)}`,
        );
      const title = element('h2');
      const titleLink = newTabLink(record.link.url);
      titleLink.textContent = record.title;
      title.append(titleLink);
      parts.push(meta, title);
      if (record.facts.length) {
        const facts = element('ul', 'facts');
        facts.append(...record.facts.map((fact) => element('li', '', fact)));
        parts.push(facts);
      }
      if (record.note) parts.push(element('p', 'note', record.note));
      const more = newTabLink(record.link.url, 'more');
      more.textContent = record.link.label;
      parts.push(more);
      card.replaceChildren(...parts);
      card.dataset.kind = record.tag;
      card.hidden = false;
    },
  };
}
