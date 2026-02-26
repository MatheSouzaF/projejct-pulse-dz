"use client";

import React from "react";
import ReactSelect, { SingleValue, MultiValue } from "react-select";

type Item = { id: string; name: string };
type Option = { value: string; label: string };

function toOption(i: Item): Option {
  return { value: i.id, label: i.name.charAt(0).toUpperCase() + i.name.slice(1) };
}

export function EmployeeSelect({
  items,
  valueIds,
  onChange,
  isMulti = true,
  placeholder = "Selecionar...",
}: {
  items: Item[];
  valueIds: string[];
  onChange: (ids: string[]) => void;
  isMulti?: boolean;
  placeholder?: string;
}) {
  const options = items.map(toOption);
  const value = isMulti
    ? options.filter((o) => valueIds.includes(o.value))
    : options.find((o) => valueIds[0] === o.value) ?? null;

  function handleChange(val: MultiValue<Option> | SingleValue<Option>) {
    if (Array.isArray(val)) onChange(val.map((v) => v.value));
    else if (val && typeof val === "object") onChange([val.value]);
    else onChange([]);
  }

  const customStyles = {
    control: (provided: any) => ({ ...provided, minHeight: 36, borderRadius: 8 }),
    menu: (provided: any) => ({ ...provided, zIndex: 100 }),
    multiValue: (provided: any) => ({ ...provided, backgroundColor: "var(--muted)" }),
  };

  return (
    <ReactSelect
      options={options}
      value={value}
      onChange={handleChange}
      isMulti={isMulti}
      isSearchable
      placeholder={placeholder}
      styles={customStyles}
      classNamePrefix="rcs"
      menuPlacement="auto"
    />
  );
}
