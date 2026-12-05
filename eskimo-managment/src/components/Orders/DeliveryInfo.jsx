
import { useState } from "react"
// =====================================
// STATUS DA ENTREGA
// =====================================

const deliveryLabels = {
    pending: "Procurando entregador",
    pickup: "Entregador a caminho da loja",
    pickup_complete: "Produtos coletados",
    dropoff: "A caminho do cliente",
    delivered: "Entregue",
    canceled: "Entrega cancelada",
    returned: "Entrega devolvida"
}

const terminalStatuses = [
    "delivered",
    "canceled",
    "returned"
]

// =====================================
// TRADUÇÕES
// =====================================

const vehicleTypes = {
    car: "Carro",
    bicycle: "Bicicleta",
    bike: "Bicicleta",
    motorcycle: "Motocicleta",
    motorbike: "Motocicleta",
    scooter: "Scooter",
    moped: "Ciclomotor",
    walking: "A pé",
    walker: "A pé",
    foot: "A pé",
    van: "Van",
    truck: "Caminhão",
    suv: "SUV",
    other: "Outro",
    unknown: "Não informado"
}

const vehicleColors = {
    white: "Branco",
    black: "Preto",
    gray: "Cinza",
    grey: "Cinza",
    silver: "Prata",
    red: "Vermelho",
    blue: "Azul",
    green: "Verde",
    yellow: "Amarelo",
    orange: "Laranja",
    brown: "Marrom",
    beige: "Bege",
    purple: "Roxo",
    pink: "Rosa",
    gold: "Dourado",
    dark_blue: "Azul-escuro",
    light_blue: "Azul-claro",
    dark_gray: "Cinza-escuro",
    light_gray: "Cinza-claro",
    multicolor: "Multicolorido",
    other: "Outra",
    unknown: "Não informada"
}

const historyLabels = {
    requested:
        "Solicitação de entrega iniciada",

    courier_near_pickup:
        "Entregador próximo à loja",

    courier_near_dropoff:
        "Entregador próximo ao destino"
}

// =====================================
// FORMATAÇÃO
// =====================================

function translateValue(value, dictionary, fallback) {
    if (
        typeof value !== "string" ||
        !value.trim()
    ) {
        return fallback
    }

    const normalized = value
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_")

    return Object.hasOwn(dictionary, normalized)
        ? dictionary[normalized]
        : value
}

function formatDate(value) {
    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR")
        : "—"
}

function formatEta(value) {
    if (!value) return "Não informada"

    const date = new Date(value)

    if (!Number.isFinite(date.getTime())) {
        return "Não informada"
    }

    const now = new Date()

    const sameDay =
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate()

    const options = {
        hour: "2-digit",
        minute: "2-digit"
    }

    if (!sameDay) {
        options.day = "2-digit"
        options.month = "2-digit"
    }

    return date.toLocaleString(
        "pt-BR",
        options
    )
}

// =====================================
// VALIDAR URL DE RASTREAMENTO
// =====================================

function getTrackingUrl(value) {
    if (typeof value !== "string") {
        return null
    }

    try {
        const url = new URL(value)

        const allowed = [
            "uber.com",
            "ubereats.com"
        ].some(domain =>
            url.hostname === domain ||
            url.hostname.endsWith(`.${domain}`)
        )

        return (
            url.protocol === "https:" &&
            allowed &&
            !url.username &&
            !url.password &&
            !url.port
        )
            ? url.href
            : null

    } catch {
        return null
    }
}

// =====================================
// VALIDAR URL DA FOTO
// =====================================

function getCourierPhotoUrl(value) {
    if (
        typeof value !== "string" ||
        value.length > 4096
    ) {
        return null
    }

    try {
        const url = new URL(value)

        const allowedDomain = [
            "uber.com",
            "ubereats.com",
            "uberinternal.com"
        ].some(domain =>
            url.hostname === domain ||
            url.hostname.endsWith(`.${domain}`)
        )

        const allowedCdn =
            url.hostname ===
                "d1w2poirtb3as9.cloudfront.net"

        if (
            url.protocol !== "https:" ||
            url.username ||
            url.password ||
            url.port ||
            (!allowedDomain && !allowedCdn)
        ) {
            return null
        }

        return url.href

    } catch {
        return null
    }
}

