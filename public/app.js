const $ = (selector) => document.querySelector(selector);
const PAGE_SIZE = 8;
const STORAGE = { token: 'margem.token', user: 'margem.user', theme: 'fastresenha.theme' };

const byRecent = (a, b) => new Date(b.criadoEm) - new Date(a.criadoEm);
const SORTS = {
  recentes: byRecent,
  antigas: (a, b) => byRecent(b, a),
  'maior-nota': (a, b) => Number(b.nota) - Number(a.nota) || byRecent(a, b),
  'menor-nota': (a, b) => Number(a.nota) - Number(b.nota) || byRecent(a, b),
  'mais-curtidas': (a, b) => Number(b.likes || 0) - Number(a.likes || 0) || byRecent(a, b),
};

// Cada lista de resenhas (comunidade e perfil) tem seu filtro, ordenação e paginação.
const LISTS = {
  community: { list: '#reviews-list', state: '#reviews-state', more: '#reviews-more', filter: '#community-filter', sort: '#community-sort', toolbar: '#community-toolbar' },
  profile: { list: '#profile-list', state: '#profile-state', more: '#profile-more', filter: '#profile-filter', sort: '#profile-sort', toolbar: '#profile-toolbar' },
};

const freshListOptions = () => ({ query: '', sort: 'recentes', limit: PAGE_SIZE });

const state = {
  token: sessionStorage.getItem(STORAGE.token),
  user: readStoredUser(),
  reviews: [],
  reviewsStatus: 'loading',
  reviewsError: null,
  selectedBook: null,
  selectedBookReviews: [],
  selectedBookSummary: null,
  editingReview: null,
  reviewFromBook: false,
  rating: 0,
  authMode: 'login',
  searchController: null,
  view: 'explorar',
  profileId: null,
  lists: { community: freshListOptions(), profile: freshListOptions() },
};

function readStoredUser() {
  try { return JSON.parse(sessionStorage.getItem(STORAGE.user) || 'null'); }
  catch { return null; }
}

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined && text !== null) item.textContent = String(text);
  return item;
}

function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function initials(name) {
  const clean = String(name || '').trim();
  if (!clean) return '?';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function sameId(a, b) {
  return a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);
}

function profileHref(user) {
  return `#perfil/${encodeURIComponent(user.id)}`;
}

/* ---------- Tema ---------- */

function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  $('#theme-toggle').setAttribute('aria-label', dark ? 'Ativar tema claro' : 'Ativar tema escuro');
  $('#theme-toggle').title = dark ? 'Tema claro' : 'Tema escuro';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#111113' : '#ffffff';
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(STORAGE.theme, next); } catch { /* armazenamento indisponível */ }
  applyTheme(next);
}

function watchSystemTheme() {
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  if (!media) return;
  media.addEventListener('change', (event) => {
    let stored = null;
    try { stored = localStorage.getItem(STORAGE.theme); } catch { /* ignora */ }
    if (!stored) applyTheme(event.matches ? 'dark' : 'light');
  });
}

/* ---------- Elementos visuais ---------- */

function safeImageUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.protocol === 'http:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') parsed.protocol = 'https:';
    return parsed.href;
  } catch { return null; }
}

function cover(book) {
  const imageUrl = safeImageUrl(book?.capaUrl);
  if (!imageUrl) return node('div', 'book-cover-fallback', book?.titulo || 'Capa indisponível');
  const image = node('img', 'book-cover');
  image.src = imageUrl;
  image.alt = `Capa de ${book.titulo || 'livro'}`;
  image.loading = 'lazy';
  image.onerror = () => image.replaceWith(node('div', 'book-cover-fallback', book?.titulo || 'Capa indisponível'));
  return image;
}

function starIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 2.6 14.9 8.5l6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95L12 2.6Z');
  svg.append(path);
  return svg;
}

