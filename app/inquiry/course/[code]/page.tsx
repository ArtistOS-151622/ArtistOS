import { PublicCourseInquiryForm } from "@/components/common/inquiries/public-course-inquiry-form"

export default async function CourseInquiryPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return <PublicCourseInquiryForm key={code} formCode={code} />
}
