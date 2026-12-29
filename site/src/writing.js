import { CLOSE_ICON } from './shell.js';
import { WORKS } from './works.js';

const shelf = document.querySelector('.shelf');
const dialog = document.querySelector('.open-book');
const closeButton = dialog.querySelector('.close');
closeButton.innerHTML = CLOSE_ICON;

for (const work of WORKS) {
  const item = document.createElement('li');
  const book = document.createElement('button');
  book.type = 'button';
  book.className = `book ${work.id}`;
  const title = document.createElement('span');
  title.textContent = work.title;
  book.append(title);
  book.addEventListener('click', () => {
    dialog.dataset.book = work.id;
    dialog.querySelector('h2').textContent = work.title;
    dialog.querySelector('.book-text').textContent = work.text;
    dialog.querySelector('a').href = `/writing/read/?work=${work.id}`;
    dialog.showModal();
  });
  item.append(book);
  shelf.append(item);
}

closeButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
