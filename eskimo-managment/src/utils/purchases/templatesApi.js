import { json, request, allPages, validId } from "./client.js"

import { templatePath } from "./paths.js"

export const templateMethods = {
    getTemplates(storeId, supplierId, signal) {
        return allPages(
            templatePath(storeId, supplierId),
            signal
        )
    },

    importTemplate(storeId, supplierId, file) {
        const data = new FormData()

        data.append("file", file, file.name)

        return json(
            templatePath(storeId, supplierId),
            {
                method: "POST",
                body: data
            }
        )
    },

    getTemplate(storeId, supplierId, templateId) {
        return json(
            templatePath(storeId, supplierId) +
                "/" + validId(templateId)
        )
    },

    compareTemplate(storeId, supplierId, templateId) {
        return json(
            templatePath(storeId, supplierId) +
                "/" + validId(templateId) + "/compare"
        )
    },

    activateTemplate(storeId, supplierId, templateId, reviewToken) {
        return json(
            templatePath(storeId, supplierId) +
                "/" + validId(templateId) + "/activate",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    confirmed: true,
                    reviewToken
                })
            }
        )
    },

    async downloadTemplate(storeId, supplierId, template, format) {

        if (!["xlsx", "xml"].includes(format)) {
            throw new Error("Formato inválido.")
        }

        const response = await request(
            templatePath(storeId, supplierId) +
                "/" + validId(template._id) +
                "/download/" + format
        )

        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")

        link.href = url
        link.download =
            "modelo-fabrica-v" + template.version + "." + format

        document.body.appendChild(link)

        try {
            link.click()
        } finally {
            link.remove()
            setTimeout(() => URL.revokeObjectURL(url), 30000)
        }
    }
}