function thumbIcon(down = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (down) svg.classList.add('thumb-down');
  for (const d of ['M7 10v12', 'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z']) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function ratingDisplay(value) {
  const row = node('span', 'rating');
  const rating = Number(value);
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', `Nota ${rating} de 5`);
  for (let i = 1; i <= 5; i++) {
    const star = starIcon();
    if (i > rating) star.classList.add('rating-empty');
    row.append(star);
  }
  return row;
}

function skeleton(className) {
  const item = node('div', `skeleton ${className}`);
  item.setAttribute('aria-hidden', 'true');
  return item;
}

function bookSkeletons(count) {
  return Array.from({ length: count }, () => {
    const card = node('div', 'book-card skeleton-card');
    card.setAttribute('aria-hidden', 'true');
    card.append(skeleton('sk-cover'), skeleton('sk-line sk-title w80'), skeleton('sk-line w60'));
    return card;
  });
}

function reviewSkeletons(count) {
  return Array.from({ length: count }, () => {
    const row = node('div', 'review-row');
    row.setAttribute('aria-hidden', 'true');
    const info = node('div');
    info.append(skeleton('sk-line sk-title w80'), skeleton('sk-line w40'));
    const body = node('div', 'review-body');
    body.append(skeleton('sk-line w30'), skeleton('sk-line'), skeleton('sk-line w80'));
    row.append(skeleton('sk-cover'), info, body, node('div'));
    return row;
  });
}

function setStateMessage(selector, message, isError = false) {
  const element = $(selector);
  element.textContent = message;
  element.classList.toggle('error', isError);
  element.hidden = !message;
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.hidden = true; }, 4500);
}

/* ---------- Diálogo de confirmação ---------- */

function confirmAction({ title, message, confirmLabel = 'Confirmar' }) {
  const dialog = $('#confirm-dialog');
  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;
  $('#confirm-ok').textContent = confirmLabel;
  dialog.returnValue = '';
  dialog.showModal();
  $('#confirm-cancel').focus();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

/* ---------- API ---------- */

async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...options.headers };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  let response;
  try { response = await fetch(`/api${path}`, { ...options, headers }); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.');
  }
  if (response.status === 204) return null;
  let data;
  try { data = await response.json(); }
  catch { throw new Error('A API retornou uma resposta inesperada.'); }
  if (!response.ok) {
    if (response.status === 401 && state.token && !path.startsWith('/auth/')) {
      clearSession();
      showToast('Sua sessão expirou. Entre novamente.');
    }
    throw new Error(data?.erro || `Erro ${response.status}`);
  }
  return data;
}

/* ---------- Sessão e header ---------- */

function saveSession(result) {
  state.token = result.token;
  state.user = result.usuario;
  sessionStorage.setItem(STORAGE.token, result.token);
  sessionStorage.setItem(STORAGE.user, JSON.stringify(result.usuario));
  updateAccount();
  setView({ scroll: false });
  refreshAfterSessionChange();
}

// Recarrega as resenhas para trazer (ou limpar) a reação do usuário em cada uma
function refreshAfterSessionChange() {
  loadReviews();
  if ($('#book-dialog').open && state.selectedBook) openBook(state.selectedBook);
}

function clearSession() {
  state.token = null;
  state.user = null;
  sessionStorage.removeItem(STORAGE.token);
  sessionStorage.removeItem(STORAGE.user);
  updateAccount();
  if (location.hash === '#perfil') location.hash = '#resenhas';
  else setView({ scroll: false });
  refreshAfterSessionChange();
}

function logout() {
  clearSession();
  closeMenu();
  showToast('Você saiu da sua conta.');
}

function updateAccount() {
  const logged = !!state.user;
  $('#login-button').hidden = logged;
  $('#profile-button').hidden = !logged;
  $('#logout-button').hidden = !logged;
  $('#my-reviews-link').hidden = !logged;
  if (logged) {
    $('#header-user').textContent = state.user.usuario;
    $('#header-avatar').textContent = initials(state.user.usuario);
    $('#profile-button').setAttribute('aria-label', `Ver perfil de ${state.user.usuario}`);
    $('#logout-button').setAttribute('aria-label', `Sair da conta ${state.user.usuario}`);
  }
}

function setMenu(open) {
  $('#site-header').classList.toggle('menu-open', open);
  $('#menu-toggle').setAttribute('aria-expanded', String(open));
  $('#menu-toggle-label').textContent = open ? 'Fechar menu' : 'Abrir menu';
}

