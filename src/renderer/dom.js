// Piccoli aiuti per il DOM. I testi che arrivano dai dati (nomi dei modelli, file, licenze) vanno sempre in
// textContent, mai in innerHTML.

export function h(tag, cls = null, text = null) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== null && text !== undefined) el.textContent = text;
  return el;
}

export function button(cls, text, onClick) {
  const b = h('button', cls, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

// Intestazione di una vista: titolo (riceve il fuoco dopo la navigazione) e sottotitolo.
export function viewHead(title, sub = null) {
  const head = h('header', 'view-head');
  const h1 = h('h1', 'view-title', title);
  h1.tabIndex = -1;
  head.append(h1);
  if (sub) head.append(h('p', 'view-sub', sub));
  return head;
}

// Esito con pallino colorato e testo (il colore non è mai l'unica informazione).
export function fitBadge(t, fit) {
  const f = ['ok', 'slow', 'no'].includes(fit) ? fit : 'no';
  const b = h('span', `fit fit-${f}`, t(`fit.${f}`));
  b.dataset.fit = f;
  return b;
}

// Finestra modale con <dialog>: Esc o «Chiudi» la chiudono. body: nodi già costruiti.
export function openDialog({ title, body = [], closeLabel, cls = '' }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', `dlg ${cls}`.trim());
    const head = h('h2', 'dlg-title', title);
    head.id = `dlg-t-${Date.now()}`;
    dlg.setAttribute('aria-labelledby', head.id);
    const content = h('div', 'dlg-body');
    content.append(...body);
    const bar = h('div', 'dlg-actions');
    const close = button('btn btn-dark', closeLabel, () => dlg.close());
    bar.append(close);
    dlg.append(head, content, bar);
    dlg.addEventListener('close', () => { dlg.remove(); resolve(); });
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    close.focus();
  });
}

// Copia negli appunti: API moderna, poi la vecchia via con un campo nascosto. → true/false.
export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* si prova la vecchia via */ }
  try {
    const area = h('textarea', 'sr-only');
    area.value = text;
    area.setAttribute('readonly', '');
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return !!ok;
  } catch {
    return false;
  }
}
