const contact = document.querySelector('#contact');
const stage = contact.querySelector('.contact-stage');
const dialog = contact.querySelector('.contact-dialog');
const form = dialog.querySelector('form');
const title = dialog.querySelector('#message-title');
const instructions = dialog.querySelector('#message-instructions');
const submitLabel = form.querySelector('[type="submit"]').firstChild;

const channels = {
  email: {
    label: 'Email',
    destination(name, message) {
      const subject = encodeURIComponent(`Portfolio inquiry from ${name}`);
      return `mailto:${contact.dataset.email}?subject=${subject}&body=${encodeURIComponent(message)}`;
    },
  },
  whatsapp: {
    label: 'WhatsApp',
    destination(name, message) {
      const text = encodeURIComponent(`${message}\n\nFrom ${name}`);
      return `https://wa.me/${contact.dataset.whatsapp}?text=${text}`;
    },
  },
};

let selectedChannel = channels.email;
for (const button of contact.querySelectorAll('[data-contact]')) {
  button.addEventListener('click', () => {
    selectedChannel = channels[button.dataset.contact];
    title.textContent = `Message via ${selectedChannel.label}`;
    instructions.textContent = `A draft will open in ${selectedChannel.label === 'Email' ? 'your email app' : 'WhatsApp'} for review and sending.`;
    submitLabel.textContent = `Continue to ${selectedChannel.label} `;
    dialog.showModal();
  });
}

dialog.querySelector('.contact-close').addEventListener('click', () => dialog.close());
const fields = [form.elements.namedItem('name'), form.elements.namedItem('message')];
for (const field of fields) {
  field.addEventListener('input', () => field.setCustomValidity(''));
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const [name, message] = fields.map(field => field.value.trim());
  const empty = fields.find(field => !field.value.trim());
  if (empty) {
    empty.setCustomValidity('Please fill out this field.');
    empty.reportValidity();
    return;
  }
  const destination = selectedChannel.destination(name, message);
  if (selectedChannel === channels.email) window.location.href = destination;
  else window.open(destination, '_blank', 'noopener,noreferrer');
});

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
if (!reducedMotion.matches && 'IntersectionObserver' in window) {
  const revealThreshold = .36;
  stage.classList.add('awaiting-reveal');
  const reveal = () => {
    stage.classList.remove('awaiting-reveal');
    observer.disconnect();
  };
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.intersectionRatio >= revealThreshold)) reveal();
  }, { threshold: revealThreshold });
  stage.addEventListener('focusin', reveal, { once: true });
  observer.observe(stage);
}
