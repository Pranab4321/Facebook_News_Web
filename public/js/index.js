const HEADLINES_API_URL = 'http://localhost:5000/api/settings/headlines';
const HEADLINE_CARD_ICONS = [
  'fas fa-microphone-alt',
  'fas fa-rocket',
  'fas fa-scale-balanced',
  'fas fa-futbol'
];

function createHeadlineCard(item, index) {
  const card = document.createElement('div');
  card.className = 'card';

  const icon = document.createElement('i');
  icon.className = HEADLINE_CARD_ICONS[index % HEADLINE_CARD_ICONS.length];

  const heading = document.createElement('h3');
  heading.textContent = item.heading || 'Untitled headline';

  const description = document.createElement('p');
  description.textContent = item.description || 'No description available.';

  const link = document.createElement('a');
  link.className = 'readmore';
  link.href = item.fblink || '#';
  link.target="_blank";
  link.innerHTML = 'Read more <i class="fas fa-arrow-right"></i>';

  card.append(icon, heading, description, link);
  return card;
}

function renderFallbackCard(root, message) {
  root.innerHTML = '';
  root.append(createHeadlineCard({
    heading: message,
    description: 'Please add headline data from the admin dashboard.',
    fblink: '#'
  }, 0));
}

async function loadHeadlines() {
  const root = document.querySelector('.latest-grid');
  if (!root) {
    return;
  }

  try {
    const response = await fetch(HEADLINES_API_URL);
    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || 'Failed to load headlines');
    }

    const headlines = Array.isArray(result.data) ? result.data : [];
    if (!headlines.length) {
      renderFallbackCard(root, 'No headlines found');
      return;
    }

    root.innerHTML = '';
    headlines.forEach((item, index) => {
      root.append(createHeadlineCard(item, index));
    });
  } catch (error) {
    console.error('Error loading headlines:', error);
    renderFallbackCard(root, 'Unable to load headlines');
  }
}

document.addEventListener('DOMContentLoaded', loadHeadlines);
