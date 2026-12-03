import { staffSignIn } from '../api/client.js';
import { saveStaffSession } from './session.js';

const form = document.getElementById('signInForm');
const errorBox = document.getElementById('signInError');
const errorText = document.getElementById('signInErrorText');
const passwordInput = document.getElementById('password');
const toggleBtn = document.getElementById('togglePassword');

function showError(message) {
  errorText.textContent = message;
  errorBox.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = form.elements.email.value.trim();
  if (!email || !passwordInput.value) return showError('Enter your email and password to continue.');
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  errorBox.hidden = true;
  try {
    saveStaffSession(await staffSignIn(email, passwordInput.value));
    window.location.href = 'requests.html';
  } catch (error) {
    showError(error.message);
    button.disabled = false;
  }
});

toggleBtn.addEventListener('click', () => {
  const show = passwordInput.type === 'password';
  passwordInput.type = show ? 'text' : 'password';
  document.getElementById('eyeIcon').classList.toggle('hidden', show);
  document.getElementById('eyeSlashIcon').classList.toggle('hidden', !show);
});