function closeMenu() { setMenu(false); }

/* ---------- Navegação ---------- */

function parseRoute() {
  const [section, rawId] = location.hash.slice(1).split('/');
  if (section === 'perfil') {
    let id = null;
    try { id = rawId ? decodeURIComponent(rawId) : null; } catch { id = null; }
    if (id && state.user && sameId(id, state.user.id)) id = null;
    if (!id && !state.user) return { view: 'resenhas', redirected: true };
    return { view: 'perfil', profileId: id };
  }
  return { view: ['explorar', 'resenhas'].includes(section) ? section : 'explorar', profileId: null };
}

function setView({ scroll = true } = {}) {
  const previousView = state.view;
  const previousProfile = state.profileId;
  const route = parseRoute();
  if (route.redirected) {
    history.replaceState(null, '', '#resenhas');
    showToast('Entre para ver o seu perfil.');
  }
  state.view = route.view;
  state.profileId = route.profileId ?? null;
  const profile = state.view === 'perfil';

  if (profile && (previousView !== 'perfil' || previousProfile !== state.profileId)) {
    state.lists.profile = freshListOptions();
    $('#profile-filter').value = '';
    $('#profile-sort').value = 'recentes';
  }

  const ownProfile = profile && !state.profileId;
  const navKey = ownProfile ? 'perfil' : profile ? null : state.view;
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === navKey;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('#profile-button').classList.toggle('active', ownProfile);

  $('#home-view').hidden = profile;
  $('#profile-view').hidden = !profile;
  closeMenu();
  if (!profile) document.title = 'FastResenha — livros e resenhas';
  renderReviews();

  if (!scroll) return;
  if (profile) {
    if (previousView !== 'perfil' || previousProfile !== state.profileId) window.scrollTo({ top: 0 });
  } else if (state.view === 'resenhas') $('#reviews-section').scrollIntoView({ behavior: 'smooth' });
  else if (location.hash) $('#explorar-section').scrollIntoView({ behavior: 'smooth' });
  else if (previousView === 'perfil') window.scrollTo({ top: 0 });
}

/* ---------- Busca de livros ---------- */

async function searchBooks(event) {
  event.preventDefault();
  const term = $('#search-input').value.trim();
  if (!term) return;
  if (state.searchController) state.searchController.abort();
  state.searchController = new AbortController();
  const controller = state.searchController;
  const results = $('#search-results');
  const dialog = $('#search-dialog');
  $('#search-dialog-title').textContent = `Resultados para “${term}”`;
  results.replaceChildren(...bookSkeletons(8));
  results.setAttribute('aria-busy', 'true');
  setStateMessage('#search-state', 'Buscando livros…');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  try {
    const books = await api(`/livros?busca=${encodeURIComponent(term)}`, { signal: controller.signal });
    if (controller !== state.searchController) return;
    if (!Array.isArray(books)) throw new Error('A lista de livros veio em um formato inesperado.');
    results.replaceChildren(...books.map(bookCard));
    const count = books.length ? `${books.length} ${books.length === 1 ? 'livro encontrado' : 'livros encontrados'}` : null;
    setStateMessage('#search-state', count || 'Nenhum livro encontrado. Tente outro título ou autor.');
    $('#search-hint').hidden = true;
    $('#search-reopen').hidden = false;
    $('#search-reopen').textContent = `Ver resultados de “${term}”${count ? ` (${count})` : ''}`;
  } catch (error) {
    if (error.name === 'AbortError') return;
    results.replaceChildren();
    setStateMessage('#search-state', error.message, true);
  } finally {
    if (controller === state.searchController) results.removeAttribute('aria-busy');
  }
}

function bookCard(book) {
  const card = node('button', 'book-card');
  card.type = 'button';
  card.append(cover(book), node('h3', '', book.titulo), node('p', '', book.autores));
  card.addEventListener('click', () => openBook(book));
  return card;
}

/* ---------- Listas de resenhas ---------- */

