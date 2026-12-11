import { useEffect, useState } from "react"
import purchasesApi from "../../../utils/purchasesApi"

export default function useSuppliers(storeId, revision) {
    const [state, setState] = useState({
        loading: true,
        items: [],
        error: ""
    })

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        setState({ loading: true, items: [], error: "" })

        purchasesApi.getSuppliers(storeId, controller.signal)
            .then(items => {
                if (active) {
                    setState({
                        loading: false,
                        items,
                        error: ""
                    })
                }
            })
            .catch(error => {
                if (active) {
                    setState({
                        loading: false,
                        items: [],
                        error: error.message
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [storeId, revision])

    return state
}
