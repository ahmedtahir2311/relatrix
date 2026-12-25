"use client";

import { useId } from "react";

export function Choice<T extends string | number>({ legend, options, value, onChange }: {
  legend: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}): React.ReactElement {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="mk-choice">
        <div
          aria-hidden="true"
          className="mk-choice-thumb"
          style={{
            width: `calc((100% - 8px) / ${options.length})`,
            transform: `translateX(${options.findIndex((o) => o.value === value) * 100}%)`,
          }}
        />
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