async function loadReviews() {
  state.reviewsStatus = 'loading';
  state.reviewsError = null;
  renderReviews();
  try {
    const reviews = await api('/resenhas');
    if (!Array.isArray(reviews)) throw new Error('A lista de resenhas veio em um formato inesperado.');
    state.reviews = reviews;
    state.reviewsStatus = 'ready';
  } catch (error) {
    state.reviewsStatus = 'error';
    state.reviewsError = error.message;
  }
  renderReviews();
}

function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

function plainText(value) {
  return new DOMParser().parseFromString(String(value), 'text/html').body.textContent || '';
}

function renderReviews() {
  if (state.view === 'perfil') renderProfile();
  else renderCommunity();
}

function renderCommunity() {
  renderList('community', state.reviews, 'Ainda não há resenhas publicadas.');
}

function renderList(key, reviews, emptyMessage) {
  const cfg = LISTS[key];
  const options = state.lists[key];
  const container = $(cfg.list);
  $(cfg.more).hidden = true;

  if (state.reviewsStatus === 'loading') {
    $(cfg.toolbar).hidden = true;
    setStateMessage(cfg.state, '');
    container.setAttribute('aria-busy', 'true');
    container.replaceChildren(...reviewSkeletons(3));
    return;
  }
  container.removeAttribute('aria-busy');
  container.replaceChildren();

  if (state.reviewsStatus === 'error') {
    $(cfg.toolbar).hidden = true;
    setStateMessage(cfg.state, state.reviewsError, true);
    return;
  }

  $(cfg.toolbar).hidden = reviews.length < 2;
  if (!reviews.length) { setStateMessage(cfg.state, emptyMessage); return; }

  const query = normalize(options.query.trim());
  const filtered = query
    ? reviews.filter((review) => normalize([review.livro?.titulo, review.livro?.autores, review.texto, review.usuario?.usuario].join(' ')).includes(query))
    : reviews;
  const ordered = [...filtered].sort(SORTS[options.sort] || byRecent);

  if (!ordered.length) { setStateMessage(cfg.state, 'Nenhuma resenha corresponde ao filtro.'); return; }
  setStateMessage(cfg.state, query ? `${ordered.length} ${ordered.length === 1 ? 'resenha encontrada' : 'resenhas encontradas'}` : '');

  for (const review of ordered.slice(0, options.limit)) container.append(reviewRow(review));
  const remaining = ordered.length - options.limit;
  if (remaining > 0) {
    $(cfg.more).hidden = false;
    $(cfg.more).textContent = `Carregar mais (${remaining} ${remaining === 1 ? 'restante' : 'restantes'})`;
  }
}

function bindListControls(key) {
  const cfg = LISTS[key];
  let timer;
  $(cfg.filter).addEventListener('input', (event) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.lists[key].query = event.target.value;
      state.lists[key].limit = PAGE_SIZE;
      renderReviews();
    }, 150);
  });
  $(cfg.sort).addEventListener('change', (event) => {
    state.lists[key].sort = event.target.value;
    state.lists[key].limit = PAGE_SIZE;
    renderReviews();
  });
  $(cfg.more).addEventListener('click', () => {
    const firstNew = $(cfg.list).children.length;
    state.lists[key].limit += PAGE_SIZE;
    renderReviews();
    $(cfg.list).children[firstNew]?.querySelector('button, a')?.focus({ preventScroll: true });
  });
}

function reviewRow(review, inBook = false) {
  const row = node('article', 'review-row');
  const book = review.livro || {};
  row.append(cover(book));
  const info = node('div', 'review-book-info');
  const title = node('button', 'review-book', book.titulo || 'Livro');
  title.type = 'button';
  title.addEventListener('click', () => openBook(book));
  info.append(title, node('p', 'review-author', book.autores || 'Autor desconhecido'));
  row.append(info);

  const body = node('div', 'review-body');
  const meta = node('div', 'review-meta');
  meta.append(ratingDisplay(review.nota));
  const author = review.usuario;
  if (author?.id !== undefined && author?.id !== null) {
    const link = node('a', 'review-user', author.usuario || 'Leitor');
    link.href = profileHref(author);
    link.setAttribute('aria-label', `Ver perfil de ${author.usuario || 'leitor'}`);
    link.addEventListener('click', () => {
      for (const id of ['#book-dialog', '#search-dialog']) if ($(id).open) $(id).close();
    });
    meta.append(link);
  } else {
    meta.append(node('span', '', author?.usuario || 'Leitor'));
  }
  const date = dateLabel(review.criadoEm);
  if (date) meta.append(node('span', '', date));
  body.append(meta, node('p', '', review.texto), reactionBar(review));
  row.append(body);

  const actions = node('div', 'review-actions');
  if (state.user && sameId(review.usuario?.id, state.user.id)) {
    const edit = node('button', '', 'Editar');
    edit.type = 'button';
    edit.addEventListener('click', () => openReviewForm(review.livro, review));
    const remove = node('button', '', 'Excluir');
    remove.type = 'button';
    remove.addEventListener('click', () => deleteReview(review));
    actions.append(edit, remove);
  }
  row.append(actions);
  if (inBook) row.classList.add('in-book');
  return row;
}

