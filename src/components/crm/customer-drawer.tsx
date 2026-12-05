import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { UserPlus } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '#/components/ui/drawer'
import { Input } from '#/components/ui/input'
import { customerSchema, type CustomerSchemaValues } from '#/lib/crm/validation'
import { formatBrazilPhoneInput, normalizeBrazilPhone } from '#/lib/format'
import { useAuth } from '#/lib/auth-context'
import { useCreateCustomer } from '#/lib/crm/queries'
import type { CustomerFormValues } from '#/types/crm'

const initialValues: CustomerFormValues = {
  name: '',
  phone: '',
  email: '',
  document: '',
  tags: '',
  source: '',
}

export function CustomerDrawer({
  orgId,
  open,
  onOpenChange,
  trigger,
}: {
  orgId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger?: React.ReactNode
}) {
  const form = useForm<CustomerSchemaValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: initialValues,
  })
  const { demo } = useAuth()
  const createCustomer = useCreateCustomer(orgId)

  useEffect(() => {
    if (open) form.reset(initialValues)
  }, [form, open])

  async function onSubmit(values: CustomerSchemaValues) {
    const tags = [...new Set(values.tags.split(',').map((tag) => tag.trim()).filter(Boolean))]
    try {
      await createCustomer.mutateAsync({
        org_id: orgId ?? '',
        name: values.name.trim(),
        phone: normalizeBrazilPhone(values.phone),
        email: values.email.trim() || null,
        document: values.document.trim() || null,
        tags,
        source: values.source.trim() || null,
        notes: null,
      })
      toast.success('Cliente cadastrado com sucesso.')
      onOpenChange(false)
    } catch (error) {
      toast.error('Não foi possível salvar o cliente.', {
        description: error instanceof Error ? error.message : 'Verifique sua conexão e tente novamente.',
      })
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {trigger}
      <DrawerContent aria-describedby="customer-drawer-description">
        <DrawerHeader>
          <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
            <UserPlus className="size-5" />
          </div>
          <DrawerTitle>Novo cliente</DrawerTitle>
          <DrawerDescription id="customer-drawer-description">
            Cadastre os dados principais para começar um relacionamento mais próximo.
          </DrawerDescription>
        </DrawerHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
          <DrawerBody className="space-y-5">
            <Field label="Nome completo *" htmlFor="customer-name" error={form.formState.errors.name?.message}>
              <Input id="customer-name" autoFocus placeholder="Ex.: Ana Souza" {...form.register('name')} />
            </Field>
            <Field label="WhatsApp *" htmlFor="customer-phone" error={form.formState.errors.phone?.message}>
              <Input
                id="customer-phone"
                type="tel"
                inputMode="tel"
                placeholder="(11) 99999-9999"
                autoComplete="tel-national"
                value={form.watch('phone')}
                onChange={(event) => form.setValue('phone', formatBrazilPhoneInput(event.target.value), { shouldDirty: true })}
              />
              <p className="mt-1.5 text-xs text-muted-foreground">Salvo automaticamente em formato internacional +55.</p>
            </Field>
            <Field label="E-mail" htmlFor="customer-email" error={form.formState.errors.email?.message}>
              <Input id="customer-email" type="email" placeholder="cliente@email.com" {...form.register('email')} />
            </Field>
            <Field label="CPF ou CNPJ" htmlFor="customer-document" error={form.formState.errors.document?.message}>
              <Input id="customer-document" placeholder="000.000.000-00" {...form.register('document')} />
            </Field>
            <Field label="Tags" htmlFor="customer-tags" error={form.formState.errors.tags?.message}>
              <Input id="customer-tags" placeholder="vip, recorrente" {...form.register('tags')} />
              <p className="mt-1.5 text-xs text-muted-foreground">Separe cada tag por vírgula.</p>
            </Field>
            <Field label="Como conheceu a empresa?" htmlFor="customer-source" error={form.formState.errors.source?.message}>
              <Input id="customer-source" placeholder="Indicação, Instagram..." {...form.register('source')} />
            </Field>
          </DrawerBody>
          <DrawerFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={createCustomer.isPending || !orgId || demo}>
              {createCustomer.isPending ? 'Salvando…' : demo ? 'Somente leitura' : 'Salvar cliente'}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  )
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">{label}</label>
      {children}
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
    </div>
  )
}
