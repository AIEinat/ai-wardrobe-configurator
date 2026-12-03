import { addDraftPhoto, draftPhotos, submitDraft } from './state/draft.js';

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

// Photos of a wardrobe, stored privately in Supabase Storage through the backend.
const MAX_PHOTOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const photoInput = document.getElementById('photoInput');
const photoButton = document.getElementById('photoButton');
const photoStatus = document.getElementById('photoStatus');
const photoList = document.getElementById('photoList');

function showPhoto({ url }) {
  const item = document.createElement('li');
  const img = document.createElement('img');
  img.src = url;
  img.alt = `Attached photo ${photoList.children.length + 1}`;
  img.className = 'w-full h-20 object-cover rounded-lg';
  item.append(img);
  photoList.append(item);
  photoButton.disabled = photoList.children.length >= MAX_PHOTOS;
}

photoButton?.addEventListener('click', () => photoInput.click());

photoInput?.addEventListener('change', async () => {
  const file = photoInput.files[0];
  photoInput.value = '';
  if (!file) return;
  if (file.size > MAX_BYTES) {
    photoStatus.textContent = 'This photo is larger than 10 MB.';
    return;
  }
  photoButton.disabled = true;
  photoStatus.textContent = 'Uploading photo…';
  try {
    showPhoto(await addDraftPhoto(file));
    photoStatus.textContent = 'Photo added.';
  } catch (error) {
    photoStatus.textContent = `The photo was not added: ${error.message}`;
  } finally {
    photoButton.disabled = photoList.children.length >= MAX_PHOTOS;
  }
});

draftPhotos().then((photos) => photos.forEach(showPhoto)).catch(() => {});
