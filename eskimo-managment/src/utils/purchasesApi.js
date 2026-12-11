const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:3000"
).replace(/\/+$/, "")

function validId(value) {
    if (!/^[a-f0-9]{24}$/i.test(String(value || ""))) {
        throw new Error("Identificador inválido.")
    }

    return String(value)
}

async function request(path, options = {}) {
    const token = localStorage.getItem("jwt")

    if (!token) {
        throw new Error("Sessão expirada. Faça login novamente.")
    }

    const timeout = AbortSignal.timeout(60000)

    const signal = options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout

    const response = await fetch(BASE_URL + path, {
        ...options,
        signal,
        cache: "no-store",
        headers: {
            ...options.headers,
            Authorization: "Bearer " + token
        }
    })

    if (!response.ok) {
        const body = await response.json().catch(() => ({}))

        const error = new Error(
            body.message || "Falha na comunicação com o servidor."
        )

        error.status = response.status

        throw error
    }

    return response
}

async function json(path, options) {
    return (await request(path, options)).json()
}

function supplierPath(storeId) {
    return "/suppliers/store/" + validId(storeId)
}

function templatePath(storeId, supplierId) {
    return "/factory-templates/store/" +
        validId(storeId) +
        "/supplier/" +
        validId(supplierId)
}

async function allPages(path, signal) {
    const items = []

    for (let page = 1; page <= 100; page++) {
        const result = await json(
            path + "?page=" + page + "&limit=100",
            { signal }
        )

        if (!Array.isArray(result.items)) {
            throw new Error("Resposta inválida do servidor.")
        }

        items.push(...result.items)

        if (!result.hasMore) {
            return items
        }
    }

    throw new Error("Limite de registros excedido.")
}

function mappingPath(storeId, supplierId) {
    return "/factory-product-mappings/store/" +
        validId(storeId) +
        "/supplier/" +
        validId(supplierId)
}

function factoryOrderPath(storeId, supplierId) {
    return "/factory-orders/store/" +
        validId(storeId) +
        "/supplier/" +
        validId(supplierId)
}

const purchasesApi = {

    getFactoryOrders(
        storeId,
        supplierId,
        { status = "all", page = 1, limit = 25, signal } = {}
    ) {

        const query = new URLSearchParams({
            status,
            page: String(page),
            limit: String(limit)
        })

        return json(
            factoryOrderPath(storeId, supplierId) +
                "?" + query.toString(),

            { signal }
        )
    },

    getFactoryOrder(storeId, supplierId, orderId, signal) {

        return json(
            factoryOrderPath(storeId, supplierId) +
                "/" + validId(orderId),

            { signal }
        )
    },

    updateFactoryOrder(storeId, supplierId, orderId, data) {

        return json(
            factoryOrderPath(storeId, supplierId) +
                "/" + validId(orderId),

            {
                method: "PATCH",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
            }
        )
    },

    cancelFactoryOrder(
        storeId,
        supplierId,
        orderId,
        expectedRevision
    ) {

        return json(
            factoryOrderPath(storeId, supplierId) +
                "/" + validId(orderId) +
                "/cancel",

            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    expectedRevision
                })
            }
        )
    },


    previewFactoryOrder(storeId, supplierId, data) {
        return json(
            factoryOrderPath(storeId, supplierId) +
                "/preview",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            }
        )
    },

    createFactoryOrder(storeId, supplierId, data) {
        return json(
            factoryOrderPath(storeId, supplierId),
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            }
        )
    },


    getMappings(storeId, supplierId, signal) {
        return json(
            mappingPath(storeId, supplierId),
            { signal }
        )
    },

    saveMapping(storeId, supplierId, factoryCode, data) {

        const code = String(factoryCode || "")

        if (!/^\d{1,20}$/.test(code)) {
            throw new Error("Código de fábrica inválido.")
        }

        return json(
            mappingPath(storeId, supplierId) +
                "/" + encodeURIComponent(code),

            {
                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
            }
        )
    },


    getSuppliers(storeId, signal) {
        return allPages(
            supplierPath(storeId),
            signal
        )
    },

    saveSupplier(storeId, supplierId, data) {
        return json(
            supplierPath(storeId) +
                (supplierId ? "/" + validId(supplierId) : ""),
            {
                method: supplierId ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            }
        )
    },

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

