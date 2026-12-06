
export default function Confirmation({
    message,
    valueLabel,
    value,
    confirmText = "Confirmar",
    cancelText = "Cancelar",
    onConfirm,
    onCancel,
    disabled = false
}) {
    return (
        <div className="confirmation">

            <p className="confirmation__message">
                {message}
            </p>

            {valueLabel && (
                <div className="confirmation__value">

                    <span>{valueLabel}</span>

                    <strong>{value}</strong>

                </div>
            )}

            <div className="confirmation__actions">

                <button
                    type="button"
                    className="confirmation__cancel"
                    disabled={disabled}
                    onClick={onCancel}
                >
                    {cancelText}
                </button>

                <button
                    type="button"
                    className="confirmation__submit"
                    disabled={disabled}
                    onClick={onConfirm}
                >
                    {confirmText}
                </button>

            </div>

        </div>
    )
}
