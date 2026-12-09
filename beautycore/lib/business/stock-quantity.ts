export const wholeStockUnit = (unit: string) =>
  ['piece', 'pair', 'bottle', 'tube', 'pack', 'set', 'application'].includes(unit);
export const stockQuantityStep = (unit: string) => wholeStockUnit(unit) ? '1' : '0.001';
