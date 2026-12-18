"use client";

import { useState } from "react";
import { todayInIndia, validCustomerDate } from "@/server/src/shared/customer-dates";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isCustomerType } from "@/server/src/shared/customer-type";
import { ChevronDown, Mail, MapPin, User, Users } from "lucide-react";

import { customerTypeLabels, type CustomerFormValues } from "@/components/common/customers/customer-types";
import { DatePicker } from "@/components/common/shared/date-picker";
import { FloatingInput } from "@/components/common/shared/floating-input";
import { InternationalPhoneInput } from "@/components/common/shared/international-phone-input";

const dateFields = [
  { key: "birth_date", label: "Birth date" },
  { key: "anniversary_date", label: "Anniversary" },
] as const;

type CustomerFormProps = {
  values: CustomerFormValues;
  loading?: boolean;
  submitText?: string;
  onChange: (values: CustomerFormValues) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  formId?: string;
};

export function CustomerForm({
  values,
  loading = false,
  submitText = "Add customer",
  onChange,
  onSubmit,
  onCancel,
  formId = "customer-form",
}: CustomerFormProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [phoneValidity, setPhoneValidity] = useState({ phone: false, alt_phone: false });

  const set = <K extends keyof CustomerFormValues>(
    key: K,
    val: CustomerFormValues[K],
  ) => {
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: "" }));
    }
    onChange({ ...values, [key]: val });
  };

  return (
    <form
      id={formId}
      noValidate
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const newErrors: Record<string, string> = {};
        if (!values.customer_name?.trim()) newErrors.customer_name = "Please fill out this field.";
        if (!values.phone?.trim()) newErrors.phone = "Please fill out this field.";
        else if (!phoneValidity.phone) newErrors.phone = "Enter a valid phone number for the selected country.";
        if (values.alt_phone?.trim() && !phoneValidity.alt_phone) {
          newErrors.alt_phone = "Enter a valid alternative phone number.";
        }
        if (!values.address?.trim()) newErrors.address = "Please fill out this field.";

        for (const { key } of dateFields) {
          if (!validCustomerDate(values[key])) {
            newErrors[key] = "Enter a valid date on or before today.";
          }
        }

        if (Object.keys(newErrors).length > 0) {
          setErrors(newErrors);
          return;
        }
        onSubmit();
      }}
    >
      <FloatingInput
        id="customer_name"
        label="Customer name"
        icon={<User className="size-4" />}
        value={values.customer_name}
        onChange={(e) => set("customer_name", e.target.value.slice(0, 50))}
        disabled={loading}
        maxLength={50}
        error={errors.customer_name}
        required
      />

      <DropdownMenu>
        <DropdownMenuTrigger
          type="button"
          disabled={loading}
          className="flex h-[52px] w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 text-left text-sm"
        >
          <Users className="size-4 text-slate-400" />
          <span className="flex-1">
            <span className="block text-xs text-slate-500">Customer type</span>
            {customerTypeLabels[values.customer_type]}
          </span>
          <ChevronDown className="size-4 text-slate-400" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-(--anchor-width)">
          <DropdownMenuRadioGroup
            value={values.customer_type}
            onValueChange={(value) => {
              if (isCustomerType(value)) set("customer_type", value)
            }}
          >
            <DropdownMenuRadioItem value="occasionally">{customerTypeLabels.occasionally}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="regular">{customerTypeLabels.regular}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <InternationalPhoneInput
        id="phone"
        label="Phone number"
        value={values.phone}
        onChange={(number) => set("phone", number)}
        onValidityChange={(phone) => setPhoneValidity((current) => ({ ...current, phone }))}
        disabled={loading}
        error={errors.phone}
        required
      />

      <InternationalPhoneInput
        id="alt_phone"
        label="Alternative phone (optional)"
        value={values.alt_phone}
        onChange={(number) => set("alt_phone", number)}
        onValidityChange={(alt_phone) => setPhoneValidity((current) => ({ ...current, alt_phone }))}
        disabled={loading}
        error={errors.alt_phone}
      />

      <FloatingInput
        id="email"
        label="Email (optional)"
        icon={<Mail className="size-4" />}
        type="email"
        value={values.email}
        onChange={(e) => set("email", e.target.value)}
        containerClassName="md:col-span-2"
        disabled={loading}
        error={errors.email}
      />

      {dateFields.map(({ key, label }) => (
        <div key={key} className="min-w-0">
          <DatePicker
            id={key}
            label={label + " (optional)"}
            maxDate={todayInIndia()}
            showYearPicker
            clearable
            value={values[key]}
            onChange={(date) => set(key, date)}
            disabled={loading}
          />
          {errors[key] && <p role="alert" className="mt-1 text-xs text-red-500">{errors[key]}</p>}
        </div>
      ))}

      <FloatingInput
        id="address"
        label="Customer address"
        icon={<MapPin className="size-4" />}
        value={values.address}
        onChange={(e) => set("address", e.target.value.slice(0, 200))}
        maxLength={200}
        containerClassName="md:col-span-2"
        disabled={loading}
        error={errors.address}
        required
      />

      <FloatingInput
        id="reference_by"
        label="Reference by (optional)"
        icon={<Users className="size-4" />}
        value={values.reference_by}
        onChange={(e) => set("reference_by", e.target.value)}
        containerClassName="md:col-span-2"
        disabled={loading}
      />
    </form>
  );
}