/* ---------- Likes e dislikes ---------- */

const REACTIONS = {
  like: { field: 'likes', label: 'Gostei' },
  dislike: { field: 'dislikes', label: 'Não gostei' },
};

function reactionBar(review) {
  const bar = node('div', 'review-reactions');
  const own = state.user && sameId(review.usuario?.id, state.user.id);
  for (const [tipo, { field, label }] of Object.entries(REACTIONS)) {
    const count = Number(review[field] || 0);
    if (own) {
      // Na própria resenha, só a contagem (a API não deixa reagir)
      const item = node('span', 'reaction-button reaction-readonly');
      item.title = 'Reações à sua resenha';
      item.append(thumbIcon(tipo === 'dislike'), node('span', 'sr-only', `${label}:`), node('span', '', count));
      bar.append(item);
      continue;
    }
    const pressed = review.minhaReacao === tipo;
    const button = node('button', 'reaction-button');
    button.type = 'button';
    button.dataset.tipo = tipo;
    button.title = pressed ? `Remover “${label}”` : label;
    button.setAttribute('aria-pressed', String(pressed));
    button.setAttribute('aria-label', `${label} (${count})`);
    button.append(thumbIcon(tipo === 'dislike'), node('span', '', count));
    button.addEventListener('click', () => react(review, tipo, bar));
    bar.append(button);
  }
  return bar;
}

// Atualiza a mesma resenha em todas as listas carregadas
function syncReview(review, updated) {
  const changes = { likes: updated.likes, dislikes: updated.dislikes, minhaReacao: updated.minhaReacao };
  Object.assign(review, changes);
  for (const list of [state.reviews, state.selectedBookReviews]) {
    const match = list.find((item) => sameId(item.id, updated.id));
    if (match) Object.assign(match, changes);
  }
}

async function react(review, tipo, bar) {
  if (!state.user) {
    openAuth('login');
    showToast('Entre para reagir às resenhas.');
    return;
  }
  bar.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  const undo = review.minhaReacao === tipo;
  try {
    const updated = await api(`/resenhas/${encodeURIComponent(review.id)}/reacao`, undo
      ? { method: 'DELETE' }
      : { method: 'PUT', body: JSON.stringify({ tipo }) });
    syncReview(review, updated);
    if (!bar.isConnected) return;
    const fresh = reactionBar(review);
    bar.replaceWith(fresh);
    fresh.querySelector(`[data-tipo="${tipo}"]`)?.focus();
    // Reagiu dentro do detalhe do livro: atualiza também a lista por trás
    if (fresh.closest('#book-dialog')) renderReviews();
    else if (state.view === 'perfil') renderProfileStats(state.reviews.filter((item) => sameId(item.usuario?.id, profileUser()?.id)));
  } catch (error) {
    showToast(error.message);
    bar.querySelectorAll('button').forEach((button) => { button.disabled = false; });
  }
}

/* ---------- Perfil ---------- */

function profileUser() {
  if (!state.profileId) return state.user;
  const found = state.reviews.find((review) => sameId(review.usuario?.id, state.profileId));
  return found?.usuario || { id: state.profileId, usuario: null };
}

function statCell(label, value, extraClass = '') {
  const cell = node('div', `stat ${extraClass}`.trim());
  cell.append(node('span', 'stat-label', label));
  if (value instanceof Node) cell.append(value);
  else cell.append(node('div', 'stat-value', value));
  return cell;
}

