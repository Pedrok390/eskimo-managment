import { factoryDeliveryLabel } from "./factoryDeliveryUtils"

export default function FactoryDispatchHistoryLabel({ order }) {

    if (order.status === "cancelled") {
        return null
    }

    const dispatch = order.dispatch

    const labels = {

        not_sent: [
            "Não enviado",
            "neutral"
        ],

        reserved: [
            "Envio reservado",
            "pending"
        ],

        sending: [
            "Envio em andamento",
            "pending"
        ],

        uncertain: [
            "Resultado do envio incerto",
            "warning"
        ],

        rejected: [
            "Envio bloqueado ou rejeitado",
            "danger"
        ]
    }

    let [label, tone] =

        labels[dispatch?.status] ||

        ["Situação indisponível", "neutral"]

    if (dispatch?.status === "accepted") {

        if (dispatch.simulated) {

            label = "Envio simulado concluído"
            tone = "neutral"

        } else if (dispatch.acceptedByProvider) {

            label = "Aceito pelo Resend"
            tone = "success"

        } else {

            label = "Aceite não identificado"
            tone = "warning"
        }
    }

    

    const deliveryInfo =
        factoryDeliveryLabel(dispatch)

    if (deliveryInfo) {

        label = deliveryInfo.label

        tone = deliveryInfo.tone
    }

    const date = dispatch?.acceptedAt
        ? new Date(dispatch.acceptedAt)
        : null

    return (

        <div className="factory-history__dispatch">

            <span

                className={
                    "factory-history__dispatch-label " +
                    "factory-history__dispatch-label_" +
                    tone
                }

            >
                {label}
            </span>

            {dispatch?.status === "accepted" &&
                date &&
                !Number.isNaN(date.getTime()) && (

                <small>

                    {dispatch.simulated
                        ? "Simulado em: "
                        : "Aceito em: "}

                    {date.toLocaleString("pt-BR")}

                </small>

            )}

        </div>
    )
}
