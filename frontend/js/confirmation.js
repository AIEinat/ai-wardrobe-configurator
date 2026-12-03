// Shows the reference of the request just submitted (passed in the URL by the review page).
const reference = new URLSearchParams(location.search).get('ref') ?? '';
document.getElementById('requestReference').textContent = /^QR-\d{4}-\d{5}$/.test(reference) ? reference : '';