function renderProfileStats(reviews) {
  const root = $('#profile-stats');
  root.replaceChildren();
  const ready = state.reviewsStatus === 'ready';
  const total = reviews.length;

  root.append(statCell('Resenhas', ready ? total : '—'));

  const average = node('div', 'stat-value');
  if (ready && total) {
    const avg = reviews.reduce((sum, review) => sum + Number(review.nota || 0), 0) / total;
    average.textContent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(avg);
    average.append(node('small', '', '/ 5'));
  } else average.textContent = '—';
  root.append(statCell('Nota média', average));

  const likes = reviews.reduce((sum, review) => sum + Number(review.likes || 0), 0);
  root.append(statCell('Curtidas recebidas', ready ? likes : '—'));

  const latest = ready && total ? [...reviews].sort(byRecent)[0] : null;
  const latestValue = node('div', 'stat-value stat-date', latest ? dateLabel(latest.criadoEm) || '—' : '—');
  root.append(statCell('Última resenha', latestValue));

  const dist = node('div', 'dist');
  const counts = [0, 0, 0, 0, 0, 0];
  if (ready) for (const review of reviews) {
    const nota = Math.round(Number(review.nota));
    if (nota >= 0 && nota <= 5) counts[nota]++;
  }
  const max = Math.max(1, ...counts);
  for (let nota = 5; nota >= 0; nota--) {
    const row = node('div', 'dist-row');
    row.setAttribute('aria-label', `Nota ${nota}: ${counts[nota]} ${counts[nota] === 1 ? 'resenha' : 'resenhas'}`);
    const bar = node('span', 'dist-bar');
    const fill = node('span');
    fill.style.width = `${(counts[nota] / max) * 100}%`;
    bar.append(fill);
    row.append(node('span', '', `${nota}★`), bar, node('span', '', counts[nota]));
    dist.append(row);
  }
  root.append(statCell('Distribuição das notas', dist, 'stat-dist'));
}

function renderProfile() {
  const user = profileUser();
  if (!user) return;
  const own = !state.profileId;
  const name = user.usuario || 'Leitor';
  const reviews = state.reviews.filter((review) => sameId(review.usuario?.id, user.id));

  $('#profile-eyebrow').textContent = own ? 'Seu perfil' : 'Perfil de leitor';
  $('#profile-name').textContent = name;
  $('#profile-avatar').textContent = initials(name);
  $('#profile-avatar').classList.toggle('avatar-accent', own);
  $('#profile-list-title').textContent = own ? 'Minhas resenhas' : `Resenhas de ${name}`;
  $('#profile-explore').hidden = !own;
  document.title = `${own ? 'Meu perfil' : name} — FastResenha`;

  renderProfileStats(reviews);
  renderList('profile', reviews, own
    ? 'Você ainda não publicou nenhuma resenha. Busque um livro para começar.'
    : 'Este leitor ainda não publicou resenhas.');
}

/* ---------- Detalhe do livro ---------- */

async function openBook(book) {
  if (!book?.id) return;
  state.selectedBook = book;
  state.selectedBookReviews = [];
  state.selectedBookSummary = null;
  const dialog = $('#book-dialog');
  if (!dialog.open) dialog.showModal();
  $('#book-content').replaceChildren(node('p', 'empty-note', 'Carregando livro e resenhas…'));
  const id = encodeURIComponent(book.id);
  const [bookResult, reviewsResult] = await Promise.allSettled([
    api(`/livros/${id}`), api(`/livros/${id}/resenhas`),
  ]);
  if (!dialog.open || state.selectedBook?.id !== book.id) return;
  if (bookResult.status === 'fulfilled') state.selectedBook = bookResult.value;
  if (reviewsResult.status === 'fulfilled') {
    state.selectedBookReviews = reviewsResult.value.resenhas || [];
    state.selectedBookSummary = reviewsResult.value;
  }
  renderBookDetail(state.selectedBookSummary,
    reviewsResult.status === 'rejected' ? reviewsResult.reason.message : null);
}

