'use client';

import { Button, Label, ListBox, ListBoxItem, Popover, Select, SelectValue } from 'react-aria-components';
import { FiChevronDown } from 'react-icons/fi';
import { cx } from '@/app/lib/cx';
import { archivo } from './font';
import styles from './broadcast.module.css';

interface PickerProps {
  label: string;
  options: { value: string; label: string; note?: string }[];
  selected: string;
  onSelect: (value: string) => void;
  isDisabled?: boolean;
  /** Look of the button. The label is for screen readers; the button shows the choice. */
  className: string;
}

/** A React Aria select: the button takes its look from where it sits, the list is always the same. */
export default function Picker({ label, options, selected, onSelect, isDisabled, className }: PickerProps) {
  return (
    <Select selectedKey={selected} onSelectionChange={(key) => onSelect(String(key))} isDisabled={isDisabled} className="flex shrink-0">
      <Label className="sr-only">{label}</Label>
      <Button className={cx(className, 'cursor-pointer disabled:opacity-60')}>
        <SelectValue>{({ selectedText }) => selectedText}</SelectValue>
        <FiChevronDown className="h-[1em] w-[1em] shrink-0" strokeWidth={3} aria-hidden="true" />
      </Button>
      <Popover className={cx(archivo.variable, styles.portal, styles.options)}>
        <ListBox className="max-h-80 overflow-y-auto outline-none">
          {options.map((option) => (
            <ListBoxItem key={option.value} id={option.value} textValue={option.label} className={styles.option}>
              {option.label}
              {option.note && <span className="text-sm font-semibold">{option.note}</span>}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
