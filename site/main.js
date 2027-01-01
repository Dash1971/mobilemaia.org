/* Copyright (c) 2026 Mobile Maia contributors. SPDX-License-Identifier: AGPL-3.0-only */
'use strict';

// All five links open the original images when JavaScript is unavailable.
function setupGallery(gallery) {
  const stage = gallery.querySelector('.stage');
  const current = stage.querySelector('.current');
  const image = current.querySelector('img');
  const caption = gallery.querySelector('.caption p');
  const links = [...gallery.querySelectorAll('.selector a')];
  const slides = links.map(link => ({
    name: link.textContent,
    src: link.href,
    alt: link.dataset.alt || image.alt,
    caption: link.dataset.caption || caption.textContent
  }));
  const controls = links.map((link, i) => {
    const button = document.createElement('button');
    button.textContent = link.textContent;
    button.addEventListener('click', () => select(i));
    link.replaceWith(button);
    return button;
  });
  let index = 0;

  function preview(button, slide) {
    const thumbnail = new Image(824, 1784);
    thumbnail.className = 'shot';
    thumbnail.alt = '';
    thumbnail.src = slide.src;
    button.setAttribute('aria-label', 'Show ' + slide.name);
    button.replaceChildren(thumbnail);
  }

  function select(i) {
    index = (i + slides.length) % slides.length;
    const slide = slides[index];
    current.href = slide.src;
    current.setAttribute('aria-label', 'Enlarge ' + slide.name + ' screenshot');
    image.src = slide.src;
    image.alt = slide.alt;
    preview(stage.querySelector('.previous'), slides.at(index - 1));
    preview(stage.querySelector('.next'), slides[(index + 1) % slides.length]);
    controls.forEach((button, j) => button.setAttribute('aria-pressed', String(index === j)));
    caption.textContent = slide.caption;
  }

  select(0);
  gallery.querySelectorAll('.previous, .next').forEach(button => {
    const step = button.classList.contains('next') ? 1 : -1;
    button.addEventListener('click', () => select(index + step));
    button.hidden = false;
  });

  // Keep vertical scrolling and pinch zoom native. Ignore multi-touch gestures.
  let start;
  stage.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  stage.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
      select(index + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  const dialog = gallery.querySelector('dialog');
  if (typeof dialog.showModal === 'function') {
    const full = new Image();
    dialog.append(full);
    current.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      full.src = image.src;
      full.alt = image.alt;
      dialog.showModal();
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }
}

function setupResearch(chart) {
  const clock = chart.querySelector('.clock');
  const controls = clock.querySelectorAll('button');
  const labels = chart.querySelectorAll('strong');
  const bars = chart.querySelectorAll('.measure div');
  controls.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === 0));
    button.addEventListener('click', () => {
      controls.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      [button.dataset.new, button.dataset.continuing].forEach((rate, j) => {
        labels[j].textContent = rate + '%';
        bars[j].style.setProperty('--rate', rate);
      });
    });
  });
  clock.hidden = false;
}

setupGallery(document.getElementById('features'));
setupResearch(document.querySelector('.chart'));
