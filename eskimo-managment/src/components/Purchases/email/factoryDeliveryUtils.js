export function factoryDeliveryLabel(dispatch) {

    if (

        dispatch?.status !== "accepted" ||

        dispatch.mode !== "live" ||

        dispatch.simulated !== false ||

        dispatch.acceptedByProvider !== true

    ) {

        return null
    }

    const event =
        dispatch.delivery?.lastEvent

    if (!event) {
        return null
    }

    const events = {

        sent: {

            label: "Enviado pelo Resend",

            tone: "pending"
        },

        delivered: {

            label: "E-mail entregue",

            tone: "success"
        },

        delivery_delayed: {

            label: "Entrega atrasada",

            tone: "warning"
        },

        bounced: {

            label: "Entrega rejeitada",

            tone: "danger"
        },

        complained: {

            label: "Marcado como spam",

            tone: "danger"
        },

        suppressed: {

            label: "Envio suprimido",

            tone: "danger"
        },

        failed: {

            label: "Falha na entrega",

            tone: "danger"
        },

        opened: {

            label: "Abertura registrada",

            tone: "success"
        },

        clicked: {

            label: "Clique registrado",

            tone: "success"
        },

        queued: {

            label: "Na fila de envio",

            tone: "pending"
        },

        scheduled: {

            label: "Envio agendado",

            tone: "pending"
        },

        canceled: {

            label: "Envio cancelado pelo provedor",

            tone: "danger"
        }
    }

    return Object.hasOwn(events, event)

        ? events[event]

        : {

            label: "Evento do provedor não reconhecido",

            tone: "warning"
        }
}
