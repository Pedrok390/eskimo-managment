import { cloneElement } from "react"
import { createPortal } from "react-dom"

export default function OrderActionPortal({

    target,

    completionCheck = false,

    children

}) {

    const action =

        completionCheck && !children.props.disabled

            ? cloneElement(

                children,

                {},

                "Verificar conclus\u00e3o da entrega"
            )

            : children

    return target

        ? createPortal(action, target)

        : action
}
