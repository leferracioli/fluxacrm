import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { Checkbox } from '#/components/ui/checkbox'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { CustomerDrawer } from '#/components/crm/customer-drawer'
import { CustomerTable } from '#/components/crm/customer-table'
import { useAuth } from '#/lib/auth-context'
import { useCustomers, useLogContactInteraction } from '#/lib/crm/queries'
import type { CustomerWithLTV } from '#/types/crm'

export const Route = createFileRoute('/app/clientes/')({ component: CustomersPage })

type LtvFilter = 'all' | 'alto' | 'baixo'
type RecencyFilter = 'all' | 'quente' | 'frio'
const PAGE_SIZE = 20
const HIGH_LTV_THRESHOLD = 1000

function CustomersPage() {
  const { orgId, user, demo } = useAuth()
  const customersQuery = useCustomers(orgId)
  const logContactInteraction = useLogContactInteraction(orgId, user?.id ?? null)
  const customers = customersQuery.data ?? []
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [ltvFilter, setLtvFilter] = useState<LtvFilter>('all')
  const [recencyFilter, setRecencyFilter] = useState<RecencyFilter>('all')
  const [page, setPage] = useState(1)
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim().toLocaleLowerCase('pt-BR')), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => setPage(1), [debouncedSearch, selectedTags, ltvFilter, recencyFilter])

  const availableTags = useMemo(
    () => [...new Set(customers.flatMap((customer) => customer.tags))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [customers],
  )

  const filteredCustomers = useMemo(() => customers.filter((customer) => {
    const haystack = `${customer.name} ${customer.phone} ${customer.tags.join(' ')}`.toLocaleLowerCase('pt-BR')
    if (debouncedSearch && !haystack.includes(debouncedSearch)) return false
    if (selectedTags.length && !selectedTags.some((tag) => customer.tags.includes(tag))) return false
    const ltv = Number(customer.ltv?.lifetime_value ?? 0)
    if (ltvFilter === 'alto' && ltv < HIGH_LTV_THRESHOLD) return false
    if (ltvFilter === 'baixo' && ltv >= HIGH_LTV_THRESHOLD) return false
    const lastInteraction = customer.ltv?.last_interaction_at ? new Date(customer.ltv.last_interaction_at).getTime() : 0
    const isRecent = lastInteraction > Date.now() - 30 * 86_400_000
    if (recencyFilter === 'quente' && !isRecent) return false
    if (recencyFilter === 'frio' && isRecent) return false
    return true
  }), [customers, debouncedSearch, ltvFilter, recencyFilter, selectedTags])

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = filteredCustomers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const hasFilters = Boolean(search || selectedTags.length || ltvFilter !== 'all' || recencyFilter !== 'all')

  function resetFilters() {
    setSearch('')
    setSelectedTags([])
    setLtvFilter('all')
    setRecencyFilter('all')
  }

  function toggleTag(tag: string, checked: boolean) {
    setSelectedTags((current) => checked ? [...current, tag] : current.filter((item) => item !== tag))
  }


  return (
    <div className="mx-auto max-w-[1440px] space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Relacionamentos</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">Clientes</h1>
          <p className="mt-2 text-sm text-muted-foreground">Encontre o histórico e o valor de cada relacionamento.</p>
        </div>
        <Button onClick={() => setDrawerOpen(true)} disabled={demo}><Plus className="size-4" /> Novo cliente</Button>
      </div>

      <section className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5" aria-label="Busca e filtros de clientes">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nome, telefone ou tag…" className="h-11 pl-10 pr-10" aria-label="Buscar clientes" />
            {search ? <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setSearch('')} aria-label="Limpar busca"><X className="size-4" /></button> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 hidden items-center gap-1 text-xs font-medium text-muted-foreground xl:inline-flex"><SlidersHorizontal className="size-3.5" /> Filtros</span>
            <details className="group relative">
              <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-input bg-white px-3 text-sm font-medium text-foreground hover:bg-muted">
                Tags {selectedTags.length ? <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] text-white">{selectedTags.length}</span> : null}
              </summary>
              <div className="absolute right-0 z-20 mt-2 max-h-64 w-56 overflow-y-auto rounded-xl border border-border bg-white p-2 shadow-pop">
                {availableTags.length ? availableTags.map((tag) => (
                  <label key={tag} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-muted">
                    <Checkbox checked={selectedTags.includes(tag)} onCheckedChange={(checked) => toggleTag(tag, checked === true)} />
                    <span className="truncate">{tag}</span>
                  </label>
                )) : <p className="px-2 py-3 text-xs text-muted-foreground">Nenhuma tag cadastrada.</p>}
              </div>
            </details>
            <select aria-label="Filtrar por LTV" className="h-10 rounded-lg border border-input bg-white px-3 text-sm text-foreground" value={ltvFilter} onChange={(event) => setLtvFilter(event.target.value as LtvFilter)}>
              <option value="all">Qualquer LTV</option><option value="alto">LTV alto · ≥ R$ 1.000</option><option value="baixo">LTV baixo · &lt; R$ 1.000</option>
            </select>
            <select aria-label="Filtrar por recência" className="h-10 rounded-lg border border-input bg-white px-3 text-sm text-foreground" value={recencyFilter} onChange={(event) => setRecencyFilter(event.target.value as RecencyFilter)}>
              <option value="all">Qualquer recência</option><option value="quente">Quente · últimos 30 dias</option><option value="frio">Frio · há 30 dias ou mais</option>
            </select>
            {hasFilters ? <Button variant="ghost" size="sm" onClick={resetFilters}>Limpar</Button> : null}
          </div>
        </div>
      </section>

      {customersQuery.error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">Não foi possível carregar clientes. Confira a configuração do Supabase, sua conexão e o claim de organização.</div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{customersQuery.isLoading ? 'Carregando clientes…' : <><strong className="font-semibold text-foreground">{filteredCustomers.length}</strong> {filteredCustomers.length === 1 ? 'cliente' : 'clientes'}</>}{hasFilters && !customersQuery.isLoading ? ' encontrados' : ''}</p>
            {customersQuery.data?.length ? <span className="text-xs text-muted-foreground">{demo ? 'Dados fictícios de demonstração' : 'LTV consultado direto no Supabase'}</span> : null}
          </div>
          {filteredCustomers.length === 0 && customers.length > 0 && !customersQuery.isLoading ? (
            <div className="rounded-xl border border-dashed border-border bg-white px-6 py-14 text-center">
              <h3 className="font-semibold">Nenhum cliente encontrado</h3><p className="mt-1 text-sm text-muted-foreground">Tente ajustar os termos da busca ou os filtros selecionados.</p><Button variant="outline" size="sm" className="mt-4" onClick={resetFilters}>Limpar filtros</Button>
            </div>
          ) : (
            <CustomerTable customers={pageItems as CustomerWithLTV[]} loading={customersQuery.isLoading} onNewCustomer={() => { if (!demo) setDrawerOpen(true) }} onLogWhatsApp={(customer) => logContactInteraction.mutate({ customerId: customer.id, type: 'whatsapp', content: 'WhatsApp aberto pelo CRM.' })} demo={demo} />
          )}
          {filteredCustomers.length > 0 ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredCustomers.length)} de {filteredCustomers.length}</p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Anterior</Button>
                <span className="min-w-20 text-center text-xs text-muted-foreground">Página {currentPage} de {totalPages}</span>
                <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Próxima</Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <CustomerDrawer orgId={orgId} open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  )
}
