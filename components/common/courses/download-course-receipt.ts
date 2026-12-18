import { toast } from "sonner"

import { api, getErrorMessage } from "@/lib/api"

export async function downloadCourseReceipt(studentId: number) {
  try {
    const { data: pdf } = await api.get<Blob>(`/api/courses/students/${studentId}/receipt`, { responseType: "blob" })
    const url = URL.createObjectURL(pdf)
    const link = document.createElement("a")
    link.href = url
    link.download = `Course-Fee-Receipt-${studentId}.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (err) {
    toast.error(getErrorMessage(err, "Unable to download the receipt. Please try again."))
  }
}
