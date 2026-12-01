const UNITS = [[1e20, '해'], [1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];

export function formatNum(n) {
  if (Number.isNaN(n) || typeof n !== 'number') return '0';
  if (n === Infinity) return '∞';
  if (n === -Infinity) return '-∞';
  if (n < 0) return '-' + formatNum(-n);
  if (n < 1e4) return Math.floor(n).toLocaleString('en-US');
  for (const [v, u] of UNITS) {
    if (n >= v) return (Math.floor(n / v * 10) / 10).toString().replace(/\.0$/, '') + u;
  }
  return String(n);
}
