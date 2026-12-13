import { useState } from "react"

import settingsApi from "../../utils/settingsApi"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

const FIELDS = [
    ["name", "Nome do perfil", 100],
    ["ncm", "NCM", 8],
    ["cest", "CEST", 7],
    ["cfop", "CFOP", 4],
    ["csosn", "CSOSN", 3],
    ["origin", "Origem da mercadoria", 1],
    ["pisCst", "CST PIS", 2],
    ["pisRate", "Aliquota PIS (%)", 8],
    ["cofinsCst", "CST COFINS", 2],
    ["cofinsRate", "Aliquota COFINS (%)", 8],
    ["unit", "Unidade comercial", 6],
    ["ibsCbsCst", "CST IBS/CBS", 3],
    ["ibsCbsClass", "Classificacao IBS/CBS", 6]
]

function profileName(profiles, id) {
    return profiles.find(p => p.profileId === id)?.name || ""
}

function ProfileSelect({
    profiles,
    value,
    onChange,
    emptyLabel,
    disabled
}) {
    return (
        <select
            value={value || ""}
            onChange={event => onChange(event.target.value)}
            disabled={disabled}
        >
            <option value="">{emptyLabel}</option>

            {profiles.map(profile => (
                <option
                    key={profile.profileId}
                    value={profile.profileId}
                >
                    {profile.name}
                </option>
            ))}
        </select>
    )
}

function cleanConfig(data) {
    const categories = new Set(
        data.catalog.map(item => item.category)
    )

    const products = new Set(
        data.catalog.map(item => item.storeProductId)
    )

    return {
        revision: data.revision,
        profiles: data.profiles,
        categoryRules: data.categoryRules.filter(
            item => categories.has(item.category)
        ),
        productRules: data.productRules.filter(
            item => products.has(item.storeProductId)
        )
    }
}

