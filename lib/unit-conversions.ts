export const PREDEFINED_CONVERSIONS: Record<string, { usageUnit: string; factor: number; label: string }> = {
  'KG': { usageUnit: 'G', factor: 1000, label: 'Kilogram' },
  'L': { usageUnit: 'ML', factor: 1000, label: 'Liter' },
  'M': { usageUnit: 'CM', factor: 100, label: 'Meter' },
};
