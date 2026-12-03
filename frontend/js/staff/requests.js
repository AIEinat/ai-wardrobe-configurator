// Request list for signed-in staff, loaded from the database. Values are inserted with
// textContent only: names and emails are customer input.
import { staffFetch } from './session.js';

const LABEL = { new: 'New', under_review: 'Under review', quoted: 'Quoted', closed: 'Closed' };
const BADGE = {
  new: 'bg-sienna-subtle text-sienna border-[#eed0be]',
  under_review: 'bg-[#fdf6e7] text-[#8a5a00] border-[#efdcb0]',
  quoted: 'bg-[#eef3fb] text-[#2f5d8a] border-[#cfdcef]',
  closed: 'bg-[#f1efed] text-muted-text border-outline-variant',
};
const ACTIVE = ['font-semibold', 'text-sienna', 'border-sienna'];
const IDLE = ['font-medium', 'text-muted-text', 'hover:text-bark', 'border-transparent'];

const tbody = document.querySelector('tbody');
const tabs = document.querySelectorAll('[data-status]:is(button)');
const counter = [...document.querySelectorAll('span')].find((el) => /^\d+–\d+ of \d+$/.test(el.textContent.trim()));

function cell(className, ...children) {
  const td = document.createElement('td');
  td.className = `py-4 px-5 ${className}`;
  children.forEach((child) => td.append(child));
  return td;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function row(r) {
  const tr = document.createElement('tr');
  tr.dataset.status = LABEL[r.status];
  tr.className = 'hover:bg-[#fbf6ef] transition-colors duration-150';
  const open = el('a', 'text-xs font-semibold text-sienna hover:text-sienna-hover px-3 py-1.5 rounded-custom border border-sienna/40 hover:border-sienna bg-white transition-all shadow-xs', 'Open');
  open.href = `request.html?ref=${encodeURIComponent(r.reference)}`;
  tr.append(
    cell('font-mono text-xs font-semibold text-bark', r.reference),
    cell('', el('div', 'font-medium text-bark', r.customer_name), el('div', 'text-xs text-muted-text', r.email)),
    cell('text-muted-text font-medium', r.wardrobe_type === 'sliding' ? 'Sliding' : 'Hinged'),
    cell('font-mono text-xs text-bark', `${r.width_mm} × ${r.height_mm} × ${r.depth_mm}`),
    cell('text-muted-text text-xs whitespace-nowrap', new Date(r.submitted_at).toLocaleDateString(undefined, { dateStyle: 'medium' })),
    cell('', el('span', 'text-xs text-muted-text', 'Not validated yet')),
    cell('', el('span', `inline-flex items-center px-2.5 py-1 rounded-custom text-xs font-semibold border ${BADGE[r.status]}`, LABEL[r.status])),
    cell('text-center font-mono text-xs text-muted-text', `v${r.revision}`),
    cell('text-right whitespace-nowrap', open),
  );
  return tr;
}

function message(text) {
  const tr = document.createElement('tr');
  const td = el('td', 'py-10 px-5 text-center text-sm text-muted-text', text);
  td.colSpan = 9;
  tr.append(td);
  tbody.replaceChildren(tr);
}

function show(status) {
  tbody.querySelectorAll('tr[data-status]').forEach((tr) => { tr.hidden = status !== '' && tr.dataset.status !== status; });
  tabs.forEach((t) => {
    const on = t.dataset.status === status;
    t.classList.add(...(on ? ACTIVE : IDLE));
    t.classList.remove(...(on ? IDLE : ACTIVE));
  });
}

function render(requests) {
  if (requests.length === 0) message('No quotation requests yet.');
  else tbody.replaceChildren(...requests.map(row));
  tabs.forEach((tab) => {
    const count = tab.dataset.status === '' ? requests.length : requests.filter((r) => LABEL[r.status] === tab.dataset.status).length;
    tab.querySelector('span:last-child').textContent = count;
  });
  if (counter) counter.textContent = `${requests.length ? 1 : 0}–${requests.length} of ${requests.length}`;
}

tabs.forEach((tab) => tab.addEventListener('click', () => show(tab.dataset.status)));
message('Loading requests…');
staffFetch('/api/staff/requests')
  .then((requests) => requests && render(requests))
  .catch((error) => message(`Could not load requests: ${error.message}`));
