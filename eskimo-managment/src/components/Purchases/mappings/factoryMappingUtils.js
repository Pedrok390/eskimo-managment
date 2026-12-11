export const statusNames = {
    linked: "Vinculado",
    unlinked: "Sem vinculação",
    review: "Revisão necessária"
}

export const issueNames = {
    internal_product_missing:
        "Produto interno não encontrado",

    internal_product_changed:
        "Cadastro interno alterado",

    description_changed:
        "Descrição da fábrica alterada",

    packaging_changed:
        "Quantidade por embalagem alterada"
}

export const PAGE_SIZE = 25

export function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

export function formatNumber(value) {
    return Number.isFinite(value)
        ? value.toLocaleString("pt-BR")
        : "—"
}

export function factorySuggestedProductName(description) {

    return String(description || "")

        // Remover indicador de indisponibilidade.
        .replace(/^\s*\(ESGOTADO\)\s*/i, "")

        // Remover informacoes de embalagem.
        .replace(
            /\s*[-–—]\s*\d+\s*(?:CXS?\.?|CAIXAS?|ENGRADADOS?)?\s*[X×]\s*\d+\s*(?:UN(?:IDADES?)?|UND?S?)\.?\s*$/i,
            ""
        )

        // Remover espacos excedentes.
        .replace(/\s+/g, " ")

        .trim()

        // Primeira letra de cada palavra maiuscula.
        .toLocaleLowerCase("pt-BR")

        .replace(
            /(^|[\s(/-])(\p{L})/gu,
            (match, prefix, letter) =>
                prefix + letter.toLocaleUpperCase("pt-BR")
        )
}

export function previewFactoryLinkedCost(product, quantity) {

    const gross =
        product?.grossCratePriceInCents

    const rate =
        product?.discountRate

    const units =
        Number(quantity)

    if (

        !Number.isSafeInteger(gross) ||

        gross <= 0 ||

        typeof rate !== "number" ||

        !Number.isFinite(rate) ||

        rate < 0 ||

        rate >= 1 ||

        !Number.isSafeInteger(units) ||

        units < 1 ||

        units > 100000

    ) return null

    const scaledRate =
        Math.round(rate * 1000000)

    if (

        Math.abs(
            rate * 1000000 - scaledRate
        ) > 0.000001 ||

        scaledRate >= 1000000

    ) return null

    const numerator =

        BigInt(gross) *

        BigInt(1000000 - scaledRate)

    const denominator =

        1000000n *

        BigInt(units)

    const cents =

        (2n * numerator + denominator) /

        (2n * denominator)

    if (

        cents <= 0n ||

        cents > BigInt(Number.MAX_SAFE_INTEGER)

    ) return null

    return {

        gross: gross / 100,

        rate,

        net: gross * (1 - rate) / 100,

        cost: Number(cents) / 100,

        units
    }
}