// =====================================
// FOTO DO ENTREGADOR
// =====================================

function CourierPhoto({ photoUrl }) {
    const [failed, setFailed] =
        useState(false)

    const url =
        getCourierPhotoUrl(photoUrl)

    if (url && !failed) {
        return (
            <img
                className="delivery-info__avatar"
                src={url}
                alt="Foto fornecida pela Uber"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setFailed(true)}
            />
        )
    }

    return (
        <div
            className={
                "delivery-info__avatar " +
                "delivery-info__avatar--placeholder"
            }
            aria-label="Foto indisponível"
        >
            <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <circle cx="12" cy="8" r="4" />

                <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
            </svg>
        </div>
    )
}

// =====================================
// IDENTIFICAÇÃO DO ENTREGADOR
// =====================================

function CourierInfo({ delivery, terminal }) {
    const courier = terminal
        ? delivery.lastCourier
        : delivery.courier

    if (!courier) {
        return (
            <p className="online-order__notice">
                {terminal
                    ? "Identificação do entregador indisponível."
                    : "Aguardando informações do entregador."}
            </p>
        )
    }

    const vehicle = [
        courier.vehicleMake,
        courier.vehicleModel
    ].filter(Boolean).join(" ")

    const vehicleType = translateValue(
        courier.vehicleType,
        vehicleTypes,
        "Não informado"
    )

    const vehicleColor = translateValue(
        courier.vehicleColor,
        vehicleColors,
        "Não informada"
    )

    const plate =
        courier.vehicleLicensePlate?.trim() || ""

    return (
        <div className="online-order__courier">
            <div className="delivery-info__identity">
                <CourierPhoto
                    key={
                        courier.photoUrl ||
                        "no-photo"
                    }
                    photoUrl={courier.photoUrl}
                />

                <div className="delivery-info__identity-text">
                    <p className="online-order__courier-label">
                        {terminal
                            ? "Último entregador registrado"
                            : "Entregador designado"}
                    </p>

                    <strong className="online-order__courier-name">
                        {courier.name ||
                            "Nome não informado"}
                    </strong>
                </div>
            </div>

            <div className="online-order__vehicle-grid">
                <div>
                    <span>Veículo</span>

                    <strong>
                        {vehicle || "Não informado"}
                    </strong>
                </div>

                <div>
                    <span>Tipo</span>

                    <strong>{vehicleType}</strong>
                </div>

                <div>
                    <span>Cor</span>

                    <strong>{vehicleColor}</strong>
                </div>

                <div>
                    <span>Final da placa</span>

                    <strong
                        className={
                            plate
                                ? "online-order__plate"
                                : "delivery-info__plate-unavailable"
                        }
                    >
                        {plate || "Não disponibilizado"}
                    </strong>
                </div>
            </div>

            {!terminal && (
                <p className="online-order__notice">
                    Confira a identificação e o número
                    do pedido antes de entregar os produtos.
                </p>
            )}

            {courier.observedAt && (
                <p className="online-order__small">
                    Identificação atualizada em{" "}
                    {formatDate(courier.observedAt)}
                </p>
            )}
        </div>
    )
}

// =====================================
// PREVISÕES
// =====================================

function DeliveryEstimates({ delivery, collected }) {
    return (
        <div className="delivery-info__estimates">
            <div className="delivery-info__estimate">
                <span>Previsão de coleta</span>

                <strong>
                    {collected
                        ? "Coleta realizada"
                        : formatEta(delivery.pickupEta)}
                </strong>
            </div>

            <div className="delivery-info__estimate">
                <span>Previsão de entrega</span>

                <strong>
                    {formatEta(delivery.dropoffEta)}
                </strong>
            </div>
        </div>
    )
}

// =====================================
// HISTÓRICO
// =====================================

function getHistoryLabel(item) {
    if (item.event === "status_changed") {
        return (
            deliveryLabels[item.providerStatus] ||
            "Situação da entrega atualizada"
        )
    }

    return (
        historyLabels[item.event] ||
        "Atualização da entrega"
    )
}

