import type { CatalogOption } from '@/shared/api/types';
import { tr } from '@/shared/i18n';
export function CatalogPick({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: CatalogOption[];
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{tr('inventory:quickChoose')}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}
