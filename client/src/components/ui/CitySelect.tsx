import { Select, type SelectProps } from '@/components/ui/Field';
import { cityOptions } from '@/lib/cities';

/** Select field populated with the supported collection cities. */
export function CitySelect({ value, ...props }: SelectProps) {
  const options = cityOptions(typeof value === 'string' ? value : undefined);
  return (
    <Select {...props} value={value}>
      <option value="">Select city</option>
      {options.map((city) => (
        <option key={city} value={city}>
          {city}
        </option>
      ))}
    </Select>
  );
}