function renderBookDetail(summary, reviewsError) {
  const book = state.selectedBook;
  const root = $('#book-content');
  root.replaceChildren();
  const detail = node('div', 'book-detail');
  detail.append(cover(book));
  const content = node('div');
  const title = node('h2', '', book.titulo || 'Livro');
  title.id = 'book-title';
  content.append(title, node('p', 'book-detail-author', book.autores || 'Autor desconhecido'));
  if (book.isbn) content.append(node('p', 'book-isbn', `ISBN ${book.isbn}`));
  if (book.sinopse) content.append(node('p', 'book-synopsis', plainText(book.sinopse)));
  const actions = node('div', 'book-detail-actions');
  const own = state.user ? state.selectedBookReviews.find((review) => sameId(review.usuario?.id, state.user.id)) : null;
  const write = node('button', 'primary-button', own ? 'Editar minha resenha' : 'Escrever resenha');
  write.type = 'button';
  write.addEventListener('click', () => {
    if (!state.user) { $('#book-dialog').close(); openAuth('login'); showToast('Entre para publicar uma resenha.'); return; }
    openReviewForm(book, own || null);
  });
  actions.append(write);
  content.append(actions);
  detail.append(content);
  root.append(detail);
  const reviews = node('section', 'book-reviews');
  const head = node('div', 'book-reviews-head');
  head.append(node('h3', '', 'Resenhas'));
  if (summary?.mediaNotas !== null && summary?.mediaNotas !== undefined) head.append(node('span', '', `Média ${summary.mediaNotas} / 5 · ${summary.totalResenhas} ${summary.totalResenhas === 1 ? 'resenha' : 'resenhas'}`));
  reviews.append(head);
  if (reviewsError) reviews.append(node('p', 'empty-note', reviewsError));
  else if (!state.selectedBookReviews.length) reviews.append(node('p', 'empty-note', 'Este livro ainda não tem resenhas.'));
  else {
    const list = node('div', 'review-list');
    for (const review of state.selectedBookReviews) list.append(reviewRow(review, true));
    reviews.append(list);
  }
  root.append(reviews);
}

/* ---------- Autenticação ---------- */

function openAuth(mode = 'login') {
  state.authMode = mode;
  const register = mode === 'register';
  $('#auth-title').textContent = register ? 'Criar conta' : 'Entrar';
  $('#auth-intro').textContent = register ? 'Crie uma conta para publicar suas resenhas.' : 'Entre para publicar e editar suas resenhas.';
  $('#auth-submit').textContent = register ? 'Criar conta' : 'Entrar';
  $('#auth-switch').textContent = register ? 'Já tenho conta' : 'Criar conta';
  $('#auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-error').hidden = true;
  $('#auth-form').reset();
  closeMenu();
  if (!$('#auth-dialog').open) $('#auth-dialog').showModal();
  $('#auth-user').focus();
}

async function submitAuth(event) {
  event.preventDefault();
  const user = $('#auth-user').value.trim();
  const password = $('#auth-password').value;
  const errorEl = $('#auth-error');
  errorEl.hidden = true;
  const submit = $('#auth-submit');
  submit.disabled = true;
  try {
    if (state.authMode === 'register') await api('/auth/registrar', { method: 'POST', body: JSON.stringify({ usuario: user, senha: password }) });
    const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ usuario: user, senha: password }) });
    saveSession(result);
    $('#auth-dialog').close();
    showToast(state.authMode === 'register' ? 'Conta criada. Você entrou.' : `Olá, ${result.usuario.usuario}!`);
  } catch (error) { errorEl.textContent = error.message; errorEl.hidden = false; }
  finally { submit.disabled = false; }
}

/* ---------- Formulário de resenha ---------- */

function paintRatingButtons() {
  const group = $('#rating-buttons');
  $('.rating-field legend').textContent = `Nota: ${state.rating} de 5`;
  group.replaceChildren();
  for (let value = 0; value <= 5; value++) {
    const button = node('button', value > 0 && value <= state.rating ? 'selected' : '');
    button.type = 'button';
    button.setAttribute('aria-label', `Nota ${value} de 5`);
    button.setAttribute('aria-pressed', String(value === state.rating));
    button.title = `Nota ${value} de 5`;
    if (value === 0) button.textContent = '0';
    else button.append(starIcon());
    button.addEventListener('click', () => { state.rating = value; paintRatingButtons(); });
    group.append(button);
  }
}