export default purchasesApi


// =====================================
// EXPORTAR PEDIDO DA FABRICA
// =====================================

export async function downloadFactoryOrderWorkbook(
    storeId,
    supplierId,
    orderId,
    revision,
    signal
) {

    if (
        !/^[a-f0-9]{24}$/i.test(
            String(orderId || "")
        )
    ) {

        throw new Error(
            "Identificador do pedido inválido."
        )
    }

    if (

        !Number.isSafeInteger(revision) ||

        revision < 1

    ) {

        throw new Error(
            "Revisão do pedido inválida."
        )
    }

    const path =

        factoryOrderPath(
            storeId,
            supplierId
        ) +

        "/" +

        encodeURIComponent(orderId) +

        "/workbook?revision=" +

        encodeURIComponent(revision)

    const response = await request(
        path,
        {
            method: "GET",
            signal
        }
    )

    if (!response.ok) {

        throw new Error(
            "Não foi possível exportar o pedido."
        )
    }

    const contentType =

        response.headers.get(
            "content-type"
        ) || ""

    if (
        !contentType
            .toLowerCase()
            .includes(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            )
    ) {

        throw new Error(
            "O servidor retornou um arquivo inválido."
        )
    }

    const blob = await response.blob()

    if (

        blob.size < 4 ||

        blob.size > 5 * 1024 * 1024

    ) {

        throw new Error(
            "Tamanho da planilha inválido."
        )
    }

    // Conferir assinatura ZIP do XLSX.

    const signature =
        new Uint8Array(

            await blob.slice(0, 4)
                .arrayBuffer()
        )

    if (

        signature[0] !== 0x50 ||

        signature[1] !== 0x4B ||

        signature[2] !== 0x03 ||

        signature[3] !== 0x04

    ) {

        throw new Error(
            "A planilha recebida está corrompida."
        )
    }

    const serverRevision =
        response.headers.get(
            "x-factory-order-revision"
        )

    if (

        serverRevision !== null &&

        Number(serverRevision) !== revision

    ) {

        throw new Error(
            "A revisão recebida não corresponde ao pedido."
        )
    }

    const disposition =

        response.headers.get(
            "content-disposition"
        ) || ""

    const filenameMatch =

        /filename="([a-zA-Z0-9_-]+\.xlsx)"/i
            .exec(disposition)

    const filename =

        filenameMatch?.[1] ||

        "Pedido-" +

        orderId +

        "-r" +

        revision +

        ".xlsx"

    return {
        blob,
        filename
    }
}



// =====================================
// CONFIGURACAO DE EMAIL DA FABRICA
// =====================================

export async function getFactoryOrderEmailSettings(
    storeId,
    supplierId,
    signal
) {

    const response = await request(

        factoryOrderPath(
            storeId,
            supplierId
        ) + "/email/settings",

        {
            method: "GET",
            signal
        }
    )

    const data = await response.json()

    if (!response.ok) {

        const error = new Error(

            data.message ||
            "Não foi possível consultar a configuração."
        )

        error.status = response.status

        throw error
    }

    return data
}

export async function updateFactoryOrderEmailSettings(
    storeId,
    supplierId,
    input,
    signal
) {

    const response = await request(

        factoryOrderPath(
            storeId,
            supplierId
        ) + "/email/settings",

        {
            method: "PATCH",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(input),

            signal
        }
    )

    const data = await response.json()

    if (!response.ok) {

        const error = new Error(

            data.message ||
            "Não foi possível salvar a configuração."
        )

        error.status = response.status

        throw error
    }

    return data
}



