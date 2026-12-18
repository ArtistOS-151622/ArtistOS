import { renderToBuffer } from "@react-pdf/renderer"
import { format, parseISO } from "date-fns"

import { createDbClient } from "#src/integrations/supabase.js"
import { getInvoiceArtist, INVOICE_WATERMARK } from "#src/modules/bookings/pdf/pdf.service.js"
import { InvoicePDF } from "#src/modules/bookings/pdf/quotation-pdf.js"
import { getStudent } from "#src/modules/courses/students/students.service.js"
import { todayInIndia } from "#src/shared/customer-dates.js"
import { ApiError, conflict } from "#src/utils/api-error.js"

const formatDate = (date) => format(parseISO(date), "d MMM yyyy")

export async function renderStudentReceipt(userId, studentId) {
  const { student } = await getStudent(userId, studentId)
  if (student.payment_status !== "full_paid") {
    throw conflict("The receipt is available once the full course fee is paid.")
  }

  const artist = await getInvoiceArtist(createDbClient(), userId)
  if (!artist) throw new ApiError(500, "Unable to load the studio details.")

  const document = InvoicePDF({
    title: "COURSE FEE RECEIPT",
    artist,
    artistosLogoUrl: INVOICE_WATERMARK,
    billTo: { name: student.name, phone: student.phone, address: student.address },
    details: {
      title: "ENROLLMENT",
      itemLabel: "COURSE",
      lines: [
        `Student record #${student.id}`,
        `Enrolled: ${formatDate(student.enrollment_date)}`,
        `Issued: ${formatDate(todayInIndia())}`,
      ],
    },
    items: [{ name: student.course?.name || "Course", quantity: 1, price: student.total_fee }],
    totals: [
      { label: "Total Course Fee", amount: student.total_fee },
      { label: "Balance Due", amount: student.pending_fee },
    ],
    total: { label: "Paid in Full", amount: student.paid_fee },
  })

  return { buffer: await renderToBuffer(document), filename: `Course-Fee-Receipt-${student.id}.pdf` }
}
