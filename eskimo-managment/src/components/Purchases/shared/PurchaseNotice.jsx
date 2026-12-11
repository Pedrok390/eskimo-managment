export default function Notice({ error, children }) {
    return (
        <div
            role={error ? "alert" : "status"}
            className={
                "purchases__notice" +
                (error
                    ? " purchases__notice_error"
                    : "")
            }
        >
            {children}
        </div>
    )
}