// =====================================
// ENVIO DO PEDIDO POR EMAIL
// =====================================

function factoryDispatchPath(
    storeId,
    supplierId,
    orderId
) {

    if (
        !/^[a-f0-9]{24}$/i.test(
            String(orderId || "")
        )
    ) {

        throw new Error(
            "Identificador do pedido inválido."
        )
    }

    return (

        factoryOrderPath(storeId, supplierId) +

        "/" +

        encodeURIComponent(orderId) +

        "/email"
    )
}

async function factoryDispatchRequest(
    path,
    options
) {

    const response =
        await request(path, options)

    const data =
        await response.json()

    if (!response.ok) {

        const error = new Error(

            data.message ||

            "Não foi possível realizar a operação."
        )

        error.status = response.status

        throw error
    }

    return data
}

export async function getFactoryOrderEmailStatus(
    storeId,
    supplierId,
    orderId,
    signal
) {

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) + "/status",

        {
            method: "GET",
            signal
        }
    )
}

export async function previewFactoryOrderEmail(
    storeId,
    supplierId,
    orderId,
    revision,
    signal
) {

    if (
        !Number.isSafeInteger(revision) ||
        revision < 1
    ) {

        throw new Error(
            "Revisão do pedido inválida."
        )
    }

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) +

        "/preview?revision=" +

        encodeURIComponent(revision),

        {
            method: "GET",
            signal
        }
    )
}

export async function sendFactoryOrderEmail(
    storeId,
    supplierId,
    orderId,
    revision,
    previewToken,
    signal
) {

    if (

        !Number.isSafeInteger(revision) ||

        revision < 1 ||

        typeof previewToken !== "string" ||

        !/^[a-f0-9]{64}$/.test(previewToken)

    ) {

        throw new Error(
            "Identificação da prévia inválida."
        )
    }

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) + "/send",

        {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                revision,

                previewToken,

                confirmed: true
            }),

            signal
        }
    )
}



// =====================================
// CONSULTAR ENTREGA DO EMAIL
// =====================================

export async function refreshFactoryOrderEmailDelivery(
    storeId,
    supplierId,
    orderId,
    signal
) {

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) + "/delivery/refresh",

        {

            method: "POST",

            signal
        }
    )
}



function factoryReceivingPath(
    storeId,
    supplierId,
    orderId
) {

    if (
        !/^[a-f0-9]{24}$/i.test(
            String(orderId || "")
        )
    ) {

        throw new Error("Pedido inválido.")
    }

    return factoryOrderPath(
        storeId,
        supplierId
    ) + "/" +
        encodeURIComponent(orderId) +
        "/receiving/records"
}

export function getFactoryReceivingRecords(
    storeId,
    supplierId,
    orderId,
    signal
) {

    return factoryDispatchRequest(

        factoryReceivingPath(
            storeId,
            supplierId,
            orderId
        ),

        {
            method: "GET",
            signal
        }
    )
}

export function createFactoryReceivingRecord(
    storeId,
    supplierId,
    orderId,
    input,
    signal
) {

    return factoryDispatchRequest(

        factoryReceivingPath(
            storeId,
            supplierId,
            orderId
        ),

        {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(input),

            signal
        }
    )
}



// =====================================
// APROVAR OU REJEITAR RECEBIMENTO
// =====================================

export function reviewFactoryReceivingRecord(

    storeId,

    supplierId,

    orderId,

    recordId,

    input,

    signal

) {

    if (

        !/^[a-f0-9]{24}$/i.test(
            String(recordId || "")
        )

    ) {

        throw new Error(
            "Identificador da conferência inválido."
        )
    }

    return factoryDispatchRequest(

        factoryReceivingPath(

            storeId,

            supplierId,

            orderId

        ) +

        "/" +

        encodeURIComponent(recordId) +

        "/review",

        {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(input),

            signal
        }
    )
}

