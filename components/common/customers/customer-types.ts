export const customerTypeLabels = {
  occasionally: "Occasionally",
  regular: "Regular",
} as const

export type CustomerType = keyof typeof customerTypeLabels

export type Customer = {
  id: number
  customer_type: CustomerType
  customer_name: string
  phone: string
  alt_phone?: string | null
  email?: string | null
  address: string
  reference_by?: string | null
  birth_date?: string | null
  anniversary_date?: string | null
  created_at?: string
  booking_count?: number
}

export type CustomerFormValues = {
  customer_type: CustomerType
  customer_name: string
  phone: string
  alt_phone: string
  email: string
  address: string
  reference_by: string
  birth_date: string
  anniversary_date: string
}

export const emptyCustomerForm: CustomerFormValues = {
  customer_type: "occasionally",
  customer_name: "",
  phone: "",
  alt_phone: "",
  email: "",
  address: "",
  reference_by: "",
  birth_date: "",
  anniversary_date: "",
}

export function customerPayload(values: CustomerFormValues) {
  return {
    customer_type: values.customer_type,
    customer_name: values.customer_name.trim(),
    phone: values.phone.trim(),
    alt_phone: values.alt_phone.trim() || null,
    email: values.email.trim() || null,
    address: values.address.trim(),
    reference_by: values.reference_by.trim() || null,
    birth_date: values.birth_date || null,
    anniversary_date: values.anniversary_date || null,
  }
}
