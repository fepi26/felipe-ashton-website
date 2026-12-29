import './shell.js';
import { WORKS } from './works.js';

const id = new URLSearchParams(location.search).get('work');
const work = WORKS.find((w) => w.id === id) ?? WORKS[0];
document.title = `${work.title} · Felipe Ashton`;
document.querySelector('h1').textContent = work.title;
const holder = document.querySelector('.pdf');
if (work.pdf) {
  const frame = document.createElement('iframe');
  frame.src = work.pdf;
  frame.title = `${work.title} (PDF)`;
  holder.append(frame);
} else holder.textContent = 'PDF coming soon';
