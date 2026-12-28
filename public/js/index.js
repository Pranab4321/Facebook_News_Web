const HEADLINES_API_URL = `${FB_API_BASE}/settings/headlines`;
let descriptionDialog;
let descriptionTrigger;
let savedScrollStyles;

function safeHeadlineUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch (_error) { return ''; }
}

function initDescriptionDialog() {
  descriptionDialog = document.getElementById('headlineDescriptionDialog');
  document.getElementById('closeHeadlineDescription').addEventListener('click', () => descriptionDialog.close());
  // Native dialog handles Escape, focus containment, and background inertness.
  descriptionDialog.addEventListener('close', () => {
    if (savedScrollStyles) {
      document.documentElement.style.overflow = savedScrollStyles.html;
      document.body.style.overflow = savedScrollStyles.body;
      savedScrollStyles = null;
    }
    if (descriptionTrigger?.isConnected) descriptionTrigger.focus({ preventScroll: true });
  });
  const outside = event => {
    const rect = descriptionDialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let startedOutside = false;
  descriptionDialog.addEventListener('pointerdown', event => { startedOutside = outside(event); });
  descriptionDialog.addEventListener('click', event => {
    if (startedOutside && outside(event)) descriptionDialog.close();
    startedOutside = false;
  });
}

function showHeadlineDescription(item, trigger) {
  document.getElementById('headlineDescriptionTitle').textContent = item.heading || 'Untitled headline';
  document.getElementById('headlineDescriptionText').textContent = item.description || 'No description available.';
  descriptionTrigger = trigger;
  if (!descriptionDialog.open) {
    savedScrollStyles = { html: document.documentElement.style.overflow, body: document.body.style.overflow };
    descriptionDialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
}

function createHeadlineCard(item) {
  const card = document.createElement('article');
  card.className = 'headline-card';
  card.setAttribute('aria-label', item.heading || 'News headline');
  const imageUrl = safeHeadlineUrl(item.thumbnailUrl);
  if (imageUrl) {
    const thumbnail = document.createElement('img');
    thumbnail.className = 'headline-thumbnail';
    thumbnail.src = imageUrl;
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    thumbnail.decoding = 'async';
    thumbnail.addEventListener('error', () => thumbnail.remove());
    card.append(thumbnail);
  }
  const actions = document.createElement('div');
  actions.className = 'headline-actions';
  const destination = safeHeadlineUrl(item.videoUrl) || safeHeadlineUrl(item.fblink);
  const link = document.createElement(destination ? 'a' : 'span');
  link.className = 'headline-readmore';
  link.textContent = 'Read more';
  if (destination) {
    link.href = destination;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Read more about ' + (item.heading || 'this news item') + ' (opens in a new tab)');
  } else { link.setAttribute('aria-disabled', 'true'); }
  const arrow = document.createElement('span');
  arrow.textContent = '→';
  arrow.setAttribute('aria-hidden', 'true');
  link.append(arrow);
  // A button styled as a link provides keyboard semantics for opening a dialog.
  const description = document.createElement('button');
  description.type = 'button';
  description.className = 'headline-description-link';
  description.textContent = 'Description';
  description.setAttribute('aria-haspopup', 'dialog');
  description.setAttribute('aria-controls', 'headlineDescriptionDialog');
  description.setAttribute('aria-label', 'Description of ' + (item.heading || 'this news item'));
  description.addEventListener('click', () => showHeadlineDescription(item, description));
  actions.append(link, description);
  card.append(actions);
  return card;
}

function showHeadlineState(root, message, retry = false) {
  const state = document.createElement('p');
  state.className = 'headlines-state';
  state.setAttribute('role', 'status');
  state.textContent = message;
  if (retry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Try again';
    button.addEventListener('click', loadHeadlines);
    state.append(button);
  }
  root.replaceChildren(state);
}

async function loadHeadlines() {
  const root = document.querySelector('.latest-grid');
  if (!root) return;
  root.setAttribute('aria-busy', 'true');
  showHeadlineState(root, 'Loading headlines…');
  try {
    const response = await fetch(HEADLINES_API_URL);
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Failed to load headlines');
    const headlines = Array.isArray(result.data) ? result.data : [];
    if (!headlines.length) {
      showHeadlineState(root, 'No headlines have been published yet.');
      return;
    }
    root.replaceChildren(...headlines.map(createHeadlineCard));
  } catch (error) {
    console.error('Error loading headlines:', error);
    showHeadlineState(root, 'Unable to load headlines. Please try again.', true);
  } finally { root.setAttribute('aria-busy', 'false'); }
}

document.addEventListener('DOMContentLoaded', () => {
  initDescriptionDialog();
  loadHeadlines();
});
