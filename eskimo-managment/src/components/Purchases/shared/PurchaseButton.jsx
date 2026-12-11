export default function Button({ children, primary, ...props }) {
    return (
        <button
            type="button"
            {...props}
            className={
                "purchases__button" +
                (primary
                    ? " purchases__button_primary"
                    : "")
            }
        >
            {children}
        </button>
    )
}
