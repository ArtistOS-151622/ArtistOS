import assert from "node:assert/strict"
import test from "node:test"
import { validateCustomer } from "#src/modules/customers/customers.validation.js"

const customer = { customer_name: "Test", phone: "+919876543210", address: "Mumbai" }

test("customer type accepts only occasionally and regular", () => {
  for (const customer_type of ["occasionally", "regular"]) {
    assert.equal(validateCustomer({ ...customer, customer_type }).data.customer_type, customer_type)
  }
  for (const customer_type of ["standard", "vip", "", null, 1]) {
    assert.equal(validateCustomer({ ...customer, customer_type }).error, "Invalid customer type.")
  }
})

test("omitting type preserves existing customers and allows the database default on insert", () => {
  assert.equal(Object.hasOwn(validateCustomer(customer).data, "customer_type"), false)
})