function DeliveryHistory({ history }) {
    const entries = Array.isArray(history)
        ? history.filter(item =>
            item &&
            item.observedAt &&
            Number.isFinite(
                new Date(item.observedAt).getTime()
            )
        )
        : []

    if (!entries.length) {
        return (
            <div className="delivery-info__history-empty">
                <strong>Histórico da entrega</strong>

                <p className="online-order__small">
                    Não há etapas registradas no histórico
                    desta entrega.
                </p>
            </div>
        )
    }

    return (
        <details className="delivery-info__history">
            <summary>
                <span>Histórico da entrega</span>

                <span className="delivery-info__history-count">
                    {entries.length}
                </span>
            </summary>

            <ol className="delivery-info__timeline">
                {entries.map((item, index) => {
                    const completed =
                        item.providerStatus === "delivered" &&
                        item.event === "status_changed"

                    const unsuccessful =
                        item.event === "status_changed" &&
                        [
                            "canceled",
                            "returned"
                        ].includes(item.providerStatus)

                    const markerClass =
                        "delivery-info__timeline-marker" +
                        (
                            completed
                                ? " delivery-info__timeline-marker--completed"
                                : unsuccessful
                                    ? " delivery-info__timeline-marker--error"
                                    : ""
                        )

                    return (
                        <li
                            key={
                                `${item.event}-` +
                                `${item.observedAt}-${index}`
                            }
                            className="delivery-info__timeline-item"
                        >
                            <span
                                className={markerClass}
                                aria-hidden="true"
                            />

                            <div className="delivery-info__timeline-content">
                                <strong>
                                    {getHistoryLabel(item)}
                                </strong>

                                <time dateTime={item.observedAt}>
                                    {formatDate(item.observedAt)}
                                </time>
                            </div>
                        </li>
                    )
                })}
            </ol>

            <p className="online-order__small">
                Horários de observação registrados
                pelo sistema.
            </p>
        </details>
    )
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function DeliveryInfo({ delivery }) {
    if (!delivery) {
        return null
    }

    const trackingUrl =
        getTrackingUrl(delivery.trackingUrl)

    const terminal =
        terminalStatuses.includes(
            delivery.providerStatus
        )

    const collected = [
        "pickup_complete",
        "dropoff"
    ].includes(delivery.providerStatus)

    const needsReview =
        delivery.status === "needs_review" ||
        delivery.dispatchStalled

    const status = needsReview
        ? "Entrega em verificação"
        : delivery.status === "dispatching"
            ? "Confirmando contratação"
            : deliveryLabels[delivery.providerStatus] ||
                "Aguardando informações"

    const statusClass =
        "online-order__delivery-tag" +
        (
            needsReview
                ? " delivery-info__tag--review"
                : delivery.providerStatus === "delivered"
                    ? " delivery-info__tag--completed"
                    : ""
        )

    return (
        <section className="online-order__delivery">
            <div className="online-order__delivery-header">
                <h3>Uber Direct</h3>

                <span className={statusClass}>
                    {status}
                </span>
            </div>

            {!terminal && (
                <>
                    {delivery.courierImminent &&
                        !needsReview && (
                            <div className="online-order__arrival">
                                {delivery.providerStatus === "pickup"
                                    ? "Entregador próximo à loja"
                                    : collected
                                        ? "Entregador próximo ao destino"
                                        : "Entregador próximo ao ponto de atendimento"}
                            </div>
                        )}

                    <DeliveryEstimates
                        delivery={delivery}
                        collected={collected}
                    />
                </>
            )}

            <CourierInfo
                delivery={delivery}
                terminal={terminal}
            />

            <DeliveryHistory
                history={delivery.history}
            />

            {trackingUrl && !terminal && (
                <a
                    className="online-order__tracking"
                    href={trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Acompanhar entrega
                </a>
            )}

            {delivery.lastSyncedAt && (
                <p className="online-order__small">
                    Última consulta à Uber:{" "}
                    {formatDate(delivery.lastSyncedAt)}
                </p>
            )}
        </section>
    )
}
