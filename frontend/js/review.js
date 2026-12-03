import { submitDraft } from './state/draft.js';

const form = document.getElementById('quotationForm');
const problem = document.getElementById('submitError');

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  const value = (name) => form.elements[name].value;
  button.disabled = true;
  problem.textContent = '';
  try {
    const reference = await submitDraft({
      customer_name: value('fullName'),
      phone: value('phone'),
      email: value('email'),
      customer_notes: value('requirements'),
    });
    window.location.href = `confirmation.html?ref=${encodeURIComponent(reference)}`;
  } catch (error) {
    problem.textContent = `Your request was not sent: ${error.message}`;
    button.disabled = false;
  }
});
