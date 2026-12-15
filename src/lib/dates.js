// Dates lisibles : « À l’instant », « Il y a 5 min », « Aujourd’hui, 14:05 », « Hier, 09:30 », « 1/06/2026 ».
const pad = value => String(value).padStart(2, '0');
const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const time = date => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function shortNumericDate(date) {
  return `${date.getDate()}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function parse(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Pour les listes : précis quand c'est récent, une date courte sinon.
export function friendlyDate(value, { withTime = false } = {}) {
  const date = parse(value);
  if (!date) return '';
  const now = new Date();
  const seconds = (now.getTime() - date.getTime()) / 1000;
  if (seconds < 45 && seconds > -60) return 'À l’instant';
  if (seconds >= 45 && seconds < 3600) return `Il y a ${Math.max(1, Math.round(seconds / 60))} min`;
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);
  if (days === 0) return `Aujourd’hui, ${time(date)}`;
  if (days === 1) return `Hier, ${time(date)}`;
  return withTime ? `${shortNumericDate(date)}, ${time(date)}` : shortNumericDate(date);
}

// Pour une page de détail : « mardi 1 juin 2026 à 14:05 ».
export function fullDate(value) {
  const date = parse(value);
  if (!date) return '';
  return `${date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à ${time(date)}`;
}

// Regroupement des listes par période.
export function dateGroup(value) {
  const date = parse(value);
  if (!date) return 'Plus ancien';
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days < 7) return 'Cette semaine';
  if (days < 31) return 'Ce mois-ci';
  return 'Plus ancien';
}
