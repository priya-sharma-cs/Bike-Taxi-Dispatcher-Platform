export const LOCATION_PRESETS = [
  {
    id: 'indiranagar',
    label: 'Indiranagar Metro Station',
    latitude: '12.978369',
    longitude: '77.640836',
  },
  {
    id: 'mg_road',
    label: 'MG Road Junction',
    latitude: '12.975567',
    longitude: '77.606621',
  },
  {
    id: 'koramangala',
    label: 'Koramangala 4th Block',
    latitude: '12.935192',
    longitude: '77.624481',
  },
  {
    id: 'domlur',
    label: 'Domlur Flyover',
    latitude: '12.960992',
    longitude: '77.638732',
  },
  {
    id: 'halasuru',
    label: 'Halasuru Lake Gate',
    latitude: '12.981709',
    longitude: '77.620392',
  },
  {
    id: 'cubbon',
    label: 'Cubbon Park Main Gate',
    latitude: '12.976347',
    longitude: '77.592928',
  },
];

export function validateCoordinate(value, min, max, label) {
  if (value === '' || value === null || value === undefined) {
    return `${label} is required`;
  }
  const num = Number(value);
  if (Number.isNaN(num)) {
    return `${label} must be a valid number`;
  }
  if (num < min || num > max) {
    return `${label} must be between ${min} and ${max}`;
  }
  return '';
}