function openReviewForm(book, review = null) {
  if (!state.user) { openAuth('login'); return; }
  state.selectedBook = book;
  state.editingReview = review;
  state.reviewFromBook = $('#book-dialog').open;
  state.rating = review?.nota ?? 0;
  $('#review-form-title').textContent = review ? 'Editar resenha' : 'Escrever resenha';
  $('#review-book-name').textContent = book?.titulo || 'Livro';
  $('#review-submit').textContent = review ? 'Salvar alterações' : 'Publicar resenha';
  $('#review-text').value = review?.texto || '';
  $('#review-error').hidden = true;
  updateCharacterCount();
  paintRatingButtons();
  if ($('#book-dialog').open) $('#book-dialog').close();
  $('#review-dialog').showModal();
  $('#review-text').focus();
}

function updateCharacterCount() { $('#character-count').textContent = `${$('#review-text').value.length} / 2000`; }

async function submitReview(event) {
  event.preventDefault();
  const text = $('#review-text').value;
  const errorEl = $('#review-error');
  errorEl.hidden = true;
  if (text.trim().length < 10 || text.length > 2000) {
    errorEl.textContent = 'A resenha deve ter entre 10 e 2000 caracteres.';
    errorEl.hidden = false;
    return;
  }
  const editing = state.editingReview;
  const book = state.selectedBook;
  const returnToBook = state.reviewFromBook;
  const submit = $('#review-submit');
  submit.disabled = true;
  try {
    const path = editing ? `/resenhas/${encodeURIComponent(editing.id)}` : `/livros/${encodeURIComponent(book.id)}/resenhas`;
    await api(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify({ nota: state.rating, texto: text }) });
    $('#review-dialog').close();
    showToast(editing ? 'Resenha atualizada.' : 'Resenha publicada.');
    await loadReviews();
    if (returnToBook || !editing) await openBook(book);
  } catch (error) { errorEl.textContent = error.message; errorEl.hidden = false; }
  finally { submit.disabled = false; }
}

async function deleteReview(review) {
  const confirmed = await confirmAction({
    title: 'Excluir resenha?',
    message: `Sua resenha de “${review.livro?.titulo || 'este livro'}” será removida permanentemente.`,
    confirmLabel: 'Excluir resenha',
  });
  if (!confirmed) return;
  try {
    await api(`/resenhas/${encodeURIComponent(review.id)}`, { method: 'DELETE' });
    showToast('Resenha excluída.');
    await loadReviews();
    if ($('#book-dialog').open && state.selectedBook?.id === review.livro?.id) await openBook(review.livro);
  } catch (error) { showToast(error.message); }
}

/* ---------- Eventos ---------- */

document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
}));
$('#confirm-ok').addEventListener('click', () => $('#confirm-dialog').close('ok'));
$('#confirm-cancel').addEventListener('click', () => $('#confirm-dialog').close('cancel'));
$('#search-form').addEventListener('submit', searchBooks);
$('#search-reopen').addEventListener('click', () => $('#search-dialog').showModal());
$('#refresh-button').addEventListener('click', loadReviews);
$('#login-button').addEventListener('click', () => openAuth('login'));
$('#logout-button').addEventListener('click', logout);
$('#theme-toggle').addEventListener('click', toggleTheme);
$('#menu-toggle').addEventListener('click', () => setMenu(!$('#site-header').classList.contains('menu-open')));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('#site-header').classList.contains('menu-open')) { closeMenu(); $('#menu-toggle').focus(); }
});
$('#auth-switch').addEventListener('click', () => openAuth(state.authMode === 'login' ? 'register' : 'login'));
$('#auth-form').addEventListener('submit', submitAuth);
$('#review-form').addEventListener('submit', submitReview);
$('#review-text').addEventListener('input', updateCharacterCount);
bindListControls('community');
bindListControls('profile');
window.addEventListener('hashchange', () => setView());

applyTheme(currentTheme());
watchSystemTheme();
updateAccount();
setView();
loadReviews();
