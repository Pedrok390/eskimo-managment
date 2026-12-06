
import { useEffect } from "react"
import { createPortal } from "react-dom"

export default function Popup({
    title,
    children,
    onClosePopup,
    size = "default",
    disabled = false
}) {

    useEffect(() => {

        function handleEscape(event) {

            if (
                event.key === "Escape" &&
                !disabled
            ) {
                onClosePopup?.()
            }

        }

        document.addEventListener(
            "keydown",
            handleEscape
        )

        return () => {
            document.removeEventListener(
                "keydown",
                handleEscape
            )
        }

    }, [onClosePopup, disabled])

    return createPortal(

        <div className="popup">

            <div
                className={
                    "popup__container" +
                    (
                        size === "small"
                            ? " popup__container--small"
                            : ""
                    )
                }
                role="dialog"
                aria-modal="true"
                aria-label={title || "Popup"}
            >

                <button
                    type="button"
                    className="popup__close"
                    aria-label="Fechar popup"
                    disabled={disabled}
                    onClick={onClosePopup}
                >
                    X
                </button>

                {title && (
                    <h2 className="popup__title">
                        {title}
                    </h2>
                )}

                {children}

            </div>

        </div>,

        document.body

    )
}