function FiscalProductsForm({
    store,
    data,
    busy,
    onBusyChange,
    reload
}) {
    const [config, setConfig] = useState(() => cleanConfig(data))
    const [saved, setSaved] = useState(() => cleanConfig(data))
    const [selected, setSelected] = useState(
        data.profiles[0]?.profileId || ""
    )

    const [search, setSearch] = useState("")
    const [categoryFilter, setCategoryFilter] = useState("")
    const [pendingOnly, setPendingOnly] = useState(false)

    const mutation = useSettingsMutation(onBusyChange)

    const disabled = busy || mutation.saving

    const dirty =
        JSON.stringify(config) !== JSON.stringify(saved)

    const obsolete =
        data.categoryRules.length +
        data.productRules.length -
        cleanConfig(data).categoryRules.length -
        cleanConfig(data).productRules.length

    const categories = [...new Set(
        data.catalog.map(item => item.category).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "pt-BR"))

    const currentProfile = config.profiles.find(
        profile => profile.profileId === selected
    )

    const profileNames = new Map(
        config.profiles.map(p => [p.profileId, p.name])
    )

    const categoryRules = new Map(
        config.categoryRules.map(r => [r.category, r.profileId])
    )

    const productRules = new Map(
        config.productRules.map(r => [r.storeProductId, r])
    )

    // =====================================
    // GTIN PENDENTE
    // =====================================

    const missingGtinCount = data.catalog.filter(product =>

        !(productRules.get(product.storeProductId)?.gtin || "").trim()

    ).length

    const effectiveProfile = product =>
        productRules.get(product.storeProductId)?.profileId ||
        categoryRules.get(product.category) ||
        ""

    const assigned = data.catalog.filter(product =>
        profileNames.has(effectiveProfile(product))
    ).length

    const visibleProducts = data.catalog.filter(product =>
        (!categoryFilter || product.category === categoryFilter) &&
        (!pendingOnly || !effectiveProfile(product)) &&
        (product.name + " " + product.category)
            .toLowerCase()
            .includes(search.toLowerCase())
    )

    function addProfile() {
        const profile = {
            profileId: crypto.randomUUID(),
            ...Object.fromEntries(FIELDS.map(([field]) => [field, ""])),
            name: "Novo perfil " + (config.profiles.length + 1)
        }

        setConfig(previous => ({
            ...previous,
            profiles: [...previous.profiles, profile]
        }))

        setSelected(profile.profileId)
        mutation.clearMessages()
    }

    function updateProfile(field, value) {
        setConfig(previous => ({
            ...previous,
            profiles: previous.profiles.map(profile =>
                profile.profileId === selected
                    ? { ...profile, [field]: value }
                    : profile
            )
        }))

        mutation.clearMessages()
    }

    const profileUsed =
        config.categoryRules.some(r => r.profileId === selected) ||
        config.productRules.some(r => r.profileId === selected)

    function removeProfile() {
        if (profileUsed) return

        setConfig(previous => ({
            ...previous,
            profiles: previous.profiles.filter(
                profile => profile.profileId !== selected
            )
        }))

        setSelected("")
        mutation.clearMessages()
    }

    function updateCategory(category, profileId) {
        setConfig(previous => ({
            ...previous,
            categoryRules: [
                ...previous.categoryRules.filter(
                    rule => rule.category !== category
                ),
                ...(profileId ? [{ category, profileId }] : [])
            ]
        }))

        mutation.clearMessages()
    }

    function updateProduct(storeProductId, fields) {
        setConfig(previous => {
            const rule = {
                storeProductId,
                profileId: "",
                gtin: "",
                ...previous.productRules.find(
                    item => item.storeProductId === storeProductId
                ),
                ...fields
            }

            return {
                ...previous,
                productRules: [
                    ...previous.productRules.filter(
                        item => item.storeProductId !== storeProductId
                    ),
                    ...(rule.profileId || rule.gtin ? [rule] : [])
                ]
            }
        })

        mutation.clearMessages()
    }

    // =====================================
    // PREENCHER GTIN EM MASSA
    // =====================================

    function fillMissingGtin() {

        if (disabled || missingGtinCount === 0) return

        setConfig(previous => {

            const rules = new Map(

                previous.productRules.map(rule => [

                    rule.storeProductId,

                    rule
                ])
            )

            for (const product of data.catalog) {

                const id = product.storeProductId

                const existing = rules.get(id)

                // Preservar qualquer GTIN ja preenchido.

                if ((existing?.gtin || "").trim()) {

                    continue
                }

                rules.set(id, {

                    storeProductId: id,

                    profileId: existing?.profileId || "",

                    gtin: "SEM GTIN"
                })
            }

            return {

                ...previous,

                productRules: [...rules.values()]
            }
        })

        mutation.clearMessages()
    }

    async function save(event) {
        event.preventDefault()

        if (disabled || (!dirty && !obsolete)) return

        await mutation.run(async () => {
            const response =
                await settingsApi.updateFiscalProducts(
                    store._id,
                    config
                )

            if (
                response.storeId !== String(store._id) ||
                response.revision !== config.revision + 1 ||
                response.emissionEnabled !== false
            ) {
                throw new Error("Resposta tributaria invalida.")
            }

            const next = cleanConfig(response)

            setConfig(next)
            setSaved(next)

        }, "Configuracao tributaria salva.")
    }

    return (
        <form className="settings__form fiscal-products" onSubmit={save}>

            <section className="settings__card">
                <h2>Tributacao dos produtos</h2>

                <p className="settings__description">
                    Cadastro em homologacao. Os perfis precisam ser
                    revisados pelo contador antes da emissao fiscal.
                </p>

                <div className="fiscal-products__metrics">
                    <div>
                        <strong>{data.catalog.length}</strong>
                        <span>Produtos</span>
                    </div>

                    <div>
                        <strong>{config.profiles.length}</strong>
                        <span>Perfis</span>
                    </div>

                    <div>
                        <strong>{assigned}</strong>
                        <span>Com perfil</span>
                    </div>

                    <div>
                        <strong>{data.catalog.length - assigned}</strong>
                        <span>Sem perfil</span>
                    </div>
                </div>

                {obsolete > 0 && (
                    <p className="settings__notice">
                        Existem {obsolete} vinculos de produtos ou
                        categorias que nao existem mais. Eles serao
                        removidos ao salvar.
                    </p>
                )}
            </section>

            <section className="settings__card">
                <h2>Perfis tributarios</h2>

                <div className="fiscal-products__toolbar">
                    <ProfileSelect
                        profiles={config.profiles}
                        value={selected}
                        onChange={setSelected}
                        emptyLabel="Selecione um perfil"
                        disabled={disabled}
                    />

                    <button
                        type="button"
                        className="settings__button"
                        disabled={disabled || config.profiles.length >= 100}
                        onClick={addProfile}
                    >
                        Novo perfil
                    </button>

                    <button
                        type="button"
                        className="settings__button-secondary"
                        disabled={disabled || !currentProfile || profileUsed}
                        onClick={removeProfile}
                    >
                        Excluir perfil sem vinculos
                    </button>
                </div>

                {currentProfile && (
                    <div className="fiscal-products__fields">
                        {FIELDS.map(([field, label, maxLength]) => (
                            <label key={field}>
                                {label}

                                <input
                                    value={currentProfile[field] || ""}
                                    maxLength={maxLength}
                                    required={field === "name"}
                                    disabled={disabled}
                                    autoComplete="off"
                                    onChange={event =>
                                        updateProfile(field, event.target.value)
                                    }
                                />
                            </label>
                        ))}
                    </div>
                )}
            </section>

            <section className="settings__card">
                <h2>Tributacao por categoria</h2>

                <p className="settings__description">
                    Os produtos herdam o perfil da categoria,
                    exceto quando possuem um perfil individual.
                </p>

                <div className="fiscal-products__fields">
                    {categories.map(category => (
                        <label key={category}>
                            {category}

                            <ProfileSelect
                                profiles={config.profiles}
                                value={categoryRules.get(category)}
                                onChange={value =>
                                    updateCategory(category, value)
                                }
                                emptyLabel="Sem perfil tributario"
                                disabled={disabled}
                            />
                        </label>
                    ))}
                </div>
            </section>

            <section className="settings__card">
                <h2>Configuracao individual</h2>

                <div className="fiscal-products__toolbar">
                    <input
                        value={search}
                        placeholder="Buscar produto..."
                        onChange={event => setSearch(event.target.value)}
                    />

                    <select
                        value={categoryFilter}
                        onChange={event =>
                            setCategoryFilter(event.target.value)
                        }
                    >
                        <option value="">Todas as categorias</option>

                        {categories.map(category => (
                            <option key={category}>{category}</option>
                        ))}
                    </select>

                    <label>
                        <input
                            type="checkbox"
                            checked={pendingOnly}
                            onChange={event =>
                                setPendingOnly(event.target.checked)
                            }
                        />

                        Apenas sem perfil
                    </label>

                    <button
                        type="button"
                        className="settings__button-secondary"
                        disabled={disabled || missingGtinCount === 0}
                        onClick={fillMissingGtin}
                    >
                        Preencher vazios com SEM GTIN ({missingGtinCount})
                    </button>
                </div>

                <p className="settings__description">
                    Use o preenchimento em massa somente para produtos
                    que realmente nao possuem GTIN.
                    Os codigos ja cadastrados serao preservados.
                    As alteracoes serao enviadas apenas ao salvar.
                </p>

                <div className="fiscal-products__table-wrapper">
                    <table className="fiscal-products__table">
                        <thead>
                            <tr>
                                <th>Produto</th>
                                <th>Categoria</th>
                                <th>Perfil aplicado</th>
                                <th>Perfil individual</th>
                                <th>GTIN comercial</th>
                            </tr>
                        </thead>

                        <tbody>
                            {visibleProducts.map(product => {
                                const id = product.storeProductId
                                const rule = productRules.get(id)

                                return (
                                    <tr key={id}>
                                        <td>{product.name}</td>
                                        <td>{product.category || "-"}</td>

                                        <td>
                                            {profileName(
                                                config.profiles,
                                                effectiveProfile(product)
                                            ) || "Pendente"}
                                        </td>

                                        <td>
                                            <ProfileSelect
                                                profiles={config.profiles}
                                                value={rule?.profileId}
                                                emptyLabel="Herdar categoria"
                                                disabled={disabled}
                                                onChange={profileId =>
                                                    updateProduct(id, { profileId })
                                                }
                                            />
                                        </td>

                                        <td>
                                            <input
                                                value={rule?.gtin || ""}
                                                maxLength={14}
                                                placeholder="GTIN ou SEM GTIN"
                                                disabled={disabled}
                                                onChange={event =>
                                                    updateProduct(id, {
                                                        gtin: event.target.value
                                                    })
                                                }
                                            />
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>

                    {!visibleProducts.length && (
                        <p>Nenhum produto encontrado.</p>
                    )}
                </div>
            </section>

            {mutation.error && (
                <p className="settings__error" role="alert">
                    {mutation.error}
                </p>
            )}

            {mutation.success && (
                <p className="settings__success" role="status">
                    {mutation.success}
                </p>
            )}

            <footer className="settings__actions">
                <span>
                    {dirty ? "Alteracoes nao salvas." : "Sem alteracoes pendentes."}
                </span>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={disabled || !dirty}
                    onClick={() => {
                        setConfig(saved)
                        mutation.clearMessages()
                    }}
                >
                    Descartar
                </button>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={disabled || dirty}
                    onClick={reload}
                >
                    Recarregar
                </button>

                <button
                    type="submit"
                    className="settings__button"
                    disabled={disabled || (!dirty && !obsolete)}
                >
                    {mutation.saving ? "Salvando..." : "Salvar tributacao"}
                </button>
            </footer>
        </form>
    )
}

export default function FiscalProducts(props) {
    const { store } = props

    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        settingsApi.getFiscalProducts,
        store._id
    )

    if (loading) {
        return <p className="settings__notice">Carregando tributacao...</p>
    }

    if (error || !data || data.storeId !== String(store._id)) {
        return (
            <section className="settings__card">
                <p className="settings__error" role="alert">
                    {error || "Configuracao indisponivel."}
                </p>

                <button
                    type="button"
                    className="settings__button"
                    onClick={reload}
                >
                    Tentar novamente
                </button>
            </section>
        )
    }

    return (
        <FiscalProductsForm
            {...props}
            data={data}
            reload={reload}
        />
    )
}
