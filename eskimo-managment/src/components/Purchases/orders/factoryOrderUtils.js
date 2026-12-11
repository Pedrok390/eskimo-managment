const currency = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
})

export function money(value) {
    return Number.isFinite(value)
        ? currency.format(value / 100)
        : "—"
}

export function number(value) {
    return Number.isFinite(value)
        ? value.toLocaleString("pt-BR")
        : "—"
}

export function orderDate(value) {

    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())

        ? date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })

        : "—"
}

const orderStatusNames = {
    draft: "Rascunho",
    cancelled: "Cancelado"
}

export const mappingStatusNames = {
    linked: "Vinculado",
    unlinked: "Sem vinculação",
    review: "Revisão necessária"
}

export function factoryOrderStatusLabel(order) {

    const labels = {

        draft: "Rascunho",

        sending: "Envio em andamento",

        send_uncertain: "Envio incerto",

        send_blocked: "Envio bloqueado",

        awaiting_receiving: "Aguardando recebimento",

        partially_received: "Recebimento parcial",

        awaiting_approval: "Aguardando aprovação",

        awaiting_stock: "Aguardando entrada no estoque",

        completed: "Concluído",

        cancelled: "Cancelado",

        unknown: "Situação indisponível"
    }

    if (order.status === "cancelled") {
        return labels.cancelled
    }

    if (Object.hasOwn(labels, order.displayStatus)) {

        return labels[order.displayStatus]
    }

    return order.dispatch?.status === "accepted"

        ? "Situação do recebimento indisponível"

        : orderStatusNames[order.status] ||
            "Situação indisponível"
}
