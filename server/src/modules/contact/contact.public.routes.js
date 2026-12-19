import { Router } from "express"

import * as controller from "#src/modules/contact/contact.controller.js"
import { contactLimiter, publicLimiter } from "#src/middlewares/rate-limit.js"

/** Mounted at /api/public/contact. Unauthenticated: the landing page "Contact us" form. */
export const publicContactRouter = Router()

publicContactRouter.use(publicLimiter)
publicContactRouter.post("/", contactLimiter, controller.submit)
