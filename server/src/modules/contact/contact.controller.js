import * as contactService from "#src/modules/contact/contact.service.js"
import { badRequest } from "#src/utils/api-error.js"
import { bodyOf, parsePositiveId, queryParam } from "#src/utils/request.js"

export async function submit(req, res) {
  res.status(201).json(await contactService.createContactMessage(bodyOf(req)))
}

export async function adminList(req, res) {
  res.json(
    await contactService.listContactMessages({
      search: queryParam(req, "search")?.trim() || "",
      status: queryParam(req, "status")?.trim() || "all",
      page: Math.max(1, Number(queryParam(req, "page")) || 1),
    })
  )
}

export async function adminSetStatus(req, res) {
  const id = parsePositiveId(req.params.id)
  if (!id) throw badRequest("Invalid message id.")
  res.json(await contactService.setContactStatus(id, bodyOf(req).status))
}
