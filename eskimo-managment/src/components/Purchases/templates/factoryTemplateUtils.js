export const statusNames = {
    draft: "Em revisão",
    active: "Ativo",
    archived: "Arquivado"
}

export const fieldNames = {
    description: "Descrição",
    grossCratePriceInCents: "Preço por engradado",
    unitsPerCrate: "Unidades por engradado",
    discountRate: "Desconto",
    available: "Disponibilidade",
    cells: "Células",
    formulas: "Fórmulas",
    configurationReferences: "Referências",
    editable: "Permissão de preenchimento",
    soldOut: "Esgotado"
}

const currency = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
})

export function money(cents) {
    return Number.isFinite(cents)
        ? currency.format(cents / 100)
        : "—"
}

export function percent(value) {
    return Number.isFinite(value)
        ? (value * 100).toLocaleString("pt-BR") + "%"
        : "—"
}

export function date(value) {
    return value
        ? new Date(value).toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })
        : "—"
}

export function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
}

export function valueLabel(field, value) {
    if (field === "grossCratePriceInCents") {
        return money(value)
    }

    if (field === "discountRate") {
        return percent(value)
    }

    if (field === "available") {
        return value ? "Disponível" : "Indisponível"
    }

    return String(value ?? "—")
}
