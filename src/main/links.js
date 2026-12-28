// Link che l'app può aprire nel browser: solo https e solo questi siti (Hugging Face per le schede dei
// modelli, sito del Titolare). Tutto il resto si ignora, anche se arriva dalla pagina.
const ALLOWED_HOSTS = ['huggingface.co', 'xtremepc.it'];

function isAllowedExternal(url) {
  if (typeof url !== 'string') return false;
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  return ALLOWED_HOSTS.includes(u.hostname);
}

module.exports = { isAllowedExternal, ALLOWED_HOSTS };
