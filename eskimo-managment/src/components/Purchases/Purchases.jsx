import { useContext } from "react"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import Notice from "./shared/PurchaseNotice"

import PurchasesWorkspace from "./PurchasesWorkspace"

export default function Purchases() {

    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError
    } = useContext(CurrentUserContext)

    const canAccessPurchases =
        ["owner", "employee"].includes(
            currentUser?.role
        )

    return (
        <main className="purchases">
            {!canAccessPurchases ? (
                <Notice error>
                    Seu usuário não possui permissão
                    para acessar a gestão de compras.
                </Notice>
            ) : storesLoading ? (
                <Notice>Carregando unidade...</Notice>
            ) : storesError ? (
                <Notice error>{storesError}</Notice>
            ) : !selectedStore ? (
                <Notice>Selecione uma unidade.</Notice>
            ) : (
                <PurchasesWorkspace
                    key={selectedStore._id + ":" + currentUser?.role}
                    store={selectedStore}
                    role={currentUser?.role}
                />
            )}
        </main>
    )
}

